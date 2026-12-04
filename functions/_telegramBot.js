import {
  buildTopicSummary,
  buildTopicWebsiteUrl,
  detectQueryLanguage,
  getEncyclopediaCategories,
  getLatestTopics,
  getRandomTopic,
  getTopicById,
  getTopicsByCategoryPage,
  searchEncyclopedia,
} from './_encyclopediaSearch.js';
import { createTelegramD1Store } from './_telegramD1Store.js';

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

export function resolveSiteOrigin(request, env = {}) {
  const configured = String(env.PUBLIC_SITE_URL || '').trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  try {
    const reqUrl = new URL(request.url);
    if (reqUrl.origin && reqUrl.origin !== 'null') {
      return reqUrl.origin.replace(/\/+$/, '');
    }
  } catch {
    // ignore URL parse error
  }
  const appUrl = String(env.APP_URL || '').trim();
  if (appUrl && /^https?:\/\//i.test(appUrl)) {
    return appUrl.replace(/\/+$/, '');
  }
  return 'https://kurdistan-map-info.pages.dev';
}

function formatPublicTopicPayload(fact, lang, origin, score) {
  const { summary, hasMore } = buildTopicSummary(fact, lang, 440);
  const url = buildTopicWebsiteUrl(origin, fact.id, lang);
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
    imageUrl: fact.imageUrl || '',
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
  principality: BUTTON_STYLE.SUCCESS,
  civilization: BUTTON_STYLE.PRIMARY,
  leader: BUTTON_STYLE.SUCCESS,
  scholar: BUTTON_STYLE.PRIMARY,
  official: BUTTON_STYLE.SUCCESS,
  other_figure: BUTTON_STYLE.PRIMARY,
  castle: BUTTON_STYLE.DANGER,
  battle: BUTTON_STYLE.DANGER,
  monument: BUTTON_STYLE.SUCCESS,
};

function getCategoryButtonStyle(categoryKey, index = 0) {
  const normalized = String(categoryKey || '').trim().toLowerCase();
  if (Object.hasOwn(CATEGORY_STYLE_MAP, normalized)) {
    return CATEGORY_STYLE_MAP[normalized];
  }
  const cycle = [BUTTON_STYLE.PRIMARY, BUTTON_STYLE.SUCCESS, BUTTON_STYLE.DANGER];
  return cycle[Math.abs(Number(index) || 0) % cycle.length];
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

async function callTelegramApi(botToken, method, payload) {
  const send = async (bodyPayload) => {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload),
    });
    try {
      return await res.json();
    } catch {
      return { ok: false, description: `HTTP ${res.status}` };
    }
  };

  const data = await send(payload);
  if (
    !data?.ok &&
    payload?.reply_markup?.inline_keyboard &&
    /\bstyle\b/i.test(String(data?.description || ''))
  ) {
    return send(stripButtonStyles(payload));
  }
  return data;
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

function buildRichMetaLine(fact) {
  const metaParts = [];
  if (fact.eraName) metaParts.push(`🏛 <b>${escapeTelegramHtml(fact.eraName)}</b>`);
  if (fact.year) metaParts.push(`📅 ${escapeTelegramHtml(fact.year)}`);
  else if (fact.century) metaParts.push(`📅 ${escapeTelegramHtml(fact.century)}`);
  if (fact.region) metaParts.push(`📍 ${escapeTelegramHtml(fact.region)}`);
  return metaParts.join(' · ');
}

