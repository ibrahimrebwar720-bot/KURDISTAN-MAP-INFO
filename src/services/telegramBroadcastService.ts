import type { AppLanguage } from '../context/LanguageContext';
import { getAdminAuthIdToken } from './firebase';

export interface BroadcastAuthStatus {
  ok: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
  botConfigured: boolean;
  storeConfigured: boolean;
}

export interface BroadcastTopicSnapshot {
  id: number;
  name: string;
  desc?: string;
  fullText?: string;
  eraName?: string;
  year?: string;
  century?: string;
  region?: string;
  tag?: string;
  category?: string;
  collectionId?: string;
  imageUrl?: string;
  images?: Array<{ url?: string }>;
}

export function buildBroadcastTopicSnapshot(fact: {
  id: number;
  name: string;
  desc?: string;
  fullText?: string;
  eraName?: string;
  year?: string;
  century?: string;
  region?: string;
  tag?: string;
  category?: string;
  collectionId?: string;
  imageUrl?: string;
  images?: Array<{ url?: string }>;
}): BroadcastTopicSnapshot {
  return {
    id: fact.id,
    name: fact.name,
    ...(fact.desc ? { desc: fact.desc.slice(0, 600) } : {}),
    ...(fact.fullText ? { fullText: fact.fullText.slice(0, 4000) } : {}),
    ...(fact.eraName ? { eraName: fact.eraName } : {}),
    ...(fact.year ? { year: fact.year } : {}),
    ...(fact.century ? { century: fact.century } : {}),
    ...(fact.region ? { region: fact.region } : {}),
    ...(fact.tag ? { tag: fact.tag } : {}),
    ...(fact.category ? { category: fact.category } : {}),
    ...(fact.collectionId ? { collectionId: fact.collectionId } : {}),
    ...(fact.imageUrl ? { imageUrl: fact.imageUrl } : {}),
    ...(Array.isArray(fact.images) && fact.images.length > 0
      ? { images: [{ url: fact.images[0]?.url }] }
      : {}),
  };
}

export interface BroadcastTopicResult {
  ok: boolean;
  factId: number;
  alreadyBroadcasted?: boolean;
  sentUsers: number;
  sentGroups: number;
  totalSent: number;
  failed?: number;
  error?: string;
}

// Held strictly in JS/React memory (never persisted in localStorage/sessionStorage)
let inMemoryBroadcastToken: string | null = null;

export function getInMemoryBroadcastToken(): string | null {
  return inMemoryBroadcastToken;
}

export function setInMemoryBroadcastToken(token: string | null): void {
  inMemoryBroadcastToken = token && token.trim() ? token.trim() : null;
}

export function clearInMemoryBroadcastToken(): void {
  inMemoryBroadcastToken = null;
}

export async function resolveAdminBearerToken(): Promise<string | null> {
  if (inMemoryBroadcastToken) return inMemoryBroadcastToken;
  return await getAdminAuthIdToken();
}

