import {
  handleTranslateFactRequest,
  handleTranslateCollectionRequest,
} from './functions/_geminiTranslate.js';
import {
  handleBotSearchRequest,
  handleBotTopicRequest,
  handleTelegramWebhookRequest,
  handleTelegramSetupRequest,
  handleTelegramStatusRequest,
  handleTelegramBroadcastAuthRequest,
  handleTelegramBroadcastTopicRequest,
} from './functions/_telegramBot.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return new Response(
        JSON.stringify({ ok: true, service: 'kurdistan-info-map-worker' }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        }
      );
    }

    if (url.pathname === '/api/translate-fact' && request.method === 'POST') {
      return handleTranslateFactRequest(request, env);
    }

    if (url.pathname === '/api/translate-collection' && request.method === 'POST') {
      return handleTranslateCollectionRequest(request, env);
    }

    if (url.pathname === '/api/bot/search' && (request.method === 'GET' || request.method === 'OPTIONS')) {
      return handleBotSearchRequest(request, env);
    }

    if (url.pathname === '/api/bot/topic' && (request.method === 'GET' || request.method === 'OPTIONS')) {
      return handleBotTopicRequest(request, env);
    }

    if (url.pathname === '/api/telegram/webhook' && request.method === 'POST') {
      return handleTelegramWebhookRequest(request, env);
    }

    if (url.pathname === '/api/telegram/setup' && request.method === 'POST') {
      return handleTelegramSetupRequest(request, env);
    }

    if (url.pathname === '/api/telegram/status' && request.method === 'GET') {
      return handleTelegramStatusRequest(request, env);
    }

    if (
      url.pathname === '/api/telegram/broadcast-auth' &&
      (request.method === 'GET' || request.method === 'POST')
    ) {
      return handleTelegramBroadcastAuthRequest(request, env);
    }

    if (url.pathname === '/api/telegram/broadcast-topic' && request.method === 'POST') {
      return handleTelegramBroadcastTopicRequest(request, env);
    }

    if (url.pathname.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'API route not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    return env.ASSETS.fetch(request);
  },
};
