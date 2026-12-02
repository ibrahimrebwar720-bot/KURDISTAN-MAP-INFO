import { handleTelegramWebhookRequest } from '../../_telegramBot.js';

export function onRequestPost(context) {
  return handleTelegramWebhookRequest(context.request, context.env);
}
