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

async function callTelegramApi(botToken, method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = { ok: false, description: `HTTP ${res.status}` };
  }
  return data;
}

function buildTopicCaptionAndKeyboard(fact, lang, origin, extraMatches = []) {
  const isEn = lang === 'en';
  const maxSummaryLen = fact.imageUrl ? 380 : 620;
  const { summary } = buildTopicSummary(fact, lang, maxSummaryLen);
  const directUrl = buildTopicWebsiteUrl(origin, fact.id, lang);

  const metaParts = [];
  if (fact.eraName) metaParts.push(`🏛 <b>${escapeTelegramHtml(fact.eraName)}</b>`);
  if (fact.year) metaParts.push(`📅 ${escapeTelegramHtml(fact.year)}`);
  else if (fact.century) metaParts.push(`📅 ${escapeTelegramHtml(fact.century)}`);
  if (fact.region) metaParts.push(`📍 ${escapeTelegramHtml(fact.region)}`);

  const lines = [`📌 <b>${escapeTelegramHtml(fact.name)}</b>`];
  if (metaParts.length > 0) {
    lines.push(metaParts.join(' · '));
  }
  if (fact.desc && fact.desc !== summary) {
    lines.push(`<i>${escapeTelegramHtml(fact.desc)}</i>`);
  }
  if (summary) {
    lines.push('', escapeTelegramHtml(summary));
  }

  let text = lines.join('\n');
  if (fact.imageUrl && text.length > 980) {
    text = `${text.slice(0, 975)}...`;
  }

  const inlineKeyboard = [
    [
      {
        text: isEn ? '📖 Read Full Details on Website' : '📖 خوێندنەوەی تەواو لە وێبسایت',
        url: directUrl,
      },
    ],
  ];

  const alternatives = extraMatches.filter((m) => m.id !== fact.id).slice(0, 3);
  if (alternatives.length > 0) {
    for (const alt of alternatives) {
      const label = alt.name.length > 40 ? `${alt.name.slice(0, 38)}…` : alt.name;
      inlineKeyboard.push([
        {
          text: `🔎 ${label}`,
          callback_data: `topic:${lang}:${alt.id}`,
        },
      ]);
    }
  }

  inlineKeyboard.push([
    {
      text: isEn ? '📚 Topics List' : '📚 لیستی بابەتەکان',
      callback_data: `cats:${lang}`,
    },
    {
      text: isEn ? '🎲 Random Topic' : '🎲 بابەتی هەڕەمەکی',
      callback_data: `random:${lang}`,
    },
  ]);

  inlineKeyboard.push([
    {
      text: isEn ? '🗺 Open Map' : '🗺 نەخشەی وێبسایت',
      url: isEn ? `${origin}/?view=map&lang=en` : `${origin}/?view=map`,
    },
  ]);

  return { text, directUrl, inlineKeyboard };
}

async function sendTopicCardToChat(botToken, chatId, fact, lang, origin, extraMatches = []) {
  const { text, inlineKeyboard } = buildTopicCaptionAndKeyboard(fact, lang, origin, extraMatches);

  if (fact.imageUrl) {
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

  return callTelegramApi(botToken, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: false,
    reply_markup: { inline_keyboard: inlineKeyboard },
  });
}

async function sendWelcomeMessage(botToken, chatId, lang, origin) {
  const isEn = lang === 'en';
  const text = isEn
    ? [
        '🗺 <b>Kurdistan Historical Map Bot</b>',
        '',
        'Write the name of any Kurdish principality, historical figure, ancient site, city, or battle (e.g. <code>Baban</code>, <code>Ardalan</code>, <code>Shanidar</code>, <code>Saladin</code>).',
        '',
        'I will reply with a concise summary and a direct button to open the full interactive topic on the website.',
      ].join('\n')
    : [
        '🗺 <b>بۆتی نەخشەی مێژوویی کوردستان</b>',
        '',
        'ناوی هەر میرنشین، کەسایەتی، شوێنەوار، شار یان ڕووداوێکی مێژوویی بنووسە (بۆ نموونە: <code>بابان</code>، <code>ئەردەڵان</code>، <code>شانەدەر</code>، <code>قازی محەمەد</code>).',
        '',
        'من پوختەی بابەتەکەت بۆ دەهێنمەوە و دوگمەی ڕاستەوخۆشت دەدەمێ بۆ کردنەوەی درێژەی بابەتەکە لە وێبسایتەکەدا.',
      ].join('\n');

  const inlineKeyboard = [
    [
      {
        text: isEn ? '📚 Topics List (Categories)' : '📚 لیستی بابەتەکان',
        callback_data: `cats:${lang}`,
      },
    ],
    [
      {
        text: isEn ? '🎲 Random Topic' : '🎲 بابەتی هەڕەمەکی',
        callback_data: `random:${lang}`,
      },
      {
        text: isEn ? '🆕 Latest Topics' : '🆕 نوێترین بابەتەکان',
        callback_data: `latest:${lang}`,
      },
    ],
    [
      {
        text: isEn ? '🌐 Open Website' : '🌐 کردنەوەی وێبسایت',
        url: isEn ? `${origin}/?lang=en` : origin,
      },
      {
        text: isEn ? 'کوردی ☀️' : '🇬🇧 English',
        callback_data: `lang:${isEn ? 'ckb' : 'en'}`,
      },
    ],
  ];

  return callTelegramApi(botToken, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: inlineKeyboard },
  });
}

