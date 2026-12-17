import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import sharp from 'sharp';

export interface ParsedMegaFileUrl {
  id: string;
  key: string;
  canonicalUrl: string;
}

export type MegaImageOutcome =
  | {
      ok: true;
      buffer: Buffer;
      contentType: string;
      isSvg: boolean;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const API_TIMEOUT_MS = 10_000;
const DOWNLOAD_TIMEOUT_MS = 18_000;
const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 60;

const MEGA_API_ENDPOINT = 'https://g.api.mega.co.nz/cs';
const MEGA_ID_RE = /^[A-Za-z0-9_-]{4,24}$/;
const MEGA_KEY_RE = /^[A-Za-z0-9_-]{32,64}$/;

interface CacheEntry {
  outcome: MegaImageOutcome;
  expiresAt: number;
}

const megaImageCache = new Map<string, CacheEntry>();
const inflightMap = new Map<string, Promise<MegaImageOutcome>>();

export function normalizeMegaId(rawId: string): string {
  return String(rawId || '').trim();
}

export function normalizeMegaKey(rawKey: string): string {
  return String(rawKey || '').trim().replace(/=+$/g, '');
}

export function isValidMegaParams(id: string, key: string): boolean {
  return MEGA_ID_RE.test(id) && MEGA_KEY_RE.test(key);
}

/**
 * Parses Mega public file URLs in all common formats:
 * - https://mega.nz/file/<ID>#<KEY>
 * - https://mega.co.nz/file/<ID>#<KEY>
 * - https://mega.io/file/<ID>#<KEY>
 * - https://mega.nz/embed/<ID>#<KEY>
 * - https://mega.nz/#!<ID>!<KEY>
 * - https://mega.co.nz/#!<ID>!<KEY>
 * - /api/image/mega?id=<ID>&key=<KEY>
 */
export function parseMegaFileUrl(rawUrl: string | null | undefined): ParsedMegaFileUrl | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Support internal proxy URL if passed into server helpers
  if (trimmed.startsWith('/api/image/mega') || /^https?:\/\/[^/]+\/api\/image\/mega/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed, 'https://localhost');
      const id = normalizeMegaId(parsed.searchParams.get('id') || '');
      const key = normalizeMegaKey(parsed.searchParams.get('key') || '');
      if (isValidMegaParams(id, key)) {
        return {
          id,
          key,
          canonicalUrl: `https://mega.nz/file/${id}#${key}`,
        };
      }
    } catch {
      return null;
    }
  }

  // Modern /file/<ID>#<KEY> and /embed/<ID>#<KEY>
  const modernMatch = trimmed.match(
    /^https?:\/\/(?:www\.)?(?:mega\.nz|mega\.co\.nz|mega\.io)\/(?:file|embed)\/([A-Za-z0-9_-]{4,24})(?:\/[^#?]*)?(?:\?[^#]*)?#([A-Za-z0-9_=-]{32,68})/i
  );
  if (modernMatch) {
    const id = normalizeMegaId(modernMatch[1]);
    const key = normalizeMegaKey(modernMatch[2]);
    if (isValidMegaParams(id, key)) {
      return {
        id,
        key,
        canonicalUrl: `https://mega.nz/file/${id}#${key}`,
      };
    }
  }

  // Legacy /#!<ID>!<KEY>
  const legacyMatch = trimmed.match(
    /^https?:\/\/(?:www\.)?(?:mega\.nz|mega\.co\.nz|mega\.io)\/#!([A-Za-z0-9_-]{4,24})!([A-Za-z0-9_=-]{32,68})/i
  );
  if (legacyMatch) {
    const id = normalizeMegaId(legacyMatch[1]);
    const key = normalizeMegaKey(legacyMatch[2]);
    if (isValidMegaParams(id, key)) {
      return {
        id,
        key,
        canonicalUrl: `https://mega.nz/file/${id}#${key}`,
      };
    }
  }

  return null;
}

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
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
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

async function assertSafePublicHttpsUrl(rawUrl: string): Promise<URL | null> {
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
    if (!Array.isArray(records) || records.length === 0) return null;
    for (const rec of records) {
      if (isPrivateOrBlockedIp(rec.address)) return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function detectImageType(buf: Buffer): { contentType: string; isSvg: boolean } | null {
  if (!buf || buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { contentType: 'image/jpeg', isSvg: false };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { contentType: 'image/png', isSvg: false };
  }

  // GIF: GIF87a / GIF89a
  const head6 = buf.subarray(0, 6).toString('ascii');
  if (head6 === 'GIF87a' || head6 === 'GIF89a') {
    return { contentType: 'image/gif', isSvg: false };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { contentType: 'image/webp', isSvg: false };
  }

  // BMP: BM
  if (buf[0] === 0x42 && buf[1] === 0x4d) {
    return { contentType: 'image/bmp', isSvg: false };
  }

  // AVIF / HEIC container (ISO BMFF ftyp box)
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii').toLowerCase();
    if (brand === 'avif' || brand === 'avis') {
      return { contentType: 'image/avif', isSvg: false };
    }
    if (brand === 'heic' || brand === 'heix' || brand === 'mif1') {
      return { contentType: 'image/heic', isSvg: false };
    }
  }

  // SVG text check
  const textHead = buf.subarray(0, 512).toString('utf8').trimStart().toLowerCase();
  if (
    (textHead.startsWith('<svg') || (textHead.startsWith('<?xml') && textHead.includes('<svg'))) &&
    !textHead.includes('<html')
  ) {
    return { contentType: 'image/svg+xml', isSvg: true };
  }

  return null;
}

function decryptMegaPayload(encrypted: Buffer, keyString: string): Buffer | null {
  try {
    const keyBuf = Buffer.from(normalizeMegaKey(keyString), 'base64url');
    if (keyBuf.length < 32) {
      return null;
    }
    const aesKey = Buffer.alloc(16);
    for (let i = 0; i < 16; i++) {
      aesKey[i] = keyBuf[i] ^ keyBuf[i + 16];
    }
    const iv = Buffer.concat([keyBuf.subarray(16, 24), Buffer.alloc(8)]);
    const decipher = crypto.createDecipheriv('aes-128-ctr', aesKey, iv);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
  } catch {
    return null;
  }
}

async function fetchEncryptedMegaBytes(
  id: string,
  key: string
): Promise<MegaImageOutcome> {
  const cleanId = normalizeMegaId(id);
  const cleanKey = normalizeMegaKey(key);
  if (!isValidMegaParams(cleanId, cleanKey)) {
    return { ok: false, status: 400, error: 'Invalid Mega file identifier or decryption key.' };
  }

  // 1. Ask Mega API for temporary signed download URL
  const apiRes = await fetch(`${MEGA_API_ENDPOINT}?id=1`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify([{ a: 'g', g: 1, p: cleanId }]),
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  });

  if (!apiRes.ok) {
    return { ok: false, status: 502, error: `Mega API returned HTTP ${apiRes.status}.` };
  }

  const apiPayload = (await apiRes.json()) as unknown;
  const firstEntry = Array.isArray(apiPayload) ? apiPayload[0] : apiPayload;

  if (typeof firstEntry === 'number') {
    if (firstEntry === -9 || firstEntry === -16 || firstEntry === -6) {
      return { ok: false, status: 404, error: 'Mega file was not found or is unavailable.' };
    }
    return { ok: false, status: 502, error: `Mega API error code ${firstEntry}.` };
  }

  if (!firstEntry || typeof firstEntry !== 'object' || typeof (firstEntry as { g?: unknown }).g !== 'string') {
    return { ok: false, status: 404, error: 'Mega download link could not be resolved.' };
  }

  const fileSize = Number((firstEntry as { s?: unknown }).s || 0);
  if (Number.isFinite(fileSize) && fileSize > MAX_IMAGE_BYTES) {
    return { ok: false, status: 413, error: 'Mega image exceeds the 12 MB size limit.' };
  }

  const downloadUrl = await assertSafePublicHttpsUrl(String((firstEntry as { g: string }).g));
  if (!downloadUrl) {
    return { ok: false, status: 502, error: 'Resolved Mega download host was rejected.' };
  }

  // 2. Download encrypted payload with bounded size limit
  const fileRes = await fetch(downloadUrl.toString(), {
    method: 'GET',
    redirect: 'manual',
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });

  if (!fileRes.ok) {
    return { ok: false, status: 502, error: `Mega storage returned HTTP ${fileRes.status}.` };
  }

  const contentLength = Number(fileRes.headers.get('content-length') || 0);
  if (contentLength > MAX_IMAGE_BYTES) {
    return { ok: false, status: 413, error: 'Mega image exceeds the 12 MB size limit.' };
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  if (fileRes.body) {
    const reader = fileRes.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          totalBytes += value.byteLength;
          if (totalBytes > MAX_IMAGE_BYTES) {
            await reader.cancel().catch(() => {});
            return { ok: false, status: 413, error: 'Mega image exceeds the 12 MB size limit.' };
          }
          chunks.push(Buffer.from(value));
        }
      }
    } finally {
      reader.releaseLock();
    }
  } else {
    const arr = await fileRes.arrayBuffer();
    if (arr.byteLength > MAX_IMAGE_BYTES) {
      return { ok: false, status: 413, error: 'Mega image exceeds the 12 MB size limit.' };
    }
    chunks.push(Buffer.from(arr));
  }

  const encryptedBuf = Buffer.concat(chunks);
  if (encryptedBuf.length === 0) {
    return { ok: false, status: 502, error: 'Empty encrypted payload from Mega.' };
  }

  // 3. Decrypt using AES-128-CTR derived from URL fragment key
  const decryptedBuf = decryptMegaPayload(encryptedBuf, cleanKey);
  if (!decryptedBuf || decryptedBuf.length === 0) {
    return { ok: false, status: 400, error: 'Could not decrypt Mega file with the provided key.' };
  }

  // 4. Sniff magic bytes to guarantee payload is actually an image
  const detected = detectImageType(decryptedBuf);
  if (!detected) {
    return { ok: false, status: 415, error: 'Decrypted Mega file is not a supported image format.' };
  }

  return {
    ok: true,
    buffer: decryptedBuf,
    contentType: detected.contentType,
    isSvg: detected.isSvg,
  };
}

