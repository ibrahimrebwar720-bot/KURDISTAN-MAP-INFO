import {
  buildTopicSummary,
  buildTopicWebsiteUrl,
  detectQueryLanguage,
  fetchFirestoreFactById,
  getEncyclopediaCategories,
  getEncyclopediaFacets,
  getLatestTopics,
  getRandomTopic,
  getTopicById,
  getTopicsByCategoryPage,
  getTopicsByFacetPage,
  invalidateCatalogCache,
  resolveSafePublicImageUrl,
  resolveTopicCategoryId,
  searchEncyclopedia,
} from './_encyclopediaSearch.js';

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function escapeTelegramHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeTelegramAttr(text) {
  return escapeTelegramHtml(text).replace(/"/g, '&quot;');
}

function timingSafeEqualString(a, b) {
  const strA = String(a || '');
  const strB = String(b || '');
  const maxLen = Math.max(strA.length, strB.length);
  let diff = strA.length ^ strB.length;
  for (let i = 0; i < maxLen; i++) {
    const codeA = i < strA.length ? strA.charCodeAt(i) : 0;
    const codeB = i < strB.length ? strB.charCodeAt(i) : 0;
    diff |= codeA ^ codeB;
  }
  return diff === 0;
}

export function cleanBotToken(rawToken) {
  return String(rawToken || '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim();
}

export function resolveSiteOrigin(request, env = {}) {
  const configured = String(env.PUBLIC_SITE_URL || '').trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  try {
    const reqUrl = new URL(request.url);
    if (
      reqUrl.origin &&
      reqUrl.origin !== 'null' &&
      !isPreviewAuthGatedOrigin(reqUrl.origin)
    ) {
      return reqUrl.origin.replace(/\/+$/, '');
    }
    const appUrl = String(env.APP_URL || '').trim();
    if (appUrl && /^https:\/\//i.test(appUrl)) {
      return appUrl.replace(/\/+$/, '');
    }
    if (reqUrl.origin && reqUrl.origin !== 'null' && /^https:\/\//i.test(reqUrl.origin)) {
      return reqUrl.origin.replace(/\/+$/, '');
    }
  } catch {
    // ignore URL parse error
  }
  const appUrl = String(env.APP_URL || '').trim();
  if (appUrl && /^https?:\/\//i.test(appUrl)) {
    return appUrl.replace(/\/+$/, '');
  }
  return 'https://kurdistan-info-map.ai.studio';
}

function buildWatermarkedTopicPhotoUrl(origin, topicId, lang = 'ckb') {
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  if (!/^https:\/\//i.test(cleanOrigin) || isPreviewAuthGatedOrigin(cleanOrigin)) {
    return '';
  }
  const normalizedLang = lang === 'en' ? 'en' : 'ckb';
  return `${cleanOrigin}/api/telegram/topic-photo?id=${encodeURIComponent(String(topicId))}&lang=${normalizedLang}`;
}

function formatPublicTopicPayload(fact, lang, origin, score) {
  const { summary, hasMore } = buildTopicSummary(fact, lang, 440);
  const url = buildTopicWebsiteUrl(origin, fact.id, lang);
  const rawImageUrl = fact.imageUrl || '';
  const watermarkedImageUrl = rawImageUrl ? buildWatermarkedTopicPhotoUrl(origin, fact.id, lang) : '';
  return {
    id: fact.id,
    name: fact.name,
    desc: fact.desc,
    summary,
    hasMore,
    eraName: fact.eraName,
    year: fact.year,
    century: fact.century,
    region: fact.region,
    category: fact.category || fact.tag,
    imageUrl: watermarkedImageUrl || rawImageUrl,
    url,
    ...(typeof score === 'number' ? { score } : {}),
  };
}

/**
 * Public read-only JSON search API:
 * GET /api/bot/search?q=...&lang=auto|ckb|en&limit=5
 */
export async function handleBotSearchRequest(request, env = {}) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }

  try {
    const url = new URL(request.url);
    const q = String(url.searchParams.get('q') || '').trim().slice(0, 200);
    const rawLang = String(url.searchParams.get('lang') || 'auto').trim().toLowerCase();
    const langParam = rawLang === 'ckb' || rawLang === 'en' ? rawLang : 'auto';
    const limitParam = Math.max(1, Math.min(15, Number(url.searchParams.get('limit')) || 5));
    const forceRefresh = url.searchParams.get('refresh') === '1';
    const origin = resolveSiteOrigin(request, env);

    if (!q) {
      return jsonResponse(
        {
          ok: false,
          error: 'Missing required query parameter "q".',
        },
        400,
        { 'Access-Control-Allow-Origin': '*' }
      );
    }

    const result = await searchEncyclopedia(q, {
      lang: langParam,
      limit: limitParam,
      env,
      forceRefresh,
    });

    return jsonResponse(
      {
        ok: true,
        query: q,
        lang: result.lang,
        totalMatches: result.totalMatches,
        results: result.items.map((item) => formatPublicTopicPayload(item, result.lang, origin, item.score)),
      },
      200,
      { 'Access-Control-Allow-Origin': '*' }
    );
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Search failed',
      },
      500,
      { 'Access-Control-Allow-Origin': '*' }
    );
  }
}

/**
 * Public read-only single topic API:
 * GET /api/bot/topic?id=123&lang=ckb|en
 */
export async function handleBotTopicRequest(request, env = {}) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }

  try {
    const url = new URL(request.url);
    const id = Number(url.searchParams.get('id'));
    const rawLang = String(url.searchParams.get('lang') || 'ckb').trim().toLowerCase();
    const lang = rawLang === 'en' ? 'en' : 'ckb';
    const origin = resolveSiteOrigin(request, env);

    if (!Number.isFinite(id)) {
      return jsonResponse(
        { ok: false, error: 'Missing or invalid numeric "id" parameter.' },
        400,
        { 'Access-Control-Allow-Origin': '*' }
      );
    }

    const topic = await getTopicById(id, { lang, env });
    if (!topic) {
      return jsonResponse(
        { ok: false, error: 'Topic not found.' },
        404,
        { 'Access-Control-Allow-Origin': '*' }
      );
    }

    return jsonResponse(
      {
        ok: true,
        lang,
        topic: {
          ...formatPublicTopicPayload(topic, lang, origin),
          fullText: topic.fullText,
        },
      },
      200,
      { 'Access-Control-Allow-Origin': '*' }
    );
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Topic lookup failed',
      },
      500,
      { 'Access-Control-Allow-Origin': '*' }
    );
  }
}

const BUTTON_STYLE = {
  PRIMARY: 'primary',
  SUCCESS: 'success',
  DANGER: 'danger',
};

const CATEGORY_STYLE_MAP = {
  all: BUTTON_STYLE.PRIMARY,
  principality: BUTTON_STYLE.PRIMARY,
  civilization: BUTTON_STYLE.SUCCESS,
  leader: BUTTON_STYLE.PRIMARY,
  scholar: BUTTON_STYLE.SUCCESS,
  official: BUTTON_STYLE.PRIMARY,
  other_figure: undefined,
  castle: BUTTON_STYLE.PRIMARY,
  battle: undefined,
  monument: BUTTON_STYLE.SUCCESS,
};

const CATEGORY_ICON_MAP = {
  principality: '👑',
  empire: '👑',
  civilization: '🏺',
  leader: '⚔️',
  scholar: '📜',
  official: '🏛',
  castle: '🏰',
  battle: '🛡',
  monument: '🗿',
  other_figure: '✨',
};

function getTopicButtonIcon(categoryOrTag) {
  const normalized = String(categoryOrTag || '').trim().toLowerCase();
  if (Object.hasOwn(CATEGORY_ICON_MAP, normalized)) {
    return CATEGORY_ICON_MAP[normalized];
  }
  if (normalized.includes('میرنشین') || normalized.includes('ئیمپراتۆری')) return '👑';
  if (normalized.includes('شارستانی')) return '🏺';
  if (normalized.includes('سەرکردە') || normalized.includes('ڕابەر')) return '⚔️';
  if (normalized.includes('زانا') || normalized.includes('شاعیر')) return '📜';
  if (normalized.includes('قەڵا')) return '🏰';
  if (normalized.includes('جەنگ') || normalized.includes('شەڕ')) return '🛡';
  if (normalized.includes('شوێنەوار')) return '🗿';
  return '📌';
}

function getCategoryButtonStyle(categoryKey, index = 0) {
  const normalized = String(categoryKey || '').trim().toLowerCase();
  if (Object.hasOwn(CATEGORY_STYLE_MAP, normalized)) {
    return CATEGORY_STYLE_MAP[normalized];
  }
  // Alternate calmly between Royal Blue, Emerald, and Frosted Glass (no harsh red in browse lists)
  const cycle = [BUTTON_STYLE.PRIMARY, BUTTON_STYLE.SUCCESS, undefined];
  return cycle[Math.abs(Number(index) || 0) % cycle.length];
}

function styledButton(base, style) {
  return style ? { ...base, style } : base;
}

function buildNavFooterRow(lang, backCallback) {
  const isEn = lang === 'en';
  return [
    {
      text: isEn ? '🔙 Back' : '🔙 گەڕانەوە',
      callback_data: backCallback,
    },
    {
      text: isEn ? '🏠 Home' : '🏠 سەرەتا',
      callback_data: 'home',
    },
  ];
}

function getConfiguredOwnerIds(env = {}) {
  const raw = String(env.OWNER_ID ?? env.Owner_id ?? env.TELEGRAM_OWNER_ID ?? '').trim();
  if (!raw) return new Set();
  return new Set(
    raw
      .split(',')
      .map((part) => part.trim())
      .filter((part) => /^-?\d+$/.test(part))
  );
}

function isBotOwner(userId, env = {}) {
  if (userId == null) return false;
  const ownerIds = getConfiguredOwnerIds(env);
  if (ownerIds.size === 0) return false;
  return ownerIds.has(String(userId));
}

function getEnvAdminPasscode(env = {}) {
  return String(
    env.ADMIN_PASSCODE ??
      env.Admin_Passcode ??
      env.Admin_passcode ??
      env.admin_passcode ??
      env.TELEGRAM_ADMIN_PASSCODE ??
      ''
  ).trim();
}

function stripButtonStyles(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const rows = payload?.reply_markup?.inline_keyboard;
  if (!Array.isArray(rows)) return payload;
  return {
    ...payload,
    reply_markup: {
      ...payload.reply_markup,
      inline_keyboard: rows.map((row) =>
        Array.isArray(row)
          ? row.map((btn) => {
              if (!btn || typeof btn !== 'object' || !('style' in btn)) return btn;
              const { style: _removed, ...rest } = btn;
              return rest;
            })
          : row
      ),
    },
  };
}

function stripEffectId(payload) {
  if (!payload || typeof payload !== 'object' || !('message_effect_id' in payload)) return payload;
  const { message_effect_id: _removed, ...rest } = payload;
  return rest;
}

const FREE_EFFECT_IDS = {
  CONFETTI: '5159385139981059251',
  FIRE: '5104841245755180586',
};

async function sendBotChatAction(botToken, chatId, action = 'typing') {
  if (!botToken || chatId == null) return;
  try {
    await fetch(`https://api.telegram.org/bot${botToken}/sendChatAction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, action }),
    });
  } catch {
    // ignore non-critical chat action errors
  }
}

async function sendMessageReaction(botToken, chatId, messageId, emoji = '⚡') {
  if (!botToken || chatId == null || !messageId) return;
  try {
    await fetch(`https://api.telegram.org/bot${botToken}/setMessageReaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        reaction: [{ type: 'emoji', emoji }],
      }),
    });
  } catch {
    // ignore non-critical reaction errors
  }
}

export async function callTelegramApi(botToken, method, payload) {
  const send = async (bodyPayload) => {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload),
    });
    try {
      const json = await res.json();
      if (!json.ok && !json.error_code && res.status >= 400) {
        json.error_code = res.status;
      }
      return json;
    } catch {
      return { ok: false, error_code: res.status, description: `HTTP ${res.status}` };
    }
  };

  let currentPayload = payload;
  let data = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    data = await send(currentPayload);
    if (data?.ok) return data;

    // Handle Telegram flood control (429 Too Many Requests) cleanly
    if (data?.error_code === 429) {
      const retryAfterSec = Math.min(Math.max(Number(data?.parameters?.retry_after || 1), 1), 8);
      await new Promise((resolve) => setTimeout(resolve, retryAfterSec * 1000));
      continue;
    }

    const desc = String(data?.description || '');
    let retried = false;
    if (currentPayload?.reply_markup?.inline_keyboard && /\bstyle\b/i.test(desc)) {
      currentPayload = stripButtonStyles(currentPayload);
      retried = true;
    }
    if ('message_effect_id' in (currentPayload || {}) && /\beffect/i.test(desc)) {
      currentPayload = stripEffectId(currentPayload);
      retried = true;
    }
    if (!retried) break;
  }

  return data;
}

const telegramWatermarkFileIdCache = new Map();
const MAX_WATERMARK_FILE_ID_CACHE = 250;
const WATERMARK_FILE_ID_CACHE_PREFIX = 'wm_v3:';

function getCachedWatermarkedFileId(rawPhotoUrl) {
  if (!rawPhotoUrl) return null;
  return telegramWatermarkFileIdCache.get(`${WATERMARK_FILE_ID_CACHE_PREFIX}${rawPhotoUrl}`) || null;
}

function setCachedWatermarkedFileId(rawPhotoUrl, fileId) {
  if (!rawPhotoUrl || !fileId) return;
  const cacheKey = `${WATERMARK_FILE_ID_CACHE_PREFIX}${rawPhotoUrl}`;
  if (telegramWatermarkFileIdCache.size >= MAX_WATERMARK_FILE_ID_CACHE && !telegramWatermarkFileIdCache.has(cacheKey)) {
    const oldestKey = telegramWatermarkFileIdCache.keys().next().value;
    if (oldestKey) telegramWatermarkFileIdCache.delete(oldestKey);
  }
  telegramWatermarkFileIdCache.set(cacheKey, fileId);
}

function extractLargestTelegramPhotoFileId(result) {
  const photos = result?.result?.photo;
  if (!Array.isArray(photos) || photos.length === 0) return null;
  const largest = photos[photos.length - 1];
  return typeof largest?.file_id === 'string' && largest.file_id ? largest.file_id : null;
}

async function callTelegramPhotoUpload(
  botToken,
  payload,
  imageBuffer,
  filename = 'kurdistan-info-map.jpg',
  contentType = 'image/jpeg'
) {
  const buildFormData = (bodyPayload) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(bodyPayload || {})) {
      if (v === undefined || v === null || k === 'photo') continue;
      if (typeof v === 'object') {
        form.append(k, JSON.stringify(v));
      } else {
        form.append(k, String(v));
      }
    }
    const bytes =
      imageBuffer instanceof Uint8Array
        ? new Uint8Array(imageBuffer.buffer, imageBuffer.byteOffset, imageBuffer.byteLength)
        : new Uint8Array(imageBuffer);
    const blob = new Blob([bytes], { type: contentType });
    form.append('photo', blob, filename);
    return form;
  };

  const send = async (bodyPayload) => {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
      method: 'POST',
      body: buildFormData(bodyPayload),
    });
    try {
      const json = await res.json();
      if (!json.ok && !json.error_code && res.status >= 400) {
        json.error_code = res.status;
      }
      return json;
    } catch {
      return { ok: false, error_code: res.status, description: `HTTP ${res.status}` };
    }
  };

  let currentPayload = payload;
  let data = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    data = await send(currentPayload);
    if (data?.ok) return data;

    if (data?.error_code === 429) {
      const retryAfterSec = Math.min(Math.max(Number(data?.parameters?.retry_after || 1), 1), 8);
      await new Promise((resolve) => setTimeout(resolve, retryAfterSec * 1000));
      continue;
    }

    const desc = String(data?.description || '');
    let retried = false;
    if (currentPayload?.reply_markup?.inline_keyboard && /\bstyle\b/i.test(desc)) {
      currentPayload = stripButtonStyles(currentPayload);
      retried = true;
    }
    if ('message_effect_id' in (currentPayload || {}) && /\beffect/i.test(desc)) {
      currentPayload = stripEffectId(currentPayload);
      retried = true;
    }
    if (!retried) break;
  }

  return data;
}