async function sendOrEditMessage(botToken, chatId, text, inlineKeyboard, editTarget) {
  if (editTarget && editTarget.isTextMessage && editTarget.messageId) {
    const edited = await callTelegramApi(botToken, 'editMessageText', {
      chat_id: chatId,
      message_id: editTarget.messageId,
      text,
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: inlineKeyboard },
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
  });
}

async function sendCategoriesMenu(botToken, chatId, lang, origin, env, editTarget = null) {
  const isEn = lang === 'en';
  const categories = await getEncyclopediaCategories({ lang, env });

  if (!categories.length) {
    return sendWelcomeMessage(botToken, chatId, lang, origin);
  }

  const text = isEn
    ? [
        '📚 <b>Topics List & Categories</b>',
        '',
        'Choose a category below to browse all topics inside it:',
      ].join('\n')
    : [
        '📚 <b>لیستی بابەتەکان بەپێی پۆلێن</b>',
        '',
        'پۆلێنێک هەڵبژێرە بۆ بینینی تەواوی بابەتەکانی ناوی:',
      ].join('\n');

  const buttons = categories.map((cat) => {
    const safeCatId = String(cat.id || 'all').slice(0, 36);
    const label = `${cat.icon || '📁'} ${cat.name} (${cat.count})`;
    return [
      {
        text: label.length > 56 ? `${label.slice(0, 54)}…` : label,
        callback_data: `cat:${lang}:${safeCatId}:0`,
      },
    ];
  });

  buttons.push([
    {
      text: isEn ? '🌐 Open Website' : '🌐 کردنەوەی وێبسایت',
      url: isEn ? `${origin}/?view=menu&lang=en` : `${origin}/?view=menu`,
    },
    {
      text: isEn ? 'کوردی ☀️' : '🇬🇧 English',
      callback_data: `cats:${isEn ? 'ckb' : 'en'}`,
    },
  ]);

  return sendOrEditMessage(botToken, chatId, text, buttons, editTarget);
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
    isEn
      ? `Page <b>${currentPage + 1}</b> of <b>${totalPages}</b> · Total: <b>${totalItems}</b> topics`
      : `لاپەڕە <b>${currentPage + 1}</b> لە <b>${totalPages}</b> · کۆی گشتی: <b>${totalItems}</b> بابەت`,
    '',
    isEn ? 'Tap any topic below to read its summary:' : 'هەر بابەتێک دابگریت پوختەکەیت بۆ دەهێنێتەوە:',
  ];

  const buttons = items.map((item) => {
    const yearHint = item.year || item.century ? ` (${item.year || item.century})` : '';
    const fullLabel = `📌 ${item.name}${yearHint}`;
    const btnText = fullLabel.length > 52 ? `${item.name.slice(0, 48)}…` : fullLabel;
    return [
      {
        text: btnText.startsWith('📌') ? btnText : `📌 ${btnText}`,
        callback_data: `topic:${lang}:${item.id}`,
      },
    ];
  });

  const safeCatId = String(category.id || 'all').slice(0, 36);
  const navRow = [];
  if (currentPage > 0) {
    navRow.push({
      text: isEn ? '⬅️ Previous' : '⬅️ پێشوو',
      callback_data: `cat:${lang}:${safeCatId}:${currentPage - 1}`,
    });
  }
  if (currentPage < totalPages - 1) {
    navRow.push({
      text: isEn ? 'Next ➡️' : 'دواتر ➡️',
      callback_data: `cat:${lang}:${safeCatId}:${currentPage + 1}`,
    });
  }
  if (navRow.length > 0) {
    buttons.push(navRow);
  }

  buttons.push([
    {
      text: isEn ? '🔙 Back to Categories' : '🔙 گەڕانەوە بۆ پۆلێنەکان',
      callback_data: `cats:${lang}`,
    },
    {
      text: isEn ? '🌐 Website' : '🌐 وێبسایت',
      url: isEn ? `${origin}/?view=menu&lang=en` : `${origin}/?view=menu`,
    },
  ]);

  return sendOrEditMessage(botToken, chatId, lines.join('\n'), buttons, editTarget);
}

