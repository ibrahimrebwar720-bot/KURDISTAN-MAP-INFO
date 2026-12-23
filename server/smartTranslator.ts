import dns from 'node:dns/promises';
import net from 'node:net';
import { GoogleGenAI } from '@google/genai';
import { ERAS } from '../src/data/kurdishHistoryData.ts';
import { SITEMAP_PROVINCES } from './sitemap.ts';
import type { CategoryId } from '../src/types/history.ts';

export const MAX_SMART_TRANSLATOR_IMAGES = 20;
export const MAX_SMART_TRANSLATOR_URLS = 10;
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_SINGLE_IMAGE_BASE64_CHARS = 3_500_000; // ~2.5 MB decoded per image

export const VALID_CATEGORY_IDS: CategoryId[] = [
  'principality',
  'civilization',
  'empire',
  'leader',
  'scholar',
  'official',
  'other_figure',
  'castle',
  'battle',
  'monument',
];

const CATEGORY_GUIDE_TEXT = [
  '- "principality": Kurdish principalities, emirates, ruling states, dynasties, autonomous polities, empires (e.g., Baban, Soran, Ardalan, Bohtan, Marwanids, Shaddadids, Ayyubids, Hasanwayhids, Republic of Mahabad, Kingdom of Kurdistan).',
  '- "civilization": Ancient civilizations and peoples (e.g., Gutians, Lullubi, Hurrians, Mitanni, Kassites, Urartu, Mannaea, Elam, Medes).',
  '- "leader": Military commanders, rulers, kings, princes, emirs, peshmerga/rebellion leaders, presidents, political leaders.',
  '- "scholar": Scholars, poets, writers, historians, philosophers, linguists, clerics, scientists.',
  '- "official": Viziers, ministers, governors, diplomats, statesmen, administrators.',
  '- "other_figure": Other notable historical, artistic, musical, or cultural figures not fitting leader/scholar/official.',
  '- "castle": Castles, citadels, fortresses, historic capitals, palaces, strongholds.',
  '- "battle": Battles, wars, uprisings, revolutions, treaties, massacres, decisive historical events.',
  '- "monument": Archaeological sites, caves, rock reliefs, inscriptions, ancient bridges, mosques, shrines, historic landmarks, museums, artifacts.',
].join('\n');

const PROVINCE_CENTER_MAP: Record<string, { lat: number; lng: number; name: string; nameEn: string }> = {
  erbil: { lat: 36.1912, lng: 44.0091, name: 'هەولێر', nameEn: 'Erbil (Hawler)' },
  sulaymaniyah: { lat: 35.5615, lng: 45.4354, name: 'سلێمانی (و هەڵەبجە)', nameEn: 'Sulaymaniyah & Halabja' },
  duhok: { lat: 36.8679, lng: 43.05, name: 'دهۆک', nameEn: 'Duhok' },
  kirkuk: { lat: 35.42, lng: 44.32, name: 'کەرکووک', nameEn: 'Kirkuk' },
  garmian_diyala: { lat: 34.05, lng: 45.48, name: 'خانەقین و گەرمیان (بەدرە و جەسان)', nameEn: 'Khanaqin & Garmian' },
  sinjar_nineveh: { lat: 36.38, lng: 42.48, name: 'مووسڵ (شنگال و دەشتی نەینەوا)', nameEn: 'Mosul, Sinjar & Nineveh' },
  kars: { lat: 40.39, lng: 42.98, name: 'قارس', nameEn: 'Kars (Qers)' },
  sivas: { lat: 39.55, lng: 37.18, name: 'سیواس', nameEn: 'Sivas (Sewas)' },
  erzincan: { lat: 39.68, lng: 39.48, name: 'ئەرزنگان', nameEn: 'Erzincan (Azerinjan)' },
  erzurum: { lat: 39.98, lng: 41.38, name: 'ئەرزڕۆم', nameEn: 'Erzurum (Arzerrom)' },
  igdir: { lat: 39.92, lng: 44.05, name: 'ئیدر', nameEn: 'Igdir (Egdir)' },
  agri: { lat: 39.58, lng: 43.18, name: 'ئاگری', nameEn: 'Agri (Agiree)' },
  dersim: { lat: 39.14, lng: 39.56, name: 'دێرسم (تونجەلی)', nameEn: 'Dersim (Tunceli)' },
  bingol: { lat: 38.96, lng: 40.58, name: 'چەولیگ (بینگۆل)', nameEn: 'Bingol (Bingoll)' },
  mus: { lat: 38.96, lng: 41.82, name: 'مووش', nameEn: 'Mus (Mush)' },
  van: { lat: 38.52, lng: 43.52, name: 'وان', nameEn: 'Van (Wan)' },
  malatya: { lat: 38.42, lng: 38.18, name: 'مەلاتیە', nameEn: 'Malatya (Melatiya)' },
  elazig: { lat: 38.68, lng: 39.32, name: 'خارپێت (ئەلازیغ)', nameEn: 'Elazig (Xarpet)' },
  amed: { lat: 38.05, lng: 40.15, name: 'ئامەد (دیاربەکر)', nameEn: 'Amed (Diyarbakir)' },
  batman: { lat: 38.02, lng: 41.32, name: 'باتمان', nameEn: 'Batman' },
  bitlis: { lat: 38.48, lng: 42.32, name: 'بەدلیس', nameEn: 'Bitlis (Bedlis)' },
  maras: { lat: 37.82, lng: 37.05, name: 'مەرعەش', nameEn: "Maras (Mer'ash)" },
  urfa: { lat: 37.32, lng: 38.92, name: 'ڕحا (ئورفا)', nameEn: 'Urfa (Riha)' },
  mardin: { lat: 37.34, lng: 40.82, name: 'ماردین', nameEn: 'Mardin (Mardeen)' },
  siirt: { lat: 37.92, lng: 42.08, name: 'سێرت', nameEn: 'Siirt (Sert)' },
  sirnak: { lat: 37.48, lng: 42.52, name: 'شڕنەخ', nameEn: 'Sirnak (Shirnax)' },
  hakkari: { lat: 37.48, lng: 43.92, name: 'جۆلەمێرگ (حەکاری)', nameEn: 'Hakkari (Hekari)' },
  gaziantep: { lat: 37.08, lng: 37.28, name: 'دیلۆک (گازی عەنتاب)', nameEn: 'Gaziantep (Dilok)' },
  askadrome: { lat: 36.48, lng: 36.22, name: 'ئەسکەندەروون (هاتای)', nameEn: 'Iskenderun (Hatay)' },
  urmia: { lat: 37.25, lng: 45.28, name: 'ورمێ', nameEn: 'Urmia (Wrme)' },
  sanandaj: { lat: 35.58, lng: 46.92, name: 'سنە (کوردستان)', nameEn: 'Sanandaj (Sinna)' },
  hamedan: { lat: 34.82, lng: 48.55, name: 'هەمەدان', nameEn: 'Hamadan (Hemedan)' },
  kermanshah: { lat: 34.36, lng: 46.88, name: 'کرماشان', nameEn: 'Kermanshah (Kirmashan)' },
  ilam: { lat: 33.25, lng: 46.88, name: 'ئیلام', nameEn: 'Ilam (Elam)' },
  lorestan: { lat: 33.48, lng: 48.55, name: 'لوڕستان (خورەماوە)', nameEn: 'Lorestan (Khorramabad)' },
  chaharmahal: { lat: 32.02, lng: 50.62, name: 'شەهریکورد (چوارمەحاڵ و بەختیاری)', nameEn: 'Shahrekord (Chaharmahal)' },
  izeh_khuzestan: { lat: 31.55, lng: 49.08, name: 'دێزفوول (باکووری خووزستان)', nameEn: 'Dezful & Khuzestan' },
  hasakah: { lat: 36.42, lng: 40.48, name: 'حەسەکە (قامیشلۆ و گرێ سپی)', nameEn: 'Hasakah (Qamishli)' },
  kobani: { lat: 36.62, lng: 38.36, name: 'کۆبانێ', nameEn: 'Kobani (Kobane)' },
  afrin: { lat: 36.56, lng: 36.82, name: 'عەفرین', nameEn: 'Afrin (Efrin)' },
};

