import fs from 'fs';
import path from 'path';
import { ERAS, RAW_FACTS_DATA } from '../src/data/kurdishHistoryData.ts';
import { FACTS_201_TO_275 } from '../src/data/facts201to275.ts';
import { FACTS_276_TO_350 } from '../src/data/facts276to350.ts';

export const SITEMAP_BASE_URL = 'https://kurdistan-info-map.ai.studio';

export const SITEMAP_KEYWORDS = [
  'kurdistan info map',
  'kurdistan map',
  'info map',
  'نەخشە زانیاری کوردستان',
  'نەخشەی کوردستان',
  'خەریتەی کوردستان',
  'زانیاری کوردستان',
] as const;

export interface SitemapProvinceEntry {
  id: string;
  name: string;
  nameEn: string;
  part: 'south' | 'north' | 'east' | 'west';
}

export const SITEMAP_PROVINCES: SitemapProvinceEntry[] = [
  // South Kurdistan (Bashur) - 6
  { id: 'erbil', name: 'هەولێر', nameEn: 'Erbil (Hawler)', part: 'south' },
  { id: 'sulaymaniyah', name: 'سلێمانی (و هەڵەبجە)', nameEn: 'Sulaymaniyah & Halabja', part: 'south' },
  { id: 'duhok', name: 'دهۆک', nameEn: 'Duhok', part: 'south' },
  { id: 'kirkuk', name: 'کەرکووک', nameEn: 'Kirkuk', part: 'south' },
  { id: 'garmian_diyala', name: 'خانەقین و گەرمیان (بەدرە و جەسان)', nameEn: 'Khanaqin & Garmian', part: 'south' },
  { id: 'sinjar_nineveh', name: 'مووسڵ (شنگال و دەشتی نەینەوا)', nameEn: 'Mosul, Sinjar & Nineveh', part: 'south' },
  // North Kurdistan (Bakur) - 23
  { id: 'kars', name: 'قارس', nameEn: 'Kars (Qers)', part: 'north' },
  { id: 'sivas', name: 'سیواس', nameEn: 'Sivas (Sewas)', part: 'north' },
  { id: 'erzincan', name: 'ئەرزنگان', nameEn: 'Erzincan (Azerinjan)', part: 'north' },
  { id: 'erzurum', name: 'ئەرزڕۆم', nameEn: 'Erzurum (Arzerrom)', part: 'north' },
  { id: 'igdir', name: 'ئیدر', nameEn: 'Igdir (Egdir)', part: 'north' },
  { id: 'agri', name: 'ئاگری', nameEn: 'Agri (Agiree)', part: 'north' },
  { id: 'dersim', name: 'دێرسم (تونجەلی)', nameEn: 'Dersim (Tunceli)', part: 'north' },
  { id: 'bingol', name: 'چەولیگ (بینگۆل)', nameEn: 'Bingol (Bingoll)', part: 'north' },
  { id: 'mus', name: 'مووش', nameEn: 'Mus (Mush)', part: 'north' },
  { id: 'van', name: 'وان', nameEn: 'Van (Wan)', part: 'north' },
  { id: 'malatya', name: 'مەلاتیە', nameEn: 'Malatya (Melatiya)', part: 'north' },
  { id: 'elazig', name: 'خارپێت (ئەلازیغ)', nameEn: 'Elazig (Xarpet)', part: 'north' },
  { id: 'amed', name: 'ئامەد (دیاربەکر)', nameEn: 'Amed (Diyarbakir)', part: 'north' },
  { id: 'batman', name: 'باتمان', nameEn: 'Batman', part: 'north' },
  { id: 'bitlis', name: 'بەدلیس', nameEn: 'Bitlis (Bedlis)', part: 'north' },
  { id: 'maras', name: 'مەرعەش', nameEn: "Maras (Mer'ash)", part: 'north' },
  { id: 'urfa', name: 'ڕحا (ئورفا)', nameEn: 'Urfa (Riha)', part: 'north' },
  { id: 'mardin', name: 'ماردین', nameEn: 'Mardin (Mardeen)', part: 'north' },
  { id: 'siirt', name: 'سێرت', nameEn: 'Siirt (Sert)', part: 'north' },
  { id: 'sirnak', name: 'شڕنەخ', nameEn: 'Sirnak (Shirnax)', part: 'north' },
  { id: 'hakkari', name: 'جۆلەمێرگ (حەکاری)', nameEn: 'Hakkari (Hekari)', part: 'north' },
  { id: 'gaziantep', name: 'دیلۆک (گازی عەنتاب)', nameEn: 'Gaziantep (Dilok)', part: 'north' },
  { id: 'askadrome', name: 'ئەسکەندەروون (هاتای)', nameEn: 'Iskenderun (Hatay)', part: 'north' },
  // East Kurdistan (Rojhelat) - 8
  { id: 'urmia', name: 'ورمێ', nameEn: 'Urmia (Wrme)', part: 'east' },
  { id: 'sanandaj', name: 'سنە (کوردستان)', nameEn: 'Sanandaj (Sinna)', part: 'east' },
  { id: 'hamedan', name: 'هەمەدان', nameEn: 'Hamadan (Hemedan)', part: 'east' },
  { id: 'kermanshah', name: 'کرماشان', nameEn: 'Kermanshah (Kirmashan)', part: 'east' },
  { id: 'ilam', name: 'ئیلام', nameEn: 'Ilam (Elam)', part: 'east' },
  { id: 'lorestan', name: 'لوڕستان (خورەماوە)', nameEn: 'Lorestan (Khorramabad)', part: 'east' },
  { id: 'chaharmahal', name: 'شەهریکورد (چوارمەحاڵ و بەختیاری)', nameEn: 'Shahrekord (Chaharmahal)', part: 'east' },
  { id: 'izeh_khuzestan', name: 'دێزفوول (باکووری خووزستان)', nameEn: 'Dezful & Khuzestan', part: 'east' },
  // West Kurdistan (Rojava) - 3
  { id: 'hasakah', name: 'حەسەکە (قامیشلۆ و گرێ سپی)', nameEn: 'Hasakah (Qamishli)', part: 'west' },
  { id: 'kobani', name: 'کۆبانێ', nameEn: 'Kobani (Kobane)', part: 'west' },
  { id: 'afrin', name: 'عەفرین', nameEn: 'Afrin (Efrin)', part: 'west' },
];

