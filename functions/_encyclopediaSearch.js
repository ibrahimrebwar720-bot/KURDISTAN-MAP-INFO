import { FIREBASE_PUBLIC_CONFIG } from './_firebasePublicConfig.js';

const DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const TATWEEL_REGEX = /\u0640/g;
const ZERO_WIDTH_REGEX = /[\u200B-\u200F\uFEFF\u00AD]/g;

const NUMERALS_MAP = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

const CATALOG_CACHE_TTL_MS = 20 * 60 * 1000; // 20 minutes to protect Firestore free-tier daily read quota
const memoryCatalogCache = new Map();

const SELECTED_FIELDS = [
  'id',
  'num',
  'name',
  'desc',
  'fullText',
  'additionalNotes',
  'eraName',
  'eraPeriod',
  'year',
  'century',
  'region',
  'tag',
  'category',
  'collectionId',
  'imageUrl',
  'images',
];

export function normalizeKurdishSearchText(text) {
  if (!text) return '';
  return String(text)
    .toLowerCase()
    .replace(DIACRITICS_REGEX, '')
    .replace(TATWEEL_REGEX, '')
    .replace(ZERO_WIDTH_REGEX, '')
    .replace(/[٠-٩۰-۹]/g, (m) => NUMERALS_MAP[m] || m)
    .replace(/\u0643/g, 'ک')
    .replace(/[\u064A\u0649]/g, 'ی')
    .replace(/\u0629/g, 'ە')
    .replace(/\u06C0/g, 'ە')
    .replace(/\s+/g, ' ')
    .trim();
}

function toFlexibleKurdish(normText) {
  return normText.replace(/ه/g, 'ە');
}

export function detectQueryLanguage(query, explicitLang) {
  if (explicitLang === 'en' || explicitLang === 'ckb') return explicitLang;
  const text = String(query || '').trim();
  if (/[\u0600-\u06FF]/.test(text)) return 'ckb';
  if (/[a-zA-Z]/.test(text)) return 'en';
  return 'ckb';
}

function isCityFact(fact) {
  if (!fact) return false;
  if (fact.eraName === 'شارەکانی کوردستان') return true;
  if (typeof fact.id === 'number' && fact.id >= 1001 && fact.id <= 1050) return true;
  if (typeof fact.id === 'number' && fact.id >= 901 && fact.id <= 904) return true;
  const n = String(fact.name || '').trim();
  if (
    n.includes('حەسەکە') ||
    n.includes('گرێ سپی') ||
    (n.includes('ڕۆژئاوای کوردستان') && !n.includes('هۆرییەکان')) ||
    (n.includes('ڕۆژاوای کوردستان') && !n.includes('هۆرییەکان'))
  ) {
    return true;
  }
  if (
    n.startsWith('شاری ') &&
    !n.includes('ماد') &&
    !n.includes('میتانی') &&
    !n.includes('دینەوەر') &&
    !n.includes('ئاراپخا') &&
    !n.includes('توشپا') &&
    !n.includes('واشۆکانی') &&
    !n.includes('نوزی')
  ) {
    return true;
  }
  return false;
}

export function resolveSafePublicImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let cleanStr = rawUrl.trim().replace(/^["'<(\[]+|[>"')\]]+$/g, '').trim();
  if (!cleanStr || cleanStr.startsWith('data:') || cleanStr.startsWith('javascript:')) {
    return '';
  }

  try {
    let decoded = cleanStr;
    try {
      decoded = decodeURI(cleanStr);
    } catch {
      // ignore URI decode error
    }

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
      cleanStr = `https://${domain}/wiki/Special:FilePath/${encodeURIComponent(rawFileName)}`;
    } else {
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
        cleanStr = `https://${domain}/wiki/Special:FilePath/${encodeURIComponent(rawFileName)}`;
      } else {
        const gDriveMatch = cleanStr.match(
          /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=view&)?id=)([a-zA-Z0-9_-]+)/i
        );
        if (gDriveMatch) {
          cleanStr = `https://lh3.googleusercontent.com/d/${gDriveMatch[1]}`;
        } else if (cleanStr.includes('dropbox.com')) {
          if (cleanStr.includes('dl=0')) {
            cleanStr = cleanStr.replace('dl=0', 'raw=1');
          } else if (!cleanStr.includes('raw=1')) {
            cleanStr = cleanStr.includes('?') ? `${cleanStr}&raw=1` : `${cleanStr}?raw=1`;
          }
        } else {
          const imgurMatch = cleanStr.match(/^https?:\/\/(?:www\.)?imgur\.com\/([a-zA-Z0-9]+)$/i);
          if (imgurMatch && !['a', 'gallery', 't'].includes(imgurMatch[1])) {
            cleanStr = `https://i.imgur.com/${imgurMatch[1]}.jpg`;
          }
        }
      }
    }

    const parsed = new URL(cleanStr);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host === '169.254.169.254'
    ) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

