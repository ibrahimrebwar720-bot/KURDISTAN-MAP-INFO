import { handleTelegramStatusRequest } from '../../_telegramBot.js';

export function onRequestGet(context) {
  return handleTelegramStatusRequest(context.request, context.env);
}
