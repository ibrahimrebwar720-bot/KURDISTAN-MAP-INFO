import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import http from 'http';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type, type GenerateContentParameters } from '@google/genai';
import {
  callTelegramApi,
  cleanBotToken,
  handleBotSearchRequest,
  handleBotTopicRequest,
  handleTelegramWebhookRequest,
  handleTelegramSetupRequest,
  handleTelegramStatusRequest,
  handleTelegramBroadcastAuthRequest,
  handleTelegramBroadcastTopicRequest,
  isPreviewAuthGatedOrigin,
  isSameOriginWriteAllowed,
  resolveEffectiveWebhookSecret,
  resolveSiteOrigin,
  syncTelegramBotCommandsAndMenu,
  validatePublicWebhookOrigin,
  verifyAdminBroadcastBearer,
} from './functions/_telegramBot.js';
import { createMemoryTelegramStore } from './functions/_telegramMemoryStore.js';
import { getTopicById } from './functions/_encyclopediaSearch.js';
import { isSqlConfigured } from './src/db/index.ts';
import { createPostgresTelegramStore } from './src/db/telegramStore.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import { createWatermarkedTelegramPhoto } from './server/watermarkImage.ts';
import {
  fetchDecryptedMegaImage,
  isValidMegaParams,
  normalizeMegaId,
  normalizeMegaKey,
} from './server/megaImage.ts';
import {
  buildSitemapHtml,
  buildSitemapXml,
  SITEMAP_BASE_URL,
} from './server/sitemap.ts';
import { runSmartFactExtraction } from './server/smartTranslator.ts';

const ADMIN_EMAIL = 'ibrahimrebwar88@gmail.com';

async function verifyFirebaseAdminIdToken(token: string): Promise<boolean> {
  const trimmed = String(token || '').trim();
  if (!trimmed || trimmed.split('.').length !== 3) return false;
  try {
    const decoded = await adminAuth.verifyIdToken(trimmed);
    return Boolean(
      decoded &&
        decoded.email_verified === true &&
        typeof decoded.email === 'string' &&
        decoded.email.toLowerCase() === ADMIN_EMAIL
    );
  } catch {
    return false;
  }
}

function parseCliArg(flag: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === flag && args[i + 1] && !args[i + 1].startsWith('-')) {
      return args[i + 1];
    }
    if (arg.startsWith(`${flag}=`)) {
      return arg.slice(flag.length + 1);
    }
  }
  return undefined;
}

const PORT = Number(parseCliArg('--port')) || Number(process.env.PORT) || 3000;
const HOST = parseCliArg('--host') || process.env.HOST || '0.0.0.0';
const isProd = process.env.NODE_ENV === 'production';

interface GeminiKeyEntry {
  label: string;
  key: string;
}

const GEMINI_KEY_ENV_NAMES = [
  'GEMINI_API_KEY_1',
  'GEMINI_API_KEY_2',
  'GEMINI_API_KEY_3',
  'GEMINI_API_KEY_4',
  'GEMINI_API_KEY',
] as const;

let nextGeminiKeyCursor = 0;
const geminiKeyCooldownUntil = new Map<string, number>();

function getConfiguredGeminiKeys(): GeminiKeyEntry[] {
  const seen = new Set<string>();
  const entries: GeminiKeyEntry[] = [];
  for (const label of GEMINI_KEY_ENV_NAMES) {
    const raw = (process.env[label] || '').trim();
    if (!raw || raw === 'MY_GEMINI_API_KEY' || seen.has(raw)) continue;
    seen.add(raw);
    entries.push({ label, key: raw });
  }
  return entries;
}

function createGeminiClientForKey(apiKey: string, timeoutMs: number): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: timeoutMs,
      retryOptions: { attempts: 1 },
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function runWithGeminiKeyPool<T>(
  timeoutMs: number,
  runner: (ai: GoogleGenAI, keyLabel: string) => Promise<T>
): Promise<T> {
  const keys = getConfiguredGeminiKeys();
  if (keys.length === 0) {
    throw Object.assign(new Error('GEMINI_API_KEY is not configured on the server.'), {
      status: 503,
      code: 'MISSING_HOST_API_KEY',
    });
  }

  const now = Date.now();
  const startIdx = nextGeminiKeyCursor % keys.length;
  nextGeminiKeyCursor = (nextGeminiKeyCursor + 1) % keys.length;

  const ordered: GeminiKeyEntry[] = [];
  for (let i = 0; i < keys.length; i++) {
    ordered.push(keys[(startIdx + i) % keys.length]);
  }

  const ready = ordered.filter((k) => (geminiKeyCooldownUntil.get(k.label) || 0) <= now);
  const candidates =
    ready.length > 0
      ? ready
      : [...ordered].sort(
          (a, b) => (geminiKeyCooldownUntil.get(a.label) || 0) - (geminiKeyCooldownUntil.get(b.label) || 0)
        );

  let lastError: unknown;
  let quotaError: unknown;

  for (let i = 0; i < candidates.length; i++) {
    const entry = candidates[i];
    const ai = createGeminiClientForKey(entry.key, timeoutMs);
    try {
      const result = await runner(ai, entry.label);
      geminiKeyCooldownUntil.delete(entry.label);
      return result;
    } catch (err) {
      lastError = err;
      const statusProp =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : NaN;
      // Do not retry other keys on deterministic input validation errors
      if (statusProp === 400 || statusProp === 422) {
        throw err;
      }

      const parsedErr = parseGeminiApiError(err);
      const isRetryableAcrossKeys =
        parsedErr.code === 'QUOTA_EXHAUSTED' ||
        parsedErr.code === 'MODEL_UNAVAILABLE' ||
        parsedErr.code === 'AUTH_ERROR';

      if (!isRetryableAcrossKeys) {
        throw err;
      }

      if (parsedErr.code === 'QUOTA_EXHAUSTED') {
        if (!quotaError) quotaError = err;
        const cooldownMs = Math.max(
          60_000,
          parsedErr.retryAfterSeconds ? parsedErr.retryAfterSeconds * 1000 : 60_000
        );
        geminiKeyCooldownUntil.set(entry.label, Date.now() + cooldownMs);
      } else if (parsedErr.code === 'AUTH_ERROR') {
        geminiKeyCooldownUntil.set(entry.label, Date.now() + 5 * 60_000);
      } else {
        geminiKeyCooldownUntil.set(entry.label, Date.now() + 15_000);
      }

      if (i < candidates.length - 1) {
        console.warn(
          `Gemini secret "${entry.label}" failed (${parsedErr.code}). Switching to next configured secret "${candidates[i + 1].label}"...`
        );
      }
    }
  }

  throw quotaError || lastError;
}

interface ParsedGeminiError {
  statusCode: number;
  code: 'QUOTA_EXHAUSTED' | 'MODEL_UNAVAILABLE' | 'AUTH_ERROR' | 'API_ERROR';
  message: string;
  detail?: string;
  retryAfterSeconds?: number;
}