function buildTopicCaptionAndKeyboard(fact, lang, origin, extraMatches = [], backTarget = null, isPhotoCaption = false) {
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

  let descBlock = '';
  if (fact.desc && fact.desc !== summary) {
    const cleanDesc = fact.desc.length > 180 ? `${fact.desc.slice(0, 177)}...` : fact.desc;
    descBlock = `<i>${escapeTelegramHtml(cleanDesc)}</i>`;
  }

  // Safely build summary blockquote without ever slicing inside an open HTML tag
  const buildTextWithSummary = (rawSummary) => {
    const bodyLines = [...headerLines];
    if (descBlock) bodyLines.push(descBlock);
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
  if (isPhotoCaption && text.length > 980 && trimmedSummary.length > 80) {
    const excess = text.length - 960;
    trimmedSummary = `${trimmedSummary.slice(0, Math.max(60, trimmedSummary.length - excess))}...`;
    text = buildTextWithSummary(trimmedSummary);
  }

  const inlineKeyboard = [
    [
      {
        text: isEn ? '📖 Read Full Details on Website' : '📖 خوێندنەوەی تەواو لە وێبسایت',
        url: directUrl,
        style: BUTTON_STYLE.SUCCESS,
      },
    ],
  ];

  const alternatives = extraMatches.filter((m) => m.id !== fact.id).slice(0, 3);
  if (alternatives.length > 0) {
    const altSuffix = resolvedBack.startsWith('sr:') ? `:${resolvedBack}` : '';
    alternatives.forEach((alt, idx) => {
      const label = alt.name.length > 40 ? `${alt.name.slice(0, 38)}…` : alt.name;
      inlineKeyboard.push([
        {
          text: `🔎 ${label}`,
          style: getCategoryButtonStyle(alt.category || alt.tag, idx),
          callback_data: fitCallbackData(
            `tp:${lang}:${alt.id}${altSuffix}`,
            `tp:${lang}:${alt.id}`
          ),
        },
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

  inlineKeyboard.push([
    {
      text: isEn ? '🔙 Back' : '🔙 گەڕانەوە',
      style: BUTTON_STYLE.DANGER,
      callback_data: resolvedBack,
    },
    {
      text: isEn ? '🏠 Home / Language' : '🏠 سەرەتا / زمان',
      style: BUTTON_STYLE.PRIMARY,
      callback_data: 'home',
    },
  ]);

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
  editTarget = null
) {
  const hasValidImageUrl = typeof fact.imageUrl === 'string' && /^https?:\/\//i.test(fact.imageUrl);
  const willUseEditText = Boolean(editTarget && editTarget.isTextMessage && editTarget.messageId);
  const { text, inlineKeyboard } = buildTopicCaptionAndKeyboard(
    fact,
    lang,
    origin,
    extraMatches,
    backTarget,
    hasValidImageUrl && !willUseEditText
  );

  // Inside interactive CallbackQuery flows on text messages, use editMessageText
  // so every section and button stays responsive in-place on the same message.
  if (willUseEditText) {
    const messageWithPreview = hasValidImageUrl
      ? `<a href="${escapeTelegramAttr(fact.imageUrl)}">&#8205;</a>${text}`
      : text;
    const extraOptions = hasValidImageUrl
      ? {
          link_preview_options: {
            is_disabled: false,
            url: fact.imageUrl,
            prefer_large_media: true,
            show_above_text: true,
          },
        }
      : {
          disable_web_page_preview: true,
        };

    return sendOrEditMessage(botToken, chatId, messageWithPreview, inlineKeyboard, editTarget, extraOptions);
  }

  if (hasValidImageUrl) {
    const photoResult = await callTelegramApi(botToken, 'sendPhoto', {
      chat_id: chatId,
      photo: fact.imageUrl,
      caption: text,
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: inlineKeyboard },
    });
    if (photoResult?.ok) {
      return photoResult;
    }
  }

  return sendOrEditMessage(botToken, chatId, text, inlineKeyboard, null, {
    disable_web_page_preview: false,
  });
}

async function sendBilingualHome(botToken, chatId, origin, editTarget = null) {
  const text = [
    '🗺 <b>Kurdistan Historical Map Bot</b>',
    '<i>بۆتی نەخشەی مێژوویی کوردستان</i>',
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
        style: BUTTON_STYLE.PRIMARY,
        callback_data: 'help:ckb:home:h',
      },
      {
        text: '🌐 وێبسایت / Website',
        style: BUTTON_STYLE.SUCCESS,
        url: origin,
      },
    ],
  ];

  return sendOrEditMessage(botToken, chatId, text, inlineKeyboard, editTarget, {
    disable_web_page_preview: true,
  });
}

async function sendLanguageMenu(botToken, chatId, lang, origin, editTarget = null, isOwner = false) {
  const isEn = lang === 'en';
  const text = isEn
    ? [
        '🗺 <b>Kurdistan Historical Map Bot</b>',
        '<i>Interactive Historical Encyclopedia</i>',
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
        text: isEn ? '📚 Topics List (Categories)' : '📚 لیستی بابەتەکان',
        style: BUTTON_STYLE.PRIMARY,
        callback_data: `cats:${lang}`,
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
        style: BUTTON_STYLE.PRIMARY,
        callback_data: `help:${lang}:home`,
      },
      {
        text: isEn ? '🌍 Language' : '🌍 زمان',
        style: BUTTON_STYLE.SUCCESS,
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
      style: BUTTON_STYLE.PRIMARY,
      callback_data: `stats:${lang}`,
    });
  }
  inlineKeyboard.push(bottomActionRow);

  if (Number(chatId) > 0 && /^https:\/\//i.test(origin)) {
    inlineKeyboard.push([
      {
        text: isEn ? '📲 Open Telegram Web App' : '📲 کردنەوەی وێب ئەپی تێلیگرام',
        style: BUTTON_STYLE.PRIMARY,
        web_app: { url: `${origin}/?telegram=1${isEn ? '&lang=en' : ''}` },
      },
    ]);
  }

  inlineKeyboard.push([
    {
      text: isEn ? '🔙 Back (Change Language)' : '🔙 گەڕانەوە (گۆڕینی زمان)',
      style: BUTTON_STYLE.DANGER,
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
        search: {
          title: '🔎 Search',
          body: '<b>Search the encyclopedia</b>\n\nSend a name, place, event, or keyword. For example: <code>Baban</code> or <code>Shanidar</code>.\n\n<i>Choose a result to open its summary, image, and full article.</i>',
        },
        browse: {
          title: '📚 Browse topics',
          body: '<b>Browse the collection</b>\n\n• <b>Topics List</b> opens categories and paged lists.\n• <b>Random</b> discovers a historical topic.\n• <b>Latest</b> shows recently added entries.',
        },
        commands: {
          title: '⌨️ Commands',
          body: `<b>Bot commands</b>\n\n<code>/start</code> — Welcome & language\n<code>/help</code> — Interactive help sections\n<code>/list</code> — Browse topics\n<code>/random</code> — Random topic\n<code>/latest</code> — Latest topics\n<code>/lang</code> or <code>/language</code> — Choose language${isOwner ? '\n<code>/stats</code> — Owner user &amp; group counts' : ''}`,
        },
        features: {
          title: '🗺 Topic cards',
          body: '<b>Rich topic cards</b>\n\nEvery section and button works seamlessly in-place with colorful topic buttons and Back/Home navigation.',
        },
      }
    : {
        search: {
          title: '🔎 گەڕان',
          body: '<b>گەڕان لە زانیارییەکان</b>\n\nناو، شوێن، ڕووداو یان وشەیەکی سەرەکی بنێرە. بۆ نموونە: <code>بابان</code> یان <code>شانەدەر</code>.\n\n<i>ئەنجامێک هەڵبژێرە بۆ بینینی پوختە، وێنە و بابەتی تەواو.</i>',
        },
        browse: {
          title: '📚 گەڕان لە بابەتەکان',
          body: '<b>بینینی کۆمەڵە بابەتەکان</b>\n\n• <b>لیستی بابەتەکان</b> پۆلێن و لیستی لاپەڕەبەلاپەڕە دەکاتەوە.\n• <b>هەڕەمەکی</b> بابەتێکی مێژوویی دەدۆزێتەوە.\n• <b>نوێترین</b> بابەتە تازە زیادکراوەکان پیشان دەدات.',
        },
        commands: {
          title: '⌨️ فەرمانەکان',
          body: `<b>فەرمانەکانی بۆت</b>\n\n<code>/start</code> — بەخێرهاتن و زمان\n<code>/help</code> — بەشەکانی ڕێنمایی\n<code>/list</code> — گەڕان لە بابەتەکان\n<code>/random</code> — بابەتی هەڕەمەکی\n<code>/latest</code> — نوێترین بابەتەکان\n<code>/lang</code> یان <code>/language</code> — هەڵبژاردنی زمان${isOwner ? '\n<code>/stats</code> — ژمارەی بەکارهێنەر و گرووپەکان (تایبەت بە خاوەن)' : ''}`,
        },
        features: {
          title: '🗺 کارتی بابەت',
          body: '<b>کارتی دەوڵەمەندی بابەت</b>\n\nهەموو بەش و دوگمەکان لە هەمان نامەدا بە ڕەنگاوڕەنگی و بە دوگمەی گەڕانەوە بۆ دۆخی پێشوو کاردەکەن.',
        },
      };

  const safeSection = Object.hasOwn(sections, section) ? section : 'home';
  const homeSuffix = fromHome ? ':h' : '';
  const buttons = [];

  if (safeSection === 'home') {
    buttons.push(
      [
        {
          text: sections.search.title,
          style: BUTTON_STYLE.PRIMARY,
          callback_data: `help:${lang}:search${homeSuffix}`,
        },
        {
          text: sections.browse.title,
          style: BUTTON_STYLE.SUCCESS,
          callback_data: `help:${lang}:browse${homeSuffix}`,
        },
      ],
      [
        {
          text: sections.commands.title,
          style: BUTTON_STYLE.PRIMARY,
          callback_data: `help:${lang}:commands${homeSuffix}`,
        },
        {
          text: sections.features.title,
          style: BUTTON_STYLE.SUCCESS,
          callback_data: `help:${lang}:features${homeSuffix}`,
        },
      ],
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
      ]
    );
    const helpBottomRow = [
      {
        text: isEn ? '🌍 Language' : '🌍 زمان',
        style: BUTTON_STYLE.SUCCESS,
        callback_data: `langs:${lang}:help`,
      },
    ];
    if (isOwner) {
      helpBottomRow.push({
        text: isEn ? '📊 Stats' : '📊 ئامار',
        style: BUTTON_STYLE.PRIMARY,
        callback_data: `stats:${lang}:help`,
      });
    }
    buttons.push(helpBottomRow);
  } else if (safeSection === 'browse') {
    buttons.push(
      [
        {
          text: isEn ? '📚 Topics List' : '📚 لیستی بابەتەکان',
          style: BUTTON_STYLE.PRIMARY,
          callback_data: `cats:${lang}`,
        },
        {
          text: isEn ? '🆕 Latest' : '🆕 نوێترین',
          style: BUTTON_STYLE.SUCCESS,
          callback_data: `latest:${lang}`,
        },
      ],
      [
        {
          text: isEn ? '🎲 Random Topic' : '🎲 بابەتی هەڕەمەکی',
          style: BUTTON_STYLE.SUCCESS,
          callback_data: `random:${lang}`,
        },
      ]
    );
  } else if (safeSection === 'search' || safeSection === 'features') {
    buttons.push([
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
    ]);
  } else if (safeSection === 'commands') {
    const cmdRow = [
      {
        text: isEn ? '🌍 Language' : '🌍 زمان',
        style: BUTTON_STYLE.SUCCESS,
        callback_data: `langs:${lang}:help`,
      },
    ];
    if (isOwner) {
      cmdRow.push({
        text: isEn ? '📊 Stats' : '📊 ئامار',
        style: BUTTON_STYLE.PRIMARY,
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

  buttons.push([
    {
      text: isEn ? '🔙 Back' : '🔙 گەڕانەوە',
      style: BUTTON_STYLE.DANGER,
      callback_data: backTarget,
    },
    {
      text: isEn ? '🏠 Home' : '🏠 سەرەتا',
      style: BUTTON_STYLE.PRIMARY,
      callback_data: 'home',
    },
  ]);

  const text =
    safeSection === 'home'
      ? isEn
        ? [
            '📖 <b>Kurdistan Historical Map Bot — Help</b>',
            '<i>Interactive Guide &amp; Sections</i>',
            '',
            richBlockquote(
              'Choose any topic below to view tips, commands, or jump straight to browsing historical entries.'
            ),
          ].join('\n')
        : [
            '📖 <b>بۆتی نەخشەی مێژوویی کوردستان — ڕێنمایی</b>',
            '<i>ڕێبەری کارلێکەر و بەشەکان</i>',
            '',
            richBlockquote(
              'بەشێک لە خوارەوە هەڵبژێرە بۆ زانینی شێوازی گەڕان، بینینی پۆلێنەکان و فەرمانەکانی بۆت.'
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
      {
        text: `${currentLang === 'ckb' ? '✅ ' : ''}☀️ کوردی (سۆرانی)`,
        style: BUTTON_STYLE.SUCCESS,
        callback_data: 'setlang:ckb',
      },
      {
        text: `${currentLang === 'en' ? '✅ ' : ''}🇬🇧 English`,
        style: BUTTON_STYLE.PRIMARY,
        callback_data: 'setlang:en',
      },
    ],
    [
      {
        text: isEn ? '🔙 Back' : '🔙 گەڕانەوە',
        style: BUTTON_STYLE.DANGER,
        callback_data: backTarget,
      },
      {
        text: isEn ? '🏠 Home' : '🏠 سەرەتا',
        style: BUTTON_STYLE.PRIMARY,
        callback_data: 'home',
      },
    ],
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

  const buttons = [
    [
      {
        text: isEn ? '🔙 Back' : '🔙 گەڕانەوە',
        style: BUTTON_STYLE.DANGER,
        callback_data: `menu:${lang}`,
      },
      {
        text: isEn ? '🏠 Home' : '🏠 سەرەتا',
        style: BUTTON_STYLE.PRIMARY,
        callback_data: 'home',
      },
    ],
  ];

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
        text: isEn ? '🔄 Refresh' : '🔄 نوێکردنەوە',
        style: BUTTON_STYLE.SUCCESS,
        callback_data: `stats:${lang}:${originScreen}`,
      },
    ],
    [
      {
        text: isEn ? '🔙 Back' : '🔙 گەڕانەوە',
        style: BUTTON_STYLE.DANGER,
        callback_data: backTarget,
      },
      {
        text: isEn ? '🏠 Home' : '🏠 سەرەتا',
        style: BUTTON_STYLE.PRIMARY,
        callback_data: 'home',
      },
    ],
  ];

  if (!store?.getStats) {
    return sendOrEditMessage(
      botToken,
      chatId,
      isEn
        ? '📊 Cloudflare D1 database is not bound yet. Add a D1 binding named <code>DB</code> in Worker Settings -> Bindings.'
        : '📊 بنکەی زانیاریی Cloudflare D1 هێشتا نەبەستراوەتەوە. لە ڕێکخستنەکانی Worker -> Bindings بەستەری D1 بە ناوی <code>DB</code> زیاد بکە.',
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
      isEn ? '📊 Cloudflare D1 is currently unavailable.' : '📊 بنکەی زانیاریی Cloudflare D1 لە ئێستادا بەردەست نییە.',
      navKeyboard,
      editTarget,
      { disable_web_page_preview: true }
    );
  }
  const groupCount = Number(stats.groups ?? stats.chats ?? 0);
  return sendOrEditMessage(
    botToken,
    chatId,
    isEn
      ? [
          '📊 <b>Bot Live Statistics</b>',
          '<i>Owner Dashboard · Cloudflare D1</i>',
          '',
          richBlockquote(`👤 Users: <b>${stats.users}</b>\n👥 Groups (chat_id): <b>${groupCount}</b>`),
        ].join('\n')
      : [
          '📊 <b>ئاماری زیندووی بۆت</b>',
          '<i>داشبۆردی خاوەنی بۆت · Cloudflare D1</i>',
          '',
          richBlockquote(`👤 بەکارهێنەران: <b>${stats.users}</b>\n👥 گرووپەکان (chat_id): <b>${groupCount}</b>`),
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

  const buttons = categories.map((cat, idx) => {
    const safeCatId = String(cat.id || 'all').slice(0, 32);
    const label = `${cat.icon || '📁'} ${cat.name} (${cat.count})`;
    return [
      {
        text: label.length > 56 ? `${label.slice(0, 54)}…` : label,
        style: getCategoryButtonStyle(cat.id, idx),
        callback_data: fitCallbackData(`cat:${lang}:${safeCatId}:0`, `cat:${lang}:all:0`),
      },
    ];
  });

  buttons.push([
    {
      text: isEn ? '🔙 Back' : '🔙 گەڕانەوە',
      style: BUTTON_STYLE.DANGER,
      callback_data: `menu:${lang}`,
    },
    {
      text: isEn ? '🏠 Home' : '🏠 سەرەتا',
      style: BUTTON_STYLE.PRIMARY,
      callback_data: 'home',
    },
  ]);

  return sendOrEditMessage(botToken, chatId, text, buttons, editTarget, {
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
    const fullLabel = `📌 ${item.name}${yearHint}`;
    const btnText = fullLabel.length > 52 ? `${item.name.slice(0, 48)}…` : fullLabel;
    return [
      {
        text: btnText.startsWith('📌') ? btnText : `📌 ${btnText}`,
        style: getCategoryButtonStyle(item.category || item.tag || category.id, idx),
        callback_data: fitCallbackData(
          `tp:${lang}:${item.id}:c:${safeCatId}:${currentPage}`,
          `tp:${lang}:${item.id}:cats`
        ),
      },
    ];
  });

  const navRow = [];
  if (currentPage > 0) {
    navRow.push({
      text: isEn ? '⬅️ Previous' : '⬅️ پێشوو',
      style: BUTTON_STYLE.PRIMARY,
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

  buttons.push([
    {
      text: isEn ? '🔙 Back' : '🔙 گەڕانەوە',
      style: BUTTON_STYLE.DANGER,
      callback_data: `cats:${lang}`,
    },
    {
      text: isEn ? '🏠 Home' : '🏠 سەرەتا',
      style: BUTTON_STYLE.PRIMARY,
      callback_data: 'home',
    },
  ]);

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
  editTarget = null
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
        [
          {
            text: isEn ? '🔙 Back' : '🔙 گەڕانەوە',
            style: BUTTON_STYLE.DANGER,
            callback_data: `menu:${activeLang}`,
          },
          {
            text: isEn ? '🏠 Home' : '🏠 سەرەتا',
            style: BUTTON_STYLE.PRIMARY,
            callback_data: 'home',
          },
        ],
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
      null
    );
  }

  const resultRows = [];
  const buttons = [];
  items.forEach((item, idx) => {
    const yearTag = item.year || item.century ? ` <i>(${escapeTelegramHtml(item.year || item.century)})</i>` : '';
    resultRows.push(`${idx + 1}. <b>${escapeTelegramHtml(item.name)}</b>${yearTag}`);
    const label = item.name.length > 42 ? `${item.name.slice(0, 40)}…` : item.name;
    buttons.push([
      {
        text: `📌 ${label}`,
        style: getCategoryButtonStyle(item.category || item.tag, idx),
        callback_data: fitCallbackData(
          `tp:${activeLang}:${item.id}:sr:${sid}`,
          `tp:${activeLang}:${item.id}`
        ),
      },
    ]);
  });

  const lines = [
    isEn
      ? `🔎 <b>Search Results for "${escapeTelegramHtml(queryText)}"</b> (${searchResult.totalMatches})`
      : `🔎 <b>ئەنجامی گەڕان بۆ «${escapeTelegramHtml(queryText)}»</b> (${searchResult.totalMatches})`,
    '',
    richBlockquote(resultRows.join('\n')),
    '',
    isEn ? '👇 <i>Choose a topic below to open its full card:</i>' : '👇 <i>یەکێک لە خوارەوە هەڵبژێرە بۆ بینینی کارتی بابەتەکە:</i>',
  ];

  buttons.push([
    {
      text: isEn ? '🔙 Back' : '🔙 گەڕانەوە',
      style: BUTTON_STYLE.DANGER,
      callback_data: `menu:${activeLang}`,
    },
    {
      text: isEn ? '🏠 Home' : '🏠 سەرەتا',
      style: BUTTON_STYLE.PRIMARY,
      callback_data: 'home',
    },
  ]);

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
    buttons.push([
      {
        text: `📌 ${label}`,
        style: getCategoryButtonStyle(item.category || item.tag, idx),
        callback_data: `tp:${lang}:${item.id}:l`,
      },
    ]);
  });

  const lines = [
    isEn ? '🆕 <b>Latest Historical Topics</b>' : '🆕 <b>نوێترین بابەتە مێژووییەکان</b>',
    '',
    richBlockquote(latestRows.join('\n')),
    '',
    isEn ? '👇 <i>Tap any entry below to read it:</i>' : '👇 <i>هەر بابەتێک دابگریت پوختەکەیت بۆ دەکاتەوە:</i>',
  ];

  buttons.push([
    {
      text: isEn ? '🔙 Back' : '🔙 گەڕانەوە',
      style: BUTTON_STYLE.DANGER,
      callback_data: `menu:${lang}`,
    },
    {
      text: isEn ? '🏠 Home' : '🏠 سەرەتا',
      style: BUTTON_STYLE.PRIMARY,
      callback_data: 'home',
    },
  ]);

  return sendOrEditMessage(botToken, chatId, lines.join('\n'), buttons, editTarget, {
    disable_web_page_preview: true,
  });
}

/**
 * Telegram Bot Webhook Handler:
 * POST /api/telegram/webhook
 */
export async function handleTelegramWebhookRequest(request, env = {}) {
  const webhookSecret = String(env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  if (webhookSecret) {
    const incomingSecret = request.headers.get('x-telegram-bot-api-secret-token') || '';
    if (!timingSafeEqualString(incomingSecret, webhookSecret)) {
      return jsonResponse({ ok: false, error: 'Unauthorized webhook secret.' }, 401);
    }
  }

  const botToken = String(env.TELEGRAM_BOT_TOKEN || '').trim();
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
  const store =
    env.TELEGRAM_STORE ||
    createTelegramD1Store(env.DB || env.TELEGRAM_DB || env.D1_DB);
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
        const { summary } = buildTopicSummary(fact, lang, 450);
        const directUrl = buildTopicWebsiteUrl(origin, fact.id, lang);
        const metaLine = buildRichMetaLine(fact);
        const msgLines = [`📌 <b>${escapeTelegramHtml(fact.name)}</b>`];
        if (metaLine) {
          msgLines.push(metaLine);
        }
        if (summary) msgLines.push('', richBlockquote(escapeTelegramHtml(summary)));

        const article = {
          type: 'article',
          id: `${lang}_${fact.id}`,
          title: fact.name,
          description: fact.desc || summary.slice(0, 110),
          input_message_content: {
            message_text: msgLines.join('\n'),
            parse_mode: 'HTML',
          },
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: isEn ? '📖 Read Full Details on Website' : '📖 خوێندنەوەی تەواو لە وێبسایت',
                  style: BUTTON_STYLE.SUCCESS,
                  url: directUrl,
                },
              ],
            ],
          },
        };
        if (fact.imageUrl) {
          article.thumbnail_url = fact.imageUrl;
        }
        return article;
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
            } else if (parts[3] === 'cats') {
              backTarget = `cats:${lang}`;
            } else if (parts[3] === 'l') {
              backTarget = `latest:${lang}`;
            } else if (parts[3] === 'sr' && parts[4]) {
              backTarget = `sr:${parts[4]}:${lang}`;
            }
            const fact = await getTopicById(id, { lang, env });
            if (fact) {
              await sendTopicCardToChat(botToken, chatId, fact, lang, origin, [], backTarget, editTarget);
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
                editTarget
              );
            } else {
              await sendLanguageMenu(botToken, chatId, fallbackLang, origin, editTarget, ownerAccess);
            }
          } else if (action === 'cats') {
            const lang = parts[1] === 'en' ? 'en' : 'ckb';
            await sendCategoriesMenu(botToken, chatId, lang, origin, env, editTarget);
          } else if (action === 'cat') {
            const lang = parts[1] === 'en' ? 'en' : 'ckb';
            const catId = parts[2] || 'all';
            const page = Number(parts[3]) || 0;
            await sendCategoryTopicsPage(botToken, chatId, lang, catId, page, origin, env, editTarget);
          } else if (action === 'random') {
            const lang = parts[1] === 'en' ? 'en' : 'ckb';
            const fact = await getRandomTopic({ lang, env });
            if (fact) {
              await sendTopicCardToChat(botToken, chatId, fact, lang, origin, [], `menu:${lang}`, editTarget);
            } else {
              callbackNotice = lang === 'en' ? 'No topics available.' : 'هیچ بابەتێک بەردەست نییە.';
            }
          } else if (action === 'latest') {
            const lang = parts[1] === 'en' ? 'en' : 'ckb';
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
        const arg = text.replace(/^\/start(?:@\w+)?/i, '').trim();
        const topicStartMatch = arg.match(/^topic_(ckb|en)_(\d+)$/i) || arg.match(/^topic_(\d+)$/i);
        if (topicStartMatch) {
          const lang = topicStartMatch.length === 3 ? topicStartMatch[1].toLowerCase() : 'ckb';
          const id = Number(topicStartMatch.length === 3 ? topicStartMatch[2] : topicStartMatch[1]);
          const fact = await getTopicById(id, { lang, env });
          if (fact) {
            await sendTopicCardToChat(botToken, chatId, fact, lang, origin, [], `menu:${lang}`, null);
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
        await sendRichHelpMenu(botToken, chatId, savedLang, null, 'home', false, ownerAccess);
        return jsonResponse({ ok: true });
      }

      if (command === '/language' || command === '/lang') {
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

      if (command === '/random') {
        const fact = await getRandomTopic({ lang: savedLang, env });
        if (fact) {
          await sendTopicCardToChat(botToken, chatId, fact, savedLang, origin, [], `menu:${savedLang}`, null);
        }
        return jsonResponse({ ok: true });
      }

      if (command === '/list' || command === '/topics' || command === '/categories') {
        await sendCategoriesMenu(botToken, chatId, savedLang, origin, env);
        return jsonResponse({ ok: true });
      }

      if (command === '/latest') {
        await handleLatestForChat(botToken, chatId, savedLang, origin, env);
        return jsonResponse({ ok: true });
      }

      // Allow plain text phrases like "لیستی بابەتەکان" or "پۆلێنەکان" to open the Categories menu
      if (text === 'لیستی بابەتەکان' || text === 'پۆلێنەکان' || text.toLowerCase() === 'topics list') {
        await sendCategoriesMenu(botToken, chatId, text.toLowerCase() === 'topics list' ? 'en' : savedLang, origin, env);
        return jsonResponse({ ok: true });
      }

      // Unknown slash commands open bilingual welcome + language selector
      if (text.startsWith('/')) {
        await sendBilingualHome(botToken, chatId, origin);
        return jsonResponse({ ok: true });
      }

      await handleQueryTextForChat(botToken, chatId, text, 'auto', origin, env);
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error('Telegram webhook processing error:', err);
    // Acknowledge to Telegram so transient failures don't create infinite retry loops
    return jsonResponse({ ok: true, warning: 'Processed with fallback' });
  }
}

/**
 * Authenticated Webhook Registration Endpoint:
 * POST /api/telegram/setup
 * Requires Authorization: Bearer <TELEGRAM_WEBHOOK_SECRET> (or JSON body { secret })
 */
export async function handleTelegramSetupRequest(request, env = {}) {
  const webhookSecret = String(env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  if (!webhookSecret) {
    return jsonResponse(
      {
        ok: false,
        error: 'TELEGRAM_WEBHOOK_SECRET must be set on the server before calling /api/telegram/setup.',
      },
      403
    );
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const authHeader = request.headers.get('authorization') || '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const providedSecret = bearerToken || String(body?.secret || '').trim();

  if (!providedSecret || !timingSafeEqualString(providedSecret, webhookSecret)) {
    return jsonResponse({ ok: false, error: 'Invalid or missing setup secret.' }, 401);
  }

  const botToken = String(env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!botToken) {
    return jsonResponse(
      { ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured on the server.' },
      500
    );
  }

  const origin = resolveSiteOrigin(request, env);
  const webhookUrl = `${origin}/api/telegram/webhook`;

  const setWebhookRes = await callTelegramApi(botToken, 'setWebhook', {
    url: webhookUrl,
    secret_token: webhookSecret,
    allowed_updates: ['message', 'callback_query', 'inline_query'],
  });

  const setCommandsRes = await callTelegramApi(botToken, 'setMyCommands', {
    commands: [
      { command: 'start', description: 'دەستپێک و زمان / Start & Language' },
      { command: 'help', description: 'ڕێنمایی بەکارهێنانی بۆت / Bot usage help' },
      { command: 'list', description: 'لیستی بابەتەکان بەپێی پۆلێن / Topics by category' },
      { command: 'random', description: 'بابەتێکی مێژوویی هەڕەمەکی / Random topic' },
      { command: 'latest', description: 'نوێترین بابەتەکان / Latest topics' },
      { command: 'language', description: 'گۆڕینی زمانی بۆت / Change bot language' },
      { command: 'lang', description: 'هەڵبژاردنی زمان / Choose language' },
      { command: 'stats', description: 'ئاماری بەکارهێنەر و گفتوگۆکان / Statistics' },
    ],
  });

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
    commandsConfigured: Boolean(setCommandsRes?.ok),
  });
}

/**
 * Authenticated Webhook Status Endpoint:
 * GET /api/telegram/status
 */
export async function handleTelegramStatusRequest(request, env = {}) {
  const botToken = String(env.TELEGRAM_BOT_TOKEN || '').trim();
  const webhookSecret = String(env.TELEGRAM_WEBHOOK_SECRET || '').trim();

  if (!webhookSecret) {
    return jsonResponse(
      { ok: false, error: 'TELEGRAM_WEBHOOK_SECRET is not configured on the server.' },
      403
    );
  }

  const authHeader = request.headers.get('authorization') || '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  if (!bearerToken || !timingSafeEqualString(bearerToken, webhookSecret)) {
    return jsonResponse({ ok: false, error: 'Unauthorized.' }, 401);
  }

  if (!botToken) {
    return jsonResponse({ ok: false, botConfigured: false }, 200);
  }

  const info = await callTelegramApi(botToken, 'getWebhookInfo', {});
  return jsonResponse({
    ok: Boolean(info?.ok),
    botConfigured: true,
    webhook: info?.result
      ? {
          url: info.result.url || '',
          pendingUpdateCount: info.result.pending_update_count || 0,
          lastErrorMessage: info.result.last_error_message || '',
        }
      : null,
  });
}