export interface SitemapTopicEntry {
  id: number;
  name: string;
  lastmod?: string;
}

interface SitemapData {
  ckbTopics: SitemapTopicEntry[];
  enTopics: SitemapTopicEntry[];
  source: 'firestore+static' | 'static';
  generatedAt: number;
}

interface FirebasePublicConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

interface FirestoreRestDoc {
  name?: string;
  updateTime?: string;
  fields?: {
    id?: { integerValue?: string; doubleValue?: number; stringValue?: string };
    name?: { stringValue?: string };
    updatedAt?: { integerValue?: string; doubleValue?: number; timestampValue?: string; stringValue?: string };
  };
}

const SUCCESS_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const BACKOFF_CACHE_TTL_MS = 15 * 60 * 1000; // 15 min backoff on quota/network error
const MAX_FIRESTORE_PAGES = 15;
const FETCH_TIMEOUT_MS = 5000;

let cachedData: SitemapData | null = null;
let cacheExpiresAt = 0;

function readFirebasePublicConfig(): FirebasePublicConfig | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<FirebasePublicConfig>;
    if (!parsed.projectId || !parsed.firestoreDatabaseId || !parsed.apiKey) {
      return null;
    }
    return {
      projectId: parsed.projectId,
      firestoreDatabaseId: parsed.firestoreDatabaseId,
      apiKey: parsed.apiKey,
    };
  } catch {
    return null;
  }
}

