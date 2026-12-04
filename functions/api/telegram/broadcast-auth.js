import { handleTelegramBroadcastAuthRequest } from '../../_telegramBot.js';

export function onRequestGet(context) {
  return handleTelegramBroadcastAuthRequest(context.request, context.env);
}

export function onRequestPost(context) {
  return handleTelegramBroadcastAuthRequest(context.request, context.env);
}
