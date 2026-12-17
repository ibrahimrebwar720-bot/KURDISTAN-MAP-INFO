/**
 * Universal Image URL normalization and resolvers
 * Supports Google Drive, Dropbox, OneDrive, Wikipedia, Wikimedia Commons, Imgur, and Image Hosts
 */

import type { AppLanguage } from '../context/LanguageContext';

export interface ResolvedLinkInfo {
  resolvedUrl: string;
  sourceType:
    | 'wikipedia'
    | 'wikimedia'
    | 'gdrive'
    | 'dropbox'
    | 'onedrive'
    | 'mega'
    | 'imgur'
    | 'imgbb'
    | 'postimages'
    | 'direct'
    | 'other';
  label: string;
  isConverted: boolean;
  warningNote?: string;
}

export interface ParsedMegaLink {
  id: string;
  key: string;
  canonicalUrl: string;
}

const MEGA_ID_REGEX = /^[A-Za-z0-9_-]{4,24}$/;
const MEGA_KEY_REGEX = /^[A-Za-z0-9_-]{32,64}$/;

/**
 * Extracts file ID and AES-128 decryption key from MEGA file share URLs:
 * - https://mega.nz/file/<ID>#<KEY>
 * - https://mega.co.nz/file/<ID>#<KEY>
 * - https://mega.io/file/<ID>#<KEY>
 * - https://mega.nz/embed/<ID>#<KEY>
 * - https://mega.nz/#!<ID>!<KEY>
 * - https://mega.co.nz/#!<ID>!<KEY>
 */