export function getStaticBuiltInTopics(): SitemapTopicEntry[] {
  const byId = new Map<number, SitemapTopicEntry>();
  const sources: Record<number, { name: string }>[] = [
    RAW_FACTS_DATA,
    FACTS_201_TO_275,
    FACTS_276_TO_350,
  ];
  for (const src of sources) {
    for (const [rawId, item] of Object.entries(src)) {
      const id = Number(rawId);
      const name = String(item?.name || '').trim();
      if (Number.isFinite(id) && id > 0 && name) {
        byId.set(id, { id, name });
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.id - b.id);
}

function formatDateIso(raw: unknown): string | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    const ms = raw > 1e12 ? raw : raw * 1000;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  if (typeof raw === 'string' && raw.trim()) {
    const asNum = Number(raw);
    if (Number.isFinite(asNum) && asNum > 0) {
      return formatDateIso(asNum);
    }
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  return undefined;
}

function parseFirestoreDoc(doc: FirestoreRestDoc): SitemapTopicEntry | null {
  const fields = doc.fields || {};
  const rawId =
    fields.id?.integerValue ??
    fields.id?.doubleValue ??
    fields.id?.stringValue ??
    doc.name?.split('/').pop();
  const id = Number(rawId);
  const name = String(fields.name?.stringValue || '').trim();
  if (!Number.isFinite(id) || id <= 0 || !name) return null;

  const updatedRaw =
    fields.updatedAt?.integerValue ??
    fields.updatedAt?.doubleValue ??
    fields.updatedAt?.timestampValue ??
    fields.updatedAt?.stringValue ??
    doc.updateTime;

  return {
    id,
    name,
    lastmod: formatDateIso(updatedRaw),
  };
}

async function fetchPublicFirestoreTopics(
  cfg: FirebasePublicConfig,
  collectionName: 'facts' | 'facts_en'
): Promise<{ ok: boolean; topics: SitemapTopicEntry[] }> {
  const collected = new Map<number, SitemapTopicEntry>();
  let pageToken = '';

  for (let page = 0; page < MAX_FIRESTORE_PAGES; page++) {
    const params = new URLSearchParams({
      pageSize: '300',
      key: cfg.apiKey,
    });
    params.append('mask.fieldPaths', 'id');
    params.append('mask.fieldPaths', 'name');
    params.append('mask.fieldPaths', 'updatedAt');
    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(
      cfg.firestoreDatabaseId
    )}/documents/${collectionName}?${params.toString()}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) {
        return { ok: false, topics: Array.from(collected.values()) };
      }
      const json = (await res.json()) as {
        documents?: FirestoreRestDoc[];
        nextPageToken?: string;
      };
      const docs = Array.isArray(json.documents) ? json.documents : [];
      for (const doc of docs) {
        const entry = parseFirestoreDoc(doc);
        if (entry) {
          collected.set(entry.id, entry);
        }
      }
      if (!json.nextPageToken) {
        return { ok: true, topics: Array.from(collected.values()) };
      }
      pageToken = json.nextPageToken;
    } catch {
      clearTimeout(timer);
      return { ok: false, topics: Array.from(collected.values()) };
    }
  }

  return { ok: true, topics: Array.from(collected.values()) };
}

export async function getSitemapData(forceRefresh = false): Promise<SitemapData> {
  const now = Date.now();
  if (!forceRefresh && cachedData && now < cacheExpiresAt) {
    return cachedData;
  }

  const staticTopics = getStaticBuiltInTopics();
  const ckbMap = new Map<number, SitemapTopicEntry>();
  for (const t of staticTopics) ckbMap.set(t.id, t);

  const enMap = new Map<number, SitemapTopicEntry>();
  let usedFirestore = false;

  const cfg = readFirebasePublicConfig();
  if (cfg) {
    const [ckbRes, enRes] = await Promise.all([
      fetchPublicFirestoreTopics(cfg, 'facts'),
      fetchPublicFirestoreTopics(cfg, 'facts_en'),
    ]);

    if (ckbRes.ok || ckbRes.topics.length > 0) {
      usedFirestore = true;
      for (const t of ckbRes.topics) ckbMap.set(t.id, t);
    }
    if (enRes.ok || enRes.topics.length > 0) {
      usedFirestore = true;
      for (const t of enRes.topics) enMap.set(t.id, t);
    }
  }

  const result: SitemapData = {
    ckbTopics: Array.from(ckbMap.values()).sort((a, b) => a.id - b.id),
    enTopics: Array.from(enMap.values()).sort((a, b) => a.id - b.id),
    source: usedFirestore ? 'firestore+static' : 'static',
    generatedAt: now,
  };

  cachedData = result;
  cacheExpiresAt = now + (usedFirestore ? SUCCESS_CACHE_TTL_MS : BACKOFF_CACHE_TTL_MS);
  return result;
}

export function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderXmlUrl(opts: {
  loc: string;
  lastmod?: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
  alternates?: Array<{ hreflang: string; href: string }>;
}): string {
  const lines = ['  <url>', `    <loc>${escapeXml(opts.loc)}</loc>`];
  if (opts.lastmod) {
    lines.push(`    <lastmod>${escapeXml(opts.lastmod)}</lastmod>`);
  }
  if (opts.alternates) {
    for (const alt of opts.alternates) {
      lines.push(
        `    <xhtml:link rel="alternate" hreflang="${escapeXml(alt.hreflang)}" href="${escapeXml(
          alt.href
        )}" />`
      );
    }
  }
  lines.push(`    <changefreq>${opts.changefreq}</changefreq>`);
  lines.push(`    <priority>${opts.priority}</priority>`);
  lines.push('  </url>');
  return lines.join('\n');
}