function extractReadableGeminiMessage(rawMessage: string): string {
  const trimmed = (rawMessage || '').trim();
  const jsonStart = trimmed.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart)) as {
        error?: { message?: string };
        message?: string;
      };
      if (parsed?.error?.message) return String(parsed.error.message);
      if (parsed?.message) return String(parsed.message);
    } catch {
      // ignore invalid JSON wrapper
    }
  }
  return trimmed || 'Translation failed';
}

function parseRetryAfterSeconds(rawMessage: string): number | undefined {
  const hmsMatch = rawMessage.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(\d+(?:\.\d+)?)s/i);
  if (hmsMatch) {
    const hours = Number(hmsMatch[1] || 0);
    const mins = Number(hmsMatch[2] || 0);
    const secs = Math.ceil(Number(hmsMatch[3] || 0));
    const total = hours * 3600 + mins * 60 + secs;
    if (total > 0) return total;
  }
  const delayMatch = rawMessage.match(/retryDelay["']?\s*:\s*["']?(\d+(?:\.\d+)?)s/i);
  if (delayMatch) {
    const secs = Math.ceil(Number(delayMatch[1]));
    if (secs > 0) return secs;
  }
  return undefined;
}

function parseGeminiApiError(err: unknown): ParsedGeminiError {
  const rawMessage = err instanceof Error ? err.message : String(err || 'Translation failed');
  const readableMessage = extractReadableGeminiMessage(rawMessage);
  const lowerMsg = `${rawMessage} ${readableMessage}`.toLowerCase();
  const statusProp =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : NaN;

  const retryAfterSeconds = parseRetryAfterSeconds(rawMessage);

  const isAuth =
    statusProp === 401 ||
    statusProp === 403 ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('API_KEY_INVALID') ||
    lowerMsg.includes('api key not valid') ||
    rawMessage.includes('GEMINI_API_KEY is not configured');

  if (isAuth) {
    return {
      statusCode: statusProp === 403 ? 403 : 400,
      code: 'AUTH_ERROR',
      message: 'Please check your Gemini API key in Settings > Secrets.',
      detail: readableMessage,
    };
  }

  const isQuota =
    statusProp === 429 ||
    rawMessage.includes('"code":429') ||
    rawMessage.includes('RESOURCE_EXHAUSTED') ||
    lowerMsg.includes('quota');

  if (isQuota) {
    return {
      statusCode: 429,
      code: 'QUOTA_EXHAUSTED',
      message:
        'Free tier AI translation quota has been exceeded. Please select a billing-enabled Gemini API key in Settings > Secrets or try again later.',
      detail: readableMessage,
      retryAfterSeconds,
    };
  }

  const isUnavailable =
    statusProp === 503 ||
    statusProp === 502 ||
    statusProp === 504 ||
    statusProp === 500 ||
    rawMessage.includes('"code":503') ||
    rawMessage.includes('UNAVAILABLE') ||
    lowerMsg.includes('high demand') ||
    lowerMsg.includes('overloaded') ||
    lowerMsg.includes('temporarily unavailable') ||
    lowerMsg.includes('service unavailable') ||
    lowerMsg.includes('try again later') ||
    lowerMsg.includes('deadline expired') ||
    lowerMsg.includes('econnreset') ||
    lowerMsg.includes('etimedout') ||
    lowerMsg.includes('timeout') ||
    lowerMsg.includes('timed out') ||
    lowerMsg.includes('abort') ||
    lowerMsg.includes('fetch failed');

  if (isUnavailable) {
    return {
      statusCode: 503,
      code: 'MODEL_UNAVAILABLE',
      message:
        'The AI translation model is currently experiencing high demand. Please try again in a few moments.',
      detail: readableMessage,
      retryAfterSeconds: retryAfterSeconds ?? 3,
    };
  }

  return {
    statusCode: Number.isFinite(statusProp) && statusProp >= 400 && statusProp < 600 ? statusProp : 500,
    code: 'API_ERROR',
    message: readableMessage,
    detail: readableMessage,
  };
}

const TRANSLATION_MODELS: Array<{
  model: string;
  thinkingLevel?: ThinkingLevel;
  maxAttempts: number;
}> = [
  { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, maxAttempts: 2 },
  { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, maxAttempts: 2 },
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function generateTranslationWithFallback<T>(
  ai: GoogleGenAI,
  buildRequest: (model: string, thinkingLevel?: ThinkingLevel) => GenerateContentParameters,
  parseAndValidate: (rawText: string) => T
): Promise<T> {
  let lastError: unknown;
  let quotaError: unknown;

  for (let i = 0; i < TRANSLATION_MODELS.length; i++) {
    const { model, thinkingLevel, maxAttempts } = TRANSLATION_MODELS[i];

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await ai.models.generateContent(buildRequest(model, thinkingLevel));
        const rawText = (response.text || '')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '');
        if (!rawText) {
          throw Object.assign(new Error('Empty response from translation model (temporarily unavailable)'), {
            status: 503,
          });
        }
        return parseAndValidate(rawText);
      } catch (err) {
        lastError = err;
        const parsed = parseGeminiApiError(err);

        if (parsed.code === 'AUTH_ERROR') {
          throw err;
        }

        if (parsed.code === 'QUOTA_EXHAUSTED') {
          if (!quotaError) quotaError = err;
          console.warn(
            `Gemini model "${model}" attempt ${attempt}/${maxAttempts} failed (${parsed.code}): ${parsed.detail || parsed.message}`
          );
          if (
            attempt === 1 &&
            parsed.retryAfterSeconds &&
            parsed.retryAfterSeconds > 0 &&
            parsed.retryAfterSeconds <= 6
          ) {
            await sleep(parsed.retryAfterSeconds * 1000 + 250);
            continue;
          }
          // Move immediately to next fallback model
          break;
        }

        if (parsed.code === 'MODEL_UNAVAILABLE') {
          console.warn(
            `Gemini model "${model}" attempt ${attempt}/${maxAttempts} failed (${parsed.code}): ${parsed.detail || parsed.message}`
          );
          if (attempt < maxAttempts) {
            const backoffMs = Math.min(2000, 650 * Math.pow(2, attempt - 1));
            await sleep(backoffMs);
            continue;
          }
          if (i < TRANSLATION_MODELS.length - 1) {
            console.warn(
              `Gemini model "${model}" exhausted retries. Falling back to "${TRANSLATION_MODELS[i + 1].model}"...`
            );
          }
          break;
        }

        throw err;
      }
    }
  }

  // If primary model already hit daily/account quota and fallback model was unavailable,
  // surface the quota error cleanly instead of misleadingly advising to wait 3 seconds.
  if (quotaError) {
    throw quotaError;
  }
  throw lastError;
}

const ALL_TRANSLATABLE_FIELDS = [
  'name',
  'desc',
  'fullText',
  'additionalNotes',
  'eraName',
  'eraPeriod',
  'year',
  'century',
  'region',
  'imageCaption',
  'imagesCaptions',
] as const;

type TranslatableFieldName = (typeof ALL_TRANSLATABLE_FIELDS)[number];

interface TranslateFactRequestBody {
  targetLanguage?: 'en' | 'ckb';
  fieldsToTranslate?: string[];
  fact?: {
    id?: number;
    name?: string;
    desc?: string;
    fullText?: string;
    additionalNotes?: string;
    eraName?: string;
    eraPeriod?: string;
    year?: string;
    century?: string;
    region?: string;
    imageCaption?: string;
    images?: Array<{ url?: string; caption?: string }>;
  };
}