async function sendWatermarkedPhotoToChat(botToken, payload, env = {}) {
  const rawPhotoUrl = typeof payload?.photo === 'string' ? payload.photo.trim() : '';
  const processor = typeof env?.WATERMARK_PHOTO_PROCESSOR === 'function' ? env.WATERMARK_PHOTO_PROCESSOR : null;

  if (rawPhotoUrl && processor) {
    const cachedFileId = getCachedWatermarkedFileId(rawPhotoUrl);
    if (cachedFileId) {
      const cachedRes = await callTelegramApi(botToken, 'sendPhoto', {
        ...payload,
        photo: cachedFileId,
      });
      if (cachedRes?.ok) {
        return cachedRes;
      }
      const errDesc = String(cachedRes?.description || '');
      if (!/bot was blocked|chat not found|user is deactivated|kicked|forbidden/i.test(errDesc)) {
        telegramWatermarkFileIdCache.delete(`${WATERMARK_FILE_ID_CACHE_PREFIX}${rawPhotoUrl}`);
      } else {
        return cachedRes;
      }
    }

    try {
      const processed = await processor(rawPhotoUrl);
      if (processed?.buffer) {
        const uploadRes = await callTelegramPhotoUpload(
          botToken,
          payload,
          processed.buffer,
          processed.filename || 'kurdistan-info-map.jpg',
          processed.contentType || 'image/jpeg'
        );
        const newFileId = extractLargestTelegramPhotoFileId(uploadRes);
        if (uploadRes?.ok && newFileId) {
          setCachedWatermarkedFileId(rawPhotoUrl, newFileId);
        }
        if (uploadRes?.ok) {
          return uploadRes;
        }
        console.warn(
          '[Watermark] Telegram sendPhoto upload rejected:',
          uploadRes?.error_code,
          uploadRes?.description || 'Unknown error'
        );
        return uploadRes;
      }
      console.warn('[Watermark] Processor returned null for image URL:', rawPhotoUrl);
      return { ok: false, description: 'Watermark processor could not prepare photo.' };
    } catch (err) {
      console.warn('[Watermark] Watermarked upload error:', err);
      return { ok: false, description: err instanceof Error ? err.message : 'Watermark error' };
    }
  }

  return callTelegramApi(botToken, 'sendPhoto', payload);
}

const textEncoder = new TextEncoder();
function fitCallbackData(candidate, fallback) {
  if (textEncoder.encode(candidate).length <= 64) return candidate;
  if (fallback && textEncoder.encode(fallback).length <= 64) return fallback;
  return candidate.slice(0, 32);
}

const searchHistoryCache = new Map();
function saveSearchHistory(queryText, lang) {
  const sid = Math.random().toString(36).slice(2, 9);
  searchHistoryCache.set(sid, { queryText, lang });
  if (searchHistoryCache.size > 150) {
    const oldestKey = searchHistoryCache.keys().next().value;
    if (oldestKey) searchHistoryCache.delete(oldestKey);
  }
  return sid;
}

function resolveBackTargetString(backTarget, lang) {
  if (backTarget && textEncoder.encode(backTarget).length <= 64) {
    return backTarget;
  }
  return `menu:${lang}`;
}

function richBlockquote(rawHtmlContent, expandable = false) {
  if (!rawHtmlContent) return '';
  return expandable
    ? `<blockquote expandable>${rawHtmlContent}</blockquote>`
    : `<blockquote>${rawHtmlContent}</blockquote>`;
}

const BOT_ROAD_NOISE_RE = /\b(road|rd|street|st|avenue|ave|highway|hwy|route|rte|lane|ln|boulevard|blvd|drive|dr|way)\b|شەقام|ڕێگا|جادە/i;

function extractCleanBotLocation(fact) {
  const cleanFirstSegment = (raw) => {
    const trimmed = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!trimmed) return '';
    const segments = trimmed
      .split(/[,،|/]/)
      .map((s) => s.trim())
      .filter((s) => s && !BOT_ROAD_NOISE_RE.test(s) && !/^\d+$/.test(s));
    return segments[0] || '';
  };

  const regionClean = cleanFirstSegment(fact?.region);
  if (regionClean) return regionClean;
  return cleanFirstSegment(fact?.desc);
}

function buildRichMetaLine(fact) {
  const metaParts = [];
  if (fact.year) metaParts.push(`📅 ${escapeTelegramHtml(fact.year)}`);
  else if (fact.century) metaParts.push(`📅 ${escapeTelegramHtml(fact.century)}`);
  const cleanLocation = extractCleanBotLocation(fact);
  if (cleanLocation) metaParts.push(`📍 ${escapeTelegramHtml(cleanLocation)}`);
  return metaParts.join(' · ');
}

function buildTopicCaptionAndKeyboard(
  fact,
  lang,
  origin,
  extraMatches = [],
  backTarget = null,
  isPhotoCaption = false,
  options = {}
) {
  const isEn = lang === 'en';
  const directUrl = buildTopicWebsiteUrl(origin, fact.id, lang);
  const resolvedBack = resolveBackTargetString(backTarget, lang);
  const metaLine = buildRichMetaLine(fact);
  const headerLines = [`📌 <b>${escapeTelegramHtml(fact.name)}</b>`];
  if (metaLine) {
    headerLines.push(metaLine);
  }

  const maxSummaryLen = isPhotoCaption ? 340 : 680;
  const { summary } = buildTopicSummary(fact, lang, maxSummaryLen);

  // Safely build summary blockquote without ever slicing inside an open HTML tag
  const buildTextWithSummary = (rawSummary) => {
    const bodyLines = [...headerLines];
    if (rawSummary) {
      const expandable = !isPhotoCaption && rawSummary.length > 260;
      bodyLines.push('', richBlockquote(escapeTelegramHtml(rawSummary), expandable));
    }
    bodyLines.push(
      '',
      `🔗 <a href="${escapeTelegramAttr(directUrl)}">${isEn ? 'Read full historical record' : 'خوێندنەوەی تەواوی بابەت لە وێبسایت'}</a>`
    );
    return bodyLines.join('\n');
  };

  let trimmedSummary = summary || '';
  let text = buildTextWithSummary(trimmedSummary);
  if (isPhotoCaption) {
    for (let guard = 0; guard < 5 && text.length > 1005 && trimmedSummary.length > 30; guard++) {
      const excess = text.length - 980;
      const nextLen = Math.max(25, trimmedSummary.length - Math.max(20, excess));
      trimmedSummary = `${trimmedSummary.slice(0, nextLen).trim()}...`;
      text = buildTextWithSummary(trimmedSummary);
    }
    if (text.length > 1018) {
      trimmedSummary = '';
      text = buildTextWithSummary('');
    }
  }

  const inlineKeyboard = [
    [
      {
        text: isEn ? '📖 Read Full Website' : '📖 خوێندنەوە لە وێبسایت',
        url: directUrl,
        style: BUTTON_STYLE.SUCCESS,
      },
      options?.showBookmark !== false
        ? styledButton(
            {
              text: options?.isSaved
                ? isEn
                  ? '✅ Saved'
                  : '✅ پاشەکەوتکراوە'
                : isEn
                ? '⭐ Save'
                : '⭐ پاشەکەوت',
              callback_data: fitCallbackData(`bm:t:${lang}:${fact.id}`, `bm:list:${lang}:0`),
            },
            options?.isSaved ? BUTTON_STYLE.SUCCESS : undefined
          )
        : null,
    ].filter(Boolean),
  ];

  const alternatives = extraMatches.filter((m) => m.id !== fact.id).slice(0, 3);
  if (alternatives.length > 0) {
    const altSuffix = resolvedBack.startsWith('sr:') ? `:${resolvedBack}` : '';
    alternatives.forEach((alt, idx) => {
      const icon = getTopicButtonIcon(alt.category || alt.tag);
      const label = alt.name.length > 38 ? `${alt.name.slice(0, 36)}…` : alt.name;
      inlineKeyboard.push([
        styledButton(
          {
            text: `${icon} ${label}`,
            callback_data: fitCallbackData(
              `tp:${lang}:${alt.id}${altSuffix}`,
              `tp:${lang}:${alt.id}`
            ),
          },
          idx % 2 === 0 ? BUTTON_STYLE.PRIMARY : undefined
        ),
      ]);
    });
  }

  inlineKeyboard.push([
    {
      text: isEn ? '📚 Topics List' : '📚 لیستی بابەتەکان',
      style: BUTTON_STYLE.PRIMARY,
      callback_data: `cats:${lang}`,
    },
    {
      text: isEn ? '🎲 Random Topic' : '🎲 بابەتی هەڕەمەکی',
      style: BUTTON_STYLE.SUCCESS,
      callback_data: `random:${lang}`,
    },
  ]);

  inlineKeyboard.push(buildNavFooterRow(lang, resolvedBack));

  return { text, directUrl, inlineKeyboard };
}

async function sendOrEditMessage(botToken, chatId, text, inlineKeyboard, editTarget, extraOptions = {}) {
  if (editTarget && editTarget.isTextMessage && editTarget.messageId) {
    const edited = await callTelegramApi(botToken, 'editMessageText', {
      chat_id: chatId,
      message_id: editTarget.messageId,
      text,
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: inlineKeyboard },
      ...extraOptions,
    });
    if (edited?.ok || String(edited?.description || '').includes('message is not modified')) {
      return edited;
    }
  }

  return callTelegramApi(botToken, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: inlineKeyboard },
    ...extraOptions,
  });
}

async function sendTopicCardToChat(
  botToken,
  chatId,
  fact,
  lang,
  origin,
  extraMatches = [],
  backTarget = null,
  editTarget = null,
  effectId = null,
  cardOptions = {}
) {
  let isSaved = Boolean(cardOptions?.isSaved);
  if (!cardOptions?.isSaved && cardOptions?.store?.isBookmarked && cardOptions?.userId != null) {
    try {
      isSaved = await cardOptions.store.isBookmarked(cardOptions.userId, fact.id);
    } catch {
      isSaved = false;
    }
  }

  const env = cardOptions?.env || {};
  const hasValidImageUrl = typeof fact.imageUrl === 'string' && /^https?:\/\//i.test(fact.imageUrl);
  const willUseEditText = Boolean(editTarget && editTarget.isTextMessage && editTarget.messageId);
  const shouldSendPhoto = hasValidImageUrl;

  const { text, inlineKeyboard } = buildTopicCaptionAndKeyboard(
    fact,
    lang,
    origin,
    extraMatches,
    backTarget,
    shouldSendPhoto,
    {
      isSaved,
      showBookmark: cardOptions?.showBookmark !== false && Number(chatId) > 0,
    }
  );

  const isPrivateChat = Number(chatId) > 0;
  const effectOptions = effectId && isPrivateChat ? { message_effect_id: effectId } : {};

  if (shouldSendPhoto) {
    await sendBotChatAction(botToken, chatId, 'upload_photo');
    const photoResult = await sendWatermarkedPhotoToChat(
      botToken,
      {
        chat_id: chatId,
        photo: fact.imageUrl,
        caption: text,
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: inlineKeyboard },
        ...effectOptions,
      },
      env
    );
    if (photoResult?.ok) {
      return photoResult;
    }
  }

  // Fallback to clean text card if photo could not be delivered (never send raw image as a link preview).
  if (willUseEditText) {
    return sendOrEditMessage(botToken, chatId, text, inlineKeyboard, editTarget, {
      disable_web_page_preview: true,
    });
  }

  return sendOrEditMessage(botToken, chatId, text, inlineKeyboard, null, {
    disable_web_page_preview: true,
    ...effectOptions,
  });
}

async function sendBilingualHome(botToken, chatId, origin, editTarget = null) {
  const text = [
    '🗺 <b>Kurdistan Historical Map Bot</b>',
    '<i>بۆتی نەخشەی مێژوویی کوردستان</i>',
    '✦ ━━━━━━━━━━━━━━ ✦',
    '',
    richBlockquote(
      '<b>🇬🇧 English</b>\nWelcome! Explore Kurdish principalities, ancient civilizations, historical leaders, castles, and battles.'
    ),
    '',
    richBlockquote(
      '<b>☀️ کوردی (سۆرانی)</b>\nبەخێربێیت! لە ڕێگەی ئەم بۆتەوە بگەڕێ بەدوای مێژوو، میرنشینەکان، کەسایەتی، قەڵا و شوێنەوارەکانی کوردستاندا.'
    ),
    '',
    '👇 <i>Choose your language below · لە خوارەوە زمانێک هەڵبژێرە:</i>',
  ].join('\n');

  const inlineKeyboard = [
    [
      {
        text: '☀️ کوردی (سۆرانی)',
        style: BUTTON_STYLE.SUCCESS,
        callback_data: 'menu:ckb',
      },
      {
        text: '🇬🇧 English',
        style: BUTTON_STYLE.PRIMARY,
        callback_data: 'menu:en',
      },
    ],
    [
      {
        text: '📖 ڕێنمایی / Help',
        callback_data: 'help:ckb:home:h',
      },
      {
        text: '🌐 وێبسایت / Website',
        url: origin,
      },
    ],
  ];

  const isFreshPrivateStart = !editTarget && Number(chatId) > 0;
  return sendOrEditMessage(botToken, chatId, text, inlineKeyboard, editTarget, {
    disable_web_page_preview: true,
    ...(isFreshPrivateStart ? { message_effect_id: FREE_EFFECT_IDS.CONFETTI } : {}),
  });
}

async function sendLanguageMenu(botToken, chatId, lang, origin, editTarget = null, isOwner = false) {
  const isEn = lang === 'en';
  const text = isEn
    ? [
        '🗺 <b>Kurdistan Historical Map Bot</b>',
        '<i>Interactive Historical Encyclopedia</i>',
        '✦ ━━━━━━━━━━━━━━ ✦',
        '',
        richBlockquote(
          '🔎 <b>Quick Search</b>\nType any name, principality, ancient site, city, or battle:\n<code>Baban</code> · <code>Ardalan</code> · <code>Shanidar</code> · <code>Saladin</code>'
        ),
        '',
        '👇 <i>Or open a section using the buttons below:</i>',
      ].join('\n')
    : [
        '🗺 <b>بۆتی نەخشەی مێژوویی کوردستان</b>',
        '<i>ئێنسایکلۆپیدیای کارلێکەری مێژوویی</i>',
        '✦ ━━━━━━━━━━━━━━ ✦',
        '',
        richBlockquote(
          '🔎 <b>گەڕانی خێرا</b>\nناوی هەر میرنشین، کەسایەتی، شوێنەوار، شار یان ڕووداوێک بنووسە:\n<code>بابان</code> · <code>ئەردەڵان</code> · <code>شانەدەر</code> · <code>قازی محەمەد</code>'
        ),
        '',
        '👇 <i>یان لە بەشەکانی خوارەوە یەکێک هەڵبژێرە:</i>',
      ].join('\n');

  const inlineKeyboard = [
    [
      {
        text: isEn ? '📚 Topics List' : '📚 لیستی بابەتەکان',
        style: BUTTON_STYLE.PRIMARY,
        callback_data: `cats:${lang}`,
      },
      {
        text: isEn ? '⭐ Saved Topics' : '⭐ دڵخوازەکان',
        callback_data: `bm:list:${lang}:0`,
      },
    ],
    [
      {
        text: isEn ? '🎲 Random Topic' : '🎲 بابەتی هەڕەمەکی',
        style: BUTTON_STYLE.SUCCESS,
        callback_data: `random:${lang}`,
      },
      {
        text: isEn ? '🆕 Latest Topics' : '🆕 نوێترین بابەتەکان',
        style: BUTTON_STYLE.PRIMARY,
        callback_data: `latest:${lang}`,
      },
    ],
    [
      {
        text: isEn ? '📖 Help' : '📖 ڕێنمایی',
        callback_data: `help:${lang}:home`,
      },
      {
        text: isEn ? '🌍 Language' : '🌍 زمان',
        callback_data: `langs:${lang}`,
      },
    ],
  ];

  const bottomActionRow = [
    {
      text: isEn ? '🌐 Open Website' : '🌐 کردنەوەی وێبسایت',
      style: BUTTON_STYLE.SUCCESS,
      url: isEn ? `${origin}/?lang=en` : origin,
    },
  ];
  if (isOwner) {
    bottomActionRow.push({
      text: isEn ? '📊 Stats' : '📊 ئامار',
      callback_data: `stats:${lang}`,
    });
  }
  inlineKeyboard.push(bottomActionRow);

  if (Number(chatId) > 0 && /^https:\/\//i.test(origin)) {
    inlineKeyboard.push([
      {
        text: isEn ? '🗺 Open Interactive Map' : '🗺 کردنەوەی نەخشەی کارلێکەر',
        style: BUTTON_STYLE.PRIMARY,
        web_app: { url: `${origin}/?telegram=1${isEn ? '&lang=en' : ''}` },
      },
    ]);
  }

  inlineKeyboard.push([
    {
      text: isEn ? '🔙 Switch Language' : '🔙 گۆڕینی زمان',
      callback_data: 'home',
    },
  ]);

  return sendOrEditMessage(botToken, chatId, text, inlineKeyboard, editTarget, {
    disable_web_page_preview: true,
  });
}