export function renderSitemapXmlFromData(data: SitemapData): string {
  const today = new Date().toISOString().slice(0, 10);
  const enIdSet = new Set(data.enTopics.map((t) => t.id));
  const urls: string[] = [];

  // Core views (Kurdish Sorani & English)
  const coreViews: Array<{
    ckb: string;
    en: string;
    changefreq: 'daily' | 'weekly' | 'monthly';
    priority: string;
  }> = [
    { ckb: `${SITEMAP_BASE_URL}/`, en: `${SITEMAP_BASE_URL}/?lang=en`, changefreq: 'weekly', priority: '1.0' },
    { ckb: `${SITEMAP_BASE_URL}/?view=map`, en: `${SITEMAP_BASE_URL}/?view=map&lang=en`, changefreq: 'weekly', priority: '0.95' },
    { ckb: `${SITEMAP_BASE_URL}/?view=menu`, en: `${SITEMAP_BASE_URL}/?view=menu&lang=en`, changefreq: 'weekly', priority: '0.90' },
    { ckb: `${SITEMAP_BASE_URL}/?view=sources`, en: `${SITEMAP_BASE_URL}/?view=sources&lang=en`, changefreq: 'monthly', priority: '0.70' },
    { ckb: `${SITEMAP_BASE_URL}/?view=submit`, en: `${SITEMAP_BASE_URL}/?view=submit&lang=en`, changefreq: 'monthly', priority: '0.60' },
  ];

  for (const v of coreViews) {
    urls.push(
      renderXmlUrl({
        loc: v.ckb,
        lastmod: today,
        changefreq: v.changefreq,
        priority: v.priority,
        alternates: [
          { hreflang: 'ckb', href: v.ckb },
          { hreflang: 'en', href: v.en },
          { hreflang: 'x-default', href: v.ckb },
        ],
      })
    );
    urls.push(
      renderXmlUrl({
        loc: v.en,
        lastmod: today,
        changefreq: v.changefreq,
        priority: (Number(v.priority) - 0.05).toFixed(2),
        alternates: [
          { hreflang: 'ckb', href: v.ckb },
          { hreflang: 'en', href: v.en },
          { hreflang: 'x-default', href: v.ckb },
        ],
      })
    );
  }

  // Human & crawler-readable HTML sitemap listing all keywords and all topic titles
  urls.push(
    renderXmlUrl({
      loc: `${SITEMAP_BASE_URL}/sitemap.html`,
      lastmod: today,
      changefreq: 'weekly',
      priority: '0.85',
    })
  );

  // All 40 provinces across the 4 parts of Kurdistan
  for (const prov of SITEMAP_PROVINCES) {
    urls.push(
      renderXmlUrl({
        loc: `${SITEMAP_BASE_URL}/?view=map&province=${prov.id}`,
        lastmod: today,
        changefreq: 'monthly',
        priority: '0.80',
      })
    );
  }

  // All Kurdish Sorani topics (سەرە بابەتەکان)
  for (const topic of data.ckbTopics) {
    const ckbUrl = `${SITEMAP_BASE_URL}/?topic=${topic.id}`;
    const enUrl = `${SITEMAP_BASE_URL}/?topic=${topic.id}&lang=en`;
    const alternates = enIdSet.has(topic.id)
      ? [
          { hreflang: 'ckb', href: ckbUrl },
          { hreflang: 'en', href: enUrl },
          { hreflang: 'x-default', href: ckbUrl },
        ]
      : undefined;

    urls.push(
      renderXmlUrl({
        loc: ckbUrl,
        lastmod: topic.lastmod,
        changefreq: 'monthly',
        priority: '0.75',
        alternates,
      })
    );
  }

  // All English topics (from Firestore facts_en)
  for (const topic of data.enTopics) {
    const ckbUrl = `${SITEMAP_BASE_URL}/?topic=${topic.id}`;
    const enUrl = `${SITEMAP_BASE_URL}/?topic=${topic.id}&lang=en`;
    urls.push(
      renderXmlUrl({
        loc: enUrl,
        lastmod: topic.lastmod,
        changefreq: 'monthly',
        priority: '0.70',
        alternates: [
          { hreflang: 'ckb', href: ckbUrl },
          { hreflang: 'en', href: enUrl },
          { hreflang: 'x-default', href: ckbUrl },
        ],
      })
    );
  }

  const headerComment = [
    '<!--',
    '  Kurdistan Info Map Sitemap',
    `  Keywords: ${SITEMAP_KEYWORDS.join(' | ')}`,
    `  Provinces: ${SITEMAP_PROVINCES.length} | Kurdish Topics: ${data.ckbTopics.length} | English Topics: ${data.enTopics.length}`,
    `  HTML Sitemap (all topic titles): ${SITEMAP_BASE_URL}/sitemap.html`,
    '-->',
  ].join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    headerComment,
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    urls.join('\n'),
    '</urlset>',
    '',
  ].join('\n');
}