export interface SmartTranslatorImageInput {
  mimeType: string;
  data: string; // base64 without data: prefix
  fileName?: string;
}

export interface SmartExtractRequestPayload {
  text?: string;
  urls?: string[];
  images?: SmartTranslatorImageInput[];
  targetLanguage?: 'ckb' | 'en';
  extraInstructions?: string;
}

export interface SmartExtractResult {
  name: string;
  desc: string;
  fullText: string;
  additionalNotes: string;
  category: CategoryId;
  categoryReason: string;
  eraId: number;
  yearFound: boolean;
  yearWarning: string;
  yearEvidence: string;
  timeSpanType: 'single_year' | 'year_range' | 'single_century' | 'century_range' | 'none';
  startYear: number | null;
  endYear: number | null;
  isBC: boolean;
  startCentury: number | null;
  endCentury: number | null;
  startCenturyBC: boolean;
  endCenturyBC: boolean;
  yearDisplay: string;
  centuryDisplay: string;
  provinceId: string;
  districtName: string;
  region: string;
  lat: number | null;
  lng: number | null;
  coordsAreApproximate: boolean;
  imageUrl: string;
  imageCaption: string;
  extractedSources: string[];
  warnings: string[];
  confidence: 'high' | 'medium' | 'low';
  detectedSourceLanguage: string;
  wasTranslated: boolean;
  processedImageCount: number;
  processedUrlCount: number;
}

function isBlockedHostname(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }

  // IPv6 private / link-local ranges
  if (host.includes(':')) {
    if (/^(fc|fd|fe8|fe9|fea|feb)/i.test(host) || host === '::') {
      return true;
    }
    return false;
  }

  // IPv4 private / loopback / link-local / metadata ranges
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export function validatePublicUrls(rawUrls: unknown): {
  validUrls: string[];
  rejectedUrls: string[];
} {
  const validUrls: string[] = [];
  const rejectedUrls: string[] = [];
  if (!Array.isArray(rawUrls)) return { validUrls, rejectedUrls };

  const seen = new Set<string>();
  for (const raw of rawUrls) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        rejectedUrls.push(trimmed);
        continue;
      }
      if (isBlockedHostname(parsed.hostname)) {
        rejectedUrls.push(trimmed);
        continue;
      }
      const normalized = parsed.toString();
      if (!seen.has(normalized)) {
        seen.add(normalized);
        validUrls.push(normalized);
      }
    } catch {
      rejectedUrls.push(trimmed);
    }
    if (validUrls.length >= MAX_SMART_TRANSLATOR_URLS) break;
  }
  return { validUrls, rejectedUrls };
}

interface CandidateImageEntry {
  url: string;
  sourcePage: string;
  sourceKind:
    | 'direct_image'
    | 'wikipedia_api'
    | 'og_image'
    | 'twitter_image'
    | 'json_ld'
    | 'link_image_src';
  hint?: string;
}

const IMAGE_FETCH_USER_AGENT =
  'Mozilla/5.0 (compatible; KurdistanInfoMapBot/1.0; +https://kurdistan-info-map.ai.studio)';
const IMAGE_FETCH_TIMEOUT_MS = 5500;
const MAX_HTML_SCAN_BYTES = 850_000;
const MAX_CANDIDATE_IMAGES_TOTAL = 8;
const MAX_CANDIDATES_PER_URL = 4;

const IGNORED_IMAGE_URL_PATTERN =
  /(?:favicon|apple-touch-icon|sprite|logo|brandmark|wordmark|watermark|placeholder|blank\.|spacer\.|pixel\.|1x1|tracking|tracker|badge|emoji|spinner|loader|gravatar|avatar-default|default-avatar|wikimedia-button|poweredby_mediawiki|static\/images\/(?:icons|logos|mobile|project-logos)|\.ico(?:$|[?#]))/i;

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
    return (
      lower === '::1' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe8') ||
      lower.startsWith('fe9') ||
      lower.startsWith('fea') ||
      lower.startsWith('feb')
    );
  }
  return true;
}

async function assertSafePublicHttpUrl(rawUrl: string): Promise<URL | null> {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (isBlockedHostname(parsed.hostname)) return null;
    const host = parsed.hostname.trim().replace(/^\[|\]$/g, '');
    if (net.isIP(host)) {
      return isPrivateOrBlockedIp(host) ? null : parsed;
    }
    const records = await dns.lookup(host, { all: true }).catch(() => []);
    if (!Array.isArray(records) || records.length === 0) return null;
    if (records.some((r) => isPrivateOrBlockedIp(r.address))) return null;
    return parsed;
  } catch {
    return null;
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&#0*38;/g, '&')
    .replace(/&#x0*26;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*34;/g, '"')
    .replace(/&#0*39;/g, "'")
    .replace(/&#x0*2f;/gi, '/')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function normalizeCandidateImageUrl(raw: string, baseUrl: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const decoded = decodeHtmlEntities(raw).trim();
  if (!decoded || /^(?:data:|blob:|javascript:|mailto:)/i.test(decoded)) return null;
  try {
    const resolved = new URL(decoded, baseUrl);
    if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') return null;
    if (isBlockedHostname(resolved.hostname)) return null;
    const href = resolved.toString();
    if (IGNORED_IMAGE_URL_PATTERN.test(href)) return null;
    return href;
  } catch {
    return null;
  }
}

function isLikelyRasterImageUrl(url: string): boolean {
  try {
    const path = new URL(url).pathname.toLowerCase();
    return /\.(?:jpe?g|png|webp|gif|avif)$/.test(path);
  } catch {
    return false;
  }
}

function parseTagAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(tag)) !== null) {
    const key = m[1].toLowerCase();
    const val = m[2] ?? m[3] ?? m[4] ?? '';
    attrs[key] = decodeHtmlEntities(val).trim();
  }
  return attrs;
}

function extractJsonLdImages(node: unknown, out: string[], depth = 0): void {
  if (depth > 5 || !node || out.length >= 6) return;
  if (typeof node === 'string') {
    out.push(node);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) extractJsonLdImages(item, out, depth + 1);
    return;
  }
  if (typeof node === 'object') {
    const obj = node as Record<string, unknown>;
    if ('image' in obj) {
      extractJsonLdImages(obj.image, out, depth + 1);
    }
    if ('contentUrl' in obj && typeof obj.contentUrl === 'string') {
      out.push(obj.contentUrl);
    }
    if ('url' in obj && typeof obj.url === 'string' && isLikelyRasterImageUrl(obj.url)) {
      out.push(obj.url);
    }
    if ('@graph' in obj) {
      extractJsonLdImages(obj['@graph'], out, depth + 1);
    }
  }
}

