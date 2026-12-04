import { handleTelegramBroadcastTopicRequest } from '../../_telegramBot.js';

export function onRequestPost(context) {
  return handleTelegramBroadcastTopicRequest(context.request, context.env);
}
