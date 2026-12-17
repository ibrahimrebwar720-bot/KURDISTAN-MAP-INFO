import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Bot,
  CalendarDays,
  Globe,
  Lock,
  Loader2,
  Monitor,
  RefreshCw,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  authenticateBroadcastAdmin,
  fetchBroadcastAuthStatus,
  getInMemoryBroadcastToken,
  resolveAdminBearerToken,
} from '../services/telegramBroadcastService';
import {
  AdminUserStatsResponse,
  fetchAdminUserStats,
} from '../services/userAnalyticsService';
import { formatDigits } from '../utils/yearUtils';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

function calcPercent(part: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.round((part / total) * 100);
}

function formatShortDate(dateIso: string, lang: 'ckb' | 'en'): string {
  const parts = dateIso.split('-');
  if (parts.length !== 3) return dateIso;
  const label = `${Number(parts[1])}/${Number(parts[2])}`;
  return formatDigits(label, lang);
}

export const UserAnalyticsModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const { language, isEn, dir } = useLanguage();
  const { colorMode } = useTheme();
  const isDark = colorMode === 'dark';

  const [unlocked, setUnlocked] = useState<boolean>(() => Boolean(getInMemoryBroadcastToken()));
  const [authMode, setAuthMode] = useState<'env' | 'claimed' | 'unclaimed'>('env');
  const [passcode, setPasscode] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<AdminUserStatsResponse | null>(null);
  const [chartDays, setChartDays] = useState<7 | 14>(14);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminUserStats();
      setStats(data);
      setUnlocked(true);
    } catch (err) {
      const statusErr = err as Error & { status?: number };
      if (statusErr?.status === 401) {
        setUnlocked(false);
      } else {
        setError(
          err instanceof Error
            ? err.message
            : isEn
            ? 'Failed to load user analytics.'
            : 'بارکردنی ئاماری بەکارهێنەران سەرکەوتوو نەبوو.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [isEn]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setError(null);
    setPasscode('');

    resolveAdminBearerToken()
      .then((token) => {
        if (!active) return;
        if (token) {
          setUnlocked(true);
          void loadStats();
        } else {
          setUnlocked(false);
          fetchBroadcastAuthStatus()
            .then((res) => {
              if (active) setAuthMode(res.mode);
            })
            .catch(() => {
              if (active) setAuthMode('env');
            });
        }
      })
      .catch(() => {
        if (active) setUnlocked(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, loadStats]);

  const chartSlice = useMemo(() => {
    const series = stats?.website.dailySeries || [];
    return chartDays === 7 ? series.slice(-7) : series;
  }, [stats, chartDays]);

  const maxDailyVisitors = useMemo(() => {
    let maxVal = 0;
    for (const day of chartSlice) {
      if (day.totalVisitors > maxVal) maxVal = day.totalVisitors;
    }
    return Math.max(maxVal, 1);
  }, [chartSlice]);

  if (!isOpen) return null;

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = passcode.trim();
    if (trimmed.length < 4) {
      setError(
        isEn
          ? 'Please enter at least 4 characters.'
          : 'کۆدەکە بە لایەنی کەم ٤ پیت یان ژمارە بێت.'
      );
      return;
    }
    setUnlocking(true);
    setError(null);
    try {
      await authenticateBroadcastAdmin(trimmed, authMode === 'unclaimed' ? 'claim' : 'login');
      setUnlocked(true);
      setPasscode('');
      await loadStats();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Invalid passcode.'
          : 'کۆدەکە هەڵەیە.'
      );
    } finally {
      setUnlocking(false);
    }
  };

  const w = stats?.website;
  const tg = stats?.telegram;

  const totalLang = (w?.languages.ckb || 0) + (w?.languages.en || 0);
  const ckbPct = calcPercent(w?.languages.ckb || 0, totalLang);
  const enPct = totalLang > 0 ? Math.max(0, 100 - ckbPct) : 0;

  const totalDevices = (w?.devices.mobile || 0) + (w?.devices.desktop || 0);
  const mobilePct = calcPercent(w?.devices.mobile || 0, totalDevices);
  const desktopPct = totalDevices > 0 ? Math.max(0, 100 - mobilePct) : 0;

  const totalKnownVisitors = w?.totalUniqueVisitors || 0;
  const returningPct = calcPercent(w?.returningUniqueVisitors || 0, totalKnownVisitors);
  const firstTimePct = totalKnownVisitors > 0 ? Math.max(0, 100 - returningPct) : 0;

  const tgTotalLang = (tg?.ckbUsers || 0) + (tg?.enUsers || 0);
  const tgCkbPct = calcPercent(tg?.ckbUsers || 0, tgTotalLang);
  const tgEnPct = tgTotalLang > 0 ? Math.max(0, 100 - tgCkbPct) : 0;

  return (
    <div
      dir={dir}
      className={`fixed inset-0 z-[1430] flex items-center justify-center p-3 sm:p-5 animate-fade-in text-start ${
        isDark ? 'bg-black/80 backdrop-blur-xs' : 'bg-slate-900/55 backdrop-blur-xs'
      }`}
      onClick={onClose}
    >
      <div
        className={`relative w-full max-w-3xl rounded-xl border shadow-2xl max-h-[92vh] flex flex-col overflow-hidden ${
          isDark
            ? 'bg-[#0b1020] border-slate-800 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div
          className={`flex items-center justify-between gap-3 px-5 py-4 border-b shrink-0 ${
            isDark ? 'border-slate-800 bg-[#0d1326]' : 'border-slate-200 bg-slate-50/70'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                isDark
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                  : 'bg-amber-50 border-amber-300 text-amber-700'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold truncate">
                {isEn ? 'User & Visitor Analytics' : 'ڕێژەی بەکارهێنەران و سەردانیکەران'}
              </h3>
              <p className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {isEn
                  ? 'Website visitors (new & returning) and Telegram bot audience'
                  : 'ئاماری ڕاستەقینەی سەردانیکەرانی وێبسایت (نوێ و گەڕاوە) و بۆتی تێلیگرام'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {unlocked && (
              <button
                type="button"
                onClick={() => void loadStats()}
                disabled={loading}
                className={`h-9 px-3 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  isDark
                    ? 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200'
                    : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700'
                }`}
                title={isEn ? 'Refresh' : 'نوێکردنەوە'}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{isEn ? 'Refresh' : 'نوێکردنەوە'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                isDark
                  ? 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white'
                  : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-950'
              }`}
              aria-label={isEn ? 'Close' : 'داخستن'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-6">
          {!unlocked ? (
            <form onSubmit={handleUnlock} className="max-w-md mx-auto py-4 space-y-3">
              <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {authMode === 'unclaimed'
                  ? isEn
                    ? 'Set a server admin passcode (4+ chars) to view analytics:'
                    : 'کۆدێکی ئەدمین دیاری بکە (٤ پیت یان زیاتر) بۆ بینینی ئاماری بەکارهێنەران:'
                  : isEn
                  ? 'Enter your admin passcode to unlock user analytics:'
                  : 'کۆدی ئەدمین بنووسە بۆ کردنەوەی ئاماری بەکارهێنەران:'}
              </p>
              <div className="relative">
                <input
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  autoFocus
                  placeholder={isEn ? 'Enter passcode...' : 'کۆدەکە بنووسە...'}
                  className={`w-full h-11 ps-3 pe-10 rounded-lg border text-sm font-medium focus:outline-none ${
                    isDark
                      ? 'bg-[#070b14] border-slate-700 text-white placeholder:text-slate-500 focus:border-amber-400'
                      : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-500 focus:border-amber-600'
                  }`}
                />
                <Lock className="w-4 h-4 absolute end-3.5 top-1/2 -translate-y-1/2 text-amber-500 pointer-events-none" />
              </div>
              {error && (
                <div
                  className={`flex items-start gap-2 p-2.5 rounded-lg border text-xs ${
                    isDark
                      ? 'bg-rose-950/75 border-rose-500/60 text-rose-200'
                      : 'bg-rose-50 border-rose-300 text-rose-800'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                    isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-700'
                  }`}
                >
                  {isEn ? 'Cancel' : 'پاشگەزبوونەوە'}
                </button>
                <button
                  type="submit"
                  disabled={unlocking}
                  className="preserve-contrast flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs cursor-pointer disabled:opacity-60"
                >
                  {unlocking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isEn ? 'Unlock' : 'کردنەوە'}</span>
                </button>
              </div>
            </form>
          ) : loading && !stats ? (
            <div className="flex items-center justify-center py-12 gap-2.5 text-xs">
              <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
              <span>{isEn ? 'Loading user analytics...' : 'بارکردنی ڕێژەی بەکارهێنەران...'}</span>
            </div>
          ) : error && !stats ? (
            <div
              className={`flex items-center justify-between gap-3 p-3.5 rounded-lg border text-xs ${
                isDark
                  ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                  : 'bg-rose-50 border-rose-300 text-rose-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadStats()}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer whitespace-nowrap"
              >
                {isEn ? 'Retry' : 'هەوڵدانەوە'}
              </button>
            </div>
          ) : w && tg ? (
            <>
              {/* 1. Primary KPI Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div
                  className={`p-3.5 rounded-lg border space-y-1 ${
                    isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div className={`text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isEn ? 'Total Unique Visitors' : 'کۆی گشتی سەردانیکەران'}
                  </div>
                  <div className="text-2xl font-extrabold tabular-nums">
                    {formatDigits(w.totalUniqueVisitors, language)}
                  </div>
                  <div className={`text-[11px] tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isEn
                      ? `${formatDigits(w.totalVisits, language)} total visits`
                      : `${formatDigits(w.totalVisits, language)} کۆی کردنەوەی پەڕە`}
                  </div>
                </div>

                <div
                  className={`p-3.5 rounded-lg border space-y-1 ${
                    isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div className={`text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isEn ? "Today's Visitors" : 'سەردانیکەرانی ئەمڕۆ'}
                  </div>
                  <div className="text-2xl font-extrabold tabular-nums text-amber-500">
                    {formatDigits(w.todayVisitors, language)}
                  </div>
                  <div className={`text-[11px] tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isEn
                      ? `${formatDigits(w.todayNewVisitors, language)} new · ${formatDigits(w.todayReturningVisitors, language)} returning`
                      : `${formatDigits(w.todayNewVisitors, language)} نوێ · ${formatDigits(w.todayReturningVisitors, language)} گەڕاوە`}
                  </div>
                </div>

                <div
                  className={`p-3.5 rounded-lg border space-y-1 ${
                    isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div className={`text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isEn ? 'Active (Last 7 Days)' : 'چالاکی ٧ ڕۆژی ڕابردوو'}
                  </div>
                  <div className="text-2xl font-extrabold tabular-nums text-emerald-500">
                    {formatDigits(w.active7dVisitors, language)}
                  </div>
                  <div className={`text-[11px] tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isEn
                      ? `${formatDigits(w.active30dVisitors, language)} in 30 days`
                      : `${formatDigits(w.active30dVisitors, language)} لە ٣٠ ڕۆژدا`}
                  </div>
                </div>

                <div
                  className={`p-3.5 rounded-lg border space-y-1 ${
                    isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div className={`text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isEn ? 'Telegram Bot Users' : 'بەکارهێنەرانی بۆت'}
                  </div>
                  <div className="text-2xl font-extrabold tabular-nums text-sky-500">
                    {formatDigits(tg.users, language)}
                  </div>
                  <div className={`text-[11px] tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isEn
                      ? `${formatDigits(tg.groups, language)} groups · ${formatDigits(tg.activeUsers7d, language)} active`
                      : `${formatDigits(tg.groups, language)} گرووپ · ${formatDigits(tg.activeUsers7d, language)} چالاک`}
                  </div>
                </div>
              </div>

              {/* 2. Daily Visitors Trend Chart (New vs Returning) */}
              <div
                className={`pt-5 border-t space-y-3.5 ${
                  isDark ? 'border-slate-800' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-amber-500 shrink-0" />
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold">
                        {isEn ? 'Daily Visitors (New vs. Returning)' : 'ڕێژەی ڕۆژانەی سەردانیکەران (نوێ و گەڕاوە)'}
                      </h4>
                      <div className={`flex items-center gap-3 text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                          {isEn ? 'New visitors' : 'سەردانیکەری نوێ'}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-xs bg-sky-500 inline-block" />
                          {isEn ? 'Returning visitors' : 'سەردانیکەری گەڕاوە (کۆن)'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div
                    className={`flex items-center gap-1 p-1 rounded-lg border ${
                      isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setChartDays(7)}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                        chartDays === 7
                          ? isDark
                            ? 'bg-slate-800 text-white'
                            : 'bg-white text-slate-900 shadow-xs'
                          : isDark
                          ? 'text-slate-400 hover:text-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {isEn ? '7 Days' : '٧ ڕۆژ'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartDays(14)}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                        chartDays === 14
                          ? isDark
                            ? 'bg-slate-800 text-white'
                            : 'bg-white text-slate-900 shadow-xs'
                          : isDark
                          ? 'text-slate-400 hover:text-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {isEn ? '14 Days' : '١٤ ڕۆژ'}
                    </button>
                  </div>
                </div>

                {w.totalUniqueVisitors === 0 ? (
                  <div
                    className={`py-8 px-4 rounded-lg border text-center text-xs ${
                      isDark ? 'bg-slate-900/40 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    {isEn
                      ? 'No website visitor sessions have been recorded yet. New visits will appear here automatically.'
                      : 'هێشتا هیچ سەردانێکی وێبسایت تۆمار نەکراوە؛ لەگەڵ هەر سەردانێکی نوێ یان گەڕاوە داتاکان لێرە دەردەکەون.'}
                  </div>
                ) : (
                  <div
                    className={`p-3.5 rounded-lg border ${
                      isDark ? 'bg-slate-900/40 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    <div className="grid items-end gap-1.5 sm:gap-2 h-40 pt-5" style={{ gridTemplateColumns: `repeat(${chartSlice.length}, minmax(0, 1fr))` }}>
                      {chartSlice.map((day) => {
                        const totalHeightPct = Math.round((day.totalVisitors / maxDailyVisitors) * 100);
                        const newSharePct =
                          day.totalVisitors > 0 ? Math.round((day.newVisitors / day.totalVisitors) * 100) : 0;
                        const returningSharePct = day.totalVisitors > 0 ? Math.max(0, 100 - newSharePct) : 0;
                        const tooltipText = isEn
                          ? `${day.date}: ${day.totalVisitors} visitors (${day.newVisitors} new, ${day.returningVisitors} returning, ${day.visits} visits)`
                          : `${day.date}: ${day.totalVisitors} سەردانیکەر (${day.newVisitors} نوێ، ${day.returningVisitors} گەڕاوە، ${day.visits} کردنەوە)`;

                        return (
                          <div
                            key={day.date}
                            title={tooltipText}
                            className="h-full flex flex-col items-center justify-end gap-1 group"
                          >
                            <span
                              className={`text-[10px] font-bold tabular-nums leading-none ${
                                day.totalVisitors > 0
                                  ? isDark
                                    ? 'text-slate-200'
                                    : 'text-slate-800'
                                  : isDark
                                  ? 'text-slate-600'
                                  : 'text-slate-400'
                              }`}
                            >
                              {formatDigits(day.totalVisitors, language)}
                            </span>
                            <div className="w-full max-w-[26px] flex-1 flex items-end">
                              <div
                                className={`w-full rounded-t-sm overflow-hidden flex flex-col-reverse transition-opacity group-hover:opacity-90 ${
                                  day.totalVisitors === 0
                                    ? isDark
                                      ? 'bg-slate-800/70'
                                      : 'bg-slate-200/80'
                                    : ''
                                }`}
                                style={{
                                  height: day.totalVisitors > 0 ? `${Math.max(8, totalHeightPct)}%` : '3px',
                                }}
                              >
                                {day.totalVisitors > 0 && (
                                  <>
                                    {day.newVisitors > 0 && (
                                      <div
                                        className="w-full bg-amber-500"
                                        style={{ height: `${newSharePct}%` }}
                                      />
                                    )}
                                    {day.returningVisitors > 0 && (
                                      <div
                                        className="w-full bg-sky-500"
                                        style={{ height: `${returningSharePct}%` }}
                                      />
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] tabular-nums leading-none whitespace-nowrap ${
                                isDark ? 'text-slate-400' : 'text-slate-600'
                              }`}
                            >
                              {formatShortDate(day.date, language)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Audience Ratios (New vs Returning, Language, Device) */}
              <div
                className={`pt-5 border-t grid grid-cols-1 md:grid-cols-3 gap-4 ${
                  isDark ? 'border-slate-800' : 'border-slate-200'
                }`}
              >
                {/* Returning vs First-time Ratio */}
                <div
                  className={`p-3.5 rounded-lg border space-y-2.5 ${
                    isDark ? 'bg-slate-900/40 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <Users className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>{isEn ? 'Visitor Loyalty Ratio' : 'ڕێژەی سەردانیکەری نوێ و کۆن'}</span>
                  </div>
                  <div className="h-2.5 w-full rounded-sm overflow-hidden flex bg-slate-200 dark:bg-slate-800">
                    {totalKnownVisitors > 0 && (
                      <>
                        <div className="bg-amber-500 h-full" style={{ width: `${firstTimePct}%` }} />
                        <div className="bg-sky-500 h-full" style={{ width: `${returningPct}%` }} />
                      </>
                    )}
                  </div>
                  <div className="space-y-1 text-[11px] tabular-nums">
                    <div className="flex items-center justify-between">
                      <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                        {isEn ? 'Single-day (New)' : 'تەنها یەک ڕۆژ (نوێ)'}
                      </span>
                      <span className="font-bold">
                        {formatDigits(w.singleDayVisitors, language)} ({formatDigits(firstTimePct, language)}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                        {isEn ? 'Multi-day Returning' : 'گەڕاوە (زیاتر لە ڕۆژێک)'}
                      </span>
                      <span className="font-bold text-sky-500">
                        {formatDigits(w.returningUniqueVisitors, language)} ({formatDigits(returningPct, language)}%)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Language Split */}
                <div
                  className={`p-3.5 rounded-lg border space-y-2.5 ${
                    isDark ? 'bg-slate-900/40 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <Globe className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>{isEn ? 'Website Languages' : 'زمانی سەردانیکەران'}</span>
                  </div>
                  <div className="h-2.5 w-full rounded-sm overflow-hidden flex bg-slate-200 dark:bg-slate-800">
                    {totalLang > 0 && (
                      <>
                        <div className="bg-emerald-500 h-full" style={{ width: `${ckbPct}%` }} />
                        <div className="bg-indigo-500 h-full" style={{ width: `${enPct}%` }} />
                      </>
                    )}
                  </div>
                  <div className="space-y-1 text-[11px] tabular-nums">
                    <div className="flex items-center justify-between">
                      <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>کوردی سۆرانی</span>
                      <span className="font-bold">
                        {formatDigits(w.languages.ckb, language)} ({formatDigits(ckbPct, language)}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>English</span>
                      <span className="font-bold text-indigo-400">
                        {formatDigits(w.languages.en, language)} ({formatDigits(enPct, language)}%)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Device Split */}
                <div
                  className={`p-3.5 rounded-lg border space-y-2.5 ${
                    isDark ? 'bg-slate-900/40 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <Smartphone className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <span>{isEn ? 'Devices Used' : 'جۆری ئامێر'}</span>
                  </div>
                  <div className="h-2.5 w-full rounded-sm overflow-hidden flex bg-slate-200 dark:bg-slate-800">
                    {totalDevices > 0 && (
                      <>
                        <div className="bg-sky-500 h-full" style={{ width: `${mobilePct}%` }} />
                        <div className="bg-slate-500 h-full" style={{ width: `${desktopPct}%` }} />
                      </>
                    )}
                  </div>
                  <div className="space-y-1 text-[11px] tabular-nums">
                    <div className="flex items-center justify-between">
                      <span className={`inline-flex items-center gap-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        <Smartphone className="w-3 h-3" />
                        {isEn ? 'Mobile' : 'مۆبایل'}
                      </span>
                      <span className="font-bold">
                        {formatDigits(w.devices.mobile, language)} ({formatDigits(mobilePct, language)}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className={`inline-flex items-center gap-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        <Monitor className="w-3 h-3" />
                        {isEn ? 'Desktop' : 'کۆمپیوتەر'}
                      </span>
                      <span className="font-bold">
                        {formatDigits(w.devices.desktop, language)} ({formatDigits(desktopPct, language)}%)
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. Telegram Bot Audience Section */}
              <div
                className={`pt-5 border-t space-y-3 ${
                  isDark ? 'border-slate-800' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bot className="w-4 h-4 text-sky-500 shrink-0" />
                    <h4 className="text-xs sm:text-sm font-bold">
                      {isEn ? 'Telegram Bot Audience' : 'ڕێژەی بەکارهێنەرانی بۆتی تێلیگرام'}
                    </h4>
                  </div>
                  <span className={`text-[11px] tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isEn
                      ? `Kurdish ${formatDigits(tgCkbPct, language)}% · English ${formatDigits(tgEnPct, language)}%`
                      : `کوردی ${formatDigits(tgCkbPct, language)}٪ · ئینگلیزی ${formatDigits(tgEnPct, language)}٪`}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
                  <div
                    className={`p-3 rounded-lg border ${
                      isDark ? 'bg-slate-900/40 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    <div className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {isEn ? 'Private Users' : 'بەکارهێنەری تایبەت'}
                    </div>
                    <div className="text-base font-extrabold mt-0.5">{formatDigits(tg.users, language)}</div>
                  </div>

                  <div
                    className={`p-3 rounded-lg border ${
                      isDark ? 'bg-slate-900/40 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    <div className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {isEn ? 'Groups' : 'گرووپەکان'}
                    </div>
                    <div className="text-base font-extrabold mt-0.5">{formatDigits(tg.groups, language)}</div>
                  </div>

                  <div
                    className={`p-3 rounded-lg border ${
                      isDark ? 'bg-slate-900/40 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    <div className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {isEn ? 'Saved Bookmarks' : 'بابەتی دڵخواز'}
                    </div>
                    <div className="text-base font-extrabold mt-0.5">{formatDigits(tg.totalBookmarks, language)}</div>
                  </div>

                  <div
                    className={`p-3 rounded-lg border ${
                      isDark ? 'bg-slate-900/40 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    <div className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {isEn ? 'Broadcasts / Blocked' : 'نێردراو / بلۆککراو'}
                    </div>
                    <div className="text-base font-extrabold mt-0.5">
                      {formatDigits(tg.totalBroadcasts, language)} · {formatDigits(tg.blockedUsers, language)}
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