async function sendRichHelpMenu(
  botToken,
  chatId,
  lang,
  editTarget = null,
  section = 'home',
  fromHome = false,
  isOwner = false
) {
  const isEn = lang === 'en';
  const sections = isEn
    ? {
        commands: {
          title: '⌨️ Commands',
          body: `<b>Bot commands</b>\n\n<code>/start</code> — Welcome &amp; language\n<code>/help</code> — Bot help\n<code>/list</code> — Browse topics by category\n<code>/random</code> — Random topic\n<code>/latest</code> — Latest topics\n<code>/lang</code> or <code>/language</code> — Choose language${isOwner ? '\n<code>/stats</code> — Owner user &amp; group counts' : ''}`,
        },
      }
    : {
        commands: {
          title: '⌨️ فەرمانەکان',
          body: `<b>فەرمانەکانی بۆت</b>\n\n<code>/start</code> — بەخێرهاتن و زمان\n<code>/help</code> — ڕێنمایی بۆت\n<code>/list</code> — لیستی بابەتەکان بەپێی پۆلێن\n<code>/random</code> — بابەتی هەڕەمەکی\n<code>/latest</code> — نوێترین بابەتەکان\n<code>/lang</code> یان <code>/language</code> — هەڵبژاردنی زمان${isOwner ? '\n<code>/stats</code> — ژمارەی بەکارهێنەر و گرووپەکان (تایبەت بە خاوەن)' : ''}`,
        },
      };

  const safeSection = Object.hasOwn(sections, section) ? section : 'home';
  const homeSuffix = fromHome ? ':h' : '';
  const buttons = [];

  if (safeSection === 'home') {
    buttons.push(
      [
        {
          text: isEn ? '📚 Topics List' : '📚 لیستی بابەتەکان',
          style: BUTTON_STYLE.PRIMARY,
          callback_data: `cats:${lang}`,
        },
        {
          text: isEn ? '🎲 Random Topic' : '🎲 هەڕەمەکی',
          style: BUTTON_STYLE.SUCCESS,
          callback_data: `random:${lang}`,
        },
      ],
      [
        {
          text: sections.commands.title,
          callback_data: `help:${lang}:commands${homeSuffix}`,
        },
        {
          text: isEn ? '🌍 Language' : '🌍 زمان',
          callback_data: `langs:${lang}:help`,
        },
      ]
    );
    if (isOwner) {
      buttons.push([
        {
          text: isEn ? '📊 Stats' : '📊 ئامار',
          callback_data: `stats:${lang}:help`,
        },
      ]);
    }
  } else if (safeSection === 'commands') {
    const cmdRow = [
      {
        text: isEn ? '🌍 Language' : '🌍 زمان',
        style: BUTTON_STYLE.PRIMARY,
        callback_data: `langs:${lang}:help`,
      },
    ];
    if (isOwner) {
      cmdRow.push({
        text: isEn ? '📊 Stats' : '📊 ئامار',
        callback_data: `stats:${lang}:help`,
      });
    }
    buttons.push(cmdRow);
  }

  const backTarget =
    safeSection === 'home'
      ? fromHome
        ? 'home'
        : `menu:${lang}`
      : `help:${lang}:home${homeSuffix}`;

  buttons.push(buildNavFooterRow(lang, backTarget));

  const text =
    safeSection === 'home'
      ? isEn
        ? [
            '📖 <b>Kurdistan Historical Map Bot — Help</b>',
            '<i>Quick Navigation &amp; Commands</i>',
            '',
            richBlockquote(
              'Choose an option below to view bot commands, browse historical topics, or change language.'
            ),
          ].join('\n')
        : [
            '📖 <b>بۆتی نەخشەی مێژوویی کوردستان — ڕێنمایی</b>',
            '<i>بەشە سەرەکییەکان و فەرمانەکان</i>',
            '',
            richBlockquote(
              'لە خوارەوە دەتوانیت فەرمانەکانی بۆت ببینیت، لیستی بابەتەکان بکەیتەوە یان زمان بگۆڕیت.'
            ),
          ].join('\n')
      : [
          `<b>${sections[safeSection].title}</b>`,
          '',
          richBlockquote(sections[safeSection].body),
        ].join('\n');

  return sendOrEditMessage(botToken, chatId, text, buttons, editTarget, {
    disable_web_page_preview: true,
  });
}

async function sendLanguageSelector(botToken, chatId, editTarget = null, currentLang = 'ckb', originScreen = 'menu') {
  const isEn = currentLang === 'en';
  const activeBadge = currentLang === 'en' ? '🇬🇧 English' : '☀️ کوردی (سۆرانی)';
  const text = [
    '🌍 <b>Language Settings / ڕێکخستنی زمان</b>',
    '',
    richBlockquote(`<b>Active / زمانی ئێستا:</b> ${activeBadge}`),
    '',
    '👇 <i>Select your preferred language · زمانێک هەڵبژێرە:</i>',
  ].join('\n');
  const backTarget = originScreen === 'help' ? `help:${currentLang}:home` : `menu:${currentLang}`;
  const buttons = [
    [
      styledButton(
        {
          text: `${currentLang === 'ckb' ? '✅ ' : ''}☀️ کوردی (سۆرانی)`,
          callback_data: 'setlang:ckb',
        },
        currentLang === 'ckb' ? BUTTON_STYLE.SUCCESS : BUTTON_STYLE.PRIMARY
      ),
      styledButton(
        {
          text: `${currentLang === 'en' ? '✅ ' : ''}🇬🇧 English`,
          callback_data: 'setlang:en',
        },
        currentLang === 'en' ? BUTTON_STYLE.SUCCESS : BUTTON_STYLE.PRIMARY
      ),
    ],
    buildNavFooterRow(currentLang, backTarget),
  ];
  return sendOrEditMessage(botToken, chatId, text, buttons, editTarget, {
    disable_web_page_preview: true,
  });
}

async function sendOwnerOnlyDeniedMessage(botToken, chatId, lang, editTarget = null) {
  const isEn = lang === 'en';
  const text = isEn
    ? [
        '⛔ <b>Owner Access Required</b>',
        '',
        richBlockquote('The bot statistics command and button are restricted exclusively to the bot owner.'),
      ].join('\n')
    : [
        '⛔ <b>تەنها بۆ خاوەنی بۆت</b>',
        '',
        richBlockquote('بەشی ئامار و فەرمانی <code>/stats</code> تەنها لەلایەن خاوەنی بۆتەوە بەکاردەهێنرێت.'),
      ].join('\n');

  const buttons = [buildNavFooterRow(lang, `menu:${lang}`)];

  return sendOrEditMessage(botToken, chatId, text, buttons, editTarget, {
    disable_web_page_preview: true,
  });
}

async function sendStatsMessage(botToken, chatId, lang, store, editTarget = null, originScreen = 'menu') {
  const isEn = lang === 'en';
  const backTarget = originScreen === 'help' ? `help:${lang}:home` : `menu:${lang}`;
  const navKeyboard = [
    [
      {
        text: isEn ? '🔄 Refresh Stats' : '🔄 نوێکردنەوەی ئامار',
        style: BUTTON_STYLE.PRIMARY,
        callback_data: `stats:${lang}:${originScreen}`,
      },
    ],
    buildNavFooterRow(lang, backTarget),
  ];

  if (!store?.getStats) {
    return sendOrEditMessage(
      botToken,
      chatId,
      isEn
        ? '📊 Server database store is not connected yet.'
        : '📊 بنکەی زانیاریی سێرڤەر هێشتا نەبەستراوەتەوە.',
      navKeyboard,
      editTarget,
      { disable_web_page_preview: true }
    );
  }
  let stats;
  try {
    stats = await store.getStats();
  } catch (error) {
    console.error('Telegram stats lookup failed:', error);
    return sendOrEditMessage(
      botToken,
      chatId,
      isEn ? '📊 Server database is currently unavailable.' : '📊 بنکەی زانیاریی سێرڤەر لە ئێستادا بەردەست نییە.',
      navKeyboard,
      editTarget,
      { disable_web_page_preview: true }
    );
  }
  const groupCount = Number(stats.groups ?? stats.chats ?? 0);
  const active7d = Number(stats.activeUsers7d ?? 0);
  const blockedUsers = Number(stats.blockedUsers ?? 0);
  const ckbUsers = Number(stats.ckbUsers ?? 0);
  const enUsers = Number(stats.enUsers ?? 0);
  const totalBookmarks = Number(stats.totalBookmarks ?? 0);
  const totalBroadcasts = Number(stats.totalBroadcasts ?? 0);
  const lastB = stats.lastBroadcast;

  const statLines = isEn
    ? [
        `👤 Users: <b>${stats.users}</b> (7d active: <b>${active7d}</b> · Blocked: <b>${blockedUsers}</b>)`,
        `🌐 Languages: ☀️ CKB <b>${ckbUsers}</b> · 🇬🇧 EN <b>${enUsers}</b>`,
        `👥 Groups: <b>${groupCount}</b> · ⭐ Bookmarks: <b>${totalBookmarks}</b>`,
        `📣 Broadcasts sent: <b>${totalBroadcasts}</b>`,
      ]
    : [
        `👤 بەکارهێنەران: <b>${stats.users}</b> (چالاکی ٧ ڕۆژ: <b>${active7d}</b> · بلۆک: <b>${blockedUsers}</b>)`,
        `🌐 زمانەکان: ☀️ کوردی <b>${ckbUsers}</b> · 🇬🇧 ئینگلیزی <b>${enUsers}</b>`,
        `👥 گرووپەکان: <b>${groupCount}</b> · ⭐ دڵخوازەکان: <b>${totalBookmarks}</b>`,
        `📣 بڵاوکردنەوەکان: <b>${totalBroadcasts}</b>`,
      ];

  if (lastB?.fact_id) {
    const sentSum = Number(lastB.sent_users || 0) + Number(lastB.sent_groups || 0);
    statLines.push(
      isEn
        ? `🕒 Last broadcast: Topic #<b>${lastB.fact_id}</b> (Delivered: <b>${sentSum}</b>)`
        : `🕒 دوایین بڵاوکردنەوە: بابەت #<b>${lastB.fact_id}</b> (گەیشتووە بە: <b>${sentSum}</b>)`
    );
  }

  return sendOrEditMessage(
    botToken,
    chatId,
    isEn
      ? [
          '📊 <b>Bot Live Analytics</b>',
          '<i>Owner Dashboard · Server Database</i>',
          '✦ ━━━━━━━━━━━━━━ ✦',
          '',
          richBlockquote(statLines.join('\n')),
        ].join('\n')
      : [
          '📊 <b>ئاماری زیندووی بۆت</b>',
          '<i>داشبۆردی خاوەنی بۆت · بنکەی زانیاریی سێرڤەر</i>',
          '✦ ━━━━━━━━━━━━━━ ✦',
          '',
          richBlockquote(statLines.join('\n')),
        ].join('\n'),
    navKeyboard,
    editTarget,
    { disable_web_page_preview: true }
  );
}

async function getStoredLanguage(store, userId, chatId, fallback = 'ckb') {
  if (!store?.getLanguage) return fallback;
  try {
    return (await store.getLanguage(userId, chatId)) === 'en' ? 'en' : 'ckb';
  } catch (error) {
    console.error('Telegram language lookup failed:', error);
    return fallback;
  }
}

async function sendCategoriesMenu(botToken, chatId, lang, origin, env, editTarget = null) {
  const isEn = lang === 'en';
  const categories = await getEncyclopediaCategories({ lang, env });

  if (!categories.length) {
    return sendLanguageMenu(botToken, chatId, lang, origin, editTarget);
  }

  const allCategory = categories.find((c) => c.id === 'all');
  const totalCount = allCategory?.count || 0;
  const text = isEn
    ? [
        '📚 <b>Topics List &amp; Categories</b>',
        '<i>Browse the historical archive</i>',
        '',
        richBlockquote(
          `📂 Categories: <b>${categories.length}</b> · 📌 Topics: <b>${totalCount}</b>\nTap any category below to view its topics:`
        ),
      ].join('\n')
    : [
        '📚 <b>لیستی بابەتەکان بەپێی پۆلێن</b>',
        '<i>گەڕان بەناو ئەرشیفی مێژووییدا</i>',
        '',
        richBlockquote(
          `📂 پۆلێنەکان: <b>${categories.length}</b> · 📌 بابەتەکان: <b>${totalCount}</b>\nپۆلێنێک هەڵبژێرە بۆ بینینی بابەتەکانی ناوی:`
        ),
      ].join('\n');

  const featuredAll = categories.find((c) => c.id === 'all');
  const otherCats = categories.filter((c) => c.id !== 'all');
  const buttons = [];

  if (featuredAll) {
    const allLabel = `${featuredAll.icon || '🌟'} ${featuredAll.name} (${featuredAll.count})`;
    buttons.push([
      {
        text: allLabel.length > 56 ? `${allLabel.slice(0, 54)}…` : allLabel,
        style: BUTTON_STYLE.PRIMARY,
        callback_data: `cat:${lang}:all:0`,
      },
    ]);
  }

  buttons.push([
    {
      text: isEn ? '📍 By Region' : '📍 بەپێی ناوچە',
      style: BUTTON_STYLE.PRIMARY,
      callback_data: `facets:${lang}:region:0`,
    },
  ]);

  for (let i = 0; i < otherCats.length; i += 2) {
    const pair = otherCats.slice(i, i + 2);
    buttons.push(
      pair.map((cat, offset) => {
        const safeCatId = String(cat.id || 'all').slice(0, 32);
        const maxNameLen = pair.length === 2 ? 20 : 48;
        const cleanName =
          cat.name.length > maxNameLen ? `${cat.name.slice(0, maxNameLen - 1)}…` : cat.name;
        const label = `${cat.icon || '📁'} ${cleanName} (${cat.count})`;
        return styledButton(
          {
            text: label,
            callback_data: fitCallbackData(`cat:${lang}:${safeCatId}:0`, `cat:${lang}:all:0`),
          },
          getCategoryButtonStyle(cat.id, i + offset)
        );
      })
    );
  }

  buttons.push(buildNavFooterRow(lang, `menu:${lang}`));

  return sendOrEditMessage(botToken, chatId, text, buttons, editTarget, {
    disable_web_page_preview: true,
  });
}