async function handleQueryTextForChat(botToken, chatId, queryText, langHint, origin, env) {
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
          `🔍 No topic found for <b>${escapeTelegramHtml(queryText)}</b>.`,
          '',
          'Try a shorter keyword or choose one of the quick options below:',
        ].join('\n')
      : [
          `🔍 هیچ بابەتێک بۆ <b>«${escapeTelegramHtml(queryText)}»</b> نەدۆزرایەوە.`,
          '',
          'وشەیەکی سادەتر بنووسە (بۆ نموونە: <code>بابان</code> یان <code>شانەدەر</code>) یان لە خوارەوە یەکێک هەڵبژێرە:',
        ].join('\n');

    return callTelegramApi(botToken, 'sendMessage', {
      chat_id: chatId,
      text: noResultText,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            { text: isEn ? '🎲 Random Topic' : '🎲 بابەتی هەڕەمەکی', callback_data: `random:${activeLang}` },
            { text: isEn ? '🆕 Latest' : '🆕 نوێترینەکان', callback_data: `latest:${activeLang}` },
          ],
          [
            {
              text: isEn ? '🌐 Open Website' : '🌐 کردنەوەی وێبسایت',
              url: isEn ? `${origin}/?lang=en` : origin,
            },
          ],
        ],
      },
    });
  }

  const top = items[0];
  const second = items[1];
  const isClearWinner =
    items.length === 1 ||
    top.score >= 380 ||
    (second && top.score >= second.score * 1.65);

  if (isClearWinner) {
    return sendTopicCardToChat(botToken, chatId, top, activeLang, origin, items.slice(1));
  }

  const lines = [
    isEn
      ? `🔎 Found <b>${searchResult.totalMatches}</b> matching topics for <b>"${escapeTelegramHtml(queryText)}"</b>. Choose one to read its summary:`
      : `🔎 بۆ <b>«${escapeTelegramHtml(queryText)}»</b> چەند بابەتێک دۆزرانەوە (${searchResult.totalMatches}). یەکێکیان هەڵبژێرە بۆ بینینی پوختەکەی:`,
    '',
  ];

  const buttons = [];
  items.forEach((item, idx) => {
    const yearTag = item.year || item.century ? ` (${escapeTelegramHtml(item.year || item.century)})` : '';
    lines.push(`${idx + 1}. <b>${escapeTelegramHtml(item.name)}</b>${yearTag}`);
    const label = item.name.length > 42 ? `${item.name.slice(0, 40)}…` : item.name;
    buttons.push([
      {
        text: `📌 ${label}`,
        callback_data: `topic:${activeLang}:${item.id}`,
      },
    ]);
  });

  buttons.push([
    {
      text: isEn ? '🌐 Open Website' : '🌐 کردنەوەی وێبسایت',
      url: isEn ? `${origin}/?lang=en` : origin,
    },
  ]);

  return callTelegramApi(botToken, 'sendMessage', {
    chat_id: chatId,
    text: lines.join('\n'),
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: buttons },
  });
}