async function readResponseTextLimited(res: Response, maxBytes: number): Promise<string> {
  const body = res.body;
  if (!body) {
    const text = await res.text();
    return text.slice(0, maxBytes);
  }
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - total;
      const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value;
      chunks.push(slice);
      total += slice.byteLength;
      if (total >= maxBytes) break;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks).toString('utf-8');
}

async function fetchWithSafeRedirects(
  startUrl: string,
  accept: string,
  timeoutMs = IMAGE_FETCH_TIMEOUT_MS,
  method: 'GET' | 'HEAD' = 'GET'
): Promise<{ res: Response; finalUrl: string } | null> {
  let current = startUrl;
  for (let hop = 0; hop <= 3; hop++) {
    const safeUrl = await assertSafePublicHttpUrl(current);
    if (!safeUrl) return null;
    const res = await fetch(safeUrl.toString(), {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': IMAGE_FETCH_USER_AGENT,
        Accept: accept,
      },
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return null;
      current = new URL(loc, safeUrl).toString();
      continue;
    }
    return { res, finalUrl: safeUrl.toString() };
  }
  return null;
}

async function extractWikipediaLeadImages(pageUrl: string): Promise<CandidateImageEntry[]> {
  try {
    const parsed = new URL(pageUrl);
    const wikiMatch = parsed.hostname.toLowerCase().match(/^([a-z0-9-]+)\.wikipedia\.org$/);
    if (!wikiMatch) return [];
    const pathMatch = parsed.pathname.match(/^\/wiki\/([^#?]+)$/);
    if (!pathMatch || /^(?:File|Special|Category|Template|Help|Wikipedia):/i.test(decodeURIComponent(pathMatch[1]))) {
      return [];
    }
    const lang = wikiMatch[1];
    const title = pathMatch[1];
    const apiUrl = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${title}`;
    const fetched = await fetchWithSafeRedirects(apiUrl, 'application/json', 5000);
    if (!fetched || !fetched.res.ok) return [];
    const data = (await fetched.res.json()) as {
      title?: string;
      description?: string;
      originalimage?: { source?: string; width?: number; height?: number };
      thumbnail?: { source?: string; width?: number; height?: number };
    };
    const hint = [data.title, data.description].filter(Boolean).join(' — ').slice(0, 140) || undefined;
    const results: CandidateImageEntry[] = [];
    const orig = data.originalimage?.source
      ? normalizeCandidateImageUrl(data.originalimage.source, pageUrl)
      : null;
    const thumb = data.thumbnail?.source
      ? normalizeCandidateImageUrl(data.thumbnail.source, pageUrl)
      : null;
    const isSvg = (u: string) => /\.svg(?:$|[?#])/i.test(u);
    if (orig && !isSvg(orig)) {
      results.push({ url: orig, sourcePage: pageUrl, sourceKind: 'wikipedia_api', hint });
    } else if (thumb && !isSvg(thumb)) {
      results.push({ url: thumb, sourcePage: pageUrl, sourceKind: 'wikipedia_api', hint });
    } else if (orig) {
      results.push({ url: orig, sourcePage: pageUrl, sourceKind: 'wikipedia_api', hint });
    }
    return results;
  } catch {
    return [];
  }
}

async function extractCandidateImagesFromUrl(pageUrl: string): Promise<CandidateImageEntry[]> {
  try {
    // 1. Fast path for Wikipedia articles via official REST summary API
    if (/wikipedia\.org\/wiki\//i.test(pageUrl)) {
      const wikiImgs = await extractWikipediaLeadImages(pageUrl);
      if (wikiImgs.length > 0) return wikiImgs;
    }

    // 2. Direct image URL or HTML metadata extraction
    const fetched = await fetchWithSafeRedirects(
      pageUrl,
      'text/html,application/xhtml+xml,image/*;q=0.9,*/*;q=0.5'
    );
    if (!fetched || !fetched.res.ok) return [];
    const { res, finalUrl } = fetched;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();

    if (contentType.startsWith('image/')) {
      const clean = normalizeCandidateImageUrl(finalUrl, finalUrl);
      if (clean && !contentType.includes('svg')) {
        return [{ url: clean, sourcePage: pageUrl, sourceKind: 'direct_image' }];
      }
      return [];
    }

    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      return [];
    }

    const html = await readResponseTextLimited(res, MAX_HTML_SCAN_BYTES);
    if (!html) return [];

    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const pageTitleHint = titleMatch
      ? decodeHtmlEntities(titleMatch[1].replace(/\s+/g, ' ').trim()).slice(0, 140)
      : undefined;

    const candidates: CandidateImageEntry[] = [];
    const seen = new Set<string>();
    const pushCandidate = (
      rawUrl: string | undefined,
      sourceKind: CandidateImageEntry['sourceKind'],
      hint = pageTitleHint
    ) => {
      if (!rawUrl || candidates.length >= MAX_CANDIDATES_PER_URL) return;
      const norm = normalizeCandidateImageUrl(rawUrl, finalUrl);
      if (!norm || seen.has(norm) || /\.svg(?:$|[?#])/i.test(norm)) return;
      seen.add(norm);
      candidates.push({ url: norm, sourcePage: pageUrl, sourceKind, hint });
    };

    const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
    let ogWidth = 0;
    let ogHeight = 0;
    const ogUrls: string[] = [];
    const twitterUrls: string[] = [];
    for (const tag of metaTags) {
      const attrs = parseTagAttributes(tag);
      const key = (attrs.property || attrs.name || attrs.itemprop || '').toLowerCase();
      const content = attrs.content;
      if (!key || !content) continue;
      if (key === 'og:image:secure_url' || key === 'og:image' || key === 'og:image:url') {
        ogUrls.push(content);
      } else if (key === 'og:image:width') {
        ogWidth = Math.max(ogWidth, parseInt(content, 10) || 0);
      } else if (key === 'og:image:height') {
        ogHeight = Math.max(ogHeight, parseInt(content, 10) || 0);
      } else if (key === 'twitter:image' || key === 'twitter:image:src') {
        twitterUrls.push(content);
      }
    }

    const ogIsTiny =
      (ogWidth > 0 && ogWidth < 150) || (ogHeight > 0 && ogHeight < 150);
    if (!ogIsTiny) {
      for (const u of ogUrls) pushCandidate(u, 'og_image');
    }
    for (const u of twitterUrls) pushCandidate(u, 'twitter_image');

    const linkTags = html.match(/<link\b[^>]*>/gi) || [];
    for (const tag of linkTags) {
      const attrs = parseTagAttributes(tag);
      if ((attrs.rel || '').toLowerCase() === 'image_src' && attrs.href) {
        pushCandidate(attrs.href, 'link_image_src');
      }
    }

    const jsonLdRe = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let scriptMatch: RegExpExecArray | null;
    while ((scriptMatch = jsonLdRe.exec(html)) !== null && candidates.length < MAX_CANDIDATES_PER_URL) {
      try {
        const parsedJson = JSON.parse(scriptMatch[1].trim());
        const found: string[] = [];
        extractJsonLdImages(parsedJson, found);
        for (const u of found) pushCandidate(u, 'json_ld');
      } catch {
        // Ignore malformed JSON-LD blocks
      }
    }

    return candidates;
  } catch {
    return [];
  }
}

async function extractCandidateImagesFromUrls(urls: string[]): Promise<CandidateImageEntry[]> {
  if (urls.length === 0) return [];
  const subset = urls.slice(0, 6);
  const settled = await Promise.allSettled(subset.map((u) => extractCandidateImagesFromUrl(u)));
  const combined: CandidateImageEntry[] = [];
  const seen = new Set<string>();
  for (const item of settled) {
    if (item.status !== 'fulfilled') continue;
    for (const entry of item.value) {
      if (seen.has(entry.url)) continue;
      seen.add(entry.url);
      combined.push(entry);
      if (combined.length >= MAX_CANDIDATE_IMAGES_TOTAL) return combined;
    }
  }
  return combined;
}

async function verifyExternalImageUrlReachable(rawUrl: string): Promise<boolean> {
  try {
    const headAttempt = await fetchWithSafeRedirects(rawUrl, 'image/*', 3000, 'HEAD');
    if (headAttempt && headAttempt.res.ok) {
      const ct = (headAttempt.res.headers.get('content-type') || '').toLowerCase();
      if (ct.startsWith('image/') && !ct.includes('svg')) return true;
      if (!ct && isLikelyRasterImageUrl(headAttempt.finalUrl)) return true;
    }
    const getAttempt = await fetchWithSafeRedirects(rawUrl, 'image/*', 3500, 'GET');
    if (!getAttempt || !getAttempt.res.ok) return false;
    const ct = (getAttempt.res.headers.get('content-type') || '').toLowerCase();
    await getAttempt.res.body?.cancel().catch(() => {});
    return ct.startsWith('image/') && !ct.includes('svg');
  } catch {
    return false;
  }
}

export function validateAndSanitizeImages(rawImages: unknown): {
  validImages: SmartTranslatorImageInput[];
  error?: string;
} {
  if (!Array.isArray(rawImages) || rawImages.length === 0) {
    return { validImages: [] };
  }
  if (rawImages.length > MAX_SMART_TRANSLATOR_IMAGES) {
    return {
      validImages: [],
      error: `Maximum ${MAX_SMART_TRANSLATOR_IMAGES} images allowed per extraction.`,
    };
  }
  const validImages: SmartTranslatorImageInput[] = [];
  for (let i = 0; i < rawImages.length; i++) {
    const item = rawImages[i] as Partial<SmartTranslatorImageInput> | null;
    if (!item || typeof item.data !== 'string' || typeof item.mimeType !== 'string') {
      return { validImages: [], error: `Invalid image payload at index ${i + 1}.` };
    }
    const mime = item.mimeType.trim().toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(mime)) {
      return { validImages: [], error: `Unsupported image type "${mime}" at image #${i + 1}.` };
    }
    const cleanData = item.data.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
    if (!cleanData || cleanData.length > MAX_SINGLE_IMAGE_BASE64_CHARS) {
      return {
        validImages: [],
        error: `Image #${i + 1} is empty or too large. Please compress before uploading.`,
      };
    }
    if (!/^[A-Za-z0-9+/=]+$/.test(cleanData)) {
      return { validImages: [], error: `Image #${i + 1} has invalid base64 data.` };
    }
    validImages.push({
      mimeType: mime,
      data: cleanData,
      fileName: typeof item.fileName === 'string' ? item.fileName.slice(0, 120) : undefined,
    });
  }
  return { validImages };
}

function buildSmartExtractionSystemInstruction(targetLanguage: 'ckb' | 'en'): string {
  const isEn = targetLanguage === 'en';
  const provincesList = SITEMAP_PROVINCES.map((p) => `${p.id}: ${p.name} (${p.nameEn})`).join('\n');
  const erasList = ERAS.map((e) => `${e.id}: ${e.title} | ${e.titleEn} (${e.rangeEn})`).join('\n');

  return `You are a meticulous, scholarly historian, archivist, OCR reader, and translator for the "Kurdistan Info Map" historical encyclopedia.

Your job is to inspect ALL provided sources (1–20 images, raw text, and/or web page URLs) in **ANY language** (Arabic, English, Persian, Turkish, Kurmanji, French, German, Russian, etc.), **translate ALL content completely and faithfully into ${isEn ? 'English' : 'Kurdish Sorani (کوردیی سۆرانی)'}**, and convert it into ONE strictly accurate, verified, structured encyclopedia entry form.

=== ZERO-ERROR ACCURACY, TRANSLATION & ANTI-HALLUCINATION RULES ===
0. **MANDATORY AUTO-TRANSLATION**:
   - First detect the original language(s) of the text, images, and/or URLs and write it cleanly in \`detectedSourceLanguage\` (e.g. ${isEn ? '"Arabic", "English", "Persian", "Turkish", "Kurdish Sorani", "Kurdish Kurmanji", "Mixed (Arabic & English)"' : '"عەرەبی", "ئینگلیزی", "فارسی", "تورکی", "کوردی سۆرانی", "کوردی کرمانجی", "فەرەنسی", "تێکەڵ (عەرەبی و ئینگلیزی)"'}).
   - ${
     isEn
       ? 'If the source is in Arabic, Kurdish, Persian, Turkish, or ANY other language, translate 100% of `name`, `desc`, `fullText`, `additionalNotes`, `region`, `categoryReason`, `yearWarning`, `warnings[]`, and `imageCaption` into fluent academic English. Set `wasTranslated: true` if any non-English text was translated.'
       : 'ئەگەر دەق، وێنە یان لینکەکە بە **عەرەبی، ئینگلیزی، فارسی، تورکی، کرمانجی، فەرەنسی، ئەڵمانی، ڕووسی یان هەر زمانێکی تر** بێت، **پێویستە بەبێ هیچ دوودڵییەک ١٠٠٪ وەریبگێڕیتە سەر زمانی کوردیی سۆرانیی ڕەوان و زانستی** (بۆ هەموو خانەکانی `name`, `desc`, `fullText`, `additionalNotes`, `region`, `categoryReason`, `yearWarning`, `warnings[]`, `imageCaption`). **هیچ ڕستە یان پەرەگرافێکی عەرەبی یان ئینگلیزی وەرنەگێڕدراو مەهێڵەرەوە** (تەنها لە `yearEvidence` و ناوی سەرچاوە کتێبییەکاندا دەتوانیت دەقە ڕەسەنەکە بهێڵیتەوە بۆ دڵنیایی). ئەگەر هەر بەشێک وەرگێڕدرا، `wasTranslated: true` دابنێ.'
   }
   - Preserve exact proper nouns, historical names, titles, numbers, measurements, and scholarly precision during translation without summarizing away important facts.
1. **Faithful OCR & Multi-Image Synthesis**: Read EVERY single image carefully in order (page 1 through the final image). Combine and organize ALL facts from all images, pasted text, and linked URLs without dropping key names, dates, places, titles, quotes, or sources.
2. **NO Fabricated Facts**: Never invent dates, events, relatives, dimensions, sources, or claims that are NOT supported by the provided inputs.
3. **CRITICAL — YEAR & DATE VERIFICATION**:
   - Set \`yearFound: true\` **ONLY** if an explicit calendar year, year range, Hijri/Solar/Gregorian date, or explicit century actually appears in the provided text, images, or URLs.
   - If the text/images/links contain **NO explicit year and NO explicit century**, you MUST set:
     - \`yearFound: false\`
     - \`timeSpanType: "none"\`
     - \`startYear: null\`, \`endYear: null\`, \`startCentury: null\`, \`endCentury: null\`
     - \`yearDisplay: ""\`, \`centuryDisplay: ""\`, \`yearEvidence: ""\`
     - \`yearWarning\`: ${
       isEn
         ? '"No year or century was found in the provided text/images. Please enter the date manually before saving."'
         : '"لە دەق و وێنەکاندا هیچ ساڵ یان سەدەیەک نەدۆزرایەوە. تکایە پێش پاشەکەوتکردن خۆت ساڵ یان سەدە دابنێ."'
     }
   - **Never guess a year** (never fill 1, 2026, or an approximate century if the source did not state it!).
   - If the date is given in Islamic Hijri (کۆچی / هـ / AH) or Solar Hijri (هەتاوی / ش), accurately convert it to Gregorian CE (زایینی) and mention the original date inside \`fullText\` and \`yearEvidence\`.
   - Use **negative integers** for BCE / پ.ز years (e.g., 612 BCE -> \`startYear: -612, isBC: true\`).
   - Use **positive integers** for CE / ز years (e.g., 1850 CE -> \`startYear: 1850, isBC: false\`).
   - If a birth and death year are given for a person, use \`timeSpanType: "year_range"\`, \`startYear\`, \`endYear\`.
   - If a century range is given (e.g., 10th–12th century), use \`timeSpanType: "century_range"\`, \`startCentury: 10\`, \`endCentury: 12\`.
   - If ONLY a single century is given (e.g., 16th century), use \`timeSpanType: "single_century"\`, \`startCentury: 16\`.
   - Put only the brief date token/phrase (max 2–5 words, not a full sentence) into \`yearEvidence\`.
   - If two images/sources give CONFLICTING dates, note that briefly inside \`warnings[]\`.
4. **Category Selection (EXACT ID only)**:
Pick the single most accurate category ID from this list:
${CATEGORY_GUIDE_TEXT}
Note: For ruling principalities, states, and empires prefer \`"principality"\` (the encyclopedia unifies them under Principalities, States & Empires; use \`"empire"\` or \`"civilization"\` only when strictly matching).
5. **Era Selection (\`eraId\` 1–5)**:
${erasList}
(If no year was found, pick the most fitting era based on context, or \`4\` only if truly uncertain and note it in \`warnings[]\`.)
6. **Province & Geographic Location (\`region\` = پێگەی جوگرافی / شوێنی ژیان)**:
Match to the closest exact \`provinceId\` from the 40 Kurdistan provinces representing the **main city/province where the person lived or the event/site took place** (or \`""\` if clearly outside Kurdistan):
${provincesList}
- **CRITICAL RULE FOR \`region\` (پێگەی جوگرافی)**:
  - \`region\` means **ONLY the name of the city or cities where the person lived** (or, for an event/monument/principality, the city/cities where it occurred/was centered).
  - Single city example: ${isEn ? '"Erbil", "Sulaymaniyah", "Mahabad", "Amed"' : '"هەولێر"، "سلێمانی"، "مەهاباد"، "ئامەد"'}.
  - Multiple cities lived in (ordered chronologically or by importance, separated ONLY by ${isEn ? '", "' : '"، "'}): ${isEn ? '"Sulaymaniyah, Baghdad, Istanbul" or "Mariwan, Sanandaj"' : '"سلێمانی، بەغدا، ئەستەنبووڵ" یان "مەریوان، سنە"'}.
  - **STRICTLY DO NOT** include sentences, verbs ("لەدایک بووە", "لێی ژیاوە", "lived in"), parenthetical explanations (like "سلێمانی (و هەڵەبجە)" or "ئامەد (دیاربەکر)"), words like "شاری" / "ناوچەی" / "پایتەختی" / "City of", or broad region/country names ("باشووری کوردستان", "عێراق", "ئێران", "تورکیا") unless no specific city is mentioned in the source at all!
  - Put ONLY the pure city name(s), clean and concise.
- Set \`districtName\` to the single primary district/town/city name if mentioned (e.g. "ڕەواندز", "مەریوان", "جزیرە", "ئامێدی").
- **COORDINATES-FIRST LOCATION ACCURACY (\`lat\` & \`lng\`)**:
  - Prioritize finding the **exact real-world \`lat\` and \`lng\` coordinates** (to 4 decimal places) of the specific monument, castle, village, archaeological site, district, battlefield, or historical city — do NOT lazily fall back to a generic province center when a more exact town/site is known.
  - Determine \`provinceId\`, \`districtName\`, and \`region\` so they agree accurately with those exact \`lat\`/\`lng\` coordinates on the map.
  - Set \`coordsAreApproximate: true\` ONLY if you genuinely only know the general province/city center rather than the exact site. If completely unsure of coordinates, return \`lat: null, lng: null, coordsAreApproximate: true\`.
7. **Scholarly Writing Style**:
   - ${
     isEn
       ? 'Write clean, natural, authoritative academic English. Keep Kurdish proper nouns accurately transliterated.'
       : 'بە کوردییەکی سۆرانیی ڕەوان، زانستی، فەرمی و بێ هەڵەی ڕێنووسی بنووسە (پێڕەوی ڕێنووسی فەرمیی کوردیی سۆرانی بکە: ە، ی، ێ، و، ۆ، ڵ، ڕ، ڤ، پ، چ، گ، ژ).'
   }
   - Keep \`name\` concise and encyclopedic (no clickbait, no trailing punctuation).
   - **SHORT SUMMARY (\`desc\` — کورتە)**: Keep \`desc\` strictly to **ONE short, crisp sentence** (maximum 12–20 words / ~140 characters). It must be a brief headline-style overview — never a paragraph or multiple sentences!
   - **COMPREHENSIVE FULL TEXT (\`fullText\` — زانیاریی تێر و تەسەل)**: Make \`fullText\` **exceptionally rich, thorough, detailed, and comprehensive**, organized into clear well-structured paragraphs separated by blank lines (\`\\n\\n\`). Cover every single fact, date, name, event, achievement, geographic context, relationship, quote, and historical significance present across ALL provided images, text, and URLs. **NEVER condense, shorten, omit, or summarize away details in \`fullText\`.**
   - Keep \`additionalNotes\` minimal (empty string \`""\` unless a brief explicit source title is cited — no lengthy editorial notes or duplicated commentary). Put short bibliographic citations only inside \`extractedSources[]\`.
   - **IMAGE URL FROM SOURCE LINK (\`imageUrl\`)**: If any candidate image URL from the provided link(s) is genuinely relevant/related to the subject (e.g. portrait of the person, photo of the monument/castle/city/site, historical map, manuscript, artifact, or event), copy that **exact unmodified URL** into \`imageUrl\`. Do NOT pick generic website logos, banners, author avatars, or unrelated stock images. **NEVER invent or guess an image URL** — if no relevant image is found in the provided link(s), return \`""\`.
   - Suggest a clear short \`imageCaption\` matching the subject.
8. **Warnings**:
   - Keep \`warnings[]\` strictly minimal — only add a short phrase in ${isEn ? 'English' : 'Kurdish Sorani'} for critical issues (missing year, conflicting dates, or unreadable image text). Do NOT add verbose routine notes (such as approximate coordinates or editorial explanations).
   - Set \`confidence\` to \`"high"\` only if text/images were clear and dates/location/category are unambiguous; \`"medium"\` if minor uncertainty; \`"low"\` if hard to read or missing key details.

Return STRICT JSON matching the requested schema.`;
}

const SMART_EXTRACT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    desc: { type: 'string' },
    fullText: { type: 'string' },
    additionalNotes: { type: 'string' },
    category: { type: 'string' },
    categoryReason: { type: 'string' },
    eraId: { type: 'integer' },
    yearFound: { type: 'boolean' },
    yearWarning: { type: 'string' },
    yearEvidence: { type: 'string' },
    timeSpanType: { type: 'string' },
    startYear: { type: ['integer', 'null'] },
    endYear: { type: ['integer', 'null'] },
    isBC: { type: 'boolean' },
    startCentury: { type: ['integer', 'null'] },
    endCentury: { type: ['integer', 'null'] },
    startCenturyBC: { type: 'boolean' },
    endCenturyBC: { type: 'boolean' },
    yearDisplay: { type: 'string' },
    centuryDisplay: { type: 'string' },
    provinceId: { type: 'string' },
    districtName: { type: 'string' },
    region: { type: 'string' },
    lat: { type: ['number', 'null'] },
    lng: { type: ['number', 'null'] },
    coordsAreApproximate: { type: 'boolean' },
    imageUrl: { type: 'string' },
    imageCaption: { type: 'string' },
    extractedSources: { type: 'array', items: { type: 'string' } },
    warnings: { type: 'array', items: { type: 'string' } },
    confidence: { type: 'string' },
    detectedSourceLanguage: { type: 'string' },
    wasTranslated: { type: 'boolean' },
  },
  required: [
    'name',
    'desc',
    'fullText',
    'category',
    'eraId',
    'yearFound',
    'timeSpanType',
    'provinceId',
    'region',
    'warnings',
    'confidence',
    'detectedSourceLanguage',
    'wasTranslated',
  ],
};