async function sendFacetsMenu(botToken, chatId, lang, facetType, page, origin, env, editTarget = null) {
  const isEn = lang === 'en';
  const type = facetType === 'region' ? 'region' : 'era';
  const typeShort = type === 'region' ? 'r' : 'e';
  const facets = await getEncyclopediaFacets({ lang, facetType: type, env });

  if (!facets.length) {
    return sendCategoriesMenu(botToken, chatId, lang, origin, env, editTarget);
  }

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(facets.length / pageSize));
  const safePage = Math.max(0, Math.min(totalPages - 1, Number(page) || 0));
  const slice = facets.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const title =
    type === 'region'
      ? isEn
        ? '📍 <b>Browse by Historical Region</b>'
        : '📍 <b>گەڕان بەپێی ناوچە مێژووییەکان</b>'
      : isEn
      ? '🕰 <b>Browse by Historical Era</b>'
      : '🕰 <b>گەڕان بەپێی سەردەمە مێژووییەکان</b>';

  const text = [
    title,
    '✦ ━━━━━━━━━━━━━━ ✦',
    '',
    richBlockquote(
      isEn
        ? `📄 Page <b>${safePage + 1}</b> of <b>${totalPages}</b> · Total: <b>${facets.length}</b> groups\nSelect one below:`
        : `📄 لاپەڕە <b>${safePage + 1}</b> لە <b>${totalPages}</b> · کۆی گشتی: <b>${facets.length}</b> بەش\nیەکێک لە خوارەوە هەڵبژێرە:`
    ),
  ].join('\n');

  const buttons = [];
  for (let i = 0; i < slice.length; i += 2) {
    const pair = slice.slice(i, i + 2);
    buttons.push(
      pair.map((item, offset) => {
        const icon = type === 'region' ? '📍' : '🕰';
        const maxLen = pair.length === 2 ? 18 : 42;
        const cleanName = item.name.length > maxLen ? `${item.name.slice(0, maxLen - 1)}…` : item.name;
        return styledButton(
          {
            text: `${icon} ${cleanName} (${item.count})`,
            callback_data: `ft:${lang}:${typeShort}:${item.key}:0`,
          },
          (i + offset) % 2 === 0 ? BUTTON_STYLE.PRIMARY : BUTTON_STYLE.SUCCESS
        );
      })
    );
  }

  const navRow = [];
  if (safePage > 0) {
    navRow.push({
      text: isEn ? '⬅️ Previous' : '⬅️ پێشوو',
      callback_data: `facets:${lang}:${type}:${safePage - 1}`,
    });
  }
  if (safePage < totalPages - 1) {
    navRow.push({
      text: isEn ? 'Next ➡️' : 'دواتر ➡️',
      style: BUTTON_STYLE.SUCCESS,
      callback_data: `facets:${lang}:${type}:${safePage + 1}`,
    });
  }
  if (navRow.length > 0) buttons.push(navRow);

  buttons.push(buildNavFooterRow(lang, `cats:${lang}`));

  return sendOrEditMessage(botToken, chatId, text, buttons, editTarget, {
    disable_web_page_preview: true,
  });
}

async function sendFacetTopicsPage(botToken, chatId, lang, facetType, facetKey, page, origin, env, editTarget = null) {
  const isEn = lang === 'en';
  const type = facetType === 'region' || facetType === 'r' ? 'region' : 'era';
  const typeShort = type === 'region' ? 'r' : 'e';
  const result = await getTopicsByFacetPage(type, facetKey, {
    lang,
    page,
    pageSize: 8,
    env,
  });

  if (!result.facet || !result.items.length) {
    return sendFacetsMenu(botToken, chatId, lang, type, 0, origin, env, editTarget);
  }

  const { facet, items, totalPages, totalItems } = result;
  const currentPage = result.page;
  const icon = type === 'region' ? '📍' : '🕰';

  const lines = [
    `${icon} <b>${escapeTelegramHtml(facet.name)}</b>`,
    '✦ ━━━━━━━━━━━━━━ ✦',
    '',
    richBlockquote(
      isEn
        ? `📄 Page <b>${currentPage + 1}</b> of <b>${totalPages}</b> · 📌 Total: <b>${totalItems}</b> topics`
        : `📄 لاپەڕە <b>${currentPage + 1}</b> لە <b>${totalPages}</b> · 📌 کۆی گشتی: <b>${totalItems}</b> بابەت`
    ),
    '',
    isEn ? '👇 <i>Tap any topic below to open it:</i>' : '👇 <i>هەر بابەتێک دابگریت پوختەکەیت بۆ دەکاتەوە:</i>',
  ];

  const buttons = items.map((item, idx) => {
    const topicIcon = getTopicButtonIcon(item.category || item.tag);
    const label = item.name.length > 46 ? `${item.name.slice(0, 44)}…` : item.name;
    return [
      styledButton(
        {
          text: `${topicIcon} ${label}`,
          callback_data: fitCallbackData(
            `tp:${lang}:${item.id}:f:${typeShort}:${facet.key}:${currentPage}`,
            `tp:${lang}:${item.id}`
          ),
        },
        idx % 2 === 0 ? BUTTON_STYLE.PRIMARY : undefined
      ),
    ];
  });

  const navRow = [];
  if (currentPage > 0) {
    navRow.push({
      text: isEn ? '⬅️ Previous' : '⬅️ پێشوو',
      callback_data: `ft:${lang}:${typeShort}:${facet.key}:${currentPage - 1}`,
    });
  }
  if (currentPage < totalPages - 1) {
    navRow.push({
      text: isEn ? 'Next ➡️' : 'دواتر ➡️',
      style: BUTTON_STYLE.SUCCESS,
      callback_data: `ft:${lang}:${typeShort}:${facet.key}:${currentPage + 1}`,
    });
  }
  if (navRow.length > 0) buttons.push(navRow);

  buttons.push(buildNavFooterRow(lang, `facets:${lang}:${type}:0`));

  return sendOrEditMessage(botToken, chatId, lines.join('\n'), buttons, editTarget, {
    disable_web_page_preview: true,
  });
}

async function sendBookmarksMenu(botToken, chatId, userId, lang, page, store, editTarget = null) {
  const isEn = lang === 'en';
  const savedItems = (await store?.listBookmarks?.(userId, 40).catch(() => [])) || [];

  if (!savedItems.length) {
    const emptyText = isEn
      ? [
          '⭐ <b>Saved Topics (Bookmarks)</b>',
          '✦ ━━━━━━━━━━━━━━ ✦',
          '',
          richBlockquote(
            'You have no saved topics yet.\nOpen any historical topic and tap <b>⭐ Save</b> to keep it here for quick reading.'
          ),
        ].join('\n')
      : [
          '⭐ <b>دڵخوازەکان (بابەتە پاشەکەوتکراوەکان)</b>',
          '✦ ━━━━━━━━━━━━━━ ✦',
          '',
          richBlockquote(
            'هێشتا هیچ بابەتێکت پاشەکەوت نەکردووە.\nهەر بابەتێکی مێژوویی دەکەیتەوە، دوگمەی <b>⭐ پاشەکەوت</b> دابگرە تا لێرە بۆت کۆببێتەوە.'
          ),
        ].join('\n');

    return sendOrEditMessage(
      botToken,
      chatId,
      emptyText,
      [
        [
          {
            text: isEn ? '📚 Browse Topics' : '📚 گەڕان لە بابەتەکان',
            style: BUTTON_STYLE.PRIMARY,
            callback_data: `cats:${lang}`,
          },
          {
            text: isEn ? '🎲 Random Topic' : '🎲 بابەتی هەڕەمەکی',
            style: BUTTON_STYLE.SUCCESS,
            callback_data: `random:${lang}`,
          },
        ],
        buildNavFooterRow(lang, `menu:${lang}`),
      ],
      editTarget,
      { disable_web_page_preview: true }
    );
  }

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(savedItems.length / pageSize));
  const safePage = Math.max(0, Math.min(totalPages - 1, Number(page) || 0));
  const slice = savedItems.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const lines = [
    isEn ? '⭐ <b>Your Saved Topics</b>' : '⭐ <b>بابەتە دڵخوازەکانت</b>',
    '✦ ━━━━━━━━━━━━━━ ✦',
    '',
    richBlockquote(
      isEn
        ? `📄 Page <b>${safePage + 1}</b> of <b>${totalPages}</b> · 📌 Saved: <b>${savedItems.length}</b>`
        : `📄 لاپەڕە <b>${safePage + 1}</b> لە <b>${totalPages}</b> · 📌 پاشەکەوتکراو: <b>${savedItems.length}</b>`
    ),
    '',
    isEn ? '👇 <i>Tap any saved topic below to open it:</i>' : '👇 <i>هەر بابەتێک دابگریت دەیکاتەوە:</i>',
  ];

  const buttons = slice.map((item, idx) => {
    const label = (item.factName || `#${item.factId}`).slice(0, 44);
    const targetLang = item.lang === 'en' ? 'en' : lang;
    return [
      styledButton(
        {
          text: `⭐ ${label}`,
          callback_data: `tp:${targetLang}:${item.factId}:bm:${safePage}`,
        },
        idx % 2 === 0 ? BUTTON_STYLE.PRIMARY : undefined
      ),
    ];
  });

  const navRow = [];
  if (safePage > 0) {
    navRow.push({
      text: isEn ? '⬅️ Previous' : '⬅️ پێشوو',
      callback_data: `bm:list:${lang}:${safePage - 1}`,
    });
  }
  if (safePage < totalPages - 1) {
    navRow.push({
      text: isEn ? 'Next ➡️' : 'دواتر ➡️',
      style: BUTTON_STYLE.SUCCESS,
      callback_data: `bm:list:${lang}:${safePage + 1}`,
    });
  }
  if (navRow.length > 0) buttons.push(navRow);

  buttons.push(buildNavFooterRow(lang, `menu:${lang}`));

  return sendOrEditMessage(botToken, chatId, lines.join('\n'), buttons, editTarget, {
    disable_web_page_preview: true,
  });
}

async function sendCategoryTopicsPage(botToken, chatId, lang, catId, page, origin, env, editTarget = null) {
  const isEn = lang === 'en';
  const result = await getTopicsByCategoryPage(catId, {
    lang,
    page,
    pageSize: 8,
    env,
  });

  const { category, items, totalPages, totalItems } = result;
  const currentPage = result.page;

  if (!items.length) {
    return sendCategoriesMenu(botToken, chatId, lang, origin, env, editTarget);
  }

  const lines = [
    `${category.icon || '📂'} <b>${escapeTelegramHtml(category.name)}</b>`,
    '✦ ━━━━━━━━━━━━━━ ✦',
    '',
    richBlockquote(
      isEn
        ? `📄 Page <b>${currentPage + 1}</b> of <b>${totalPages}</b> · 📌 Total: <b>${totalItems}</b> topics`
        : `📄 لاپەڕە <b>${currentPage + 1}</b> لە <b>${totalPages}</b> · 📌 کۆی گشتی: <b>${totalItems}</b> بابەت`
    ),
    '',
    isEn ? '👇 <i>Tap any topic below to read its rich summary card:</i>' : '👇 <i>هەر بابەتێک دابگریت کارتی پوختەکەیت بۆ دەکاتەوە:</i>',
  ];

  const safeCatId = String(category.id || 'all').slice(0, 26);

  const buttons = items.map((item, idx) => {
    const yearHint = item.year || item.century ? ` (${item.year || item.century})` : '';
    const icon = getTopicButtonIcon(item.category || item.tag || category.id);
    const fullLabel = `${icon} ${item.name}${yearHint}`;
    const btnText = fullLabel.length > 52 ? `${icon} ${item.name.slice(0, 46)}…` : fullLabel;
    return [
      styledButton(
        {
          text: btnText,
          callback_data: fitCallbackData(
            `tp:${lang}:${item.id}:c:${safeCatId}:${currentPage}`,
            `tp:${lang}:${item.id}:cats`
          ),
        },
        idx % 2 === 0 ? BUTTON_STYLE.PRIMARY : undefined
      ),
    ];
  });

  const navRow = [];
  if (currentPage > 0) {
    navRow.push({
      text: isEn ? '⬅️ Previous' : '⬅️ پێشوو',
      callback_data: fitCallbackData(`cat:${lang}:${safeCatId}:${currentPage - 1}`, `cats:${lang}`),
    });
  }
  if (currentPage < totalPages - 1) {
    navRow.push({
      text: isEn ? 'Next ➡️' : 'دواتر ➡️',
      style: BUTTON_STYLE.SUCCESS,
      callback_data: fitCallbackData(`cat:${lang}:${safeCatId}:${currentPage + 1}`, `cats:${lang}`),
    });
  }
  if (navRow.length > 0) {
    buttons.push(navRow);
  }

  buttons.push(buildNavFooterRow(lang, `cats:${lang}`));

  return sendOrEditMessage(botToken, chatId, lines.join('\n'), buttons, editTarget, {
    disable_web_page_preview: true,
  });
}

async function handleQueryTextForChat(
  botToken,
  chatId,
  queryText,
  langHint,
  origin,
  env,
  editTarget = null,
  cardOptions = {}
) {
  const effectiveLang = langHint === 'en' || langHint === 'ckb' ? langHint : detectQueryLanguage(queryText, 'auto');
  const searchResult = await searchEncyclopedia(queryText, {
    lang: langHint || 'auto',
    limit: 5,
    env,
  });

  const activeLang = searchResult.lang || effectiveLang;
  const isEn = activeLang === 'en';
  const items = searchResult.items || [];

  if (items.length === 0) {
    const noResultText = isEn
      ? [
          `🔍 <b>No exact match for "${escapeTelegramHtml(queryText)}"</b>`,
          '',
          richBlockquote(
            'Try a shorter keyword such as <code>Baban</code>, <code>Shanidar</code>, or <code>Ardalan</code>, or browse categories below.'
          ),
        ].join('\n')
      : [
          `🔍 <b>هیچ بابەتێک بۆ «${escapeTelegramHtml(queryText)}» نەدۆزرایەوە</b>`,
          '',
          richBlockquote(
            'وشەیەکی سادەتر بنووسە وەک <code>بابان</code>، <code>شانەدەر</code> یان <code>ئەردەڵان</code>، یان لە خوارەوە یەکێک هەڵبژێرە.'
          ),
        ].join('\n');

    return sendOrEditMessage(
      botToken,
      chatId,
      noResultText,
      [
        [
          {
            text: isEn ? '📚 Topics List' : '📚 لیستی بابەتەکان',
            style: BUTTON_STYLE.PRIMARY,
            callback_data: `cats:${activeLang}`,
          },
          {
            text: isEn ? '🎲 Random Topic' : '🎲 بابەتی هەڕەمەکی',
            style: BUTTON_STYLE.SUCCESS,
            callback_data: `random:${activeLang}`,
          },
        ],
        buildNavFooterRow(activeLang, `menu:${activeLang}`),
      ],
      editTarget,
      { disable_web_page_preview: true }
    );
  }

  const sid = saveSearchHistory(queryText, activeLang);
  const top = items[0];
  const second = items[1];
  const isClearWinner =
    !editTarget &&
    !searchResult.fuzzySuggested &&
    (items.length === 1 ||
      top.score >= 380 ||
      (second && top.score >= second.score * 1.65));

  if (isClearWinner) {
    return sendTopicCardToChat(
      botToken,
      chatId,
      top,
      activeLang,
      origin,
      items.slice(1),
      `sr:${sid}`,
      null,
      null,
      { ...cardOptions, env }
    );
  }

  const resultRows = [];
  const buttons = [];
  items.forEach((item, idx) => {
    const yearTag = item.year || item.century ? ` <i>(${escapeTelegramHtml(item.year || item.century)})</i>` : '';
    resultRows.push(`${idx + 1}. <b>${escapeTelegramHtml(item.name)}</b>${yearTag}`);
    const label = item.name.length > 42 ? `${item.name.slice(0, 40)}…` : item.name;
    const icon = getTopicButtonIcon(item.category || item.tag);
    buttons.push([
      styledButton(
        {
          text: `${icon} ${label}`,
          callback_data: fitCallbackData(
            `tp:${activeLang}:${item.id}:sr:${sid}`,
            `tp:${activeLang}:${item.id}`
          ),
        },
        idx % 2 === 0 ? BUTTON_STYLE.PRIMARY : undefined
      ),
    ]);
  });

  const headerLine = searchResult.fuzzySuggested
    ? isEn
      ? `✨ <b>Closest Matches for "${escapeTelegramHtml(queryText)}"</b>\n<i>No exact spelling found — did you mean one of these?</i>`
      : `✨ <b>نزیکترین ئەنجام بۆ «${escapeTelegramHtml(queryText)}»</b>\n<i>ڕێنووسی تەواو نەدۆزرایەوە، مەبەستت کام لەمانەیە؟</i>`
    : isEn
    ? `🔎 <b>Search Results for "${escapeTelegramHtml(queryText)}"</b> (${searchResult.totalMatches})`
    : `🔎 <b>ئەنجامی گەڕان بۆ «${escapeTelegramHtml(queryText)}»</b> (${searchResult.totalMatches})`;

  const lines = [
    headerLine,
    '',
    richBlockquote(resultRows.join('\n')),
    '',
    isEn ? '👇 <i>Choose a topic below to open its full card:</i>' : '👇 <i>یەکێک لە خوارەوە هەڵبژێرە بۆ بینینی کارتی بابەتەکە:</i>',
  ];

  buttons.push(buildNavFooterRow(activeLang, `menu:${activeLang}`));

  return sendOrEditMessage(botToken, chatId, lines.join('\n'), buttons, editTarget, {
    disable_web_page_preview: true,
  });
}

