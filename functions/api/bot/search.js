import { handleBotSearchRequest } from '../../_telegramBot.js';

export function onRequestGet(context) {
  return handleBotSearchRequest(context.request, context.env);
}

export function onRequestOptions(context) {
  return handleBotSearchRequest(context.request, context.env);
}
