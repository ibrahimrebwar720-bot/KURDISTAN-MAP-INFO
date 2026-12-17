import type { AppLanguage } from '../context/LanguageContext';
import {
  clearInMemoryBroadcastToken,
  resolveAdminBearerToken,
} from './telegramBroadcastService';

export interface DailyVisitorPoint {
  date: string;
  totalVisitors: number;
  newVisitors: number;
  returningVisitors: number;
  visits: number;
}

export interface AdminUserStatsResponse {
  ok: boolean;
  website: {
    totalUniqueVisitors: number;
    returningUniqueVisitors: number;
    singleDayVisitors: number;
    totalVisits: number;
    todayVisitors: number;
    todayNewVisitors: number;
    todayReturningVisitors: number;
    todayVisits: number;
    active7dVisitors: number;
    active30dVisitors: number;
    languages: { ckb: number; en: number };
    devices: { mobile: number; desktop: number };
    dailySeries: DailyVisitorPoint[];
  };
  telegram: {
    users: number;
    activeUsers7d: number;
    blockedUsers: number;
    ckbUsers: number;
    enUsers: number;
    groups: number;
    chats?: number;
    blockedGroups: number;
    totalBookmarks: number;
    totalBroadcasts: number;
    lastBroadcast: {
      fact_id: number;
      lang: string;
      broadcasted_at: string;
      sent_users: number;
      sent_groups: number;
      failed_count: number;
    } | null;
  };
  storageEngine: 'cloudsql' | 'memory';
  generatedAt: string;
}

const VISITOR_STORAGE_KEY = 'kurd_map_visitor_id_v1';
const SESSION_PING_KEY = 'kurd_map_visit_pinged_v1';

function generateVisitorId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  const partA = Math.random().toString(36).slice(2, 12);
  const partB = Date.now().toString(36);
  return `${partB}_${partA}`;
}

export function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const nextId = generateVisitorId();
    localStorage.setItem(VISITOR_STORAGE_KEY, nextId);
    return nextId;
  } catch {
    return generateVisitorId();
  }
}

export function detectClientDeviceType(): 'mobile' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  return window.innerWidth <= 768 || isMobileUa ? 'mobile' : 'desktop';
}

export async function recordSiteVisitOncePerSession(
  language: AppLanguage,
  isAdminSession: boolean
): Promise<void> {
  if (typeof window === 'undefined' || isAdminSession) return;

  try {
    const alreadyPingedLang = sessionStorage.getItem(SESSION_PING_KEY);
    if (alreadyPingedLang === language) return;

    const visitorId = getOrCreateVisitorId();
    const deviceType = detectClientDeviceType();

    const res = await fetch('/api/analytics/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitorId,
        language,
        deviceType,
      }),
      keepalive: true,
    });

    if (res.ok) {
      sessionStorage.setItem(SESSION_PING_KEY, language);
    }
  } catch {
    // Non-blocking background analytics ping
  }
}

export async function fetchAdminUserStats(): Promise<AdminUserStatsResponse> {
  const token = await resolveAdminBearerToken();
  if (!token) {
    const err = new Error('Admin session not unlocked.') as Error & { status?: number };
    err.status = 401;
    throw err;
  }

  const res = await fetch('/api/admin/user-stats', {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });

  const data = (await res.json().catch(() => ({}))) as Partial<AdminUserStatsResponse> & {
    error?: string;
    code?: string;
  };

  if (res.status === 401) {
    clearInMemoryBroadcastToken();
  }

  if (!res.ok || !data?.ok || !data.website || !data.telegram) {
    const err = new Error(data?.error || 'Failed to load user analytics.') as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }

  return data as AdminUserStatsResponse;
}