export function parseMegaFileLink(rawUrl: string | null | undefined): ParsedMegaLink | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('/api/image/mega') || /^https?:\/\/[^/]+\/api\/image\/mega/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed, 'https://localhost');
      const id = (parsed.searchParams.get('id') || '').trim();
      const key = (parsed.searchParams.get('key') || '').trim().replace(/=+$/g, '');
      if (MEGA_ID_REGEX.test(id) && MEGA_KEY_REGEX.test(key)) {
        return { id, key, canonicalUrl: `https://mega.nz/file/${id}#${key}` };
      }
    } catch {
      return null;
    }
  }

  const modernMatch = trimmed.match(
    /^https?:\/\/(?:www\.)?(?:mega\.nz|mega\.co\.nz|mega\.io)\/(?:file|embed)\/([A-Za-z0-9_-]{4,24})(?:\/[^#?]*)?(?:\?[^#]*)?#([A-Za-z0-9_=-]{32,68})/i
  );
  if (modernMatch) {
    const id = modernMatch[1].trim();
    const key = modernMatch[2].trim().replace(/=+$/g, '');
    if (MEGA_ID_REGEX.test(id) && MEGA_KEY_REGEX.test(key)) {
      return { id, key, canonicalUrl: `https://mega.nz/file/${id}#${key}` };
    }
  }

  const legacyMatch = trimmed.match(
    /^https?:\/\/(?:www\.)?(?:mega\.nz|mega\.co\.nz|mega\.io)\/#!([A-Za-z0-9_-]{4,24})!([A-Za-z0-9_=-]{32,68})/i
  );
  if (legacyMatch) {
    const id = legacyMatch[1].trim();
    const key = legacyMatch[2].trim().replace(/=+$/g, '');
    if (MEGA_ID_REGEX.test(id) && MEGA_KEY_REGEX.test(key)) {
      return { id, key, canonicalUrl: `https://mega.nz/file/${id}#${key}` };
    }
  }

  return null;
}

/**
 * Universal Image URL Resolver:
 * Resolves cloud drive and encyclopedic links into direct streaming CDN image URLs:
 * - Google Drive: converts share link to high-speed lh3.googleusercontent.com/d/ ID link
 * - Dropbox: converts view link to direct streaming raw=1 link
 * - MEGA: canonicalizes share formats while keeping the #KEY fragment intact
 * - Wikipedia / Wikimedia: converts viewer page links to direct Special:FilePath CDN links
 * - Imgur: converts viewer page to direct .jpg CDN link
 */
export function resolveImageUrl(rawUrl: string | null | undefined): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  // Block dangerous schemes (javascript:, vbscript:, file:, data:text/html, data:image/svg+xml)
  if (/^(?:javascript|vbscript|file):/i.test(trimmed)) {
    return '';
  }

  // Support inline raster image data URLs only for local display preview
  if (/^data:/i.test(trimmed)) {
    if (/^data:image\/(?:png|jpe?g|webp|gif|avif);base64,/i.test(trimmed)) {
      return trimmed;
    }
    return '';
  }

  try {
    // Strip wrapping quotes or brackets if present
    const cleanStr = trimmed.replace(/^["'<(\[]+|[>"')\]]+$/g, '').trim();
    if (/^(?:javascript|vbscript|file|data):/i.test(cleanStr)) {
      return '';
    }

    let decoded = cleanStr;
    try {
      decoded = decodeURI(cleanStr);
    } catch {
      // ignore URI decode error
    }

    // 1. Wikipedia / Wikimedia Media Viewer hash links:
    // e.g. https://ckb.wikipedia.org/wiki/سمکۆی_شکاک#/media/پەڕگە:Simko_Sikaki.jpg
    const mediaViewerMatch = decoded.match(
      /#\/media\/(?:File|پەڕگە|ملف|پرونده|Dosya|Fichier|Datei|Wêne|Image|Файл):?\s*([^?#]+)/i
    );
    if (mediaViewerMatch) {
      let rawFileName = mediaViewerMatch[1].trim().replace(/^_+|_+$/g, '');
      try {
        rawFileName = decodeURIComponent(rawFileName);
      } catch {
        // ignore
      }
      rawFileName = rawFileName.replace(/\s+/g, '_');
      const domainMatch = decoded.match(/https?:\/\/([^/]+)/i);
      const domain = domainMatch ? domainMatch[1] : 'commons.wikimedia.org';
      return `https://${domain}/wiki/Special:FilePath/${encodeURIComponent(rawFileName)}`;
    }

    // 2. Wikipedia / Wikimedia File page links:
    // e.g. https://commons.wikimedia.org/wiki/File:Simko_Sikaki.jpg
    const filePageMatch = decoded.match(
      /\/wiki\/(?:File|پەڕگە|ملف|پرونده|Dosya|Fichier|Datei|Wêne|Image|Файл):([^?#/]+)/i
    );
    if (filePageMatch) {
      let rawFileName = filePageMatch[1].trim();
      try {
        rawFileName = decodeURIComponent(rawFileName);
      } catch {
        // ignore
      }
      rawFileName = rawFileName.replace(/\s+/g, '_');
      const domainMatch = decoded.match(/https?:\/\/([^/]+)/i);
      const domain = domainMatch ? domainMatch[1] : 'commons.wikimedia.org';
      return `https://${domain}/wiki/Special:FilePath/${encodeURIComponent(rawFileName)}`;
    }

    // 3. Google Drive public share links:
    // e.g. https://drive.google.com/file/d/1a2b3c4d5e/view?usp=sharing
    // or https://drive.google.com/open?id=1a2b3c4d5e
    // or https://drive.google.com/uc?id=1a2b3c4d5e
    const gDriveMatch = cleanStr.match(
      /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=view&)?id=)([a-zA-Z0-9_-]+)/i
    );
    if (gDriveMatch) {
      return `https://lh3.googleusercontent.com/d/${gDriveMatch[1]}`;
    }

    // 4. Dropbox share link
    if (cleanStr.includes('dropbox.com')) {
      if (cleanStr.includes('dl=0')) {
        return cleanStr.replace('dl=0', 'raw=1');
      }
      if (!cleanStr.includes('raw=1')) {
        return cleanStr.includes('?') ? `${cleanStr}&raw=1` : `${cleanStr}?raw=1`;
      }
      return cleanStr;
    }

    // 5. OneDrive embed / download link
    if (cleanStr.includes('1drv.ms') || cleanStr.includes('onedrive.live.com')) {
      return cleanStr;
    }

    // 6. MEGA share link normalization
    const megaParsed = parseMegaFileLink(cleanStr);
    if (megaParsed) {
      return megaParsed.canonicalUrl;
    }

    // 7. Imgur direct image resolver
    const imgurMatch = cleanStr.match(/^https?:\/\/(?:www\.)?imgur\.com\/([a-zA-Z0-9]+)$/i);
    if (imgurMatch && !['a', 'gallery', 't'].includes(imgurMatch[1])) {
      return `https://i.imgur.com/${imgurMatch[1]}.jpg`;
    }

    return cleanStr;
  } catch {
    return trimmed;
  }
}

/**
 * Returns an optimized CDN-scaled image URL:
 * - 'thumb': for small square thumbnails and list avatars
 * - 'full': for main modal / gallery view
 */
export function getOptimizedImageUrl(rawUrl: string | null | undefined, size: 'thumb' | 'full' = 'full'): string {
  const resolved = resolveImageUrl(rawUrl);
  if (!resolved) return '';

  // Data URLs can be rendered directly
  if (resolved.startsWith('data:image/')) {
    return resolved;
  }

  // MEGA encrypted file links route through server-side AES-128-CTR decryptor
  const megaParsed = parseMegaFileLink(resolved);
  if (megaParsed) {
    return `/api/image/mega?id=${encodeURIComponent(megaParsed.id)}&key=${encodeURIComponent(
      megaParsed.key
    )}&size=${size}`;
  }

  // Google Drive CDN: Google Drive /d/ serves original directly and does not support =w1400 query
  if (resolved.includes('googleusercontent.com/d/')) {
    return resolved;
  }

  // Wikipedia & Wikimedia Commons CDN (Special:FilePath)
  if (resolved.includes('/wiki/Special:FilePath/')) {
    const base = resolved.split('?')[0];
    return size === 'thumb' ? `${base}?width=300` : `${base}?width=1200`;
  }

  return resolved;
}

/**
 * Inspects a link and returns source metadata, conversion status, and drive guidance
 */
export function getLinkTypeInfo(url: string, lang: AppLanguage = 'ckb'): ResolvedLinkInfo {
  const isEn = lang === 'en';
  const resolved = resolveImageUrl(url);
  const isConverted = Boolean(url && resolved && url.trim() !== resolved);

  if (!url || !url.trim()) {
    return {
      resolvedUrl: '',
      sourceType: 'other',
      label: isEn ? 'Empty' : 'بەتاڵ',
      isConverted: false,
    };
  }

  const lower = url.toLowerCase();

  // MEGA Links detection & direct decryption status
  if (
    lower.includes('mega.nz') ||
    lower.includes('mega.co.nz') ||
    lower.includes('mega.io') ||
    lower.includes('/api/image/mega')
  ) {
    const validMega = parseMegaFileLink(resolved);
    if (validMega) {
      return {
        resolvedUrl: resolved,
        sourceType: 'mega',
        label: isEn ? 'MEGA Cloud (Direct Decrypt)' : 'MEGA Cloud (پەخشی ڕاستەوخۆ)',
        isConverted: true,
      };
    }
    return {
      resolvedUrl: resolved,
      sourceType: 'mega',
      label: 'MEGA Cloud',
      isConverted: false,
      warningNote: isEn
        ? 'Include the complete MEGA file link with its # decryption key (e.g. https://mega.nz/file/ID#KEY).'
        : 'تکایە بەستەری تەواوی فایلی MEGA لەگەڵ کلیلەکەی دوای # دابنێ (بۆ نموونە: https://mega.nz/file/ID#KEY).',
    };
  }

  // Google Drive
  if (lower.includes('drive.google.com') || lower.includes('googleusercontent.com')) {
    return {
      resolvedUrl: resolved,
      sourceType: 'gdrive',
      label: isEn ? 'Google Drive' : 'گووگڵ درایڤ (Google Drive)',
      isConverted,
    };
  }

  // Dropbox
  if (lower.includes('dropbox.com')) {
    return {
      resolvedUrl: resolved,
      sourceType: 'dropbox',
      label: isEn ? 'Dropbox' : 'دراپبۆکس (Dropbox)',
      isConverted,
    };
  }

  // OneDrive
  if (lower.includes('1drv.ms') || lower.includes('onedrive.live.com')) {
    return {
      resolvedUrl: resolved,
      sourceType: 'onedrive',
      label: isEn ? 'OneDrive' : 'وەن درایڤ (OneDrive)',
      isConverted,
    };
  }

  // Wikipedia
  if (lower.includes('wikipedia.org')) {
    return {
      resolvedUrl: resolved,
      sourceType: 'wikipedia',
      label: isEn ? 'Wikipedia' : 'ویکیپێدیا (Wikipedia)',
      isConverted,
    };
  }

  // Wikimedia
  if (lower.includes('wikimedia.org')) {
    return {
      resolvedUrl: resolved,
      sourceType: 'wikimedia',
      label: isEn ? 'Wikimedia Commons' : 'ویکیمێدیا (Wikimedia Commons)',
      isConverted,
    };
  }

  // ImgBB
  if (lower.includes('ibb.co')) {
    return {
      resolvedUrl: resolved,
      sourceType: 'imgbb',
      label: 'ImgBB',
      isConverted,
    };
  }

  // Postimages
  if (lower.includes('postimg.cc') || lower.includes('postimages.org')) {
    return {
      resolvedUrl: resolved,
      sourceType: 'postimages',
      label: 'Postimages',
      isConverted,
    };
  }

  // Imgur
  if (lower.includes('imgur.com')) {
    return {
      resolvedUrl: resolved,
      sourceType: 'imgur',
      label: 'Imgur',
      isConverted,
    };
  }

  // Direct image file URL
  if (/\.(jpg|jpeg|png|webp|svg|gif|avif)($|\?)/i.test(lower)) {
    return {
      resolvedUrl: resolved,
      sourceType: 'direct',
      label: isEn ? 'Direct Image URL' : 'بەستەری ڕاستەوخۆی وێنە',
      isConverted,
    };
  }

  return {
    resolvedUrl: resolved,
    sourceType: 'other',
    label: isEn ? 'Image Host / Web' : 'هۆست ئیمەیج / وێب',
    isConverted,
  };
}