async function startServer() {
  const app = express();
  const sqlEnabled = isSqlConfigured();
  const telegramStore = sqlEnabled ? createPostgresTelegramStore() : createMemoryTelegramStore();

  let pollingActive = false;
  let pollingAbortController: AbortController | null = null;
  let pollingTimer: ReturnType<typeof setTimeout> | null = null;
  let pollingOffset = 0;

  const stopPolling = () => {
    pollingActive = false;
    if (pollingTimer) {
      clearTimeout(pollingTimer);
      pollingTimer = null;
    }
    if (pollingAbortController) {
      pollingAbortController.abort();
      pollingAbortController = null;
    }
  };

  const telegramEnv: Record<string, unknown> = Object.assign({}, process.env, {
    TELEGRAM_STORE: telegramStore,
    TELEGRAM_STORAGE_ENGINE: sqlEnabled ? 'cloudsql' : 'memory',
    WATERMARK_PHOTO_PROCESSOR: createWatermarkedTelegramPhoto,
    VERIFY_FIREBASE_ADMIN_TOKEN: verifyFirebaseAdminIdToken,
    GET_POLLING_ACTIVE: () => pollingActive,
    STOP_POLLING: stopPolling,
  });

  const dispatchPollingUpdate = async (update: unknown, originUrl: string) => {
    const headers = new Headers({ 'Content-Type': 'application/json' });
    const webhookSecret = await resolveEffectiveWebhookSecret(telegramEnv);
    if (webhookSecret) {
      headers.set('x-telegram-bot-api-secret-token', webhookSecret);
    }
    const syntheticReq = new globalThis.Request(`${originUrl}/api/telegram/webhook`, {
      method: 'POST',
      headers,
      body: JSON.stringify(update),
    });
    await handleTelegramWebhookRequest(syntheticReq, {
      ...telegramEnv,
      INTERNAL_POLLING_DISPATCH: true,
    });
  };

  const startPolling = async (originUrl: string) => {
    const botToken = cleanBotToken(process.env.TELEGRAM_BOT_TOKEN);
    if (!botToken) {
      throw new Error('TELEGRAM_BOT_TOKEN is not configured on the server.');
    }
    if (pollingActive) return;

    const delRes = await callTelegramApi(botToken, 'deleteWebhook', {
      drop_pending_updates: false,
    });
    if (!delRes?.ok) {
      throw new Error(delRes?.description || 'Failed to switch Telegram bot from webhook to polling.');
    }
    await syncTelegramBotCommandsAndMenu(botToken, originUrl, telegramEnv).catch(() => {});

    pollingActive = true;
    let errorBackoffMs = 1000;

    const pollNext = async () => {
      if (!pollingActive) return;
      const controller = new AbortController();
      pollingAbortController = controller;
      try {
        const res = await fetch(`https://api.telegram.org/bot${botToken}/getUpdates`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            offset: pollingOffset,
            timeout: 20,
            allowed_updates: ['message', 'callback_query', 'inline_query'],
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          error_code?: number;
          description?: string;
          result?: Array<{ update_id?: number }>;
        } | null;

        if (!pollingActive) return;
        if (!data?.ok) {
          if (data?.error_code === 401 || data?.error_code === 409) {
            console.warn('Telegram polling stopped:', data?.description || data?.error_code);
            stopPolling();
            return;
          }
          throw new Error(data?.description || `HTTP ${res.status}`);
        }

        errorBackoffMs = 1000;
        const updates = Array.isArray(data.result) ? data.result : [];
        for (const update of updates) {
          if (typeof update?.update_id === 'number') {
            pollingOffset = Math.max(pollingOffset, update.update_id + 1);
          }
          await dispatchPollingUpdate(update, originUrl).catch((err) => {
            console.error('Polling update dispatch failed:', err);
          });
        }
      } catch (err) {
        if (!pollingActive) return;
        if ((err as { name?: string })?.name === 'AbortError') return;
        console.warn('Telegram polling cycle error:', err instanceof Error ? err.message : err);
        const waitMs = errorBackoffMs;
        errorBackoffMs = Math.min(8000, errorBackoffMs * 2);
        pollingTimer = setTimeout(() => {
          void pollNext();
        }, waitMs);
        return;
      }

      if (pollingActive) {
        pollingTimer = setTimeout(() => {
          void pollNext();
        }, 120);
      }
    };

    void pollNext();
  };

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req: Request, res: Response, next: (err?: unknown) => void) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  const imageProxyRateMap = new Map<string, { count: number; resetAt: number }>();
  const aiTranslateRateMap = new Map<string, { count: number; resetAt: number }>();

  const checkRateLimit = (
    bucketMap: Map<string, { count: number; resetAt: number }>,
    key: string,
    maxRequests: number,
    windowMs: number
  ): boolean => {
    const now = Date.now();
    const entry = bucketMap.get(key);
    if (entry && entry.resetAt > now) {
      if (entry.count >= maxRequests) {
        return true;
      }
      entry.count += 1;
      return false;
    }
    if (bucketMap.size > 5000) {
      bucketMap.clear();
    }
    bucketMap.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  };

  app.use('/api/smart-extract-fact', express.json({ limit: '28mb' }));
  app.use(express.json({ limit: '4mb' }));
  app.use((err: unknown, _req: Request, res: Response, next: (err?: unknown) => void) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request body.', code: 'BAD_REQUEST' });
      return;
    }
    next(err);
  });

  const buildFullUrl = (req: Request): string => {
    const forwardedProto = String(req.get('x-forwarded-proto') || '')
      .split(',')[0]
      .trim();
    const protocol = forwardedProto || req.protocol || 'http';
    const forwardedHost = String(req.get('x-forwarded-host') || '')
      .split(',')[0]
      .trim();
    const host = forwardedHost || req.get('host') || `localhost:${PORT}`;
    return `${protocol}://${host}${req.originalUrl}`;
  };

  const toWebRequest = (req: Request): globalThis.Request => {
    const fullUrl = buildFullUrl(req);
    const headers = new Headers();
    for (const [key, val] of Object.entries(req.headers)) {
      if (typeof val === 'string') {
        headers.set(key, val);
      } else if (Array.isArray(val)) {
        headers.set(key, val.join(', '));
      }
    }
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS';
    return new globalThis.Request(fullUrl, {
      method: req.method,
      headers,
      body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
    });
  };

  const adaptWebHandler =
    (
      handler: (request: globalThis.Request, env: Record<string, unknown>) => Promise<globalThis.Response>,
      env: Record<string, unknown> = process.env
    ) =>
    async (req: Request, res: Response) => {
      try {
        const webReq = toWebRequest(req);
        const webRes = await handler(webReq, env);
        res.status(webRes.status);
        webRes.headers.forEach((value, key) => {
          res.setHeader(key, value);
        });
        const textBody = await webRes.text();
        res.send(textBody);
      } catch (err) {
        console.error('Bot API adapter error:', err);
        res.status(500).json({ ok: false, error: 'Internal server error' });
      }
    };

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'kurdistan-info-map-server',
      storage: sqlEnabled ? 'cloudsql' : 'memory',
    });
  });

  app.options('/api/bot/search', adaptWebHandler(handleBotSearchRequest, telegramEnv));
  app.get('/api/bot/search', adaptWebHandler(handleBotSearchRequest, telegramEnv));
  app.options('/api/bot/topic', adaptWebHandler(handleBotTopicRequest, telegramEnv));
  app.get('/api/bot/topic', adaptWebHandler(handleBotTopicRequest, telegramEnv));
  app.get('/api/image/mega', async (req: Request, res: Response) => {
    try {
      if (checkRateLimit(imageProxyRateMap, `mega:${req.ip || 'unknown'}`, 120, 60_000)) {
        res.status(429).json({ ok: false, error: 'Too many image requests. Please wait a moment.' });
        return;
      }
      const id = normalizeMegaId(typeof req.query.id === 'string' ? req.query.id : '');
      const key = normalizeMegaKey(typeof req.query.key === 'string' ? req.query.key : '');
      const size = req.query.size === 'thumb' ? 'thumb' : 'full';

      if (!isValidMegaParams(id, key)) {
        res.status(400).json({ ok: false, error: 'Invalid Mega file identifier or decryption key.' });
        return;
      }

      const outcome = await fetchDecryptedMegaImage(id, key, {
        size,
        rasterizeSvg: true,
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ ok: false, error: outcome.error });
        return;
      }

      res.status(200);
      res.setHeader('Content-Type', outcome.contentType);
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(outcome.buffer);
    } catch (err) {
      console.error('Mega image proxy error:', err);
      res.status(500).json({ ok: false, error: 'Failed to serve Mega image.' });
    }
  });
  app.get('/api/telegram/topic-photo', async (req: Request, res: Response) => {
    try {
      if (checkRateLimit(imageProxyRateMap, `tgphoto:${req.ip || 'unknown'}`, 120, 60_000)) {
        res.status(429).json({ ok: false, error: 'Too many photo requests. Please wait a moment.' });
        return;
      }
      const rawId = typeof req.query.id === 'string' ? req.query.id.trim() : '';
      if (!/^\d{1,18}$/.test(rawId)) {
        res.status(400).json({ ok: false, error: 'Invalid numeric topic id.' });
        return;
      }
      const topicId = Number(rawId);
      if (!Number.isSafeInteger(topicId) || topicId <= 0) {
        res.status(400).json({ ok: false, error: 'Invalid numeric topic id.' });
        return;
      }
      const lang = req.query.lang === 'en' ? 'en' : 'ckb';
      const topic = await getTopicById(topicId, { lang, env: telegramEnv });
      if (!topic?.imageUrl) {
        res.status(404).json({ ok: false, error: 'Topic photo not found.' });
        return;
      }
      const watermarked = await createWatermarkedTelegramPhoto(topic.imageUrl);
      if (!watermarked?.buffer) {
        res.status(502).json({ ok: false, error: 'Could not watermark topic photo.' });
        return;
      }
      res.status(200);
      res.setHeader('Content-Type', watermarked.contentType || 'image/jpeg');
      res.setHeader('Content-Disposition', `inline; filename="${watermarked.filename || 'kurdistan-info-map.jpg'}"`);
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(watermarked.buffer);
    } catch (err) {
      console.error('Telegram topic photo watermark error:', err);
      res.status(500).json({ ok: false, error: 'Failed to serve watermarked photo.' });
    }
  });
  app.post('/api/telegram/webhook', adaptWebHandler(handleTelegramWebhookRequest, telegramEnv));
  app.post('/api/telegram/setup', adaptWebHandler(handleTelegramSetupRequest, telegramEnv));
  app.get('/api/telegram/status', adaptWebHandler(handleTelegramStatusRequest, telegramEnv));
  app.post('/api/telegram/polling', async (req: Request, res: Response) => {
    try {
      const webReq = toWebRequest(req);
      if (!isSameOriginWriteAllowed(webReq)) {
        res.status(403).json({ ok: false, error: 'Forbidden cross-origin request.' });
        return;
      }
      const authorized = await verifyAdminBroadcastBearer(webReq, telegramEnv);
      if (!authorized) {
        res.status(401).json({ ok: false, code: 'UNAUTHORIZED', error: 'Unauthorized polling request.' });
        return;
      }
      const action = req.body?.action === 'stop' ? 'stop' : 'start';
      if (action === 'stop') {
        stopPolling();
        res.json({ ok: true, pollingActive: false });
        return;
      }
      const origin = resolveSiteOrigin(webReq, telegramEnv);
      await startPolling(origin);
      res.json({ ok: true, pollingActive: true });
    } catch (err) {
      console.error('Telegram polling toggle error:', err);
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to toggle Telegram polling.',
      });
    }
  });
  app.get('/api/telegram/broadcast-auth', adaptWebHandler(handleTelegramBroadcastAuthRequest, telegramEnv));
  app.post('/api/telegram/broadcast-auth', adaptWebHandler(handleTelegramBroadcastAuthRequest, telegramEnv));
  app.post('/api/telegram/broadcast-topic', adaptWebHandler(handleTelegramBroadcastTopicRequest, telegramEnv));

  const visitRateMap = new Map<string, { count: number; resetAt: number }>();

  app.post('/api/analytics/visit', async (req: Request, res: Response) => {
    try {
      const webReq = toWebRequest(req);
      if (!isSameOriginWriteAllowed(webReq)) {
        res.status(403).json({ ok: false, error: 'Forbidden cross-origin request.' });
        return;
      }

      const rawVisitorId = typeof req.body?.visitorId === 'string' ? req.body.visitorId.trim() : '';
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(rawVisitorId)) {
        res.status(400).json({ ok: false, error: 'Invalid visitor identifier.' });
        return;
      }

      const rateKey = `${req.ip || 'unknown'}:${rawVisitorId}`;
      const now = Date.now();
      const rateEntry = visitRateMap.get(rateKey);
      if (rateEntry && rateEntry.resetAt > now) {
        if (rateEntry.count >= 25) {
          res.status(429).json({ ok: false, error: 'Too many analytics requests.' });
          return;
        }
        rateEntry.count += 1;
      } else {
        if (visitRateMap.size > 5000) {
          visitRateMap.clear();
        }
        visitRateMap.set(rateKey, { count: 1, resetAt: now + 60_000 });
      }

      const language = req.body?.language === 'en' ? 'en' : 'ckb';
      const deviceType = req.body?.deviceType === 'mobile' ? 'mobile' : 'desktop';

      await telegramStore.recordSiteVisit({
        visitorId: rawVisitorId,
        language,
        deviceType,
      });

      res.json({ ok: true });
    } catch (err) {
      console.error('Analytics visit recording error:', err);
      res.status(500).json({ ok: false, error: 'Failed to record visit.' });
    }
  });

  app.get('/api/admin/user-stats', async (req: Request, res: Response) => {
    try {
      const webReq = toWebRequest(req);
      const authorized = await verifyAdminBroadcastBearer(webReq, telegramEnv);
      if (!authorized) {
        res.status(401).json({ ok: false, code: 'UNAUTHORIZED', error: 'Unauthorized.' });
        return;
      }

      const [website, telegram] = await Promise.all([
        telegramStore.getSiteAnalytics(),
        telegramStore.getStats(),
      ]);

      res.json({
        ok: true,
        website,
        telegram,
        storageEngine: sqlEnabled ? 'cloudsql' : 'memory',
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Admin user stats fetch error:', err);
      res.status(500).json({ ok: false, error: 'Failed to load user analytics.' });
    }
  });

  app.post('/api/smart-extract-fact', async (req: Request, res: Response) => {
    try {
      const webReq = toWebRequest(req);
      if (!isSameOriginWriteAllowed(webReq)) {
        res.status(403).json({ error: 'Forbidden cross-origin request.', code: 'FORBIDDEN_ORIGIN' });
        return;
      }
      const authorized = await verifyAdminBroadcastBearer(webReq, telegramEnv);
      if (!authorized) {
        res.status(401).json({ error: 'Administrator authentication required.', code: 'UNAUTHORIZED' });
        return;
      }
      if (checkRateLimit(aiTranslateRateMap, `smart:${req.ip || 'unknown'}`, 15, 60_000)) {
        res.status(429).json({
          error: 'Too many Smart Translator requests. Please wait a minute and try again.',
          code: 'QUOTA_EXHAUSTED',
          retryAfterSeconds: 60,
        });
        return;
      }
      if (getConfiguredGeminiKeys().length === 0) {
        res.status(503).json({
          error: 'No Gemini API key is configured on this server.',
          code: 'MISSING_HOST_API_KEY',
        });
        return;
      }
      const result = await runWithGeminiKeyPool(120_000, (ai) =>
        runSmartFactExtraction(ai, req.body || {})
      );
      res.status(200).json({ result });
    } catch (err) {
      const statusProp =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : NaN;
      if (statusProp === 400 || statusProp === 422) {
        res.status(statusProp).json({
          error: err instanceof Error ? err.message : 'Invalid Smart Translator input.',
          code: 'BAD_REQUEST',
        });
        return;
      }
      const parsedErr = parseGeminiApiError(err);
      console.error('Smart Translator /api/smart-extract-fact error:', parsedErr.code, parsedErr.detail || parsedErr.message);
      res.status(parsedErr.statusCode).json({
        error: parsedErr.message,
        code: parsedErr.code,
        ...(parsedErr.retryAfterSeconds ? { retryAfterSeconds: parsedErr.retryAfterSeconds } : {}),
      });
    }
  });

  app.post('/api/translate-fact', async (req: Request, res: Response) => {
    try {
      const webReq = toWebRequest(req);
      if (!isSameOriginWriteAllowed(webReq)) {
        res.status(403).json({ error: 'Forbidden cross-origin request.', code: 'FORBIDDEN_ORIGIN' });
        return;
      }
      const authorized = await verifyAdminBroadcastBearer(webReq, telegramEnv);
      if (!authorized) {
        res.status(401).json({ error: 'Administrator authentication required.', code: 'UNAUTHORIZED' });
        return;
      }
      if (checkRateLimit(aiTranslateRateMap, `ai:${req.ip || 'unknown'}`, 60, 60_000)) {
        res.status(429).json({
          error: 'Too many translation requests. Please wait a minute and try again.',
          code: 'QUOTA_EXHAUSTED',
          retryAfterSeconds: 60,
        });
        return;
      }

      const body = (req.body || {}) as TranslateFactRequestBody;
      const fact = body.fact;
      const targetLanguage: 'en' | 'ckb' = body.targetLanguage === 'ckb' ? 'ckb' : 'en';

      if (!fact || !fact.name) {
        res.status(400).json({ error: 'Missing required fact object with name.' });
        return;
      }

      const validFieldSet = new Set<string>(ALL_TRANSLATABLE_FIELDS);
      const requestedFieldsRaw = Array.isArray(body.fieldsToTranslate)
        ? body.fieldsToTranslate.filter((f): f is TranslatableFieldName => typeof f === 'string' && validFieldSet.has(f))
        : [];
      const requestedFields: readonly TranslatableFieldName[] =
        requestedFieldsRaw.length > 0 ? Array.from(new Set(requestedFieldsRaw)) : ALL_TRANSLATABLE_FIELDS;
      const requestedSet = new Set<TranslatableFieldName>(requestedFields);
      const isPartial = requestedFields.length < ALL_TRANSLATABLE_FIELDS.length;

      const extraCaptions = Array.isArray(fact.images)
        ? fact.images.map((img) => (typeof img?.caption === 'string' ? img.caption : ''))
        : [];

      // Filter down to only fields that actually contain non-empty text to translate
      const activeFieldsToCall = requestedFields.filter((fieldKey) => {
        if (fieldKey === 'imagesCaptions') {
          return extraCaptions.some((c) => c.trim().length > 0);
        }
        const val = (fact as Record<string, unknown>)[fieldKey];
        return typeof val === 'string' && val.trim().length > 0;
      });

      if (activeFieldsToCall.length === 0) {
        const emptyTranslated: Record<string, unknown> = {};
        for (const fieldKey of requestedFields) {
          emptyTranslated[fieldKey] = fieldKey === 'imagesCaptions' ? extraCaptions.map(() => '') : '';
        }
        res.json({
          translated: emptyTranslated,
          meta: { notesExcluded: false },
        });
        return;
      }

      const activeSet = new Set<TranslatableFieldName>(activeFieldsToCall);
      const targetLangLabel = targetLanguage === 'ckb' ? 'Central Kurdish (Sorani / کوردی سۆرانی)' : 'English';

      const fieldInputs: Record<TranslatableFieldName, string> = {
        name: `<FIELD name="name">${fact.name || ''}</FIELD>`,
        desc: `<FIELD name="desc">${fact.desc || ''}</FIELD>`,
        fullText: `<FIELD name="fullText">${fact.fullText || ''}</FIELD>`,
        additionalNotes: `<FIELD name="additionalNotes">${fact.additionalNotes || ''}</FIELD>`,
        eraName: `<FIELD name="eraName">${fact.eraName || ''}</FIELD>`,
        eraPeriod: `<FIELD name="eraPeriod">${fact.eraPeriod || ''}</FIELD>`,
        year: `<FIELD name="year">${fact.year || ''}</FIELD>`,
        century: `<FIELD name="century">${fact.century || ''}</FIELD>`,
        region: `<FIELD name="region">${fact.region || ''}</FIELD>`,
        imageCaption: `<FIELD name="imageCaption">${fact.imageCaption || ''}</FIELD>`,
        imagesCaptions: `<FIELD name="imagesCaptions">${JSON.stringify(extraCaptions)}</FIELD>`,
      };

      const contextLines: string[] = [];
      if (isPartial || !activeSet.has('name')) {
        contextLines.push(`Topic reference (DO NOT output unless requested as a <FIELD>):`);
        if (!activeSet.has('name') && fact.name) {
          contextLines.push(`<CONTEXT name="topicName">${fact.name}</CONTEXT>`);
        }
        if (activeSet.has('additionalNotes') && !activeSet.has('fullText') && fact.fullText) {
          contextLines.push(`<CONTEXT name="topicFullText">${fact.fullText}</CONTEXT>`);
        }
      }

      const structuredInput = [
        `Translate EACH <FIELD> below independently and strictly into ${targetLangLabel}.`,
        'NEVER mix content from one field into another field, NEVER pull information from memory about a different topic, and NEVER alter the subject.',
        ...contextLines,
        '',
        ...activeFieldsToCall.map((fieldKey) => fieldInputs[fieldKey]),
      ].join('\n');

      const systemInstruction =
        targetLanguage === 'ckb'
          ? [
              'You are an expert academic historian and strict translator specializing in Kurdish, Mesopotamian, Zagros, and Middle Eastern history.',
              'Translate the provided English historical encyclopedia fields into clear, accurate, eloquent Central Kurdish (Sorani / کوردی سۆرانی).',
              'CRITICAL RULES:',
              '1. STRICT 1-TO-1 FIELD FIDELITY: Each output field MUST be a faithful Central Kurdish (Sorani) translation of ONLY its corresponding <FIELD> input. Never invent facts, never insert details from external memory, and never bleed text from one field into another.',
              '2. SUBJECT COHERENCE CHECK ON additionalNotes (when additionalNotes is requested): Check whether the <FIELD name="additionalNotes"> text genuinely belongs to the same historical person, place, dynasty, or event as the topic name/context. If additionalNotes is empty, set notesCoherentWithTopic=true and notesDetectedOtherSubject="". If additionalNotes is unmistakably pasted by mistake from a completely different, unrelated historical subject, set notesCoherentWithTopic=false, put the short name of that unrelated subject in notesDetectedOtherSubject, and set additionalNotes to "" in the output.',
              '3. Convert Western digits (0123456789) into Kurdish/Eastern numerals (٠١٢٣٤٥٦٧٨٩) in Kurdish date/number strings where natural.',
              '4. Convert "BCE" / "BC" to "پ.ز" (پێش زایین) and "CE" / "AD" to "ز" (زایینی). Format centuries naturally in Kurdish Sorani (e.g., "سەدەی ١٢ی زایینی", "سەدەی ٧ی پ.ز"). For extreme prehistoric times older than 4000 BCE (such as "Paleolithic / Prehistoric Era" or 70,000 - 30,000 BCE), format century naturally as "سەردەمی بەردین / پێش‌مێژوو".',
              '5. Use established Kurdish historical orthography for cities and dynasties (e.g., هەولێر، سلێمانی، ئامەد، ئەردەڵان، بابان، سۆران، بادینان، بۆتان، ماد، حەسەنوەیهی، مەروانی، شەدادی، ئەیوبی، ئەشکەوتی شانەدەر).',
              '6. For imagesCaptions (when requested), return an array of the exact same length as the input imagesCaptions array, translating each non-empty caption in exact order and preserving empty strings as "".',
            ].join('\n')
          : [
              'You are an expert academic historian and strict translator specializing in Kurdish, Mesopotamian, Zagros, and Middle Eastern history.',
              'Translate the provided Central Kurdish (Sorani) historical encyclopedia fields into clear, accurate, scholarly English.',
              'CRITICAL RULES:',
              '1. STRICT 1-TO-1 FIELD FIDELITY: Each output field MUST be a faithful English translation of ONLY its corresponding <FIELD> input. Never invent facts, never insert details from external memory, and never bleed text from one field into another.',
              '2. SUBJECT COHERENCE CHECK ON additionalNotes (when additionalNotes is requested): Check whether the <FIELD name="additionalNotes"> text genuinely belongs to the same historical person, place, dynasty, or event as the topic name/context. If additionalNotes is empty, set notesCoherentWithTopic=true and notesDetectedOtherSubject="". If additionalNotes is unmistakably pasted by mistake from a completely different, unrelated historical subject (e.g., discussing Emir Daysam of Azerbaijan when the entry is Shanidar Cave, or discussing poet Besarani when the entry is an Ardalan governor), set notesCoherentWithTopic=false, put the short English name of that unrelated subject in notesDetectedOtherSubject, and set additionalNotes to "" in the output.',
              '3. Convert Kurdish/Eastern numerals (٠١٢٣٤٥٦٧٨٩) into standard Western Arabic numerals (0123456789).',
              '4. Convert "پ.ز" / "پێش زایین" to "BCE" and "ز" / "زایینی" to "CE". Format centuries naturally (e.g., "12th Century CE", "7th Century BCE"). For extreme prehistoric times older than 4000 BCE (such as 70,000 - 30,000 BCE or "سەدەی ٧٠٠ی پێش زایین"), format century naturally as "Paleolithic / Prehistoric Era" instead of "700th Century BCE".',
              '5. Use established English historical orthography for Kurdish entities and cities (e.g. Erbil, Sulaymaniyah, Amed / Diyarbakir, Ardalan, Baban, Soran, Badinan, Bohtan, Medes, Hasanwayhids, Marwanids, Shaddadids, Ayyubids, Shanidar Cave).',
              '6. For imagesCaptions (when requested), return an array of the exact same length as the input imagesCaptions array, translating each non-empty caption in exact order and preserving empty strings as "".',
            ].join('\n');

      const allSchemaProperties: Record<string, { type: (typeof Type)[keyof typeof Type]; description?: string; items?: { type: (typeof Type)[keyof typeof Type] } }> = {
        name: { type: Type.STRING, description: `Faithful ${targetLangLabel} translation of input name` },
        desc: { type: Type.STRING, description: `Faithful ${targetLangLabel} translation of input desc` },
        fullText: { type: Type.STRING, description: `Faithful ${targetLangLabel} translation of ONLY input fullText` },
        additionalNotes: { type: Type.STRING, description: `Faithful ${targetLangLabel} translation of ONLY input additionalNotes, or "" if notesCoherentWithTopic is false` },
        eraName: { type: Type.STRING, description: `${targetLangLabel} era name` },
        eraPeriod: { type: Type.STRING, description: `${targetLangLabel} era period string` },
        year: { type: Type.STRING, description: `${targetLangLabel} formatted year or date span` },
        century: { type: Type.STRING, description: `Natural ${targetLangLabel} formatted century or prehistoric era` },
        region: { type: Type.STRING, description: `${targetLangLabel} region / province name` },
        imageCaption: { type: Type.STRING, description: `${targetLangLabel} caption for primary image` },
        imagesCaptions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: `${targetLangLabel} captions matching input imagesCaptions length in exact order`,
        },
      };

      const schemaProperties: Record<string, { type: (typeof Type)[keyof typeof Type]; description?: string; items?: { type: (typeof Type)[keyof typeof Type] } }> = {};
      const requiredFields: string[] = [];

      for (const fieldKey of activeFieldsToCall) {
        schemaProperties[fieldKey] = allSchemaProperties[fieldKey];
        requiredFields.push(fieldKey);
      }

      if (activeSet.has('additionalNotes')) {
        schemaProperties.notesCoherentWithTopic = {
          type: Type.BOOLEAN,
          description: 'True if additionalNotes belongs to the same subject as name/context; false only if additionalNotes is unmistakably from a completely unrelated topic',
        };
        schemaProperties.notesDetectedOtherSubject = {
          type: Type.STRING,
          description: 'Short name of the unrelated subject if notesCoherentWithTopic is false, otherwise ""',
        };
        requiredFields.push('notesCoherentWithTopic', 'notesDetectedOtherSubject');
      }

      const parsed = await runWithGeminiKeyPool(20_000, (ai) =>
        generateTranslationWithFallback(
          ai,
          (model, thinkingLevel) => ({
          model,
          contents: structuredInput,
          config: {
            systemInstruction,
            ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: schemaProperties,
              required: requiredFields,
            },
          },
        }),
        (rawText) => {
          let data: Record<string, unknown>;
          try {
            data = JSON.parse(rawText) as Record<string, unknown>;
          } catch {
            throw Object.assign(new Error('Translation model returned malformed JSON (temporarily unavailable)'), {
              status: 503,
            });
          }
          if (!data || typeof data !== 'object' || Array.isArray(data)) {
            throw Object.assign(new Error('Translation model returned invalid JSON object (temporarily unavailable)'), {
              status: 503,
            });
          }
          const notesCoherent = data.notesCoherentWithTopic !== false;
          for (const fieldKey of activeFieldsToCall) {
            if (fieldKey === 'imagesCaptions') {
              if (!Array.isArray(data.imagesCaptions)) {
                throw Object.assign(new Error('Translation missing imagesCaptions array (temporarily unavailable)'), {
                  status: 503,
                });
              }
              continue;
            }
            if (fieldKey === 'additionalNotes' && !notesCoherent) {
              continue;
            }
            const outVal = typeof data[fieldKey] === 'string' ? (data[fieldKey] as string).trim() : '';
            if (!outVal) {
              throw Object.assign(new Error(`Translation returned empty field "${fieldKey}" (temporarily unavailable)`), {
                status: 503,
              });
            }
          }
          return data;
        }
        )
      );

      const notesExcluded =
        activeSet.has('additionalNotes') &&
        parsed.notesCoherentWithTopic === false;

      const translated: Record<string, unknown> = {};
      for (const fieldKey of requestedFields) {
        if (!activeSet.has(fieldKey)) {
          translated[fieldKey] = fieldKey === 'imagesCaptions' ? extraCaptions.map(() => '') : '';
        } else if (fieldKey === 'additionalNotes') {
          translated.additionalNotes = notesExcluded ? '' : parsed.additionalNotes;
        } else {
          translated[fieldKey] = parsed[fieldKey];
        }
      }

      res.json({
        translated,
        meta: {
          notesExcluded,
          notesMismatchSubject: notesExcluded ? String(parsed.notesDetectedOtherSubject || '').trim() : undefined,
        },
      });
    } catch (err: unknown) {
      const parsedErr = parseGeminiApiError(err);
      if (parsedErr.code === 'QUOTA_EXHAUSTED') {
        console.warn('Gemini /api/translate-fact quota exhausted (429).', parsedErr.detail || '');
      } else if (parsedErr.code === 'MODEL_UNAVAILABLE') {
        console.warn('Gemini /api/translate-fact temporarily unavailable (503) across fallback models:', parsedErr.detail || parsedErr.message);
      } else {
        console.error('Gemini /api/translate-fact error:', parsedErr.message);
      }
      res.status(parsedErr.statusCode).json({
        error: parsedErr.message,
        code: parsedErr.code,
        ...(parsedErr.detail ? { detail: parsedErr.detail } : {}),
        ...(parsedErr.retryAfterSeconds ? { retryAfterSeconds: parsedErr.retryAfterSeconds } : {}),
      });
    }
  });

  app.post('/api/translate-collection', async (req: Request, res: Response) => {
    try {
      const webReq = toWebRequest(req);
      if (!isSameOriginWriteAllowed(webReq)) {
        res.status(403).json({ error: 'Forbidden cross-origin request.', code: 'FORBIDDEN_ORIGIN' });
        return;
      }
      const authorized = await verifyAdminBroadcastBearer(webReq, telegramEnv);
      if (!authorized) {
        res.status(401).json({ error: 'Administrator authentication required.', code: 'UNAUTHORIZED' });
        return;
      }
      if (checkRateLimit(aiTranslateRateMap, `ai:${req.ip || 'unknown'}`, 60, 60_000)) {
        res.status(429).json({
          error: 'Too many translation requests. Please wait a minute and try again.',
          code: 'QUOTA_EXHAUSTED',
          retryAfterSeconds: 60,
        });
        return;
      }

      const { name, description, targetLanguage } = (req.body || {}) as {
        name?: string;
        description?: string;
        targetLanguage?: 'en' | 'ckb';
      };
      if (!name || !name.trim()) {
        res.status(400).json({ error: 'Missing collection name.' });
        return;
      }

      const targetLang: 'en' | 'ckb' = targetLanguage === 'ckb' ? 'ckb' : 'en';
      const hasDesc = Boolean(description && description.trim());
      const systemInstruction =
        targetLang === 'ckb'
          ? 'Translate this English historical category/collection name and short description into concise, accurate Central Kurdish (Sorani / کوردی سۆرانی).'
          : 'Translate this Kurdish Sorani historical category/collection name and short description into concise, accurate English.';

      const parsed = await runWithGeminiKeyPool(20_000, (ai) =>
        generateTranslationWithFallback(
          ai,
          (model, thinkingLevel) => ({
          model,
          contents: JSON.stringify(
            hasDesc ? { name: name.trim(), description: description!.trim() } : { name: name.trim() }
          ),
          config: {
            systemInstruction,
            ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: hasDesc
                ? {
                    name: { type: Type.STRING },
                    description: { type: Type.STRING },
                  }
                : {
                    name: { type: Type.STRING },
                  },
              required: hasDesc ? ['name', 'description'] : ['name'],
            },
          },
        }),
        (rawText) => {
          let data: { name?: unknown; description?: unknown };
          try {
            data = JSON.parse(rawText) as { name?: unknown; description?: unknown };
          } catch {
            throw Object.assign(new Error('Collection translation returned malformed JSON (temporarily unavailable)'), {
              status: 503,
            });
          }
          if (!data || typeof data !== 'object' || typeof data.name !== 'string' || !data.name.trim()) {
            throw Object.assign(new Error('Collection translation returned empty name (temporarily unavailable)'), {
              status: 503,
            });
          }
          return {
            name: data.name.trim(),
            description: hasDesc && typeof data.description === 'string' ? data.description.trim() : '',
          };
        }
        )
      );
      res.json({ translated: parsed });
    } catch (err: unknown) {
      const parsedErr = parseGeminiApiError(err);
      if (parsedErr.code === 'QUOTA_EXHAUSTED') {
        console.warn('Gemini /api/translate-collection quota exhausted (429).', parsedErr.detail || '');
      } else if (parsedErr.code === 'MODEL_UNAVAILABLE') {
        console.warn('Gemini /api/translate-collection temporarily unavailable (503) across fallback models:', parsedErr.detail || parsedErr.message);
      } else {
        console.error('Gemini /api/translate-collection error:', parsedErr.message);
      }
      res.status(parsedErr.statusCode).json({
        error: parsedErr.message,
        code: parsedErr.code,
        ...(parsedErr.detail ? { detail: parsedErr.detail } : {}),
        ...(parsedErr.retryAfterSeconds ? { retryAfterSeconds: parsedErr.retryAfterSeconds } : {}),
      });
    }
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found', code: 'NOT_FOUND' });
  });

  app.get('/robots.txt', (_req: Request, res: Response) => {
    res
      .status(200)
      .set({
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      })
      .send(
        [
          'User-agent: *',
          'Allow: /',
          'Allow: /sitemap.xml',
          'Allow: /sitemap.html',
          '',
          `Sitemap: ${SITEMAP_BASE_URL}/sitemap.xml`,
          '',
        ].join('\n')
      );
  });

  app.get('/sitemap.xml', async (_req: Request, res: Response, next) => {
    try {
      const xml = await buildSitemapXml();
      res
        .status(200)
        .set({
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
        })
        .send(xml);
    } catch (err) {
      next(err);
    }
  });

  app.get('/sitemap.html', async (_req: Request, res: Response, next) => {
    try {
      const html = await buildSitemapHtml();
      res
        .status(200)
        .set({
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
        })
        .send(html);
    } catch (err) {
      next(err);
    }
  });

  const httpServer = http.createServer(app);

  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';

    if (hmrDisabled) {
      const noHmrViteClientScript = `
import "/@vite/env";

const cspNonce = "document" in globalThis ? document.querySelector("meta[property=csp-nonce]")?.nonce : void 0;
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;

export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (cspNonce) style.setAttribute("nonce", cspNonce);
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => {
        lastInsertedStyle = void 0;
      }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}

export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll(\`link[rel="stylesheet"][data-vite-dev-id="\${CSS.escape(id)}"]\`).forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.parentNode?.removeChild(style);
    sheetsMap.delete(id);
  }
}

export function createHotContext() {
  const data = {};
  const noop = () => {};
  return {
    data,
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}

export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}

export class ErrorOverlay extends (typeof HTMLElement !== "undefined" ? HTMLElement : Object) {
  constructor(err) {
    super();
    this.textContent = err?.message || String(err || "");
  }
  close() {
    this.parentNode?.removeChild(this);
  }
}

if (typeof globalThis.customElements !== "undefined" && !globalThis.customElements.get("vite-error-overlay")) {
  globalThis.customElements.define("vite-error-overlay", ErrorOverlay);
}
`.trim();

      app.get('/@vite/client', (_req: Request, res: Response) => {
        res.status(200).set({
          'Content-Type': 'application/javascript; charset=utf-8',
          'Cache-Control': 'no-store',
        }).send(noHmrViteClientScript);
      });
    }

    const vitePromise = (async () => {
      const { createServer: createViteServer } = await import('vite');
      return createViteServer({
        server: {
          middlewareMode: true,
          hmr: hmrDisabled ? false : { server: httpServer },
          ws: hmrDisabled ? false : { server: httpServer },
        },
        appType: 'custom',
      });
    })();

    vitePromise.catch((err) => {
      console.error('Failed to initialize Vite dev middleware:', err);
      process.exit(1);
    });

    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (e) {
        next(e);
      }
    });

    // Fallback index.html serving via Vite transformIndexHtml if custom routes hit directly
    app.use('*', async (req: Request, res: Response, next) => {
      try {
        const vite = await vitePromise;
        const fs = await import('fs/promises');
        const htmlPath = path.resolve(process.cwd(), 'index.html');
        let template = await fs.readFile(htmlPath, 'utf-8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        next(e);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        etag: true,
        lastModified: true,
        setHeaders(res, filePath) {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (
            /\.(?:woff2?|ttf|png|webp|jpg|jpeg|svg|ico)$/i.test(normalized)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
          } else if (
            normalized.endsWith('/index.html') ||
            normalized.endsWith('/sw.js') ||
            normalized.endsWith('/manifest.webmanifest') ||
            normalized.endsWith('/manifest.json') ||
            normalized.endsWith('/sitemap.xml') ||
            normalized.endsWith('/sitemap.html') ||
            normalized.endsWith('/robots.txt') ||
            /\/google[a-z0-9]+\.html$/i.test(normalized)
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err: unknown, req: Request, res: Response, next: (err?: unknown) => void) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    console.error('Unhandled server error:', err);
    if (req.originalUrl.startsWith('/api/')) {
      res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR' });
      return;
    }
    res.status(500).send('Internal server error');
  });

  const autoConnectTelegramOnBoot = async () => {
    const botToken = cleanBotToken(process.env.TELEGRAM_BOT_TOKEN);
    if (!botToken) return;

    try {
      const [meInfo, webhookInfo] = await Promise.all([
        callTelegramApi(botToken, 'getMe', {}).catch(() => null),
        callTelegramApi(botToken, 'getWebhookInfo', {}).catch(() => null),
      ]);

      if (!meInfo?.ok) {
        console.warn(
          'Telegram auto-connect skipped: bot token rejected by Telegram:',
          meInfo?.description || 'Unauthorized'
        );
        return;
      }

      const existingWebhookUrl = String(webhookInfo?.result?.url || '').trim();
      const webhookSecret = await resolveEffectiveWebhookSecret(telegramEnv);
      const publicSiteRaw = String(process.env.PUBLIC_SITE_URL || '').trim();
      const appUrlRaw = String(process.env.APP_URL || '').trim();

      if (!isProd) {
        if (!existingWebhookUrl) {
          const fallbackOrigin =
            validatePublicWebhookOrigin(publicSiteRaw) ||
            'https://kurdistan-info-map.ai.studio';
          await startPolling(fallbackOrigin);
          console.log(
            `Telegram live polling auto-started for @${meInfo.result?.username || 'bot'}.`
          );
        } else {
          console.log(
            `Telegram webhook already configured (${existingWebhookUrl}); dev polling skipped.`
          );
        }
        return;
      }

      const targetOrigin =
        validatePublicWebhookOrigin(publicSiteRaw) ||
        validatePublicWebhookOrigin(appUrlRaw);
      if (!targetOrigin || isPreviewAuthGatedOrigin(targetOrigin)) {
        return;
      }

      const targetWebhookUrl = `${targetOrigin}/api/telegram/webhook`;

      if (!existingWebhookUrl) {
        const setRes = await callTelegramApi(botToken, 'setWebhook', {
          url: targetWebhookUrl,
          allowed_updates: ['message', 'callback_query', 'inline_query'],
          ...(webhookSecret ? { secret_token: webhookSecret } : {}),
        });
        if (setRes?.ok) {
          await syncTelegramBotCommandsAndMenu(botToken, targetOrigin, telegramEnv).catch(
            () => {}
          );
          console.log(`Telegram 24/7 webhook auto-connected to ${targetWebhookUrl}`);
        } else {
          console.warn('Telegram production auto-setWebhook failed:', setRes?.description);
        }
      }
    } catch (err) {
      console.warn(
        'Telegram auto-connect non-fatal error:',
        err instanceof Error ? err.message : err
      );
    }
  };

  httpServer.listen(PORT, HOST, () => {
    console.log(`Server running on http://${HOST}:${PORT}`);
    setTimeout(() => {
      void autoConnectTelegramOnBoot();
    }, 1200);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