async function handleLatestForChat(botToken, chatId, lang, origin, env) {
  const isEn = lang === 'en';
  const latest = await getLatestTopics({ lang, limit: 5, env });
  if (!latest.length) {
    return sendWelcomeMessage(botToken, chatId, lang, origin);
  }
  const lines = [
    isEn ? '🆕 <b>Latest Topics in the Encyclopedia:</b>' : '🆕 <b>نوێترین بابەتەکانی ناو وێبسایت:</b>',
    '',
  ];
  const buttons = [];
  latest.forEach((item, idx) => {
    lines.push(`${idx + 1}. <b>${escapeTelegramHtml(item.name)}</b>`);
    const label = item.name.length > 42 ? `${item.name.slice(0, 40)}…` : item.name;
    buttons.push([{ text: `📌 ${label}`, callback_data: `topic:${lang}:${item.id}` }]);
  });
  buttons.push([
    {
      text: isEn ? '📚 Topics List' : '📚 لیستی بابەتەکان',
      callback_data: `cats:${lang}`,
    },
    {
      text: isEn ? '🌐 Open Website' : '🌐 کردنەوەی وێبسایت',
      url: isEn ? `${origin}/?lang=en` : origin,
    },
  ]);

  return callTelegramApi(botToken, 'sendMessage', {
    chat_id: chatId,
    text: lines.join('\n'),
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: buttons },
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
        const msgLines = [`📌 <b>${escapeTelegramHtml(fact.name)}</b>`];
        if (fact.eraName || fact.year || fact.century) {
          msgLines.push(
            `🏛 ${escapeTelegramHtml([fact.eraName, fact.year || fact.century].filter(Boolean).join(' · '))}`
          );
        }
        if (summary) msgLines.push('', escapeTelegramHtml(summary));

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

    // 2. Handle Inline Button Callbacks
    if (update.callback_query && update.callback_query.id) {
      const cq = update.callback_query;
      const cqId = cq.id;
      const chatId = cq.message?.chat?.id;
      const editTarget = {
        messageId: cq.message?.message_id,
        isTextMessage: Boolean(cq.message?.text && !cq.message?.photo),
      };
      const data = String(cq.data || '');

      await callTelegramApi(botToken, 'answerCallbackQuery', {
        callback_query_id: cqId,
      });

      if (!chatId) return jsonResponse({ ok: true });

      const parts = data.split(':');
      const action = parts[0];

      if (action === 'topic') {
        const lang = parts[1] === 'en' ? 'en' : 'ckb';
        const id = Number(parts[2]);
        const fact = await getTopicById(id, { lang, env });
        if (fact) {
          await sendTopicCardToChat(botToken, chatId, fact, lang, origin);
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
          await sendTopicCardToChat(botToken, chatId, fact, lang, origin);
        }
      } else if (action === 'latest') {
        const lang = parts[1] === 'en' ? 'en' : 'ckb';
        await handleLatestForChat(botToken, chatId, lang, origin, env);
      } else if (action === 'lang') {
        const lang = parts[1] === 'en' ? 'en' : 'ckb';
        await sendWelcomeMessage(botToken, chatId, lang, origin);
      }

      return jsonResponse({ ok: true });
    }

    // 3. Handle Text Messages & Commands
    const message = update.message;
    if (message && message.chat && message.chat.id && typeof message.text === 'string') {
      const chatId = message.chat.id;
      const text = message.text.trim();

      if (!text) return jsonResponse({ ok: true });

      if (text.startsWith('/start')) {
        const arg = text.slice('/start'.length).trim();
        const topicStartMatch = arg.match(/^topic_(ckb|en)_(\d+)$/i) || arg.match(/^topic_(\d+)$/i);
        if (topicStartMatch) {
          const lang = topicStartMatch.length === 3 ? topicStartMatch[1].toLowerCase() : 'ckb';
          const id = Number(topicStartMatch.length === 3 ? topicStartMatch[2] : topicStartMatch[1]);
          const fact = await getTopicById(id, { lang, env });
          if (fact) {
            await sendTopicCardToChat(botToken, chatId, fact, lang, origin);
            return jsonResponse({ ok: true });
          }
        }
        const welcomeLang = arg.toLowerCase() === 'en' ? 'en' : 'ckb';
        await sendWelcomeMessage(botToken, chatId, welcomeLang, origin);
        return jsonResponse({ ok: true });
      }

      if (text === '/help' || text.startsWith('/help@')) {
        await sendWelcomeMessage(botToken, chatId, 'ckb', origin);
        return jsonResponse({ ok: true });
      }

      if (text === '/en' || text === '/english') {
        await sendWelcomeMessage(botToken, chatId, 'en', origin);
        return jsonResponse({ ok: true });
      }

      if (text === '/ckb' || text === '/kurdish') {
        await sendWelcomeMessage(botToken, chatId, 'ckb', origin);
        return jsonResponse({ ok: true });
      }

      if (text === '/random' || text.startsWith('/random@')) {
        const fact = await getRandomTopic({ lang: 'ckb', env });
        if (fact) {
          await sendTopicCardToChat(botToken, chatId, fact, 'ckb', origin);
        }
        return jsonResponse({ ok: true });
      }

      if (text === '/list' || text.startsWith('/list@') || text === '/topics' || text === '/categories') {
        await sendCategoriesMenu(botToken, chatId, 'ckb', origin, env);
        return jsonResponse({ ok: true });
      }

      if (text === '/latest' || text.startsWith('/latest@')) {
        await handleLatestForChat(botToken, chatId, 'ckb', origin, env);
        return jsonResponse({ ok: true });
      }

      // Allow plain text phrases like "لیستی بابەتەکان" or "پۆلێنەکان" to open the Categories menu
      if (text === 'لیستی بابەتەکان' || text === 'پۆلێنەکان' || text.toLowerCase() === 'topics list') {
        await sendCategoriesMenu(botToken, chatId, text.toLowerCase() === 'topics list' ? 'en' : 'ckb', origin, env);
        return jsonResponse({ ok: true });
      }

      // Ignore unknown slash commands cleanly
      if (text.startsWith('/')) {
        await sendWelcomeMessage(botToken, chatId, 'ckb', origin);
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
      { command: 'start', description: 'دەستپێک و ڕێنمایی / Start' },
      { command: 'list', description: 'لیستی بابەتەکان بەپێی پۆلێن / Topics by category' },
      { command: 'random', description: 'بابەتێکی مێژوویی هەڕەمەکی / Random topic' },
      { command: 'latest', description: 'نوێترین بابەتەکان / Latest topics' },
      { command: 'en', description: 'English mode' },
      { command: 'ckb', description: 'دۆخی کوردی سۆرانی' },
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