export async function fetchBroadcastAuthStatus(): Promise<BroadcastAuthStatus> {
  const res = await fetch('/api/telegram/broadcast-auth', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const data = (await res.json().catch(() => ({}))) as Partial<BroadcastAuthStatus>;
  if (!res.ok) {
    throw new Error((data as { error?: string })?.error || 'Failed to check Telegram broadcast auth status.');
  }
  return {
    ok: Boolean(data.ok),
    mode: data.mode === 'env' || data.mode === 'claimed' ? data.mode : 'unclaimed',
    botConfigured: Boolean(data.botConfigured),
    storeConfigured: Boolean(data.storeConfigured),
  };
}

export async function authenticateBroadcastAdmin(
  passcode: string,
  action: 'login' | 'claim' = 'login'
): Promise<{ token: string; mode: 'env' | 'claimed' }> {
  const idToken = await getAdminAuthIdToken();
  const res = await fetch('/api/telegram/broadcast-auth', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify({ passcode: passcode.trim(), action }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    token?: string;
    mode?: 'env' | 'claimed';
    code?: string;
    error?: string;
  };
  if (!res.ok || !data?.ok || !data?.token) {
    const err = new Error(data?.error || 'Authentication failed.') as Error & {
      code?: string;
      status?: number;
      mode?: 'env' | 'claimed';
    };
    err.code = data?.code;
    err.status = res.status;
    err.mode = data?.mode;
    throw err;
  }
  setInMemoryBroadcastToken(data.token);
  return {
    token: data.token,
    mode: data.mode === 'env' ? 'env' : 'claimed',
  };
}

export async function resetBroadcastPasscode(
  recoverySecret: string,
  newPasscode: string
): Promise<{ token: string; mode: 'claimed' }> {
  const res = await fetch('/api/telegram/broadcast-auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'reset',
      recoverySecret: recoverySecret.trim(),
      passcode: newPasscode.trim(),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    token?: string;
    mode?: 'claimed';
    code?: string;
    error?: string;
  };
  if (!res.ok || !data?.ok || !data?.token) {
    const err = new Error(data?.error || 'Failed to reset broadcast passcode.') as Error & {
      code?: string;
      status?: number;
    };
    err.code = data?.code;
    err.status = res.status;
    throw err;
  }
  setInMemoryBroadcastToken(data.token);
  return {
    token: data.token,
    mode: 'claimed',
  };
}

export async function broadcastNewTopicToTelegram(
  factId: number,
  lang: AppLanguage = 'ckb',
  force = false,
  broadcastKind: 'new' | 'existing' = 'new',
  factSnapshot?: BroadcastTopicSnapshot
): Promise<BroadcastTopicResult> {
  const token = await resolveAdminBearerToken();
  if (!token) {
    const err = new Error('Admin broadcast session not unlocked.') as Error & { status?: number };
    err.status = 401;
    throw err;
  }

  const res = await fetch('/api/telegram/broadcast-topic', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      factId,
      lang,
      force,
      broadcastKind,
      ...(factSnapshot ? { factSnapshot } : {}),
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<BroadcastTopicResult> & {
    error?: string;
    code?: string;
  };
  if (res.status === 401) {
    clearInMemoryBroadcastToken();
  }
  if (!res.ok || !data?.ok) {
    const err = new Error(data?.error || 'Failed to broadcast topic to Telegram.') as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }

  return {
    ok: true,
    factId: Number(data.factId ?? factId),
    alreadyBroadcasted: Boolean(data.alreadyBroadcasted),
    sentUsers: Number(data.sentUsers || 0),
    sentGroups: Number(data.sentGroups || 0),
    totalSent: Number(data.totalSent || 0),
    failed: Number(data.failed || 0),
  };
}

export interface TelegramConnectionStatus {
  ok: boolean;
  botConfigured: boolean;
  tokenValid: boolean;
  tokenError: string;
  webhookSecretConfigured: boolean;
  storageEngine: string;
  pollingActive: boolean;
  currentOrigin: string;
  isPreviewOrigin: boolean;
  bot: {
    id: number;
    username: string;
    firstName: string;
  } | null;
  webhook: {
    url: string;
    pendingUpdateCount: number;
    lastErrorMessage: string;
  } | null;
}

export async function fetchTelegramConnectionStatus(): Promise<TelegramConnectionStatus> {
  const token = await resolveAdminBearerToken();
  if (!token) {
    const err = new Error('Admin broadcast session not unlocked.') as Error & { status?: number };
    err.status = 401;
    throw err;
  }
  const res = await fetch('/api/telegram/status', {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
  const data = (await res.json().catch(() => ({}))) as Partial<TelegramConnectionStatus> & {
    error?: string;
    code?: string;
  };
  if (res.status === 401) {
    clearInMemoryBroadcastToken();
  }
  if (!res.ok) {
    const err = new Error(data?.error || 'Failed to fetch Telegram bot status.') as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }
  return {
    ok: Boolean(data.ok),
    botConfigured: Boolean(data.botConfigured),
    tokenValid: Boolean(data.tokenValid),
    tokenError: String(data.tokenError || ''),
    webhookSecretConfigured: Boolean(data.webhookSecretConfigured),
    storageEngine: String(data.storageEngine || 'memory'),
    pollingActive: Boolean(data.pollingActive),
    currentOrigin: String(data.currentOrigin || ''),
    isPreviewOrigin: Boolean(data.isPreviewOrigin),
    bot: data.bot || null,
    webhook: data.webhook || null,
  };
}

export async function connectTelegramWebhook(publicOrigin?: string): Promise<{
  ok: boolean;
  webhookUrl: string;
  webhookProtectedBySecret: boolean;
  commandsConfigured: boolean;
  menuButtonConfigured: boolean;
}> {
  const token = await resolveAdminBearerToken();
  if (!token) {
    const err = new Error('Admin broadcast session not unlocked.') as Error & { status?: number };
    err.status = 401;
    throw err;
  }
  const res = await fetch('/api/telegram/setup', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(publicOrigin?.trim() ? { publicOrigin: publicOrigin.trim() } : {}),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    webhookUrl?: string;
    webhookProtectedBySecret?: boolean;
    commandsConfigured?: boolean;
    menuButtonConfigured?: boolean;
    error?: string;
    code?: string;
  };
  if (res.status === 401) {
    clearInMemoryBroadcastToken();
  }
  if (!res.ok || !data?.ok) {
    const err = new Error(data?.error || 'Failed to connect Telegram webhook.') as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }
  return {
    ok: true,
    webhookUrl: String(data.webhookUrl || ''),
    webhookProtectedBySecret: Boolean(data.webhookProtectedBySecret),
    commandsConfigured: Boolean(data.commandsConfigured),
    menuButtonConfigured: Boolean(data.menuButtonConfigured),
  };
}

export async function toggleTelegramPolling(action: 'start' | 'stop'): Promise<{
  ok: boolean;
  pollingActive: boolean;
}> {
  const token = await resolveAdminBearerToken();
  if (!token) {
    const err = new Error('Admin broadcast session not unlocked.') as Error & { status?: number };
    err.status = 401;
    throw err;
  }
  const res = await fetch('/api/telegram/polling', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ action }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    pollingActive?: boolean;
    error?: string;
    code?: string;
  };
  if (res.status === 401) {
    clearInMemoryBroadcastToken();
  }
  if (!res.ok || !data?.ok) {
    const err = new Error(data?.error || 'Failed to update polling state.') as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }
  return {
    ok: true,
    pollingActive: Boolean(data.pollingActive),
  };
}