function decodeFirestoreValue(val) {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return String(val.stringValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const arr = val.arrayValue?.values;
    return Array.isArray(arr) ? arr.map(decodeFirestoreValue) : [];
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const out = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function normalizeFactRecord(rawFields) {
  const id = Number(rawFields?.id);
  if (!Number.isFinite(id)) return null;

  const firstExtraImg =
    Array.isArray(rawFields?.images) && rawFields.images.length > 0
      ? typeof rawFields.images[0] === 'string'
        ? rawFields.images[0]
        : rawFields.images[0]?.url
      : '';

  const imageUrl =
    resolveSafePublicImageUrl(rawFields?.imageUrl) ||
    resolveSafePublicImageUrl(firstExtraImg) ||
    '';

  const fact = {
    id,
    num: Number.isFinite(Number(rawFields?.num)) ? Number(rawFields.num) : id,
    name: String(rawFields?.name || '').trim(),
    desc: String(rawFields?.desc || '').trim(),
    fullText: String(rawFields?.fullText || '').trim(),
    additionalNotes: String(rawFields?.additionalNotes || '').trim(),
    eraName: String(rawFields?.eraName || '').trim(),
    eraPeriod: String(rawFields?.eraPeriod || '').trim(),
    year: String(rawFields?.year || '').trim(),
    century: String(rawFields?.century || '').trim(),
    region: String(rawFields?.region || '').trim(),
    tag: String(rawFields?.tag || '').trim(),
    category: String(rawFields?.category || rawFields?.tag || '').trim(),
    collectionId: String(rawFields?.collectionId || '').trim(),
    imageUrl,
  };

  if (!fact.name) return null;
  if (isCityFact(fact)) return null;
  return fact;
}

async function fetchCollectionFromFirestore(collectionName, env = {}) {
  const projectId = env.FIREBASE_PROJECT_ID || FIREBASE_PUBLIC_CONFIG.projectId;
  const databaseId = env.FIREBASE_DATABASE_ID || FIREBASE_PUBLIC_CONFIG.firestoreDatabaseId;
  const apiKey = env.FIREBASE_API_KEY || FIREBASE_PUBLIC_CONFIG.apiKey;
  const appId = env.FIREBASE_APP_ID || FIREBASE_PUBLIC_CONFIG.appId;

  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents:runQuery?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Firebase-GMPID': appId,
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: collectionName }],
        select: {
          fields: SELECTED_FIELDS.map((fieldPath) => ({ fieldPath })),
        },
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Firestore query failed (${response.status}): ${errText.slice(0, 200)}`);
  }

  const rows = await response.json();
  if (!Array.isArray(rows)) return [];

  const deduped = new Map();
  for (const row of rows) {
    const docFields = row?.document?.fields;
    if (!docFields) continue;
    const raw = {};
    for (const [k, v] of Object.entries(docFields)) {
      raw[k] = decodeFirestoreValue(v);
    }
    const fact = normalizeFactRecord(raw);
    if (fact) {
      deduped.set(fact.id, fact);
    }
  }

  return Array.from(deduped.values()).sort((a, b) => (a.num || a.id) - (b.num || b.id));
}

export async function getEncyclopediaCatalog(lang = 'ckb', env = {}, options = {}) {
  const normalizedLang = lang === 'en' ? 'en' : 'ckb';
  const collectionName = normalizedLang === 'en' ? 'facts_en' : 'facts';
  const forceRefresh = Boolean(options.forceRefresh);
  const now = Date.now();

  const memCached = memoryCatalogCache.get(normalizedLang);
  if (!forceRefresh && memCached && now - memCached.fetchedAt < CATALOG_CACHE_TTL_MS) {
    return memCached.items;
  }

  // Try Cloudflare Edge Cache API if available so isolates share cache without hitting Firestore
  const hasEdgeCache = typeof caches !== 'undefined' && caches && caches.default;
  const edgeCacheKey = `https://kurdistan-bot-cache.internal/catalog-v1/${normalizedLang}`;
  if (!forceRefresh && hasEdgeCache) {
    try {
      const edgeMatch = await caches.default.match(edgeCacheKey);
      if (edgeMatch) {
        const cachedItems = await edgeMatch.json();
        if (Array.isArray(cachedItems) && cachedItems.length > 0) {
          memoryCatalogCache.set(normalizedLang, { items: cachedItems, fetchedAt: now });
          return cachedItems;
        }
      }
    } catch {
      // ignore edge cache read errors
    }
  }

  try {
    const items = await fetchCollectionFromFirestore(collectionName, env);
    memoryCatalogCache.set(normalizedLang, { items, fetchedAt: now });

    if (hasEdgeCache && items.length > 0) {
      try {
        const cacheResp = new Response(JSON.stringify(items), {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=1200',
          },
        });
        await caches.default.put(edgeCacheKey, cacheResp);
      } catch {
        // ignore edge cache write errors
      }
    }

    return items;
  } catch (err) {
    // Serve stale in-memory cache if Firestore temporarily fails or hits quota
    if (memCached && Array.isArray(memCached.items) && memCached.items.length > 0) {
      return memCached.items;
    }
    throw err;
  }
}

export async function invalidateCatalogCache(lang) {
  const targets = lang === 'en' || lang === 'ckb' ? [lang] : ['ckb', 'en'];
  const hasEdgeCache = typeof caches !== 'undefined' && caches && caches.default;
  for (const l of targets) {
    memoryCatalogCache.delete(l);
    memoryCollectionsCache.delete(l);
    if (hasEdgeCache) {
      try {
        await caches.default.delete(`https://kurdistan-bot-cache.internal/catalog-v1/${l}`);
      } catch {
        // ignore edge cache delete error
      }
    }
  }
}

