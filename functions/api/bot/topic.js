import { handleBotTopicRequest } from '../../_telegramBot.js';

export function onRequestGet(context) {
  return handleBotTopicRequest(context.request, context.env);
}

export function onRequestOptions(context) {
  return handleBotTopicRequest(context.request, context.env);
}