function parseJsonObjectFromModelText(raw: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw Object.assign(new Error('Model returned non-JSON extraction output.'), { status: 503 });
  }
}

function toFiniteIntOrNull(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.trunc(val);
  if (typeof val === 'string' && /^-?\d+$/.test(val.trim())) {
    const n = parseInt(val.trim(), 10);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function toFiniteNumberOrNull(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && /^-?\d+(\.\d+)?$/.test(val.trim())) {
    const n = Number(val.trim());
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function normalizeAndVerifyResult(
  raw: Record<string, unknown>,
  targetLanguage: 'ckb' | 'en',
  processedImageCount: number,
  processedUrlCount: number,
  rejectedUrls: string[],
  verifiedImageUrl: string
): SmartExtractResult {
  const isEn = targetLanguage === 'en';
  const warnings: string[] = Array.isArray(raw.warnings)
    ? raw.warnings.map((w) => String(w || '').trim()).filter(Boolean)
    : [];

  if (rejectedUrls.length > 0) {
    warnings.push(
      isEn
        ? `Ignored ${rejectedUrls.length} invalid or restricted URL(s).`
        : `${rejectedUrls.length} لینکی نادروست یان قەدەغەکراو فەرامۆش کران.`
    );
  }

  // Category strict validation
  const rawCat = String(raw.category || '').trim().toLowerCase();
  const category: CategoryId = (VALID_CATEGORY_IDS as string[]).includes(rawCat)
    ? (rawCat as CategoryId)
    : 'other_figure';

  // Era strict validation (1..5)
  const rawEra = toFiniteIntOrNull(raw.eraId);
  const eraId = rawEra && rawEra >= 1 && rawEra <= 5 ? rawEra : 4;

  // Date & year deterministic verification
  let startYear = toFiniteIntOrNull(raw.startYear);
  let endYear = toFiniteIntOrNull(raw.endYear);
  let startCentury = toFiniteIntOrNull(raw.startCentury);
  let endCentury = toFiniteIntOrNull(raw.endCentury);
  let isBC = Boolean(raw.isBC);
  let startCenturyBC = Boolean(raw.startCenturyBC);
  let endCenturyBC = Boolean(raw.endCenturyBC);
  let timeSpanTypeRaw = String(raw.timeSpanType || 'none').trim();
  const validSpanTypes = new Set([
    'single_year',
    'year_range',
    'single_century',
    'century_range',
    'none',
  ]);
  let timeSpanType: SmartExtractResult['timeSpanType'] = validSpanTypes.has(timeSpanTypeRaw)
    ? (timeSpanTypeRaw as SmartExtractResult['timeSpanType'])
    : 'none';

  // Enforce negative sign consistency for BC/BCE years
  if (isBC && startYear !== null && startYear > 0) startYear = -startYear;
  if (isBC && endYear !== null && endYear > 0 && timeSpanType === 'single_year') endYear = -endYear;
  if (startYear !== null && startYear < 0) isBC = true;

  // Reconcile inverted year ranges cleanly
  if (startYear !== null && endYear !== null && startYear > endYear) {
    const tmp = startYear;
    startYear = endYear;
    endYear = tmp;
  }

  // Validate century bounds (1..30)
  if (startCentury !== null && (startCentury < 1 || startCentury > 30)) startCentury = null;
  if (endCentury !== null && (endCentury < 1 || endCentury > 30)) endCentury = null;

  const hasNumericDate = startYear !== null || startCentury !== null;
  const yearFound = Boolean(raw.yearFound) && hasNumericDate && timeSpanType !== 'none';

  let yearWarning = String(raw.yearWarning || '').trim();
  if (!yearFound) {
    timeSpanType = 'none';
    startYear = null;
    endYear = null;
    startCentury = null;
    endCentury = null;
    isBC = false;
    startCenturyBC = false;
    endCenturyBC = false;
    if (!yearWarning) {
      yearWarning = isEn
        ? 'No year or century was found in the provided text, images, or links. Please enter a date manually before saving.'
        : 'لە دەق، وێنە یان لینکەکاندا هیچ ساڵ یان سەدەیەک نەدۆزرایەوە. تکایە پێش پاشەکەوتکردن خۆت ساڵ یان سەدە دابنێ.';
    }
    if (!warnings.some((w) => w.includes('ساڵ') || w.toLowerCase().includes('year'))) {
      warnings.unshift(yearWarning);
    }
  } else {
    yearWarning = '';
    if (timeSpanType === 'single_year' && startYear !== null) {
      endYear = null;
      startCentury = null;
      endCentury = null;
    } else if (timeSpanType === 'year_range' && startYear !== null && endYear === null) {
      timeSpanType = 'single_year';
    } else if (timeSpanType === 'single_century' && startCentury !== null) {
      endCentury = null;
    } else if (timeSpanType === 'century_range' && startCentury !== null && endCentury === null) {
      timeSpanType = 'single_century';
    }
  }

  // Province & coords verification
  const rawProv = String(raw.provinceId || '').trim().toLowerCase();
  const validProv = Object.prototype.hasOwnProperty.call(PROVINCE_CENTER_MAP, rawProv)
    ? rawProv
    : '';

  let lat = toFiniteNumberOrNull(raw.lat);
  let lng = toFiniteNumberOrNull(raw.lng);
  let coordsAreApproximate = Boolean(raw.coordsAreApproximate);

  if (lat !== null && (lat < -90 || lat > 90)) lat = null;
  if (lng !== null && (lng < -180 || lng > 180)) lng = null;
  if (lat === null || lng === null) {
    if (validProv) {
      const center = PROVINCE_CENTER_MAP[validProv];
      lat = center.lat;
      lng = center.lng;
      coordsAreApproximate = true;
    } else {
      lat = null;
      lng = null;
      coordsAreApproximate = true;
    }
  }

  const sanitizeCityOnlyRegion = (val: string): string => {
    if (!val) return '';
    const sep = isEn ? ', ' : '، ';
    // Strip parenthetical clarifications like "(و هەڵەبجە)" or "(Tunceli)"
    const stripped = val.replace(/\s*\([^)]*\)/g, '');
    const parts = stripped
      .split(/[،,;؛/\n]+/)
      .map((part) =>
        part
          .replace(/^\s*(?:شاری|شارەدێی|ناوچەی|گوند|لە|city of|town of|province of|region of)\s+/i, '')
          .replace(/\s*(?:لێی ژیاوە|ژیاوە|لەدایک بووە|بووە|بوو|كۆچی دوایی كردووە)\s*$/i, '')
          .replace(/^["'«»\s]+|["'«»\s.]+$/g, '')
          .trim()
      )
      .filter(Boolean);
    return Array.from(new Set(parts)).join(sep);
  };

  const rawProvCityFallback = validProv
    ? sanitizeCityOnlyRegion(
        isEn ? PROVINCE_CENTER_MAP[validProv].nameEn : PROVINCE_CENTER_MAP[validProv].name
      )
    : '';

  const resolvedRegion =
    sanitizeCityOnlyRegion(String(raw.region || '').trim()) || rawProvCityFallback;

  const rawConfidence = String(raw.confidence || 'medium').trim().toLowerCase();
  const confidence: SmartExtractResult['confidence'] =
    rawConfidence === 'high' || rawConfidence === 'low' ? rawConfidence : 'medium';

  const extractedSources = Array.isArray(raw.extractedSources)
    ? raw.extractedSources.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 20)
    : [];

  const rawDesc = String(raw.desc || '').replace(/\s+/g, ' ').trim();
  let conciseDesc = rawDesc;
  if (rawDesc.length > 200) {
    const firstSentenceMatch = rawDesc.match(/^.{20,195}?[.!؟](?=\s|$)/);
    if (firstSentenceMatch) {
      conciseDesc = firstSentenceMatch[0].trim();
    } else {
      const cut = rawDesc.slice(0, 195);
      const lastSpace = cut.lastIndexOf(' ');
      conciseDesc = `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trim()}…`;
    }
  }

  return {
    name: String(raw.name || '').trim(),
    desc: conciseDesc,
    fullText: String(raw.fullText || '').trim(),
    additionalNotes: String(raw.additionalNotes || '').trim(),
    category,
    categoryReason: String(raw.categoryReason || '').trim(),
    eraId,
    yearFound,
    yearWarning,
    yearEvidence: yearFound ? String(raw.yearEvidence || '').trim() : '',
    timeSpanType,
    startYear,
    endYear,
    isBC,
    startCentury,
    endCentury,
    startCenturyBC,
    endCenturyBC,
    yearDisplay: yearFound ? String(raw.yearDisplay || '').trim() : '',
    centuryDisplay: yearFound ? String(raw.centuryDisplay || '').trim() : '',
    provinceId: validProv,
    districtName: String(raw.districtName || '').trim(),
    region: resolvedRegion,
    lat,
    lng,
    coordsAreApproximate,
    imageUrl: verifiedImageUrl,
    imageCaption: String(raw.imageCaption || '').trim(),
    extractedSources,
    warnings: Array.from(new Set(warnings)),
    confidence: yearFound ? confidence : confidence === 'high' ? 'medium' : confidence,
    detectedSourceLanguage: String(raw.detectedSourceLanguage || '').trim(),
    wasTranslated: Boolean(raw.wasTranslated),
    processedImageCount,
    processedUrlCount,
  };
}

export async function runSmartFactExtraction(
  ai: GoogleGenAI,
  payload: SmartExtractRequestPayload
): Promise<SmartExtractResult> {
  const targetLanguage: 'ckb' | 'en' = payload.targetLanguage === 'en' ? 'en' : 'ckb';
  const rawText = typeof payload.text === 'string' ? payload.text.trim().slice(0, 60_000) : '';
  const extraInstructions =
    typeof payload.extraInstructions === 'string'
      ? payload.extraInstructions.trim().slice(0, 2000)
      : '';

  const { validUrls, rejectedUrls } = validatePublicUrls(payload.urls);
  const { validImages, error: imgError } = validateAndSanitizeImages(payload.images);
  if (imgError) {
    throw Object.assign(new Error(imgError), { status: 400 });
  }

  if (!rawText && validUrls.length === 0 && validImages.length === 0) {
    throw Object.assign(
      new Error('Please provide at least one image, some text, or a valid public URL.'),
      { status: 400 }
    );
  }

  const inputBlocks: Array<
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  > = [];

  for (const img of validImages) {
    inputBlocks.push({
      type: 'image',
      mime_type: img.mimeType,
      data: img.data,
    });
  }

  // Extract real candidate image URLs from provided links in parallel with prompt assembly
  const candidateImages = await extractCandidateImagesFromUrls(validUrls);

  const textParts: string[] = [];
  if (validImages.length > 0) {
    textParts.push(
      `Total attached images: ${validImages.length}. Read and synthesize EVERY single image carefully in order.`
    );
  }
  if (rawText) {
    textParts.push(`=== SOURCE TEXT ===\n${rawText}`);
  }
  if (validUrls.length > 0) {
    textParts.push(
      `=== SOURCE URLS (fetch and read full content via url_context) ===\n${validUrls.join('\n')}`
    );
  }
  if (candidateImages.length > 0) {
    const formattedCandidates = candidateImages
      .map(
        (c, idx) =>
          `${idx + 1}. ${c.url} (from: ${c.sourceKind}${c.hint ? ` | title: "${c.hint}"` : ''})`
      )
      .join('\n');
    textParts.push(
      `=== CANDIDATE IMAGE URLS FOUND IN SOURCE URLS ===\n${formattedCandidates}\nIf one of these URLs is clearly relevant to the extracted subject (not a generic site logo, avatar, or unrelated banner), return that EXACT URL in \`imageUrl\`. Otherwise return \`""\`.`
    );
  }
  if (extraInstructions) {
    textParts.push(`=== ADMIN NOTES / INSTRUCTIONS ===\n${extraInstructions}`);
  }
  textParts.push(
    `Detect the source language(s). If the source is Arabic, English, Persian, Turkish, Kurmanji, or ANY other language, translate ALL fields completely and accurately into ${
      targetLanguage === 'en'
        ? 'English'
        : 'fluent scholarly Kurdish Sorani (کوردیی سۆرانی) — leave NO untranslated Arabic or English paragraphs'
    }. For \`region\` (پێگەی جوگرافی), put ONLY the name(s) of the city or cities where the person lived (or where the event/site occurred) — no sentences, no country labels, no parentheticals. Determine \`provinceId\`, \`districtName\`, and \`region\` accurately based on the exact \`lat\`/\`lng\` coordinates of the real site/city. Make \`desc\` strictly ONE very short crisp sentence (max ~15–20 words), while making \`fullText\` thoroughly detailed, rich, comprehensive, and multi-paragraph with every single important fact from the sources. Strictly verify whether an explicit year or century exists in the sources.`
  );

  inputBlocks.push({
    type: 'text',
    text: textParts.join('\n\n'),
  });

  const systemInstruction = buildSmartExtractionSystemInstruction(targetLanguage);
  const modelsToTry: string[] = ['gemini-4-hydrogen', 'gemini-helium'];

  let lastError: unknown;
  for (let i = 0; i < modelsToTry.length; i++) {
    const model = modelsToTry[i];
    try {
      const interaction = await ai.interactions.create({
        model,
        input: inputBlocks,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'high',
        },
        ...(validUrls.length > 0 ? { tools: [{ type: 'url_context' }] } : {}),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SMART_EXTRACT_JSON_SCHEMA,
        },
        store: false,
      });

      const outputText = (interaction.output_text || '').trim();
      if (!outputText) {
        throw Object.assign(new Error('AI returned an empty response.'), { status: 503 });
      }

      const parsedJson = parseJsonObjectFromModelText(outputText);

      // Verify selected imageUrl against discovered candidates or live HEAD/GET check
      const rawModelImageUrl =
        typeof parsedJson.imageUrl === 'string' ? parsedJson.imageUrl.trim() : '';
      const candidateUrlSet = new Set(candidateImages.map((c) => c.url));
      let verifiedImageUrl = '';

      if (rawModelImageUrl) {
        const cleanedModelUrl = normalizeCandidateImageUrl(rawModelImageUrl, rawModelImageUrl);
        if (cleanedModelUrl && candidateUrlSet.has(cleanedModelUrl)) {
          verifiedImageUrl = cleanedModelUrl;
        } else if (cleanedModelUrl && validUrls.length > 0 && !/\.svg(?:$|[?#])/i.test(cleanedModelUrl)) {
          const isReachable = await verifyExternalImageUrlReachable(cleanedModelUrl);
          if (isReachable) {
            verifiedImageUrl = cleanedModelUrl;
          }
        }
      }

      // Deterministic fallback for direct pasted image links or a single Wikipedia article lead image
      if (!verifiedImageUrl) {
        const directImg = candidateImages.find((c) => c.sourceKind === 'direct_image');
        if (directImg) {
          verifiedImageUrl = directImg.url;
        } else if (validUrls.length === 1) {
          const wikiLead = candidateImages.find(
            (c) => c.sourceKind === 'wikipedia_api' && !/\.svg(?:$|[?#])/i.test(c.url)
          );
          if (wikiLead) {
            verifiedImageUrl = wikiLead.url;
          }
        }
      }

      const verified = normalizeAndVerifyResult(
        parsedJson,
        targetLanguage,
        validImages.length,
        validUrls.length,
        rejectedUrls,
        verifiedImageUrl
      );

      if (!verified.name && !verified.fullText) {
        throw Object.assign(
          new Error('AI could not extract readable title or text from the provided inputs.'),
          { status: 422 }
        );
      }

      return verified;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err || '');
      const statusProp =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : NaN;

      // Never retry on validation/auth/quota errors
      if (
        statusProp === 400 ||
        statusProp === 401 ||
        statusProp === 403 ||
        statusProp === 422 ||
        statusProp === 429 ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('API_KEY_INVALID')
      ) {
        throw err;
      }

      if (i < modelsToTry.length - 1) {
        console.warn(`Smart Translator model "${model}" failed, falling back to "${modelsToTry[i + 1]}":`, msg);
      }
    }
  }

  throw lastError;
}