export async function fetchFirestoreFactById(factId, lang = 'ckb', env = {}) {
  const numericId = Number(factId);
  if (!Number.isFinite(numericId)) return null;

  const normalizedLang = lang === 'en' ? 'en' : 'ckb';
  const collectionName = normalizedLang === 'en' ? 'facts_en' : 'facts';
  const projectId = env.FIREBASE_PROJECT_ID || FIREBASE_PUBLIC_CONFIG.projectId;
  const databaseId = env.FIREBASE_DATABASE_ID || FIREBASE_PUBLIC_CONFIG.firestoreDatabaseId;
  const apiKey = env.FIREBASE_API_KEY || FIREBASE_PUBLIC_CONFIG.apiKey;
  const appId = env.FIREBASE_APP_ID || FIREBASE_PUBLIC_CONFIG.appId;

  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/${encodeURIComponent(
    collectionName
  )}/${encodeURIComponent(String(numericId))}?key=${encodeURIComponent(apiKey)}`;

  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        'X-Firebase-GMPID': appId,
      },
    });
    if (!response.ok) return null;
    const docData = await response.json();
    const docFields = docData?.fields;
    if (!docFields) return null;
    const raw = {};
    for (const [k, v] of Object.entries(docFields)) {
      raw[k] = decodeFirestoreValue(v);
    }
    return normalizeFactRecord(raw);
  } catch {
    return null;
  }
}

const CONVERSATIONAL_STOPWORDS = new Set([
  // Kurdish conversational fillers
  'باسی', 'دەربارەی', 'زانیاری', 'لەسەر', 'سەبارەت', 'بە', 'چییە', 'چیە', 'کێیە', 'کیە',
  'کێ', 'چی', 'بۆم', 'بنووسە', 'بنوسە', 'بڵێ', 'بدە', 'مێژووی', 'مێژوو', 'پوختەی', 'پوختە',
  'هەیە', 'چەندە', 'لەکوێیە', 'کامەیە', 'تکایە', 'ئایا',
  // English conversational fillers
  'what', 'who', 'where', 'when', 'is', 'was', 'are', 'were', 'the', 'a', 'an', 'of', 'in',
  'about', 'tell', 'me', 'history', 'info', 'information', 'summary', 'please', 'find', 'search',
]);

function extractSearchQueryParts(rawQuery) {
  const norm = normalizeKurdishSearchText(rawQuery);
  const cleanedTokens = norm
    .replace(/[()[\]{}«»"'،,.\-–—/:;!؟?\\]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const meaningfulTokens = cleanedTokens.filter(
    (tok) => tok.length >= 2 && !CONVERSATIONAL_STOPWORDS.has(toFlexibleKurdish(tok)) && !CONVERSATIONAL_STOPWORDS.has(tok)
  );

  const effectiveTokens = meaningfulTokens.length > 0 ? meaningfulTokens : cleanedTokens;
  return {
    fullNorm: norm,
    phraseNorm: effectiveTokens.join(' '),
    tokens: effectiveTokens,
  };
}

function scoreFactMatch(fact, queryParts) {
  const { fullNorm, phraseNorm, tokens } = queryParts;
  if (!tokens.length && !fullNorm) return 0;

  const nameNorm = normalizeKurdishSearchText(fact.name);
  const nameFlex = toFlexibleKurdish(nameNorm);
  const descNorm = normalizeKurdishSearchText(fact.desc);
  const descFlex = toFlexibleKurdish(descNorm);
  const metaNorm = normalizeKurdishSearchText(`${fact.eraName} ${fact.region} ${fact.year} ${fact.century}`);
  const metaFlex = toFlexibleKurdish(metaNorm);
  const bodyNorm = normalizeKurdishSearchText(`${fact.fullText} ${fact.additionalNotes}`);
  const bodyFlex = toFlexibleKurdish(bodyNorm);

  const phraseFlex = toFlexibleKurdish(phraseNorm || fullNorm);
  if (!phraseFlex) return 0;

  let score = 0;

  if (nameFlex === phraseFlex || nameFlex === toFlexibleKurdish(fullNorm)) {
    score += 1200;
  } else if (
    nameFlex === `میرنشینی ${phraseFlex}` ||
    nameFlex === `ئیمپراتۆریەتی ${phraseFlex}` ||
    nameFlex === `دەوڵەتی ${phraseFlex}` ||
    nameFlex === `${phraseFlex} principality` ||
    nameFlex === `principality of ${phraseFlex}`
  ) {
    score += 950;
  } else if (nameFlex.startsWith(phraseFlex)) {
    score += 550;
  } else if (nameFlex.includes(phraseFlex)) {
    // Reward tighter, more direct title matches (e.g. "میرنشینی ئەردەڵان" over long ruler subtitles)
    const lengthGap = Math.max(0, nameFlex.length - phraseFlex.length);
    score += 380 + Math.max(0, 120 - lengthGap * 4);
  }

  if (
    (fact.category === 'principality' || fact.tag === 'principality' || fact.category === 'empire' || fact.tag === 'empire') &&
    nameFlex.includes(phraseFlex)
  ) {
    score += 140;
  }

  if (descFlex.includes(phraseFlex)) score += 170;
  if (metaFlex.includes(phraseFlex)) score += 130;
  if (bodyFlex.includes(phraseFlex)) score += 90;

  let matchedTokenCount = 0;
  for (const tok of tokens) {
    const tokFlex = toFlexibleKurdish(tok);
    let tokenHit = false;
    if (nameFlex.includes(tokFlex)) {
      score += 70;
      tokenHit = true;
    }
    if (descFlex.includes(tokFlex)) {
      score += 28;
      tokenHit = true;
    }
    if (metaFlex.includes(tokFlex)) {
      score += 20;
      tokenHit = true;
    }
    if (bodyFlex.includes(tokFlex)) {
      score += 12;
      tokenHit = true;
    }
    if (tokenHit) matchedTokenCount++;
  }

  // Bonus if every meaningful word matched somewhere in the entry
  if (tokens.length > 1 && matchedTokenCount === tokens.length) {
    score += 160;
  }

  // Require at least half of meaningful tokens to match for multi-word queries
  if (tokens.length >= 2 && matchedTokenCount < Math.ceil(tokens.length / 2)) {
    return 0;
  }

  return score;
}

function getCharacterBigrams(str) {
  const s = String(str || '').replace(/\s+/g, '');
  const map = new Map();
  if (s.length < 2) {
    if (s.length === 1) map.set(s, 1);
    return map;
  }
  for (let i = 0; i < s.length - 1; i++) {
    const bg = s.slice(i, i + 2);
    map.set(bg, (map.get(bg) || 0) + 1);
  }
  return map;
}

function diceSimilarity(a, b) {
  const s1 = String(a || '').replace(/\s+/g, '');
  const s2 = String(b || '').replace(/\s+/g, '');
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;
  if (s1.length < 2 || s2.length < 2) {
    return s1 === s2 ? 1 : 0;
  }
  const bg1 = getCharacterBigrams(s1);
  const bg2 = getCharacterBigrams(s2);
  let intersections = 0;
  let total1 = 0;
  let total2 = 0;
  for (const v of bg1.values()) total1 += v;
  for (const v of bg2.values()) total2 += v;
  for (const [k, count1] of bg1.entries()) {
    const count2 = bg2.get(k) || 0;
    if (count2 > 0) intersections += Math.min(count1, count2);
  }
  return (2 * intersections) / (total1 + total2);
}

function boundedLevenshteinDistance(a, b, maxDist = 3) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  if (Math.abs(s1.length - s2.length) > maxDist) return maxDist + 1;
  const prev = Array.from({ length: s2.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s1.length; i++) {
    const curr = [i];
    let rowMin = i;
    for (let j = 1; j <= s2.length; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr.push(val);
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j < prev.length; j++) prev[j] = curr[j];
  }
  return prev[s2.length];
}

function scoreFuzzyFactMatch(fact, queryParts) {
  const { phraseNorm, tokens } = queryParts;
  const qTarget = toFlexibleKurdish(phraseNorm || tokens.join(' ')).trim();
  if (!qTarget || qTarget.length < 2) return 0;

  const nameFlex = toFlexibleKurdish(normalizeKurdishSearchText(fact.name));
  const regionFlex = toFlexibleKurdish(normalizeKurdishSearchText(fact.region));
  const eraFlex = toFlexibleKurdish(normalizeKurdishSearchText(fact.eraName));
  if (!nameFlex) return 0;

  // Compare full query against full title and individual title words
  let bestRatio = diceSimilarity(qTarget, nameFlex);
  const nameWords = nameFlex.split(/\s+/).filter((w) => w.length >= 3);

  for (const nw of nameWords) {
    const sim = diceSimilarity(qTarget, nw);
    if (sim > bestRatio) bestRatio = sim;
    const dist = boundedLevenshteinDistance(qTarget.replace(/\s+/g, ''), nw, 2);
    if (dist <= 2 && Math.max(qTarget.length, nw.length) >= 4) {
      const editRatio = 1 - dist / Math.max(qTarget.length, nw.length);
      if (editRatio > bestRatio) bestRatio = editRatio;
    }
  }

  for (const tok of tokens) {
    const tokFlex = toFlexibleKurdish(tok);
    if (tokFlex.length < 3) continue;
    for (const nw of nameWords) {
      const sim = diceSimilarity(tokFlex, nw);
      if (sim > bestRatio) bestRatio = sim;
      const dist = boundedLevenshteinDistance(tokFlex, nw, 2);
      if (dist <= 2 && Math.max(tokFlex.length, nw.length) >= 4) {
        const editRatio = 1 - dist / Math.max(tokFlex.length, nw.length);
        if (editRatio > bestRatio) bestRatio = editRatio;
      }
    }
  }

  if (regionFlex) {
    bestRatio = Math.max(bestRatio, diceSimilarity(qTarget, regionFlex) * 0.9);
  }
  if (eraFlex) {
    bestRatio = Math.max(bestRatio, diceSimilarity(qTarget, eraFlex) * 0.85);
  }

  if (bestRatio < 0.48) return 0;
  return Math.round(bestRatio * 200);
}

export function buildTopicSummary(fact, lang = 'ckb', maxChars = 440) {
  const full = String(fact?.fullText || '').trim();
  const desc = String(fact?.desc || '').trim();
  const source = full || desc;
  if (!source) {
    return { summary: '', hasMore: false };
  }

  if (source.length <= maxChars) {
    return {
      summary: source,
      hasMore: Boolean(fact?.additionalNotes || full.length > 0),
    };
  }

  const sliced = source.slice(0, maxChars);
  // Prefer ending at sentence punctuation if reasonably close to the end
  const lastPeriod = Math.max(sliced.lastIndexOf('.'), sliced.lastIndexOf('،'), sliced.lastIndexOf('؛'));
  const cutoff =
    lastPeriod > maxChars * 0.6
      ? lastPeriod + 1
      : sliced.lastIndexOf(' ') > maxChars * 0.65
      ? sliced.lastIndexOf(' ')
      : maxChars;

  return {
    summary: `${sliced.slice(0, cutoff).trim()}...`,
    hasMore: true,
  };
}

export function buildTopicWebsiteUrl(origin, topicId, lang = 'ckb') {
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  const langSuffix = lang === 'en' ? '&lang=en' : '';
  return `${cleanOrigin}/?topic=${encodeURIComponent(String(topicId))}${langSuffix}`;
}

export async function searchEncyclopedia(query, options = {}) {
  const { lang = 'auto', limit = 5, env = {}, forceRefresh = false } = options;
  const clampedLimit = Math.max(1, Math.min(20, Number(limit) || 5));
  const resolvedLang = detectQueryLanguage(query, lang);

  const queryParts = extractSearchQueryParts(query);
  if (!queryParts.tokens.length && !queryParts.fullNorm) {
    return { lang: resolvedLang, items: [], totalMatches: 0, fuzzySuggested: false };
  }

  let catalog = await getEncyclopediaCatalog(resolvedLang, env, { forceRefresh });
  let activeLang = resolvedLang;
  let fuzzySuggested = false;

  let scored = catalog
    .map((fact) => ({ fact, score: scoreFactMatch(fact, queryParts) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || (a.fact.num || a.fact.id) - (b.fact.num || b.fact.id));

  // Cross-language fallback if user didn't explicitly force a language and 0 matches found
  let altCatalog = null;
  if (scored.length === 0 && lang === 'auto') {
    const altLang = resolvedLang === 'en' ? 'ckb' : 'en';
    altCatalog = await getEncyclopediaCatalog(altLang, env, { forceRefresh });
    const altScored = altCatalog
      .map((fact) => ({ fact, score: scoreFactMatch(fact, queryParts) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || (a.fact.num || a.fact.id) - (b.fact.num || b.fact.id));

    if (altScored.length > 0) {
      scored = altScored;
      activeLang = altLang;
    }
  }

  // Fuzzy typo-tolerant suggestion pass when exact/token search yields 0 matches
  if (scored.length === 0) {
    const fuzzyPrimary = catalog
      .map((fact) => ({ fact, score: scoreFuzzyFactMatch(fact, queryParts) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || (a.fact.num || a.fact.id) - (b.fact.num || b.fact.id));

    if (fuzzyPrimary.length > 0) {
      scored = fuzzyPrimary;
      fuzzySuggested = true;
    } else if (altCatalog && altCatalog.length > 0) {
      const fuzzyAlt = altCatalog
        .map((fact) => ({ fact, score: scoreFuzzyFactMatch(fact, queryParts) }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score || (a.fact.num || a.fact.id) - (b.fact.num || b.fact.id));
      if (fuzzyAlt.length > 0) {
        scored = fuzzyAlt;
        activeLang = resolvedLang === 'en' ? 'ckb' : 'en';
        fuzzySuggested = true;
      }
    }
  }

  return {
    lang: activeLang,
    fuzzySuggested,
    totalMatches: scored.length,
    items: scored.slice(0, clampedLimit).map((entry) => ({
      ...entry.fact,
      score: entry.score,
    })),
  };
}

export async function getTopicById(topicId, options = {}) {
  const numericId = Number(topicId);
  if (!Number.isFinite(numericId)) return null;
  const { lang = 'ckb', env = {}, forceRefresh = false } = options;
  const normalizedLang = lang === 'en' ? 'en' : 'ckb';
  const catalog = await getEncyclopediaCatalog(normalizedLang, env, { forceRefresh });
  const match = catalog.find((f) => f.id === numericId);
  if (match) return match;
  return fetchFirestoreFactById(numericId, normalizedLang, env);
}

export async function getRandomTopic(options = {}) {
  const { lang = 'ckb', env = {} } = options;
  const normalizedLang = lang === 'en' ? 'en' : 'ckb';
  const catalog = await getEncyclopediaCatalog(normalizedLang, env);
  if (!catalog.length) return null;
  const withText = catalog.filter((f) => f.fullText && f.fullText.length > 40);
  const pool = withText.length > 0 ? withText : catalog;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] || null;
}

export async function getLatestTopics(options = {}) {
  const { lang = 'ckb', limit = 5, env = {} } = options;
  const normalizedLang = lang === 'en' ? 'en' : 'ckb';
  const catalog = await getEncyclopediaCatalog(normalizedLang, env);
  return [...catalog]
    .sort((a, b) => b.id - a.id)
    .slice(0, Math.max(1, Math.min(10, limit)));
}

const UNIFIED_BOT_CATEGORIES = [
  { id: 'all', icon: '🌟', nameCkb: 'هەموو بابەتەکان', nameEn: 'All Topics' },
  { id: 'principality', icon: '👑', nameCkb: 'میرنشین و دەسەڵاتەکان', nameEn: 'Principalities & Empires' },
  { id: 'civilization', icon: '🏺', nameCkb: 'شارستانییەتەکان', nameEn: 'Civilizations' },
  { id: 'leader', icon: '⚔️', nameCkb: 'سەرکردەکان', nameEn: 'Leaders & Rulers' },
  { id: 'scholar', icon: '📜', nameCkb: 'زانا و شاعیر و ئەدیبان', nameEn: 'Scholars & Poets' },
  { id: 'official', icon: '🏛', nameCkb: 'وەزیر و کاربەدەستان', nameEn: 'Ministers & Statesmen' },
  { id: 'other_figure', icon: '✨', nameCkb: 'کەسایەتی تر', nameEn: 'Notable Figures' },
  { id: 'castle', icon: '🏰', nameCkb: 'قەڵاکان', nameEn: 'Castles & Citadels' },
  { id: 'battle', icon: '🛡', nameCkb: 'جەنگ و ڕووداوەکان', nameEn: 'Battles & Events' },
  { id: 'monument', icon: '🗿', nameCkb: 'شوێنەوار', nameEn: 'Archaeological Sites' },
];

const memoryCollectionsCache = new Map();

function resolveCategoryIdForFact(fact, customIdsSet) {
  if (!fact) return 'principality';
  const rawCol = String(fact.collectionId || '').trim();
  if (rawCol && customIdsSet && customIdsSet.has(rawCol)) {
    return rawCol;
  }

  const raw = String(fact.category || fact.tag || fact.collectionId || '').toLowerCase().trim();

  if (
    raw === 'principality' ||
    raw === 'empire' ||
    raw === 'powers' ||
    raw === 'state' ||
    raw === 'میرنشینەکان' ||
    raw === 'میرنشین' ||
    raw === 'ئیمپراتۆرییەتەکان' ||
    raw === 'ئیمپراتۆریەت' ||
    raw === 'دەسەڵات' ||
    raw === 'دەوڵەت' ||
    raw.includes('میرنشین') ||
    raw.includes('ئیمپراتۆریەت')
  ) {
    return 'principality';
  }
  if (raw === 'civilization' || raw === 'culture' || raw === 'شارستانییەتەکان' || raw === 'شارستانییەت') {
    return 'civilization';
  }
  if (
    raw === 'leader' ||
    raw === 'leaders' ||
    raw === 'commander' ||
    raw === 'commanders' ||
    raw === 'سەرکردەکان' ||
    raw === 'سەرکردە' ||
    raw === 'فەرماندە' ||
    raw === 'فەرماندەکان' ||
    raw === 'ڕابەر' ||
    raw === 'ڕابەران' ||
    raw === 'پێشەوا' ||
    raw === 'پێشەوایان'
  ) {
    return 'leader';
  }
  if (
    raw === 'scholar' ||
    raw === 'scholars' ||
    raw === 'زانایان' ||
    raw === 'زانا' ||
    raw === 'زانا و شاعیر و ئەدیبان' ||
    raw === 'شاعیر' ||
    raw === 'شاعیران' ||
    raw === 'ئەدیب' ||
    raw === 'ئەدیبان'
  ) {
    return 'scholar';
  }
  if (
    raw === 'official' ||
    raw === 'officials' ||
    raw === 'minister' ||
    raw === 'ministers' ||
    raw === 'وەزیر و کاربەدەستان' ||
    raw === 'وەزیر' ||
    raw === 'کاربەدەست'
  ) {
    return 'official';
  }
  if (raw === 'castle' || raw === 'capital' || raw === 'قەڵاکان' || raw === 'قەڵا') {
    return 'castle';
  }
  if (
    raw === 'monument' ||
    raw === 'monuments' ||
    raw === 'archaeology' ||
    raw === 'ruins' ||
    raw === 'heritage' ||
    raw === 'شوێنەوار' ||
    raw === 'شوێنەوارەکان' ||
    raw === 'شوێنەواری'
  ) {
    return 'monument';
  }
  if (raw === 'battle' || raw === 'battles' || raw === 'جەنگ و ڕووداوەکان' || raw === 'جەنگ') {
    return 'battle';
  }

  const nameDesc = `${fact.name || ''} ${fact.desc || ''}`.toLowerCase();
  if (
    raw === 'rulers' ||
    raw === 'سەرۆک' ||
    nameDesc.includes('سەرکردە') ||
    nameDesc.includes('فەرماندە') ||
    nameDesc.includes('پێشەوا') ||
    nameDesc.includes('ڕابەر') ||
    nameDesc.includes('مەلیک') ||
    nameDesc.includes('سەرۆک') ||
    nameDesc.includes('قازی محەمەد') ||
    nameDesc.includes('شێخ مەحموود') ||
    nameDesc.includes('شێخ مەحمود') ||
    nameDesc.includes('سەڵاحەدین') ||
    nameDesc.includes('شێخ سەعید') ||
    nameDesc.includes('سەید ڕەزا') ||
    nameDesc.includes('ئیحسان نوری') ||
    nameDesc.includes('سمکۆ') ||
    nameDesc.includes('مستەفا بارزانی') ||
    nameDesc.includes('شێخ عوبەیدوڵڵا') ||
    nameDesc.includes('خان لەپ زێڕین') ||
    nameDesc.includes('بەدرخان پاشا') ||
    nameDesc.includes('پاشای گەورە') ||
    nameDesc.includes('پاشای کۆرە') ||
    nameDesc.includes('کەریم خانی زەند') ||
    nameDesc.includes('جەنەراڵ') ||
    nameDesc.includes('سەردار') ||
    nameDesc.includes('qazi muhammad') ||
    nameDesc.includes('saladin') ||
    nameDesc.includes('sheikh mahmud') ||
    nameDesc.includes('mustafa barzani') ||
    nameDesc.includes('bedirxan') ||
    nameDesc.includes('karim khan zand')
  ) {
    return 'leader';
  }

  return 'other_figure';
}

export async function resolveTopicCategoryId(fact, options = {}) {
  if (!fact) return 'all';
  const { lang = 'ckb', env = {} } = options;
  const normalizedLang = lang === 'en' ? 'en' : 'ckb';
  const rawCol = String(fact.collectionId || '').trim();
  let customIdsSet = null;
  if (rawCol) {
    const cloudCols = await fetchCustomCollectionsFromFirestore(normalizedLang, env).catch(() => []);
    customIdsSet = new Set(
      cloudCols
        .map((c) => String(c?.id || '').trim())
        .filter((id) => id && id.length <= 36)
    );
  }
  return resolveCategoryIdForFact(fact, customIdsSet) || 'all';
}

async function fetchCustomCollectionsFromFirestore(lang = 'ckb', env = {}) {
  const normalizedLang = lang === 'en' ? 'en' : 'ckb';
  const now = Date.now();
  const cached = memoryCollectionsCache.get(normalizedLang);
  if (cached && now - cached.fetchedAt < CATALOG_CACHE_TTL_MS) {
    return cached.items;
  }

  const projectId = env.FIREBASE_PROJECT_ID || FIREBASE_PUBLIC_CONFIG.projectId;
  const databaseId = env.FIREBASE_DATABASE_ID || FIREBASE_PUBLIC_CONFIG.firestoreDatabaseId;
  const apiKey = env.FIREBASE_API_KEY || FIREBASE_PUBLIC_CONFIG.apiKey;
  const appId = env.FIREBASE_APP_ID || FIREBASE_PUBLIC_CONFIG.appId;
  const collectionName = normalizedLang === 'en' ? 'collections_en' : 'collections';

  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents:runQuery?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Firebase-GMPID': appId,
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: collectionName }],
          select: {
            fields: ['id', 'name', 'nameEn', 'isCustom'].map((fieldPath) => ({ fieldPath })),
          },
        },
      }),
    });

    if (!response.ok) {
      return cached?.items || [];
    }

    const rows = await response.json();
    const list = [];
    if (Array.isArray(rows)) {
      for (const row of rows) {
        const docFields = row?.document?.fields;
        if (!docFields) continue;
        const id = decodeFirestoreValue(docFields.id);
        const name = decodeFirestoreValue(docFields.name);
        const nameEn = decodeFirestoreValue(docFields.nameEn);
        if (typeof id === 'string' && id.trim() && typeof name === 'string' && name.trim()) {
          list.push({
            id: id.trim(),
            name: normalizedLang === 'en' ? String(nameEn || name).trim() : String(name).trim(),
          });
        }
      }
    }
    memoryCollectionsCache.set(normalizedLang, { items: list, fetchedAt: now });
    return list;
  } catch {
    return cached?.items || [];
  }
}

export async function getEncyclopediaCategories(options = {}) {
  const { lang = 'ckb', env = {} } = options;
  const normalizedLang = lang === 'en' ? 'en' : 'ckb';
  const [catalog, cloudCollections] = await Promise.all([
    getEncyclopediaCatalog(normalizedLang, env),
    fetchCustomCollectionsFromFirestore(normalizedLang, env),
  ]);

  const baseCategoryMap = new Map();
  UNIFIED_BOT_CATEGORIES.forEach((c) => {
    baseCategoryMap.set(c.id, {
      id: c.id,
      icon: c.icon,
      name: normalizedLang === 'en' ? c.nameEn : c.nameCkb,
      count: 0,
    });
  });

  const customIdsSet = new Set();
  for (const col of cloudCollections) {
    if (baseCategoryMap.has(col.id)) {
      // Allow Firestore collection name overrides if customized
      const existing = baseCategoryMap.get(col.id);
      if (col.name) existing.name = col.name;
    } else if (col.id.length <= 36) {
      customIdsSet.add(col.id);
      baseCategoryMap.set(col.id, {
        id: col.id,
        icon: '📁',
        name: col.name,
        count: 0,
      });
    }
  }

  for (const fact of catalog) {
    const catId = resolveCategoryIdForFact(fact, customIdsSet);
    const entry = baseCategoryMap.get(catId);
    if (entry) entry.count += 1;
  }

  const allEntry = baseCategoryMap.get('all');
  if (allEntry) allEntry.count = catalog.length;

  return Array.from(baseCategoryMap.values()).filter((c) => c.count > 0);
}

export async function getTopicsByCategoryPage(categoryId, options = {}) {
  const { lang = 'ckb', page = 0, pageSize = 8, env = {} } = options;
  const normalizedLang = lang === 'en' ? 'en' : 'ckb';
  const safePageSize = Math.max(4, Math.min(12, Number(pageSize) || 8));

  const [catalog, categories] = await Promise.all([
    getEncyclopediaCatalog(normalizedLang, env),
    getEncyclopediaCategories({ lang: normalizedLang, env }),
  ]);

  const customIdsSet = new Set(
    categories
      .map((c) => c.id)
      .filter((id) => !UNIFIED_BOT_CATEGORIES.some((u) => u.id === id))
  );

  const selectedCategory =
    categories.find((c) => c.id === categoryId) ||
    categories[0] || {
      id: 'all',
      icon: '🌟',
      name: normalizedLang === 'en' ? 'All Topics' : 'هەموو بابەتەکان',
      count: catalog.length,
    };

  const filtered =
    selectedCategory.id === 'all'
      ? catalog
      : catalog.filter((fact) => resolveCategoryIdForFact(fact, customIdsSet) === selectedCategory.id);

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const safePage = Math.max(0, Math.min(totalPages - 1, Number(page) || 0));
  const start = safePage * safePageSize;

  return {
    category: selectedCategory,
    items: filtered.slice(start, start + safePageSize),
    page: safePage,
    totalPages,
    totalItems,
  };
}

function fnv1aHex(str) {
  let hash = 0x811c9dc5;
  const input = String(str || '');
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function extractFacetValue(fact, facetType) {
  const raw = facetType === 'region' ? String(fact?.region || '') : String(fact?.eraName || '');
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  if (!trimmed || trimmed.length < 2) return '';
  return trimmed;
}

export async function getEncyclopediaFacets(options = {}) {
  const { lang = 'ckb', facetType = 'era', env = {} } = options;
  const normalizedLang = lang === 'en' ? 'en' : 'ckb';
  const type = facetType === 'region' ? 'region' : 'era';
  const catalog = await getEncyclopediaCatalog(normalizedLang, env);

  const facetMap = new Map();
  for (const fact of catalog) {
    const label = extractFacetValue(fact, type);
    if (!label) continue;
    const norm = toFlexibleKurdish(normalizeKurdishSearchText(label));
    if (!norm) continue;
    const existing = facetMap.get(norm);
    if (existing) {
      existing.count += 1;
    } else {
      facetMap.set(norm, {
        key: fnv1aHex(`${type}:${norm}`),
        norm,
        name: label,
        count: 1,
      });
    }
  }

  return Array.from(facetMap.values())
    .filter((f) => f.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export async function getTopicsByFacetPage(facetType, facetKey, options = {}) {
  const { lang = 'ckb', page = 0, pageSize = 8, env = {} } = options;
  const normalizedLang = lang === 'en' ? 'en' : 'ckb';
  const type = facetType === 'region' ? 'region' : 'era';
  const safePageSize = Math.max(4, Math.min(12, Number(pageSize) || 8));

  const [catalog, facets] = await Promise.all([
    getEncyclopediaCatalog(normalizedLang, env),
    getEncyclopediaFacets({ lang: normalizedLang, facetType: type, env }),
  ]);

  const selectedFacet = facets.find((f) => f.key === String(facetKey)) || facets[0] || null;
  if (!selectedFacet) {
    return { facet: null, items: [], page: 0, totalPages: 1, totalItems: 0 };
  }

  const filtered = catalog.filter((fact) => {
    const label = extractFacetValue(fact, type);
    if (!label) return false;
    return toFlexibleKurdish(normalizeKurdishSearchText(label)) === selectedFacet.norm;
  });

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const safePage = Math.max(0, Math.min(totalPages - 1, Number(page) || 0));
  const start = safePage * safePageSize;

  return {
    facet: selectedFacet,
    items: filtered.slice(start, start + safePageSize),
    page: safePage,
    totalPages,
    totalItems,
  };
}

export async function getTopicAdjacentNeighbors(topicId, options = {}) {
  const { lang = 'ckb', categoryId = null, env = {} } = options;
  const numericId = Number(topicId);
  if (!Number.isFinite(numericId)) return { prev: null, next: null };

  const normalizedLang = lang === 'en' ? 'en' : 'ckb';
  const catalog = await getEncyclopediaCatalog(normalizedLang, env);
  if (!catalog.length) return { prev: null, next: null };

  let pool = catalog;
  if (categoryId && categoryId !== 'all') {
    const cloudCols = await fetchCustomCollectionsFromFirestore(normalizedLang, env).catch(() => []);
    const customIdsSet = new Set(cloudCols.map((c) => c.id));
    const catPool = catalog.filter((f) => resolveCategoryIdForFact(f, customIdsSet) === categoryId);
    if (catPool.length > 1) pool = catPool;
  }

  const idx = pool.findIndex((f) => f.id === numericId);
  if (idx === -1 || pool.length <= 1) return { prev: null, next: null };

  const prev = pool[(idx - 1 + pool.length) % pool.length];
  const next = pool[(idx + 1) % pool.length];
  return {
    prev: prev && prev.id !== numericId ? prev : null,
    next: next && next.id !== numericId && next.id !== prev?.id ? next : null,
  };
}