export async function fetchDecryptedMegaImage(
  id: string,
  key: string,
  options: { size?: 'full' | 'thumb'; rasterizeSvg?: boolean } = {}
): Promise<MegaImageOutcome> {
  const cleanId = normalizeMegaId(id);
  const cleanKey = normalizeMegaKey(key);
  const size = options.size === 'thumb' ? 'thumb' : 'full';
  const rasterizeSvg = Boolean(options.rasterizeSvg);

  if (!isValidMegaParams(cleanId, cleanKey)) {
    return { ok: false, status: 400, error: 'Invalid Mega file identifier or key.' };
  }

  const keyHash = crypto.createHash('sha256').update(cleanKey).digest('hex').slice(0, 16);
  const cacheKey = `${cleanId}:${keyHash}:${size}:${rasterizeSvg ? 'r' : 'raw'}`;

  const now = Date.now();
  const cached = megaImageCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.outcome;
  }
  if (cached) {
    megaImageCache.delete(cacheKey);
  }

  const inflight = inflightMap.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const job = (async (): Promise<MegaImageOutcome> => {
    try {
      const baseOutcome = await fetchEncryptedMegaBytes(cleanId, cleanKey);
      if (!baseOutcome.ok) {
        return baseOutcome;
      }

      let finalOutcome: MegaImageOutcome = baseOutcome;

      if (size === 'thumb') {
        try {
          const thumbBuf = baseOutcome.isSvg
            ? await sharp(baseOutcome.buffer, { density: 150, limitInputPixels: 25_000_000 })
                .resize({ width: 380, withoutEnlargement: true })
                .webp({ quality: 82 })
                .toBuffer()
            : await sharp(baseOutcome.buffer, { limitInputPixels: 40_000_000 })
                .rotate()
                .resize({ width: 380, withoutEnlargement: true })
                .webp({ quality: 82 })
                .toBuffer();

          finalOutcome = {
            ok: true,
            buffer: thumbBuf,
            contentType: 'image/webp',
            isSvg: false,
          };
        } catch {
          // Fall back to original raster buffer if resizing fails
          if (baseOutcome.isSvg && rasterizeSvg) {
            return { ok: false, status: 415, error: 'Could not render SVG thumbnail.' };
          }
        }
      } else if (baseOutcome.isSvg && rasterizeSvg) {
        try {
          const pngBuf = await sharp(baseOutcome.buffer, { density: 150, limitInputPixels: 25_000_000 })
            .png()
            .toBuffer();
          finalOutcome = {
            ok: true,
            buffer: pngBuf,
            contentType: 'image/png',
            isSvg: false,
          };
        } catch {
          return { ok: false, status: 415, error: 'Could not rasterize SVG image.' };
        }
      }

      // Only cache successful image resolutions
      if (megaImageCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = megaImageCache.keys().next().value;
        if (oldestKey) megaImageCache.delete(oldestKey);
      }
      megaImageCache.set(cacheKey, {
        outcome: finalOutcome,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });

      return finalOutcome;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch Mega image.';
      return { ok: false, status: 502, error: message };
    } finally {
      inflightMap.delete(cacheKey);
    }
  })();

  inflightMap.set(cacheKey, job);
  return job;
}