async function handleLatestForChat(botToken, chatId, lang, origin, env, editTarget = null) {
  const isEn = lang === 'en';
  const latest = await getLatestTopics({ lang, limit: 5, env });
  if (!latest.length) {
    return sendLanguageMenu(botToken, chatId, lang, origin, editTarget);
  }
  const latestRows = [];
  const buttons = [];
  latest.forEach((item, idx) => {
    const yearTag = item.year || item.century ? ` <i>(${escapeTelegramHtml(item.year || item.century)})</i>` : '';
    latestRows.push(`${idx + 1}. <b>${escapeTelegramHtml(item.name)}</b>${yearTag}`);
    const label = item.name.length > 42 ? `${item.name.slice(0, 40)}…` : item.name;
    const icon = getTopicButtonIcon(item.category || item.tag);
    buttons.push([
      styledButton(
        {
          text: `${icon} ${label}`,
          callback_data: `tp:${lang}:${item.id}:l`,
        },
        idx % 2 === 0 ? BUTTON_STYLE.PRIMARY : undefined
      ),
    ]);
  });

  const lines = [
    isEn ? '🆕 <b>Latest Historical Topics</b>' : '🆕 <b>نوێترین بابەتە مێژووییەکان</b>',
    '✦ ━━━━━━━━━━━━━━ ✦',
    '',
    richBlockquote(latestRows.join('\n')),
    '',
    isEn ? '👇 <i>Tap any entry below to read it:</i>' : '👇 <i>هەر بابەتێک دابگریت پوختەکەیت بۆ دەکاتەوە:</i>',
  ];

  buttons.push(buildNavFooterRow(lang, `menu:${lang}`));

  return sendOrEditMessage(botToken, chatId, lines.join('\n'), buttons, editTarget, {
    disable_web_page_preview: true,
  });
}

export async function resolveEffectiveWebhookSecret(env = {}) {
  const explicit = String(env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  if (explicit) return explicit;
  const botToken = cleanBotToken(env.TELEGRAM_BOT_TOKEN);
  if (!botToken) return '';
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(botToken),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    textEncoder.encode('kurdistan-info-map-webhook-secret-v1')
  );
  return toHex(new Uint8Array(sig)).slice(0, 48);
}

/**
 * Telegram Bot Webhook Handler:
 * POST /api/telegram/webhook
 */