export async function buildSitemapXml(): Promise<string> {
  const data = await getSitemapData();
  return renderSitemapXmlFromData(data);
}

const PART_LABELS: Record<SitemapProvinceEntry['part'], { ckb: string; en: string }> = {
  south: { ckb: 'باشووری کوردستان', en: 'South Kurdistan (Bashur)' },
  north: { ckb: 'باکووری کوردستان', en: 'North Kurdistan (Bakur)' },
  east: { ckb: 'ڕۆژهەڵاتی کوردستان', en: 'East Kurdistan (Rojhelat)' },
  west: { ckb: 'ڕۆژئاوای کوردستان', en: 'West Kurdistan (Rojava)' },
};

export function renderSitemapHtmlFromData(data: SitemapData): string {
  const keywordsList = SITEMAP_KEYWORDS.map(
    (kw) => `<li><a href="${SITEMAP_BASE_URL}/">${escapeHtml(kw)}</a></li>`
  ).join('\n          ');

  const erasList = ERAS.map(
    (era) =>
      `<li><strong>${escapeHtml(era.title)}</strong> (${escapeHtml(
        era.range
      )}) — <span lang="en" dir="ltr">${escapeHtml(era.titleEn)}</span></li>`
  ).join('\n          ');

  const provinceSections = (['south', 'north', 'east', 'west'] as const)
    .map((part) => {
      const items = SITEMAP_PROVINCES.filter((p) => p.part === part)
        .map(
          (p) =>
            `<li><a href="${SITEMAP_BASE_URL}/?view=map&amp;province=${encodeURIComponent(
              p.id
            )}">${escapeHtml(p.name)} <span lang="en" dir="ltr">(${escapeHtml(
              p.nameEn
            )})</span></a></li>`
        )
        .join('\n              ');
      const label = PART_LABELS[part];
      return `
          <div class="card">
            <h3>${escapeHtml(label.ckb)} — <span lang="en" dir="ltr">${escapeHtml(label.en)}</span></h3>
            <ul class="grid">
              ${items}
            </ul>
          </div>`;
    })
    .join('\n');

  const ckbTopicLinks = data.ckbTopics
    .map(
      (t) =>
        `<li><a href="${SITEMAP_BASE_URL}/?topic=${t.id}">${t.id}. ${escapeHtml(t.name)}</a></li>`
    )
    .join('\n          ');

  const enTopicSection =
    data.enTopics.length > 0
      ? `
      <section lang="en" dir="ltr">
        <h2>English Topics (${data.enTopics.length})</h2>
        <ul class="topics">
          ${data.enTopics
            .map(
              (t) =>
                `<li><a href="${SITEMAP_BASE_URL}/?topic=${t.id}&amp;lang=en">${t.id}. ${escapeHtml(
                  t.name
                )}</a></li>`
            )
            .join('\n          ')}
        </ul>
      </section>`
      : '';

  const totalCount = data.ckbTopics.length;

  return `<!doctype html>
<html lang="ckb" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>نەخشەی وێبسایت | Kurdistan Info Map – نەخشە زانیاری کوردستان</title>
    <meta name="description" content="نەخشەی تەواوی وێبسایتی Kurdistan Info Map (نەخشە زانیاری کوردستان): kurdistan map, info map, نەخشەی کوردستان، خەریتەی کوردستان، زانیاری کوردستان، ٤٠ پارێزگا و ${totalCount} سەرە بابەتی مێژوویی." />
    <meta name="keywords" content="${escapeHtml(SITEMAP_KEYWORDS.join(', '))}" />
    <link rel="canonical" href="${SITEMAP_BASE_URL}/sitemap.html" />
    <link rel="sitemap" type="application/xml" href="${SITEMAP_BASE_URL}/sitemap.xml" />
    <style>
      :root { color-scheme: dark; }
      body {
        margin: 0;
        padding: 24px 16px 64px;
        background: #030712;
        color: #f3f4f6;
        font-family: system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif;
        line-height: 1.75;
      }
      main { max-width: 1080px; margin: 0 auto; }
      header {
        border-bottom: 1px solid #1f2937;
        padding-bottom: 20px;
        margin-bottom: 28px;
      }
      h1 { color: #fbbf24; font-size: 1.85rem; margin: 0 0 8px; }
      h2 { color: #fcd34d; font-size: 1.3rem; margin: 32px 0 12px; border-bottom: 1px solid #1f2937; padding-bottom: 6px; }
      h3 { color: #f59e0b; font-size: 1.05rem; margin: 0 0 10px; }
      p.lead { color: #d1d5db; margin: 0 0 12px; }
      a { color: #93c5fd; text-decoration: none; }
      a:hover { color: #fbbf24; text-decoration: underline; }
      .nav-links { display: flex; flex-wrap: wrap; gap: 12px; padding: 0; list-style: none; margin: 12px 0 0; }
      .nav-links a { background: #111827; border: 1px solid #374151; padding: 6px 14px; border-radius: 8px; display: inline-block; }
      .card { background: #0f172a; border: 1px solid #1e293b; border-radius: 10px; padding: 16px; margin-bottom: 14px; }
      ul.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 6px 16px; padding-inline-start: 20px; margin: 0; }
      ul.topics { columns: 2 320px; column-gap: 28px; padding-inline-start: 22px; margin: 0; }
      ul.topics li { break-inside: avoid; margin-bottom: 4px; }
      ul.keywords { display: flex; flex-wrap: wrap; gap: 8px 18px; list-style: none; padding: 0; margin: 8px 0 0; }
      ul.keywords li { background: #111827; border: 1px solid #334155; padding: 4px 12px; border-radius: 6px; }
      footer { margin-top: 40px; padding-top: 16px; border-top: 1px solid #1f2937; color: #9ca3af; font-size: 0.9rem; }
    </style>
  </head>
  <body>
    <main>
      <header>
        <h1>Kurdistan Info Map | نەخشە زانیاری کوردستان</h1>
        <p class="lead">
          نەخشەی تەواوی وێبسایت — نەخشەی کوردستان، خەریتەی کوردستان و زانیاری کوردستان (Kurdistan Map &amp; Info Map). لێرەدا هەموو پەڕە سەرەکییەکان، ٤٠ پارێزگای هەر چوار پارچەی کوردستان و ${totalCount} سەرە بابەتی مێژوویی کۆکراونەتەوە.
        </p>
        <ul class="nav-links">
          <li><a href="${SITEMAP_BASE_URL}/">سەرەتا (Home)</a></li>
          <li><a href="${SITEMAP_BASE_URL}/?view=map">نەخشەی کارلێککار (Kurdistan Map)</a></li>
          <li><a href="${SITEMAP_BASE_URL}/?view=menu">لیستی بابەتەکان (Info Map)</a></li>
          <li><a href="${SITEMAP_BASE_URL}/?view=sources">سەرچاوەکان (Sources)</a></li>
          <li><a href="${SITEMAP_BASE_URL}/?view=submit">پێشنیازی بابەت (Submit)</a></li>
          <li><a href="${SITEMAP_BASE_URL}/?lang=en">English Version</a></li>
          <li><a href="${SITEMAP_BASE_URL}/sitemap.xml">XML Sitemap</a></li>
        </ul>
      </header>

      <section>
        <h2>دەستەواژە سەرەکییەکان (Keywords)</h2>
        <ul class="keywords">
          ${keywordsList}
        </ul>
      </section>

      <section>
        <h2>سەردەمە مێژووییەکان (${ERAS.length})</h2>
        <ul>
          ${erasList}
        </ul>
      </section>

      <section>
        <h2>پارێزگاکانی هەر چوار پارچەی کوردستان (${SITEMAP_PROVINCES.length})</h2>
        ${provinceSections}
      </section>

      <section>
        <h2>هەموو سەرە بابەتەکانی پرۆژەکە (${totalCount})</h2>
        <ul class="topics">
          ${ckbTopicLinks}
        </ul>
      </section>

      ${enTopicSection}

      <footer>
        <p>Kurdistan Info Map — <a href="${SITEMAP_BASE_URL}/">${SITEMAP_BASE_URL}/</a> | <a href="${SITEMAP_BASE_URL}/sitemap.xml">sitemap.xml</a></p>
      </footer>
    </main>
  </body>
</html>
`;
}

export async function buildSitemapHtml(): Promise<string> {
  const data = await getSitemapData();
  return renderSitemapHtmlFromData(data);
}
