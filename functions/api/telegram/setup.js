import { handleTelegramSetupRequest } from '../../_telegramBot.js';

export function onRequestPost(context) {
  return handleTelegramSetupRequest(context.request, context.env);
}