export async function handleTelegramWebhookRequest(request, env = {}) {
  const isInternalPolling = Boolean(env.INTERNAL_POLLING_DISPATCH);
  const webhookSecret = await resolveEffectiveWebhookSecret(env);
  if (!isInternalPolling && webhookSecret) {
    const incomingSecret = request.headers.get('x-telegram-bot-api-secret-token') || '';
    if (!timingSafeEqualString(incomingSecret, webhookSecret)) {
      return jsonResponse({ ok: false, error: 'Unauthorized webhook secret.' }, 401);
    }
  }

  const botToken = cleanBotToken(env.TELEGRAM_BOT_TOKEN);
  if (!botToken) {
    return jsonResponse(
      { ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured on the server.' },
      500
    );
  }

  let update;
  try {
    update = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON update body.' }, 400);
  }

  if (!update || typeof update !== 'object') {
    return jsonResponse({ ok: true });
  }

  const origin = resolveSiteOrigin(request, env);
  const store = env.TELEGRAM_STORE || null;
  try {
    await store?.recordUpdate?.(update);
  } catch (error) {
    console.error('Telegram profile persistence failed:', error);
  }

  try {
    // 1. Handle Inline Queries (@BotName query in any chat)
    if (update.inline_query && update.inline_query.id) {
      const iqId = update.inline_query.id;
      const iqQuery = String(update.inline_query.query || '').trim();

      let lang = 'ckb';
      let items = [];
      if (iqQuery) {
        const res = await searchEncyclopedia(iqQuery, { lang: 'auto', limit: 8, env });
        lang = res.lang;
        items = res.items;
      } else {
        items = await getLatestTopics({ lang: 'ckb', limit: 6, env });
      }

      const inlineResults = items.map((fact) => {
        const isEn = lang === 'en';
        const { summary } = buildTopicSummary(fact, lang, 420);
        const directUrl = buildTopicWebsiteUrl(origin, fact.id, lang);
        const metaLine = buildRichMetaLine(fact);
        const msgLines = [`📌 <b>${escapeTelegramHtml(fact.name)}</b>`];
        if (metaLine) {
          msgLines.push(metaLine);
        }
        if (summary) msgLines.push('', richBlockquote(escapeTelegramHtml(summary)));

        const watermarkedPhotoUrl = fact.imageUrl
          ? buildWatermarkedTopicPhotoUrl(origin, fact.id, lang)
          : '';
        const cachedWatermarkedFileId = fact.imageUrl
          ? getCachedWatermarkedFileId(fact.imageUrl)
          : null;

        const replyMarkup = {
          inline_keyboard: [
            [
              {
                text: isEn ? '📖 Read Full Details on Website' : '📖 خوێندنەوەی تەواو لە وێبسایت',
                style: BUTTON_STYLE.SUCCESS,
                url: directUrl,
              },
            ],
          ],
        };

        // Send topics with images as native Telegram photos (never as link previews).
        if (cachedWatermarkedFileId || watermarkedPhotoUrl) {
          const { summary: shortSummary } = buildTopicSummary(fact, lang, 280);
          const buildPhotoCaption = (rawSummary) => {
            const captionLines = [`📌 <b>${escapeTelegramHtml(fact.name)}</b>`];
            if (metaLine) captionLines.push(metaLine);
            if (rawSummary) captionLines.push('', richBlockquote(escapeTelegramHtml(rawSummary)));
            return captionLines.join('\n');
          };
          let photoCaptionSummary = shortSummary || '';
          let caption = buildPhotoCaption(photoCaptionSummary);
          for (let guard = 0; guard < 5 && caption.length > 1005 && photoCaptionSummary.length > 30; guard++) {
            const excess = caption.length - 980;
            const nextLen = Math.max(25, photoCaptionSummary.length - Math.max(20, excess));
            photoCaptionSummary = `${photoCaptionSummary.slice(0, nextLen).trim()}...`;
            caption = buildPhotoCaption(photoCaptionSummary);
          }
          if (caption.length > 1018) {
            caption = buildPhotoCaption('');
          }

          if (cachedWatermarkedFileId) {
            return {
              type: 'photo',
              id: `${lang}_${fact.id}`,
              photo_file_id: cachedWatermarkedFileId,
              title: fact.name,
              description: fact.desc || summary.slice(0, 110),
              caption,
              parse_mode: 'HTML',
              reply_markup: replyMarkup,
            };
          }

          return {
            type: 'photo',
            id: `${lang}_${fact.id}`,
            photo_url: watermarkedPhotoUrl,
            thumbnail_url: watermarkedPhotoUrl,
            title: fact.name,
            description: fact.desc || summary.slice(0, 110),
            caption,
            parse_mode: 'HTML',
            reply_markup: replyMarkup,
          };
        }

        return {
          type: 'article',
          id: `${lang}_${fact.id}`,
          title: fact.name,
          description: fact.desc || summary.slice(0, 110),
          input_message_content: {
            message_text: msgLines.join('\n'),
            parse_mode: 'HTML',
            disable_web_page_preview: true,
          },
          reply_markup: replyMarkup,
        };
      });

      await callTelegramApi(botToken, 'answerInlineQuery', {
        inline_query_id: iqId,
        results: inlineResults,
        cache_time: 120,
        is_personal: false,
      });

      return jsonResponse({ ok: true });
    }

    // 2. Handle Inline Button Callbacks (CallbackQuery -> editMessageText + answerCallbackQuery)
    if (update.callback_query && update.callback_query.id) {
      const cq = update.callback_query;
      const cqId = cq.id;
      const chatId = cq.message?.chat?.id;
      const editTarget = {
        messageId: cq.message?.message_id,
        isTextMessage: Boolean(cq.message?.text && !cq.message?.photo),
      };
      const data = String(cq.data || '');
      const parts = data.split(':');
      const action = parts[0];
      const callbackUserId = cq.from?.id;
      const ownerAccess = isBotOwner(callbackUserId, env);

      let callbackNotice = '';
      let callbackShowAlert = false;

      try {
        if (chatId) {
          if (action === 'home') {
            await sendBilingualHome(botToken, chatId, origin, editTarget);
          } else if (action === 'menu' || action === 'start' || action === 'setlang') {
            const lang = parts[1] === 'en' ? 'en' : 'ckb';
            try {
              await store?.setLanguage?.(callbackUserId, chatId, lang);
            } catch (error) {
              console.error('Telegram language persistence failed:', error);
            }
            if (action === 'setlang' || action === 'menu') {
              callbackNotice = lang === 'en' ? '🇬🇧 English selected' : '☀️ کوردیی سۆرانی هەڵبژێردرا';
            }
            if (action === 'start' && Number(parts[2]) === 1) {
              await sendRichHelpMenu(botToken, chatId, lang, editTarget, 'home', false, ownerAccess);
            } else {
              await sendLanguageMenu(botToken, chatId, lang, origin, editTarget, ownerAccess);
            }
          } else if (action === 'langs' || action === 'lang') {
            const explicitLang = parts[1] === 'en' || parts[1] === 'ckb' ? parts[1] : null;
            const lang = explicitLang || (await getStoredLanguage(store, callbackUserId, chatId));
            const originScreen = parts[2] === 'help' ? 'help' : 'menu';
            await sendLanguageSelector(botToken, chatId, editTarget, lang, originScreen);
          } else if (action === 'help') {
            const lang = parts[1] === 'en' ? 'en' : 'ckb';
            const section = parts[2] || 'home';
            const fromHome = parts[3] === 'h';
            await sendRichHelpMenu(botToken, chatId, lang, editTarget, section, fromHome, ownerAccess);
          } else if (action === 'stats') {
            const explicitLang = parts[1] === 'en' || parts[1] === 'ckb' ? parts[1] : null;
            const lang = explicitLang || (await getStoredLanguage(store, callbackUserId, chatId));
            if (!ownerAccess) {
              callbackNotice =
                lang === 'en'
                  ? '⛔ This section is restricted to the bot owner.'
                  : '⛔ ئەم بەشە تەنها بۆ خاوەنی بۆت بەردەستە.';
              callbackShowAlert = true;
            } else {
              const originScreen = parts[2] === 'help' ? 'help' : 'menu';
              await sendStatsMessage(botToken, chatId, lang, store, editTarget, originScreen);
            }
          } else if (action === 'topic' || action === 'tp') {
            const lang = parts[1] === 'en' ? 'en' : 'ckb';
            const id = Number(parts[2]);
            let backTarget = `menu:${lang}`;
            if (parts[3] === 'c' && parts[4]) {
              backTarget = `cat:${lang}:${parts[4]}:${Number(parts[5]) || 0}`;
            } else if (parts[3] === 'f' && parts[4] && parts[5]) {
              backTarget = `ft:${lang}:${parts[4]}:${parts[5]}:${Number(parts[6]) || 0}`;
            } else if (parts[3] === 'bm') {
              backTarget = `bm:list:${lang}:${Number(parts[4]) || 0}`;
            } else if (parts[3] === 'cats') {
              backTarget = `cats:${lang}`;
            } else if (parts[3] === 'l') {
              backTarget = `latest:${lang}`;
            } else if (parts[3] === 'sr' && parts[4]) {
              backTarget = `sr:${parts[4]}:${lang}`;
            }
            const fact = await getTopicById(id, { lang, env });
            if (fact) {
              await sendTopicCardToChat(botToken, chatId, fact, lang, origin, [], backTarget, editTarget, null, {
                store,
                userId: callbackUserId,
                env,
              });
            } else {
              callbackNotice = lang === 'en' ? 'Topic not found.' : 'ئەم بابەتە نەدۆزرایەوە.';
              callbackShowAlert = true;
            }
          } else if (action === 'sr') {
            const sid = parts[1] || '';
            const fallbackLang = parts[2] === 'en' ? 'en' : 'ckb';
            const cachedSearch = searchHistoryCache.get(sid);
            if (cachedSearch) {
              await handleQueryTextForChat(
                botToken,
                chatId,
                cachedSearch.queryText,
                cachedSearch.lang,
                origin,
                env,
                editTarget,
                { store, userId: callbackUserId }
              );
            } else {
              await sendLanguageMenu(botToken, chatId, fallbackLang, origin, editTarget, ownerAccess);
            }
          } else if (action === 'cats') {
            const lang = parts[1] === 'en' ? 'en' : 'ckb';
            await sendBotChatAction(botToken, chatId, 'typing');
            await sendCategoriesMenu(botToken, chatId, lang, origin, env, editTarget);
          } else if (action === 'cat') {
            const lang = parts[1] === 'en' ? 'en' : 'ckb';
            const catId = parts[2] || 'all';
            const page = Number(parts[3]) || 0;
            await sendBotChatAction(botToken, chatId, 'typing');
            await sendCategoryTopicsPage(botToken, chatId, lang, catId, page, origin, env, editTarget);
          } else if (action === 'facets') {
            const lang = parts[1] === 'en' ? 'en' : 'ckb';
            if (parts[2] !== 'region') {
              await sendBotChatAction(botToken, chatId, 'typing');
              await sendCategoriesMenu(botToken, chatId, lang, origin, env, editTarget);
            } else {
              const page = Number(parts[3]) || 0;
              await sendBotChatAction(botToken, chatId, 'typing');
              await sendFacetsMenu(botToken, chatId, lang, 'region', page, origin, env, editTarget);
            }
          } else if (action === 'ft') {
            const lang = parts[1] === 'en' ? 'en' : 'ckb';
            if (parts[2] !== 'r' && parts[2] !== 'region') {
              await sendBotChatAction(botToken, chatId, 'typing');
              await sendCategoriesMenu(botToken, chatId, lang, origin, env, editTarget);
            } else {
              const facetKey = parts[3] || '';
              const page = Number(parts[4]) || 0;
              await sendBotChatAction(botToken, chatId, 'typing');
              await sendFacetTopicsPage(botToken, chatId, lang, 'region', facetKey, page, origin, env, editTarget);
            }
          } else if (action === 'bm') {
            const sub = parts[1];
            if (sub === 't') {
              const lang = parts[2] === 'en' ? 'en' : 'ckb';
              const id = Number(parts[3]);
              const fact = await getTopicById(id, { lang, env });
              if (fact && store?.toggleBookmark) {
                const toggled = await store.toggleBookmark(callbackUserId, fact.id, fact.name, lang);
                callbackNotice = toggled.saved
                  ? lang === 'en'
                    ? '⭐ Saved to your bookmarks'
                    : '⭐ خرایە لیستی دڵخوازەکانەوە'
                  : lang === 'en'
                  ? '🗑 Removed from bookmarks'
                  : '🗑 لە دڵخوازەکان لابرا';

                // Update the bookmark button state in-place cleanly
                const existingKb = cq.message?.reply_markup?.inline_keyboard;
                if (Array.isArray(existingKb) && editTarget.messageId) {
                  const updatedKb = existingKb.map((row) =>
                    row.map((btn) =>
                      String(btn?.callback_data || '').startsWith(`bm:t:${lang}:${fact.id}`)
                        ? styledButton(
                            {
                              text: toggled.saved
                                ? lang === 'en'
                                  ? '✅ Saved'
                                  : '✅ پاشەکەوتکراوە'
                                : lang === 'en'
                                ? '⭐ Save'
                                : '⭐ پاشەکەوت',
                              callback_data: btn.callback_data,
                            },
                            toggled.saved ? BUTTON_STYLE.SUCCESS : undefined
                          )
                        : btn
                    )
                  );
                  await callTelegramApi(botToken, 'editMessageReplyMarkup', {
                    chat_id: chatId,
                    message_id: editTarget.messageId,
                    reply_markup: { inline_keyboard: updatedKb },
                  }).catch(() => {});
                }
              }
            } else {
              const lang = parts[2] === 'en' ? 'en' : 'ckb';
              const page = Number(parts[3]) || 0;
              await sendBotChatAction(botToken, chatId, 'typing');
              await sendBookmarksMenu(botToken, chatId, callbackUserId, lang, page, store, editTarget);
            }
          } else if (action === 'random') {
            const lang = parts[1] === 'en' ? 'en' : 'ckb';
            await sendBotChatAction(botToken, chatId, 'typing');
            const fact = await getRandomTopic({ lang, env });
            if (fact) {
              callbackNotice = `🎲 ${fact.name}`;
              await sendTopicCardToChat(
                botToken,
                chatId,
                fact,
                lang,
                origin,
                [],
                `menu:${lang}`,
                editTarget,
                FREE_EFFECT_IDS.FIRE,
                { store, userId: callbackUserId, env }
              );
            } else {
              callbackNotice = lang === 'en' ? 'No topics available.' : 'هیچ بابەتێک بەردەست نییە.';
            }
          } else if (action === 'latest') {
            const lang = parts[1] === 'en' ? 'en' : 'ckb';
            await sendBotChatAction(botToken, chatId, 'typing');
            callbackNotice = lang === 'en' ? '🆕 Latest topics' : '🆕 نوێترین بابەتەکان';
            await handleLatestForChat(botToken, chatId, lang, origin, env, editTarget);
          }
        }
      } finally {
        const answerPayload = { callback_query_id: cqId };
        if (callbackNotice) {
          answerPayload.text = callbackNotice;
          if (callbackShowAlert) answerPayload.show_alert = true;
        }
        await callTelegramApi(botToken, 'answerCallbackQuery', answerPayload);
      }

      return jsonResponse({ ok: true });
    }

    // 3. Handle Text Messages & Commands
    const message = update.message;
    if (message && message.chat && message.chat.id && typeof message.text === 'string') {
      const chatId = message.chat.id;
      const text = message.text.trim();
      const command = text.split(/\s/, 1)[0].split('@')[0].toLowerCase();
      const savedLang = await getStoredLanguage(store, message.from?.id, chatId);
      const ownerAccess = isBotOwner(message.from?.id, env);

      if (!text) return jsonResponse({ ok: true });

      if (command === '/start') {
        await Promise.allSettled([
          sendMessageReaction(botToken, chatId, message.message_id, '🎉'),
          sendBotChatAction(botToken, chatId, 'typing'),
        ]);
        const arg = text.replace(/^\/start(?:@\w+)?/i, '').trim();
        const topicStartMatch = arg.match(/^topic_(ckb|en)_(\d+)$/i) || arg.match(/^topic_(\d+)$/i);
        if (topicStartMatch) {
          const lang = topicStartMatch.length === 3 ? topicStartMatch[1].toLowerCase() : 'ckb';
          const id = Number(topicStartMatch.length === 3 ? topicStartMatch[2] : topicStartMatch[1]);
          const fact = await getTopicById(id, { lang, env });
          if (fact) {
            await sendTopicCardToChat(
              botToken,
              chatId,
              fact,
              lang,
              origin,
              [],
              `menu:${lang}`,
              null,
              FREE_EFFECT_IDS.CONFETTI,
              { store, userId: message.from?.id, env }
            );
            return jsonResponse({ ok: true });
          }
        }
        if (arg.toLowerCase() === 'en') {
          await sendLanguageMenu(botToken, chatId, 'en', origin, null, ownerAccess);
        } else if (arg.toLowerCase() === 'ckb') {
          await sendLanguageMenu(botToken, chatId, 'ckb', origin, null, ownerAccess);
        } else {
          await sendBilingualHome(botToken, chatId, origin);
        }
        return jsonResponse({ ok: true });
      }

      if (command === '/help') {
        await Promise.allSettled([
          sendMessageReaction(botToken, chatId, message.message_id, '👍'),
          sendBotChatAction(botToken, chatId, 'typing'),
        ]);
        await sendRichHelpMenu(botToken, chatId, savedLang, null, 'home', false, ownerAccess);
        return jsonResponse({ ok: true });
      }

      if (command === '/language' || command === '/lang') {
        await sendMessageReaction(botToken, chatId, message.message_id, '👍');
        await sendLanguageSelector(botToken, chatId, null, savedLang, 'menu');
        return jsonResponse({ ok: true });
      }

      if (command === '/en' || command === '/english') {
        await sendLanguageMenu(botToken, chatId, 'en', origin, null, ownerAccess);
        return jsonResponse({ ok: true });
      }

      if (command === '/ckb' || command === '/kurdish') {
        await sendLanguageMenu(botToken, chatId, 'ckb', origin, null, ownerAccess);
        return jsonResponse({ ok: true });
      }

      if (command === '/stats') {
        if (!ownerAccess) {
          await sendOwnerOnlyDeniedMessage(botToken, chatId, savedLang);
        } else {
          await sendStatsMessage(botToken, chatId, savedLang, store, null, 'menu');
        }
        return jsonResponse({ ok: true });
      }

      if (command === '/setcode' || command === '/resetcode') {
        if (!ownerAccess) {
          await sendOwnerOnlyDeniedMessage(botToken, chatId, savedLang);
          return jsonResponse({ ok: true });
        }
        if (message.chat.type !== 'private') {
          await callTelegramApi(botToken, 'sendMessage', {
            chat_id: chatId,
            parse_mode: 'HTML',
            text:
              savedLang === 'en'
                ? '⚠️ For security, please use <code>/setcode</code> or <code>/resetcode</code> only in a private chat with the bot.'
                : '⚠️ بۆ پاراستنی ئاسایش، تکایە فەرمانی <code>/setcode</code> یان <code>/resetcode</code> تەنها لە چاتی تایبەتی لەگەڵ بۆت بەکاربهێنە.',
          });
          return jsonResponse({ ok: true });
        }

        const rawNewCode = text.replace(/^\/(?:setcode|resetcode)(?:@\w+)?/i, '').trim();
        const normalizedCode = normalizePasscodeDigits(rawNewCode);
        const envPasscode = getEnvAdminPasscode(env);

        if (!normalizedCode && command === '/resetcode') {
          if (store?.clearAdminPasscode) {
            await store.clearAdminPasscode();
          }
          await callTelegramApi(botToken, 'sendMessage', {
            chat_id: chatId,
            parse_mode: 'HTML',
            text:
              savedLang === 'en'
                ? `✅ Saved broadcast passcode cleared.${
                    envPasscode
                      ? '\n\n⚠️ Note: <code>ADMIN_PASSCODE</code> is currently set in Server Secrets and takes priority until removed or updated there.'
                      : '\n\nYou can now set a fresh passcode directly from the website.'
                  }`
                : `✅ کۆدی پێشووی ناردن سڕایەوە.${
                    envPasscode
                      ? '\n\n⚠️ تێبینی: کۆدی <code>ADMIN_PASSCODE</code> لە Server Secrets دانراوە و ئەوە کار دەکات تا لەوێ نەیسڕیتەوە یان نەیگۆڕیت.'
                      : '\n\nئێستا دەتوانیت لە ناو وێبسایتەوە کۆدێکی نوێ دیاری بکەیت.'
                  }`,
          });
          return jsonResponse({ ok: true });
        }

        if (normalizedCode.length < 4 || normalizedCode.length > 128) {
          await callTelegramApi(botToken, 'sendMessage', {
            chat_id: chatId,
            parse_mode: 'HTML',
            text:
              savedLang === 'en'
                ? 'ℹ️ Usage: <code>/setcode YOUR_CODE</code> (4–128 chars) or <code>/resetcode</code> to clear.'
                : 'ℹ️ شێوازی بەکارهێنان:\n<code>/setcode کۆدی_نوێ</code> (بەلایەنی کەم ٤ پیت یان ژمارە)\nیان <code>/resetcode</code> بۆ سڕینەوەی کۆدە کۆنەکە.',
          });
          return jsonResponse({ ok: true });
        }

        if (!store?.setAdminPasscode) {
          await callTelegramApi(botToken, 'sendMessage', {
            chat_id: chatId,
            text:
              savedLang === 'en'
                ? '❌ Server database store is not available.'
                : '❌ بنکەی زانیاریی سێرڤەر بەردەست نییە.',
          });
          return jsonResponse({ ok: true });
        }

        const saltBytes = new Uint8Array(16);
        crypto.getRandomValues(saltBytes);
        const saltHex = toHex(saltBytes);
        const hash = await derivePasscodeHash(normalizedCode, saltHex);
        await store.setAdminPasscode(saltHex, hash);

        await callTelegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          parse_mode: 'HTML',
          text:
            savedLang === 'en'
              ? `✅ Broadcast passcode updated successfully.${
                  envPasscode
                    ? '\n\n⚠️ Note: <code>ADMIN_PASSCODE</code> in Server Secrets overrides this until removed.'
                    : ''
                }`
              : `✅ کۆدی ناردن بە سەرکەوتوویی نوێ کرایەوە.${
                  envPasscode
                    ? '\n\n⚠️ تێبینی: کۆدی <code>ADMIN_PASSCODE</code> لە Server Secrets دانراوە و ئەو باڵادەستە تا لەوێ نەیگۆڕیت.'
                    : ''
                }`,
        });
        return jsonResponse({ ok: true });
      }

      if (command === '/random') {
        await Promise.allSettled([
          sendMessageReaction(botToken, chatId, message.message_id, '⚡'),
          sendBotChatAction(botToken, chatId, 'typing'),
        ]);
        const fact = await getRandomTopic({ lang: savedLang, env });
        if (fact) {
          await sendTopicCardToChat(
            botToken,
            chatId,
            fact,
            savedLang,
            origin,
            [],
            `menu:${savedLang}`,
            null,
            FREE_EFFECT_IDS.FIRE,
            { store, userId: message.from?.id, env }
          );
        }
        return jsonResponse({ ok: true });
      }

      if (command === '/list' || command === '/topics' || command === '/categories') {
        await Promise.allSettled([
          sendMessageReaction(botToken, chatId, message.message_id, '🔥'),
          sendBotChatAction(botToken, chatId, 'typing'),
        ]);
        await sendCategoriesMenu(botToken, chatId, savedLang, origin, env);
        return jsonResponse({ ok: true });
      }

      if (command === '/saved' || command === '/bookmarks') {
        await Promise.allSettled([
          sendMessageReaction(botToken, chatId, message.message_id, '⭐'),
          sendBotChatAction(botToken, chatId, 'typing'),
        ]);
        await sendBookmarksMenu(botToken, chatId, message.from?.id, savedLang, 0, store);
        return jsonResponse({ ok: true });
      }

      if (command === '/latest') {
        await Promise.allSettled([
          sendMessageReaction(botToken, chatId, message.message_id, '🔥'),
          sendBotChatAction(botToken, chatId, 'typing'),
        ]);
        await handleLatestForChat(botToken, chatId, savedLang, origin, env);
        return jsonResponse({ ok: true });
      }

      // Allow plain text phrases like "لیستی بابەتەکان" or "پۆلێنەکان" to open the Categories menu
      if (text === 'لیستی بابەتەکان' || text === 'پۆلێنەکان' || text.toLowerCase() === 'topics list') {
        await Promise.allSettled([
          sendMessageReaction(botToken, chatId, message.message_id, '🔥'),
          sendBotChatAction(botToken, chatId, 'typing'),
        ]);
        await sendCategoriesMenu(botToken, chatId, text.toLowerCase() === 'topics list' ? 'en' : savedLang, origin, env);
        return jsonResponse({ ok: true });
      }

      // Unknown slash commands open bilingual welcome + language selector
      if (text.startsWith('/')) {
        await sendBilingualHome(botToken, chatId, origin);
        return jsonResponse({ ok: true });
      }

      // In groups/supergroups, only search when replying to the bot or mentioning @botusername
      const isGroupChat = message.chat.type === 'group' || message.chat.type === 'supergroup';
      if (isGroupChat) {
        const replyFromBot = Boolean(message.reply_to_message?.from?.is_bot);
        const mentionMatch = text.match(/@[a-z0-9_]+bot\b/i);
        if (!replyFromBot && !mentionMatch) {
          return jsonResponse({ ok: true });
        }
      }

      const cleanedQueryText = isGroupChat ? text.replace(/@[a-z0-9_]+bot\b/gi, '').trim() : text;
      if (!cleanedQueryText) return jsonResponse({ ok: true });

      await Promise.allSettled([
        sendMessageReaction(botToken, chatId, message.message_id, '🔥'),
        sendBotChatAction(botToken, chatId, 'typing'),
      ]);
      await handleQueryTextForChat(botToken, chatId, cleanedQueryText, 'auto', origin, env, null, {
        store,
        userId: message.from?.id,
      });
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error('Telegram webhook processing error:', err);
    // Acknowledge to Telegram so transient failures don't create infinite retry loops
    return jsonResponse({ ok: true, warning: 'Processed with fallback' });
  }
}

export function validatePublicWebhookOrigin(rawUrl) {
  const value = String(rawUrl || '').trim();
  if (!value) return '';
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host === '169.254.169.254'
    ) {
      return '';
    }
    return parsed.origin.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function isPreviewAuthGatedOrigin(originUrl) {
  const lower = String(originUrl || '').toLowerCase();
  return (
    !lower.startsWith('https://') ||
    lower.includes('://localhost') ||
    lower.includes('://127.0.0.1') ||
    /\/\/ais-dev-[a-z0-9-]+\./i.test(lower)
  );
}

export async function syncTelegramBotCommandsAndMenu(botToken, origin, env = {}) {
  const publicCommands = [
    { command: 'start', description: 'دەستپێک و زمان / Start & Language' },
    { command: 'list', description: 'لیستی بابەتەکان و پۆلێنەکان / Topics & Categories' },
    { command: 'random', description: 'بابەتێکی مێژوویی هەڕەمەکی / Random topic' },
    { command: 'latest', description: 'نوێترین بابەتەکان / Latest topics' },
    { command: 'saved', description: 'دڵخوازەکان / Saved bookmarks' },
    { command: 'language', description: 'گۆڕینی زمانی بۆت / Change bot language' },
    { command: 'help', description: 'ڕێنمایی بەکارهێنانی بۆت / Bot usage help' },
  ];

  const setCommandsRes = await callTelegramApi(botToken, 'setMyCommands', {
    commands: publicCommands,
  });

  const ownerIds = getConfiguredOwnerIds(env);
  for (const ownerId of ownerIds) {
    const numOwner = Number(ownerId);
    if (!Number.isFinite(numOwner)) continue;
    await callTelegramApi(botToken, 'setMyCommands', {
      scope: { type: 'chat', chat_id: numOwner },
      commands: [
        ...publicCommands,
        { command: 'stats', description: 'ئاماری وردی بۆت / Owner Analytics' },
        { command: 'setcode', description: 'گۆڕینی کۆدی ناردن / Set broadcast code' },
        { command: 'resetcode', description: 'سڕینەوەی کۆد / Clear broadcast code' },
      ],
    }).catch(() => {});
  }

  let menuButtonConfigured = false;
  if (/^https:\/\//i.test(origin) && !isPreviewAuthGatedOrigin(origin)) {
    const menuRes = await callTelegramApi(botToken, 'setChatMenuButton', {
      menu_button: {
        type: 'web_app',
        text: '🗺 نەخشە / Map',
        web_app: { url: `${origin}/?telegram=1` },
      },
    }).catch(() => null);
    menuButtonConfigured = Boolean(menuRes?.ok);
  }

  return {
    commandsConfigured: Boolean(setCommandsRes?.ok),
    menuButtonConfigured,
  };
}

