import fs from 'node:fs/promises';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import sharp, { type OverlayOptions } from 'sharp';
import { WATERMARK_TEXT_VECTOR } from './watermarkTextVector.ts';
import { fetchDecryptedMegaImage, parseMegaFileUrl } from './megaImage.ts';

export interface WatermarkedPhotoResult {
  buffer: Buffer;
  contentType: string;
  filename: string;
}

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 8500;
const MAX_REDIRECTS = 3;
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 36;

interface CacheEntry {
  result: WatermarkedPhotoResult;
  expiresAt: number;
}

const watermarkCache = new Map<string, CacheEntry>();
const inflightMap = new Map<string, Promise<WatermarkedPhotoResult | null>>();
let cachedLogoBufferPromise: Promise<Buffer | null> | null = null;

function isPrivateOrBlockedIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, '').trim();
  if (!clean) return true;
  if (clean === '::1' || clean === '::' || clean === '0.0.0.0') return true;
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast/reserved
    return false;
  }
  if (net.isIPv6(clean)) {
    const lower = clean.toLowerCase();
    if (
      lower === '::1' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe8') ||
      lower.startsWith('fe9') ||
      lower.startsWith('fea') ||
      lower.startsWith('feb')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

async function assertSafePublicHttpUrl(rawUrl: string): Promise<URL | null> {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase().trim();
    if (
      !hostname ||
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      return null;
    }

    if (net.isIP(hostname)) {
      return isPrivateOrBlockedIp(hostname) ? null : parsed;
    }

    const records = await dns.lookup(hostname, { all: true }).catch(() => []);
    if (!Array.isArray(records) || records.length === 0) {
      return null;
    }
    for (const rec of records) {
      if (isPrivateOrBlockedIp(rec.address)) {
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

function expandSpecialFilePathSvg(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (
      /\/wiki\/Special:FilePath\/.+\.svg$/i.test(parsed.pathname) &&
      !parsed.searchParams.has('width')
    ) {
      parsed.searchParams.set('width', '1280');
      return parsed.toString();
    }
    const commonsMatch = parsed.pathname.match(
      /^\/wikipedia\/commons\/[0-9a-f]\/[0-9a-f]{2}\/([^/]+\.svg)$/i
    );
    if (parsed.hostname.toLowerCase() === 'upload.wikimedia.org' && commonsMatch) {
      return `https://commons.wikimedia.org/wiki/Special:FilePath/${commonsMatch[1]}?width=1280`;
    }
  } catch {
    // ignore invalid URL
  }
  return null;
}

const BOT_USER_AGENT = 'KurdistanInfoMapBot/1.0 (+https://kurdistan-info-map.ai.studio)';
const BROWSER_FALLBACK_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface FetchedImagePayload {
  buffer: Buffer;
  isSvg: boolean;
}

async function fetchImageSingleAttempt(
  rawUrl: string,
  userAgent: string,
  extraHeaders: Record<string, string> = {}
): Promise<{ status: number; payload?: FetchedImagePayload }> {
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const safeUrl = await assertSafePublicHttpUrl(currentUrl);
    if (!safeUrl) return { status: 0 };

    const res = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        'User-Agent': userAgent,
        Accept: 'image/jpeg,image/png,image/webp,image/*;q=0.8',
        ...extraHeaders,
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) return { status: res.status };
      currentUrl = new URL(location, safeUrl).toString();
      continue;
    }

    if (!res.ok) {
      return { status: res.status };
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType && !contentType.startsWith('image/') && !contentType.includes('octet-stream')) {
      return { status: 415 };
    }

    const contentLengthHeader = Number(res.headers.get('content-length') || 0);
    if (contentLengthHeader > MAX_IMAGE_BYTES) {
      return { status: 413 };
    }

    const arrayBuf = await res.arrayBuffer();
    if (!arrayBuf || arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_IMAGE_BYTES) {
      return { status: 413 };
    }

    const buf = Buffer.from(arrayBuf);
    const isSvg =
      contentType.includes('svg') ||
      buf.subarray(0, 256).toString('utf8').toLowerCase().includes('<svg');

    return {
      status: res.status,
      payload: {
        buffer: buf,
        isSvg,
      },
    };
  }

  return { status: 310 };
}

async function fetchImageSafely(rawUrl: string): Promise<FetchedImagePayload | null> {
  const mega = parseMegaFileUrl(rawUrl);
  if (mega) {
    const megaRes = await fetchDecryptedMegaImage(mega.id, mega.key, {
      size: 'full',
      rasterizeSvg: false,
    });
    if (megaRes.ok) {
      return {
        buffer: megaRes.buffer,
        isSvg: megaRes.isSvg,
      };
    }
    console.warn(`[Watermark] Mega image fetch failed (${megaRes.status}): ${megaRes.error}`);
    return null;
  }

  const candidates: string[] = [];
  const rasterSvgUrl = expandSpecialFilePathSvg(rawUrl);
  if (rasterSvgUrl) {
    candidates.push(rasterSvgUrl);
  }
  candidates.push(rawUrl);

  for (const candidateUrl of candidates) {
    let attempt = await fetchImageSingleAttempt(candidateUrl, BOT_USER_AGENT);
    if (attempt.payload) return attempt.payload;

    if (attempt.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      attempt = await fetchImageSingleAttempt(candidateUrl, BOT_USER_AGENT);
      if (attempt.payload) return attempt.payload;
    }

    if (attempt.status === 403 || attempt.status === 406) {
      let referer = '';
      try {
        referer = `${new URL(candidateUrl).origin}/`;
      } catch {
        referer = '';
      }
      attempt = await fetchImageSingleAttempt(candidateUrl, BROWSER_FALLBACK_USER_AGENT, {
        ...(referer ? { Referer: referer } : {}),
      });
      if (attempt.payload) return attempt.payload;
    }

    console.warn(`[Watermark] Image fetch failed (${attempt.status}) for: ${candidateUrl}`);
  }

  return null;
}

async function loadWebsiteLogoBuffer(): Promise<Buffer | null> {
  if (!cachedLogoBufferPromise) {
    cachedLogoBufferPromise = (async () => {
      const candidates = [
        path.resolve(process.cwd(), 'public', 'clean-logo-white.svg'),
        path.resolve(process.cwd(), 'clean-logo-white.svg'),
        path.resolve(process.cwd(), 'public', 'pwa-192x192.png'),
      ];
      for (const filePath of candidates) {
        try {
          const buf = await fs.readFile(filePath);
          if (buf.length > 0) return buf;
        } catch {
          // try next candidate
        }
      }
      return null;
    })();
  }
  return cachedLogoBufferPromise;
}

export async function applyWebsiteWatermarkToBuffer(
  inputBuffer: Buffer,
  options: { isSvg?: boolean } = {}
): Promise<WatermarkedPhotoResult | null> {
  try {
    const basePipeline = options.isSvg
      ? sharp(inputBuffer, { density: 150, limitInputPixels: 25_000_000, failOn: 'truncated' })
          .flatten({ background: '#ffffff' })
      : sharp(inputBuffer, { limitInputPixels: 40_000_000, failOn: 'truncated' }).rotate();
    const meta = await basePipeline.metadata();
    const origWidth = Number(meta.width || 0);
    const origHeight = Number(meta.height || 0);
    if (origWidth < 32 || origHeight < 32) {
      return null;
    }

    // Keep output crisp (at least 720px wide for thumbnails, capped at 1400px for fast Telegram delivery)
    let targetWidth = origWidth;
    if (origWidth < 720) {
      targetWidth = 720;
    } else if (origWidth > 1400) {
      targetWidth = 1400;
    }

    const resizedPipeline =
      targetWidth !== origWidth
        ? basePipeline.resize({ width: targetWidth, withoutEnlargement: false })
        : basePipeline;

    const { data: normalizedBuf, info } = await resizedPipeline
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const width = info.width;
    const height = info.height;

    const padX = Math.round(Math.max(14, width * 0.025));
    const padY = Math.round(Math.max(14, height * 0.025));
    const logoSize = Math.round(Math.max(36, Math.min(62, width * 0.068)));
    const fontSize = Math.round(Math.max(18, Math.min(32, logoSize * 0.54)));
    const gap = Math.round(Math.max(10, logoSize * 0.22));
    const boxPadX = Math.round(Math.max(12, logoSize * 0.24));
    const boxPadY = Math.round(Math.max(4, logoSize * 0.08));

    const logoRaw = await loadWebsiteLogoBuffer();
    const maxBoxWidth = Math.max(180, width - padX * 2);
    const availableTextWidth = Math.max(110, maxBoxWidth - boxPadX * 2 - (logoRaw ? gap + logoSize : 0));
    const rawTextHeight = fontSize * 1.12;
    const rawTextWidth = WATERMARK_TEXT_VECTOR.width * (rawTextHeight / WATERMARK_TEXT_VECTOR.height);
    const textRenderW = Math.round(Math.min(availableTextWidth, rawTextWidth));
    const textScale = textRenderW / WATERMARK_TEXT_VECTOR.width;
    const textRenderH = Math.round(WATERMARK_TEXT_VECTOR.height * textScale);

    const desiredBoxWidth =
      boxPadX * 2 + textRenderW + (logoRaw ? gap + logoSize : 0);
    const boxWidth = Math.min(maxBoxWidth, desiredBoxWidth);
    const boxHeight = Math.round(Math.max(logoSize, textRenderH) + boxPadY * 2);
    const boxRadius = Math.round(Math.min(12, boxHeight * 0.22));

    const boxLeft = Math.max(padX, width - padX - boxWidth);
    const boxTop = Math.max(padY, height - padY - boxHeight);

    const compositeLayers: OverlayOptions[] = [];

    // 1. Slim translucent black background box ("بۆکسێکی باریکی ڕەشی کاڵ")
    const darkBoxSvg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${boxWidth}" height="${boxHeight}">
        <rect
          x="0.5"
          y="0.5"
          width="${boxWidth - 1}"
          height="${boxHeight - 1}"
          rx="${boxRadius}"
          ry="${boxRadius}"
          fill="#000000"
          fill-opacity="0.42"
          stroke="#ffffff"
          stroke-opacity="0.16"
          stroke-width="1"
        />
      </svg>`
    );

    compositeLayers.push({
      input: darkBoxSvg,
      left: boxLeft,
      top: boxTop,
    });

    const logoLeft = boxLeft + boxWidth - boxPadX - logoSize;
    const logoTop = boxTop + Math.round((boxHeight - logoSize) * 0.5);

    if (logoRaw) {
      const logoAlphaMaskSvg = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${logoSize}" height="${logoSize}">
          <rect width="${logoSize}" height="${logoSize}" fill="#ffffff" fill-opacity="0.88" />
        </svg>`
      );

      const translucentLogo = await sharp(logoRaw, { density: 288 })
        .resize(logoSize, logoSize, {
          fit: 'contain',
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .ensureAlpha()
        .composite([{ input: logoAlphaMaskSvg, blend: 'dest-in' }])
        .png()
        .toBuffer();

      compositeLayers.push({
        input: translucentLogo,
        left: logoLeft,
        top: logoTop,
      });
    }

    const textLeftInBox = boxPadX;
    const textTopInBox = Number(((boxHeight - textRenderH) * 0.5).toFixed(2));

    const textWatermarkSvg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${boxWidth}" height="${boxHeight}">
        <g transform="translate(${textLeftInBox}, ${textTopInBox}) scale(${textScale.toFixed(5)})">
          <path d="${WATERMARK_TEXT_VECTOR.pathData}" fill="#ffffff" fill-opacity="0.82" />
        </g>
      </svg>`
    );

    compositeLayers.push({
      input: textWatermarkSvg,
      left: boxLeft,
      top: boxTop,
    });

    const outBuffer = await sharp(normalizedBuf, {
      raw: { width, height, channels: info.channels },
    })
      .composite(compositeLayers)
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();

    return {
      buffer: outBuffer,
      contentType: 'image/jpeg',
      filename: 'kurdistan-info-map.jpg',
    };
  } catch (err) {
    console.warn('Watermark compositing skipped:', err instanceof Error ? err.message : err);
    return null;
  }
}

export async function createWatermarkedTelegramPhoto(imageUrl: string): Promise<WatermarkedPhotoResult | null> {
  const cleanUrl = String(imageUrl || '').trim();
  if (!cleanUrl || (!/^https?:\/\//i.test(cleanUrl) && !parseMegaFileUrl(cleanUrl))) {
    return null;
  }

  const now = Date.now();
  const cached = watermarkCache.get(cleanUrl);
  if (cached && cached.expiresAt > now) {
    return cached.result;
  }
  if (cached) {
    watermarkCache.delete(cleanUrl);
  }

  const existingInflight = inflightMap.get(cleanUrl);
  if (existingInflight) {
    return existingInflight;
  }

  const job = (async (): Promise<WatermarkedPhotoResult | null> => {
    try {
      const fetched = await fetchImageSafely(cleanUrl);
      if (!fetched?.buffer) return null;

      const watermarked = await applyWebsiteWatermarkToBuffer(fetched.buffer, { isSvg: fetched.isSvg });
      if (!watermarked) return null;

      if (watermarkCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = watermarkCache.keys().next().value;
        if (oldestKey) watermarkCache.delete(oldestKey);
      }
      watermarkCache.set(cleanUrl, {
        result: watermarked,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });

      return watermarked;
    } catch (err) {
      console.warn('createWatermarkedTelegramPhoto error:', err instanceof Error ? err.message : err);
      return null;
    } finally {
      inflightMap.delete(cleanUrl);
    }
  })();

  inflightMap.set(cleanUrl, job);
  return job;
}