/**
 * Authenticated Webhook Registration Endpoint:
 * POST /api/telegram/setup
 * Requires Authorization: Bearer <ADMIN_SESSION_TOKEN | TELEGRAM_WEBHOOK_SECRET> (or JSON body { secret })
 */
export async function handleTelegramSetupRequest(request, env = {}) {
  if (!isSameOriginWriteAllowed(request)) {
    return jsonResponse({ ok: false, error: 'Forbidden cross-origin request.' }, 403);
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const configuredWebhookSecret = String(env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  const bearerAuthorized = await verifyAdminBroadcastBearer(request, env);
  const bodySecretValid = Boolean(
    configuredWebhookSecret &&
      typeof body?.secret === 'string' &&
      body.secret.trim() &&
      timingSafeEqualString(body.secret.trim(), configuredWebhookSecret)
  );

  if (!bearerAuthorized && !bodySecretValid) {
    return jsonResponse(
      { ok: false, code: 'UNAUTHORIZED', error: 'Unauthorized setup request.' },
      401
    );
  }

  const botToken = cleanBotToken(env.TELEGRAM_BOT_TOKEN);
  if (!botToken) {
    return jsonResponse(
      { ok: false, code: 'BOT_TOKEN_MISSING', error: 'TELEGRAM_BOT_TOKEN is not configured on the server.' },
      500
    );
  }

  const customOriginRaw = typeof body?.publicOrigin === 'string' ? body.publicOrigin.trim() : '';
  let origin = '';
  if (customOriginRaw) {
    origin = validatePublicWebhookOrigin(customOriginRaw);
    if (!origin) {
      return jsonResponse(
        {
          ok: false,
          code: 'INVALID_PUBLIC_ORIGIN',
          error: 'Public site URL must be a valid external HTTPS URL (e.g. https://your-app.run.app).',
        },
        400
      );
    }
  } else {
    origin = resolveSiteOrigin(request, env);
  }

  if (isPreviewAuthGatedOrigin(origin)) {
    return jsonResponse(
      {
        ok: false,
        code: 'PREVIEW_ORIGIN_NOT_PUBLIC',
        origin,
        error:
          'This private preview URL cannot receive Telegram webhooks directly. Deploy the app to Cloud Run (or enter your public HTTPS URL) for 24/7 webhooks, or use Live Preview Polling for testing here.',
      },
      400
    );
  }

  const webhookUrl = `${origin}/api/telegram/webhook`;

  if (typeof env.STOP_POLLING === 'function') {
    try {
      env.STOP_POLLING();
    } catch {
      // ignore
    }
  }

  const effectiveWebhookSecret = await resolveEffectiveWebhookSecret(env);
  const setWebhookPayload = {
    url: webhookUrl,
    allowed_updates: ['message', 'callback_query', 'inline_query'],
  };
  if (effectiveWebhookSecret) {
    setWebhookPayload.secret_token = effectiveWebhookSecret;
  }

  const setWebhookRes = await callTelegramApi(botToken, 'setWebhook', setWebhookPayload);
  const { commandsConfigured, menuButtonConfigured } = await syncTelegramBotCommandsAndMenu(
    botToken,
    origin,
    env
  );

  if (!setWebhookRes?.ok) {
    return jsonResponse(
      {
        ok: false,
        error: setWebhookRes?.description || 'Failed to register Telegram webhook.',
        webhookUrl,
      },
      502
    );
  }

  return jsonResponse({
    ok: true,
    webhookUrl,
    webhookProtectedBySecret: Boolean(effectiveWebhookSecret),
    commandsConfigured,
    menuButtonConfigured,
  });
}

/**
 * Authenticated Webhook & Bot Status Endpoint:
 * GET /api/telegram/status
 */
export async function handleTelegramStatusRequest(request, env = {}) {
  const authorized = await verifyAdminBroadcastBearer(request, env);
  if (!authorized) {
    return jsonResponse({ ok: false, code: 'UNAUTHORIZED', error: 'Unauthorized.' }, 401);
  }

  const botToken = cleanBotToken(env.TELEGRAM_BOT_TOKEN);
  const webhookSecret = String(env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  const origin = resolveSiteOrigin(request, env);
  const pollingActive =
    typeof env.GET_POLLING_ACTIVE === 'function' ? Boolean(env.GET_POLLING_ACTIVE()) : false;
  const storageEngine = String(env.TELEGRAM_STORAGE_ENGINE || 'memory');

  if (!botToken) {
    return jsonResponse(
      {
        ok: true,
        botConfigured: false,
        tokenValid: false,
        tokenError: 'TELEGRAM_BOT_TOKEN is not configured.',
        webhookSecretConfigured: Boolean(webhookSecret),
        storageEngine,
        pollingActive,
        currentOrigin: origin,
        isPreviewOrigin: isPreviewAuthGatedOrigin(origin),
        bot: null,
        webhook: null,
      },
      200
    );
  }

  const [meInfo, webhookInfo] = await Promise.all([
    callTelegramApi(botToken, 'getMe', {}).catch(() => null),
    callTelegramApi(botToken, 'getWebhookInfo', {}).catch(() => null),
  ]);

  const tokenValid = Boolean(meInfo?.ok && meInfo?.result);
  const tokenError = tokenValid
    ? ''
    : String(meInfo?.description || webhookInfo?.description || 'Telegram rejected TELEGRAM_BOT_TOKEN.');

  return jsonResponse({
    ok: Boolean(webhookInfo?.ok || meInfo?.ok),
    botConfigured: true,
    tokenValid,
    tokenError,
    webhookSecretConfigured: Boolean(webhookSecret),
    storageEngine,
    pollingActive,
    currentOrigin: origin,
    isPreviewOrigin: isPreviewAuthGatedOrigin(origin),
    bot: meInfo?.result
      ? {
          id: meInfo.result.id,
          username: meInfo.result.username || '',
          firstName: meInfo.result.first_name || '',
        }
      : null,
    webhook: webhookInfo?.result
      ? {
          url: webhookInfo.result.url || '',
          pendingUpdateCount: webhookInfo.result.pending_update_count || 0,
          lastErrorMessage: webhookInfo.result.last_error_message || '',
        }
      : null,
  });
}

// ============================================================================
// Admin Broadcast Auth & Live New-Topic Broadcast to Telegram Users/Groups
// ============================================================================

let lazyEphemeralFallbackKeyBytes = null;

function getEphemeralFallbackKeyBytes() {
  if (!lazyEphemeralFallbackKeyBytes) {
    const arr = new Uint8Array(32);
    crypto.getRandomValues(arr);
    lazyEphemeralFallbackKeyBytes = arr;
  }
  return lazyEphemeralFallbackKeyBytes;
}

function toBase64Url(bytes) {
  let binary = '';
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < view.length; i++) {
    binary += String.fromCharCode(view[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str) {
  const padded = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const base64 = padded + '='.repeat(padLen);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toHex(bytes) {
  return Array.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function derivePasscodeHash(passcode, saltHex) {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(String(passcode)),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: textEncoder.encode(String(saltHex)),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return toHex(new Uint8Array(bits));
}

async function getBroadcastSigningKey(env = {}) {
  const secretSource = String(
    env.ADMIN_SESSION_SECRET || env.TELEGRAM_WEBHOOK_SECRET || env.TELEGRAM_BOT_TOKEN || ''
  ).trim();
  const rawKey = secretSource
    ? textEncoder.encode(secretSource)
    : getEphemeralFallbackKeyBytes();
  return crypto.subtle.importKey(
    'raw',
    rawKey,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function createAdminBearerToken(env = {}) {
  const payload = {
    role: 'admin',
    iat: Date.now(),
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const payloadB64 = toBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const key = await getBroadcastSigningKey(env);
  const sig = await crypto.subtle.sign('HMAC', key, textEncoder.encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyAdminBroadcastBearer(request, env = {}) {
  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return false;

  const webhookSecret = String(env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  if (webhookSecret && timingSafeEqualString(token, webhookSecret)) {
    return true;
  }

  // Accept verified Firebase Admin Google ID tokens when supplied
  if (typeof env.VERIFY_FIREBASE_ADMIN_TOKEN === 'function') {
    try {
      const firebaseVerified = await env.VERIFY_FIREBASE_ADMIN_TOKEN(token);
      if (firebaseVerified) return true;
    } catch {
      // fall through to HMAC broadcast token verification
    }
  }

  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  try {
    const key = await getBroadcastSigningKey(env);
    const sigBytes = fromBase64Url(sigB64);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      textEncoder.encode(payloadB64)
    );
    if (!valid) return false;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
    return Boolean(
      payload &&
        payload.role === 'admin' &&
        typeof payload.exp === 'number' &&
        payload.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function getTelegramStoreFromEnv(env = {}) {
  return env.TELEGRAM_STORE || null;
}

export function isSameOriginWriteAllowed(request) {
  const originHeader = request.headers.get('origin');
  if (!originHeader) return true;
  try {
    const reqUrl = new URL(request.url);
    const originUrl = new URL(originHeader);
    return reqUrl.host === originUrl.host;
  } catch {
    return false;
  }
}

function normalizePasscodeDigits(value) {
  return String(value || '')
    .trim()
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

const broadcastAuthFailureMap = new Map();
const BROADCAST_AUTH_WINDOW_MS = 15 * 60 * 1000;
const BROADCAST_AUTH_MAX_FAILURES = 8;

function getClientThrottleKey(request) {
  const forwarded = String(request.headers.get('x-forwarded-for') || '')
    .split(',')[0]
    .trim();
  const realIp = String(request.headers.get('x-real-ip') || '').trim();
  return forwarded || realIp || 'local-client';
}

function isBroadcastAuthRateLimited(clientKey) {
  const entry = broadcastAuthFailureMap.get(clientKey);
  if (!entry) return false;
  if (entry.resetAt <= Date.now()) {
    broadcastAuthFailureMap.delete(clientKey);
    return false;
  }
  return entry.count >= BROADCAST_AUTH_MAX_FAILURES;
}

function recordBroadcastAuthFailure(clientKey) {
  const now = Date.now();
  if (broadcastAuthFailureMap.size > 2000) {
    broadcastAuthFailureMap.clear();
  }
  const entry = broadcastAuthFailureMap.get(clientKey);
  if (!entry || entry.resetAt <= now) {
    broadcastAuthFailureMap.set(clientKey, { count: 1, resetAt: now + BROADCAST_AUTH_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

/**
 * Admin Broadcast Auth Status & Passcode Verification/Claim/Reset:
 * GET  /api/telegram/broadcast-auth
 * POST /api/telegram/broadcast-auth { passcode, action?: 'login' | 'claim' | 'reset', recoverySecret?: string }
 */
export async function handleTelegramBroadcastAuthRequest(request, env = {}) {
  if (!isSameOriginWriteAllowed(request)) {
    return jsonResponse({ ok: false, error: 'Forbidden cross-origin request.' }, 403);
  }

  const store = getTelegramStoreFromEnv(env);
  const envPasscode = getEnvAdminPasscode(env);
  const normalizedEnvPasscode = normalizePasscodeDigits(envPasscode);
  const botConfigured = Boolean(cleanBotToken(env.TELEGRAM_BOT_TOKEN));

  if (request.method === 'GET') {
    const claimedRecord = await store?.getAdminPasscodeRecord?.().catch(() => null);
    const mode = envPasscode ? 'env' : claimedRecord ? 'claimed' : 'unclaimed';
    return jsonResponse({
      ok: true,
      mode,
      botConfigured,
      storeConfigured: Boolean(store),
    });
  }

  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405);
  }

  const clientKey = getClientThrottleKey(request);
  if (isBroadcastAuthRateLimited(clientKey)) {
    return jsonResponse(
      {
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Too many failed authentication attempts. Please wait 15 minutes and try again.',
      },
      429
    );
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON body.' }, 400);
  }

  const rawPasscode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
  const normalizedPasscode = normalizePasscodeDigits(rawPasscode);
  const action =
    body?.action === 'claim' ? 'claim' : body?.action === 'reset' ? 'reset' : 'login';

  if (normalizedPasscode.length < 4 || normalizedPasscode.length > 128) {
    return jsonResponse(
      { ok: false, error: 'Passcode must be between 4 and 128 characters.' },
      400
    );
  }

  if (action === 'reset') {
    if (envPasscode) {
      return jsonResponse(
        {
          ok: false,
          code: 'ENV_PASSCODE_LOCKED',
          error:
            'ADMIN_PASSCODE is set in Server Secrets. Update or remove ADMIN_PASSCODE in Settings > Secrets.',
        },
        409
      );
    }

    if (!store?.setAdminPasscode) {
      return jsonResponse(
        {
          ok: false,
          code: 'STORE_UNAVAILABLE',
          error: 'Server database store is required to reset the passcode.',
        },
        500
      );
    }

    const recoverySecret =
      typeof body?.recoverySecret === 'string' ? body.recoverySecret.trim() : '';
    const botTokenSecret = cleanBotToken(env.TELEGRAM_BOT_TOKEN);
    const webhookSecret = String(env.TELEGRAM_WEBHOOK_SECRET || '').trim();

    const recoveryValid = Boolean(
      recoverySecret &&
        ((webhookSecret && timingSafeEqualString(recoverySecret, webhookSecret)) ||
          (botTokenSecret && timingSafeEqualString(recoverySecret, botTokenSecret)))
    );

    if (!recoveryValid) {
      recordBroadcastAuthFailure(clientKey);
      return jsonResponse(
        {
          ok: false,
          code: 'INVALID_RECOVERY_SECRET',
          error: 'Invalid Telegram Bot Token or Webhook Secret.',
        },
        401
      );
    }

    broadcastAuthFailureMap.delete(clientKey);
    const saltBytes = new Uint8Array(16);
    crypto.getRandomValues(saltBytes);
    const saltHex = toHex(saltBytes);
    const hash = await derivePasscodeHash(normalizedPasscode, saltHex);
    await store.setAdminPasscode(saltHex, hash);
    const token = await createAdminBearerToken(env);
    return jsonResponse({ ok: true, mode: 'claimed', token });
  }

  if (envPasscode) {
    const matchesEnv =
      timingSafeEqualString(rawPasscode, envPasscode) ||
      timingSafeEqualString(normalizedPasscode, normalizedEnvPasscode);
    if (!matchesEnv) {
      recordBroadcastAuthFailure(clientKey);
      return jsonResponse(
        { ok: false, code: 'INVALID_PASSCODE', mode: 'env', error: 'Invalid admin passcode.' },
        401
      );
    }
    broadcastAuthFailureMap.delete(clientKey);
    const token = await createAdminBearerToken(env);
    return jsonResponse({ ok: true, mode: 'env', token });
  }

  if (!store?.getAdminPasscodeRecord || !store?.claimAdminPasscode) {
    return jsonResponse(
      {
        ok: false,
        code: 'STORE_UNAVAILABLE',
        error: 'Server database store or ADMIN_PASSCODE is required.',
      },
      500
    );
  }

  const existingRecord = await store.getAdminPasscodeRecord();
  if (!existingRecord) {
    if (action !== 'claim') {
      return jsonResponse(
        {
          ok: false,
          code: 'ADMIN_UNCLAIMED',
          error: 'No server admin passcode has been set yet.',
        },
        409
      );
    }
    const bearerAuthorizedForClaim = await verifyAdminBroadcastBearer(request, env);
    if (!bearerAuthorizedForClaim) {
      recordBroadcastAuthFailure(clientKey);
      return jsonResponse(
        {
          ok: false,
          code: 'UNAUTHORIZED',
          error: 'Sign in with your administrator Google account before claiming a broadcast passcode.',
        },
        401
      );
    }
    const saltBytes = new Uint8Array(16);
    crypto.getRandomValues(saltBytes);
    const saltHex = toHex(saltBytes);
    const hash = await derivePasscodeHash(normalizedPasscode, saltHex);
    const claimed = await store.claimAdminPasscode(saltHex, hash);
    if (!claimed) {
      return jsonResponse(
        {
          ok: false,
          code: 'ALREADY_CLAIMED',
          error: 'Admin passcode was already set by another request.',
        },
        409
      );
    }
    broadcastAuthFailureMap.delete(clientKey);
    const token = await createAdminBearerToken(env);
    return jsonResponse({ ok: true, mode: 'claimed', token });
  }

  const candidateHash = await derivePasscodeHash(rawPasscode, existingRecord.salt);
  let validHash = timingSafeEqualString(candidateHash, existingRecord.passcodeHash);
  if (!validHash && normalizedPasscode !== rawPasscode) {
    const normalizedHash = await derivePasscodeHash(normalizedPasscode, existingRecord.salt);
    validHash = timingSafeEqualString(normalizedHash, existingRecord.passcodeHash);
  }
  if (!validHash) {
    recordBroadcastAuthFailure(clientKey);
    return jsonResponse(
      { ok: false, code: 'INVALID_PASSCODE', mode: 'claimed', error: 'Invalid admin passcode.' },
      401
    );
  }

  broadcastAuthFailureMap.delete(clientKey);
  const token = await createAdminBearerToken(env);
  return jsonResponse({ ok: true, mode: 'claimed', token });
}

const FREE_CELEBRATION_EFFECT_ID = '5159385139981059251'; // 🎉 confetti (free in private chats)

function buildNewTopicBroadcastPayload(
  fact,
  lang,
  origin,
  recipient,
  broadcastKind = 'new',
  resolvedCategoryId = 'all'
) {
  const isEn = lang === 'en';
  const directUrl = buildTopicWebsiteUrl(origin, fact.id, lang);
  const metaLine = buildRichMetaLine(fact);
  const hasValidImageUrl = typeof fact.imageUrl === 'string' && /^https?:\/\//i.test(fact.imageUrl);
  const maxSummaryLen = hasValidImageUrl ? 340 : 640;
  const { summary } = buildTopicSummary(fact, lang, maxSummaryLen);

  const badge =
    broadcastKind === 'existing'
      ? isEn
        ? '📌 <b>Featured Historical Topic</b>'
        : '📌 <b>بابەتێکی مێژوویی هەڵبژێردراو</b>'
      : isEn
      ? '🆕 <b>New Historical Topic Published!</b>'
      : '🆕 <b>بابەتێکی مێژوویی نوێ زیادکرا!</b>';

  const buildBody = (rawSummary) => {
    const lines = [badge, '', `📌 <b>${escapeTelegramHtml(fact.name)}</b>`];
    if (metaLine) lines.push(metaLine);
    if (rawSummary) {
      const expandable = !hasValidImageUrl && rawSummary.length > 250;
      lines.push('', richBlockquote(escapeTelegramHtml(rawSummary), expandable));
    }
    lines.push(
      '',
      `🔗 <a href="${escapeTelegramAttr(directUrl)}">${isEn ? 'Read full historical record on website' : 'خوێندنەوەی تەواوی بابەت لە وێبسایت'}</a>`
    );
    return lines.join('\n');
  };

  let trimmedSummary = summary || '';
  let text = buildBody(trimmedSummary);
  if (hasValidImageUrl) {
    for (let guard = 0; guard < 5 && text.length > 1005 && trimmedSummary.length > 30; guard++) {
      const excess = text.length - 980;
      const nextLen = Math.max(25, trimmedSummary.length - Math.max(20, excess));
      trimmedSummary = `${trimmedSummary.slice(0, nextLen).trim()}...`;
      text = buildBody(trimmedSummary);
    }
    if (text.length > 1018) {
      trimmedSummary = '';
      text = buildBody('');
    }
  }

  const safeCatId = String(resolvedCategoryId || 'all').slice(0, 26);
  const inlineKeyboard = [
    [
      {
        text: isEn
          ? '📂 More Topics in This Category'
          : '📂 بابەتی زیاتر لە هەمان پۆلێن',
        style: BUTTON_STYLE.SUCCESS,
        callback_data: fitCallbackData(
          `cat:${lang}:${safeCatId}:0`,
          `cats:${lang}`
        ),
      },
    ],
  ];

  const isPrivateChat = !recipient.isGroup && Number(recipient.chatId) > 0;
  const effectOptions = isPrivateChat ? { message_effect_id: FREE_CELEBRATION_EFFECT_ID } : {};

  if (hasValidImageUrl) {
    return {
      method: 'sendPhoto',
      payload: {
        chat_id: recipient.chatId,
        photo: fact.imageUrl,
        caption: text,
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: inlineKeyboard },
        ...effectOptions,
      },
      fallbackText: text,
      inlineKeyboard,
      effectOptions,
    };
  }

  return {
    method: 'sendMessage',
    payload: {
      chat_id: recipient.chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: false,
      reply_markup: { inline_keyboard: inlineKeyboard },
      ...effectOptions,
    },
    fallbackText: text,
    inlineKeyboard,
    effectOptions,
  };
}

function sanitizeBroadcastSnapshot(rawSnapshot, expectedFactId) {
  if (!rawSnapshot || typeof rawSnapshot !== 'object') return null;
  const id = Number(rawSnapshot.id ?? expectedFactId);
  const name = String(rawSnapshot.name || '').trim().slice(0, 240);
  if (!Number.isFinite(id) || id !== Number(expectedFactId) || !name) return null;

  const extraImg =
    Array.isArray(rawSnapshot.images) && rawSnapshot.images.length > 0
      ? typeof rawSnapshot.images[0] === 'string'
        ? rawSnapshot.images[0]
        : rawSnapshot.images[0]?.url
      : '';
  const imageUrl =
    resolveSafePublicImageUrl(rawSnapshot.imageUrl) ||
    resolveSafePublicImageUrl(extraImg) ||
    '';

  return {
    id,
    name,
    desc: String(rawSnapshot.desc || '').trim().slice(0, 600),
    fullText: String(rawSnapshot.fullText || '').trim().slice(0, 4000),
    eraName: String(rawSnapshot.eraName || '').trim().slice(0, 160),
    year: String(rawSnapshot.year || '').trim().slice(0, 120),
    century: String(rawSnapshot.century || '').trim().slice(0, 120),
    region: String(rawSnapshot.region || '').trim().slice(0, 160),
    tag: String(rawSnapshot.tag || '').trim().slice(0, 80),
    category: String(rawSnapshot.category || rawSnapshot.tag || '').trim().slice(0, 80),
    collectionId: String(rawSnapshot.collectionId || '').trim().slice(0, 60),
    imageUrl,
  };
}

/**
 * Authenticated New-Topic Broadcast Endpoint:
 * POST /api/telegram/broadcast-topic
 * Body: { factId: number, lang?: 'ckb' | 'en', force?: boolean, broadcastKind?: 'new' | 'existing', factSnapshot?: object }
 */
export async function handleTelegramBroadcastTopicRequest(request, env = {}) {
  try {
    if (!isSameOriginWriteAllowed(request)) {
      return jsonResponse(
        { ok: false, code: 'FORBIDDEN_ORIGIN', error: 'Forbidden cross-origin request.' },
        403
      );
    }

    const authorized = await verifyAdminBroadcastBearer(request, env);
    if (!authorized) {
      return jsonResponse({ ok: false, code: 'UNAUTHORIZED', error: 'Unauthorized broadcast request.' }, 401);
    }

    const botToken = cleanBotToken(env.TELEGRAM_BOT_TOKEN);
    if (!botToken) {
      return jsonResponse(
        { ok: false, code: 'BOT_TOKEN_MISSING', error: 'TELEGRAM_BOT_TOKEN is not configured on the server.' },
        500
      );
    }

    let body = {};
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ ok: false, code: 'BAD_JSON', error: 'Invalid JSON request body.' }, 400);
    }

    const factId = Number(body?.factId);
    if (!Number.isFinite(factId) || factId <= 0) {
      return jsonResponse({ ok: false, code: 'INVALID_FACT_ID', error: 'Missing or invalid numeric "factId".' }, 400);
    }

    const primaryLang = body?.lang === 'en' ? 'en' : 'ckb';
    const secondaryLang = primaryLang === 'en' ? 'ckb' : 'en';
    const force = Boolean(body?.force);
    const broadcastKind = body?.broadcastKind === 'existing' ? 'existing' : 'new';

    const store = getTelegramStoreFromEnv(env);
    if (!store?.getBroadcastRecipients) {
      return jsonResponse(
        { ok: false, code: 'STORE_UNAVAILABLE', error: 'Telegram database store is not available.' },
        500
      );
    }

    if (!force && store.hasBroadcastedTopic) {
      const existingBroadcast = await store.hasBroadcastedTopic(factId);
      if (existingBroadcast) {
        return jsonResponse({
          ok: true,
          alreadyBroadcasted: true,
          factId,
          sentUsers: Number(existingBroadcast.sent_users || 0),
          sentGroups: Number(existingBroadcast.sent_groups || 0),
          totalSent:
            Number(existingBroadcast.sent_users || 0) +
            Number(existingBroadcast.sent_groups || 0),
        });
      }
    }

    // Look up directly in Firestore first, then fall back to the full catalog and verified admin snapshot
    let [primaryFact, secondaryFact] = await Promise.all([
      fetchFirestoreFactById(factId, primaryLang, env),
      fetchFirestoreFactById(factId, secondaryLang, env),
    ]);

    if (!primaryFact || !secondaryFact) {
      const [fallbackPrimary, fallbackSecondary] = await Promise.all([
        primaryFact
          ? Promise.resolve(primaryFact)
          : getTopicById(factId, { lang: primaryLang, env }).catch(() => null),
        secondaryFact
          ? Promise.resolve(secondaryFact)
          : getTopicById(factId, { lang: secondaryLang, env }).catch(() => null),
      ]);
      primaryFact = primaryFact || fallbackPrimary;
      secondaryFact = secondaryFact || fallbackSecondary;
    }

    if (!primaryFact) {
      const snapshotFact = sanitizeBroadcastSnapshot(body?.factSnapshot, factId);
      if (snapshotFact) {
        primaryFact = snapshotFact;
      }
    }

    if (!primaryFact && !secondaryFact) {
      return jsonResponse(
        { ok: false, code: 'TOPIC_NOT_FOUND', error: `Topic ${factId} was not found in the archive.` },
        404
      );
    }

    await invalidateCatalogCache();

    const recipients = await store.getBroadcastRecipients();
    if (!recipients.length) {
      if (store.markTopicBroadcasted) {
        await store
          .markTopicBroadcasted(factId, primaryLang, {
            sentUsers: 0,
            sentGroups: 0,
            failed: 0,
          })
          .catch(() => {});
      }
      return jsonResponse({
        ok: true,
        factId,
        sentUsers: 0,
        sentGroups: 0,
        totalSent: 0,
        failed: 0,
      });
    }

    const origin = resolveSiteOrigin(request, env);
    const [primaryCategoryId, secondaryCategoryId] = await Promise.all([
      primaryFact
        ? resolveTopicCategoryId(primaryFact, { lang: primaryLang, env }).catch(() => 'all')
        : Promise.resolve('all'),
      secondaryFact
        ? resolveTopicCategoryId(secondaryFact, { lang: secondaryLang, env }).catch(() => 'all')
        : Promise.resolve('all'),
    ]);

    let sentUsers = 0;
    let sentGroups = 0;
    let failed = 0;

    const deliverToRecipient = async (recipient) => {
      const userLang = recipient.language === 'en' ? 'en' : 'ckb';
      let chosenFact = null;
      let chosenLang = userLang;
      let chosenCategoryId = 'all';
      if (userLang === primaryLang && primaryFact) {
        chosenFact = primaryFact;
        chosenLang = primaryLang;
        chosenCategoryId = primaryCategoryId;
      } else if (userLang === secondaryLang && secondaryFact) {
        chosenFact = secondaryFact;
        chosenLang = secondaryLang;
        chosenCategoryId = secondaryCategoryId;
      } else if (primaryFact) {
        chosenFact = primaryFact;
        chosenLang = primaryLang;
        chosenCategoryId = primaryCategoryId;
      } else {
        chosenFact = secondaryFact;
        chosenLang = secondaryLang;
        chosenCategoryId = secondaryCategoryId;
      }

      const built = buildNewTopicBroadcastPayload(
        chosenFact,
        chosenLang,
        origin,
        recipient,
        broadcastKind,
        chosenCategoryId
      );
      let res =
        built.method === 'sendPhoto'
          ? await sendWatermarkedPhotoToChat(botToken, built.payload, env)
          : await callTelegramApi(botToken, built.method, built.payload);

      // If photo upload/URL failed, gracefully fall back to text RichMessage
      if (!res?.ok && built.method === 'sendPhoto') {
        res = await callTelegramApi(botToken, 'sendMessage', {
          chat_id: recipient.chatId,
          text: built.fallbackText,
          parse_mode: 'HTML',
          disable_web_page_preview: false,
          reply_markup: { inline_keyboard: built.inlineKeyboard },
          ...built.effectOptions,
        });
      }

      if (res?.ok) {
        if (recipient.isGroup || Number(recipient.chatId) < 0) {
          sentGroups += 1;
        } else {
          sentUsers += 1;
        }
      } else {
        failed += 1;
        const errDesc = String(res?.description || '');
        const isBlockedOrGone =
          res?.error_code === 403 ||
          /bot was blocked|user is deactivated|chat not found|kicked|forbidden/i.test(errDesc);
        if (isBlockedOrGone && store?.markChatBlocked) {
          await store.markChatBlocked(recipient.chatId).catch(() => {});
        }
      }
    };

    // Prime watermarked Telegram file_id on the first recipient so subsequent batches reuse it instantaneously
    const hasBroadcastPhoto = Boolean(primaryFact?.imageUrl || secondaryFact?.imageUrl);
    let remainingRecipients = recipients;
    if (hasBroadcastPhoto && recipients.length > 1) {
      await deliverToRecipient(recipients[0]);
      remainingRecipients = recipients.slice(1);
    }

    const BATCH_SIZE = 20;
    for (let i = 0; i < remainingRecipients.length; i += BATCH_SIZE) {
      const batch = remainingRecipients.slice(i, i + BATCH_SIZE);
      await Promise.all(batch.map(deliverToRecipient));

      if (i + BATCH_SIZE < remainingRecipients.length) {
        await new Promise((resolve) => setTimeout(resolve, 60));
      }
    }

    if (store.markTopicBroadcasted) {
      await store
        .markTopicBroadcasted(factId, primaryLang, {
          sentUsers,
          sentGroups,
          failed,
        })
        .catch((err) => {
          console.warn('markTopicBroadcasted non-fatal error:', err);
        });
    }

    return jsonResponse({
      ok: true,
      factId,
      sentUsers,
      sentGroups,
      totalSent: sentUsers + sentGroups,
      failed,
    });
  } catch (err) {
    console.error('Telegram broadcast topic error:', err);
    return jsonResponse(
      {
        ok: false,
        code: 'BROADCAST_ERROR',
        error: err instanceof Error ? err.message : 'Unexpected broadcast error.',
      },
      500
    );
  }
}
