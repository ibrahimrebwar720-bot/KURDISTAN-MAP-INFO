import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Globe,
  Link2,
  Loader2,
  Lock,
  Radio,
  RefreshCw,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  authenticateBroadcastAdmin,
  connectTelegramWebhook,
  fetchBroadcastAuthStatus,
  fetchTelegramConnectionStatus,
  getInMemoryBroadcastToken,
  resolveAdminBearerToken,
  TelegramConnectionStatus,
  toggleTelegramPolling,
} from '../services/telegramBroadcastService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const TelegramConnectionModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const { isEn, dir } = useLanguage();
  const { colorMode } = useTheme();
  const isDark = colorMode === 'dark';

  const [unlocked, setUnlocked] = useState<boolean>(() => Boolean(getInMemoryBroadcastToken()));
  const [authMode, setAuthMode] = useState<'env' | 'claimed' | 'unclaimed'>('env');
  const [passcode, setPasscode] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState<'webhook' | 'polling' | null>(null);
  const [status, setStatus] = useState<TelegramConnectionStatus | null>(null);
  const [customUrl, setCustomUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await fetchTelegramConnectionStatus();
      setStatus(next);
      setUnlocked(true);
      setCustomUrl((prev) => {
        if (prev) return prev;
        if (next.webhook?.url) {
          return next.webhook.url.replace(/\/api\/telegram\/webhook\/?$/i, '');
        }
        return !next.isPreviewOrigin ? next.currentOrigin : '';
      });
    } catch (err) {
      const statusErr = err as Error & { status?: number };
      if (statusErr?.status === 401) {
        setUnlocked(false);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load bot status.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setError(null);
    setNotice(null);
    setPasscode('');

    resolveAdminBearerToken()
      .then((token) => {
        if (!active) return;
        if (token) {
          setUnlocked(true);
          void loadStatus();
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
  }, [isOpen, loadStatus]);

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
      await loadStatus();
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

  const handleConnectWebhook = async () => {
    setActing('webhook');
    setError(null);
    setNotice(null);
    try {
      const targetUrl = customUrl.trim() || undefined;
      const res = await connectTelegramWebhook(targetUrl);
      setNotice(
        isEn
          ? `Webhook connected: ${res.webhookUrl}`
          : `بۆت بە سەرکەوتوویی بەسترایەوە بە: ${res.webhookUrl}`
      );
      await loadStatus();
    } catch (err) {
      const errWithCode = err as Error & { code?: string };
      if (errWithCode?.code === 'PREVIEW_ORIGIN_NOT_PUBLIC') {
        setError(
          isEn
            ? 'This private AI Studio preview URL requires login so Telegram cannot reach it. Click Deploy at the top of AI Studio first (or paste your deployed https://...run.app URL below), or use Live Preview Polling right here.'
            : 'ئەم لینکەی پێشبینینی AI Studio تایبەتە و داوای لۆگین دەکات، بۆیە تێلیگرام پێی ناگات. سەرەتا لە سەرەوە کلیک لە Deploy بکە (یان لینکە بڵاوکراوەکەت لێرە بنووسە)، یان لە خوارەوە دۆخی تاقیکردنەوەی ڕاستەوخۆ چالاک بکە.'
        );
      } else {
        setError(err instanceof Error ? err.message : 'Failed to connect webhook.');
      }
    } finally {
      setActing(null);
    }
  };

  const handleTogglePolling = async () => {
    const nextAction = status?.pollingActive ? 'stop' : 'start';
    setActing('polling');
    setError(null);
    setNotice(null);
    try {
      const res = await toggleTelegramPolling(nextAction);
      setNotice(
        res.pollingActive
          ? isEn
            ? 'Live bot polling started on this server. Send /start to your bot now!'
            : 'کارپێکردنی ڕاستەوخۆ چالاک کرا! ئێستا لە تێلیگرام /start بنێرە بۆ بۆتەکەت.'
          : isEn
          ? 'Live polling stopped.'
          : 'کارپێکردنی ڕاستەوخۆ وەستێنرا.'
      );
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle polling.');
    } finally {
      setActing(null);
    }
  };

  return (
    <div
      dir={dir}
      className={`fixed inset-0 z-[1430] flex items-center justify-center p-4 animate-fade-in text-start ${
        isDark ? 'bg-black/80 backdrop-blur-xs' : 'bg-slate-900/50 backdrop-blur-xs'
      }`}
      onClick={onClose}
    >
      <div
        className={`relative w-full max-w-lg rounded-2xl border p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto ${
          isDark
            ? 'bg-[#0b1020] border-sky-400/35 text-slate-100'
            : 'bg-white border-slate-300 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className={`absolute top-4 end-4 w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer ${
            isDark
              ? 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
              : 'bg-slate-100 border-slate-300 text-slate-600 hover:text-slate-950'
          }`}
          aria-label={isEn ? 'Close' : 'داخستن'}
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3 pe-8">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              isDark
                ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                : 'bg-sky-50 border-sky-300 text-sky-700'
            }`}
          >
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold">
              {isEn ? 'Telegram Bot Connection' : 'بەستنەوەی بۆتی تێلیگرام بەم وێبسایتەوە'}
            </h3>
            <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {isEn
                ? 'Connect your bot directly to this website (Cloud Run webhook for 24/7 or live polling for preview testing).'
                : 'بۆتەکەت ڕاستەوخۆ ببەستەرەوە بەم وێبسایتەوە (بۆ ٢٤/٧ لەسەر Cloud Run یان تاقیکردنەوەی ڕاستەوخۆ لێرە).'}
            </p>
          </div>
        </div>

        {!unlocked ? (
          <form onSubmit={handleUnlock} className="space-y-3">
            <p className={`text-xs ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {authMode === 'unclaimed'
                ? isEn
                  ? 'Set a server passcode (4+ chars) to unlock bot management:'
                  : 'کۆدێک دیاری بکە (٤ پیت یان زیاتر) بۆ بەڕێوەبردنی بۆت:'
                : isEn
                ? 'Enter your broadcast admin passcode (ADMIN_PASSCODE) to manage bot connection:'
                : 'کۆدی ئەدمینی بۆت (ADMIN_PASSCODE) بنووسە بۆ کردنەوەی بەشی بەستنەوە:'}
            </p>
            <div className="relative">
              <input
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                autoFocus
                placeholder={isEn ? 'Enter passcode...' : 'کۆدەکە بنووسە...'}
                className={`w-full h-11 ps-3 pe-10 rounded-xl border text-sm font-medium focus:outline-none ${
                  isDark
                    ? 'bg-[#070b14] border-sky-400/35 text-white placeholder:text-slate-500 focus:border-sky-400'
                    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-500 focus:border-sky-600'
                }`}
              />
              <Lock className="w-4 h-4 absolute end-3.5 top-1/2 -translate-y-1/2 text-sky-400 pointer-events-none" />
            </div>
            {error && (
              <div
                className={`flex items-start gap-2 p-2.5 rounded-xl border text-xs ${
                  isDark
                    ? 'bg-rose-950/75 border-rose-500/60 text-rose-200'
                    : 'bg-rose-50 border-rose-300 text-rose-800'
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                  isDark ? 'border-white/15 text-slate-300' : 'border-slate-300 text-slate-700'
                }`}
              >
                {isEn ? 'Cancel' : 'پاشگەزبوونەوە'}
              </button>
              <button
                type="submit"
                disabled={unlocking}
                className="preserve-contrast flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md cursor-pointer disabled:opacity-60"
              >
                {unlocking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isEn ? 'Unlock' : 'کردنەوە'}</span>
              </button>
            </div>
          </form>
        ) : loading && !status ? (
          <div className="flex items-center justify-center py-8 gap-2 text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
            <span>{isEn ? 'Checking Telegram bot status...' : 'پشکنینی دۆخی بۆتی تێلیگرام...'}</span>
          </div>
        ) : (
          <div className="space-y-3.5">
            {status && (
              <div
                className={`p-3.5 rounded-xl border space-y-2 text-xs ${
                  isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">
                    {status.bot?.username
                      ? `@${status.bot.username}`
                      : status.botConfigured
                      ? status.tokenValid
                        ? isEn
                          ? 'Bot token configured'
                          : 'تۆکنی بۆت دانراوە'
                        : isEn
                        ? 'Bot token rejected by Telegram'
                        : 'تۆکنی بۆت لەلایەن تێلیگرامەوە ڕەتکرایەوە'
                      : isEn
                      ? 'Bot token missing'
                      : 'تۆکنی بۆت دانەنراوە'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadStatus()}
                    disabled={loading}
                    className={`p-1.5 rounded-lg border cursor-pointer ${
                      isDark ? 'border-white/10 hover:bg-white/10' : 'border-slate-300 hover:bg-slate-200'
                    }`}
                    title={isEn ? 'Refresh' : 'نوێکردنەوە'}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                {status.botConfigured && !status.tokenValid && (
                  <div
                    className={`p-2 rounded-lg border text-[11px] font-semibold ${
                      isDark
                        ? 'bg-rose-950/70 border-rose-500/50 text-rose-200'
                        : 'bg-rose-50 border-rose-300 text-rose-800'
                    }`}
                  >
                    {isEn
                      ? `Telegram rejected TELEGRAM_BOT_TOKEN (${status.tokenError || 'Unauthorized'}). Get a valid token from @BotFather and update it in Settings > Secrets.`
                      : `تێلیگرام تۆکنی TELEGRAM_BOT_TOKENـی ڕەتکردەوە (${status.tokenError || 'Unauthorized'}). لە @BotFather تۆکنێکی نوێ وەربگرە و لە Settings > Secrets بیگۆڕە.`}
                  </div>
                )}

                <div className="space-y-1 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                      {isEn ? 'Mode:' : 'شێوازی کارکردن:'}
                    </span>
                    <span
                      className={`font-bold ${
                        status.pollingActive
                          ? 'text-emerald-400'
                          : status.webhook?.url
                          ? 'text-sky-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {status.pollingActive
                        ? isEn
                          ? 'Live Polling Active (this preview)'
                          : 'کارپێکردنی ڕاستەوخۆ چالاکە (Preview Polling)'
                        : status.webhook?.url
                        ? isEn
                          ? 'Webhook Connected'
                          : 'وێبهووک بەستراوەتەوە'
                        : isEn
                        ? 'Not connected yet'
                        : 'هێشتا نەبەستراوەتەوە'}
                    </span>
                  </div>

                  {status.webhook?.url && (
                    <div className="break-all opacity-90" dir="ltr">
                      {status.webhook.url}
                    </div>
                  )}

                  {status.webhook?.lastErrorMessage && (
                    <div className="text-rose-400 text-[11px]">
                      {status.webhook.lastErrorMessage}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Webhook setup for deployed Cloud Run public URL */}
            <div
              className={`p-3.5 rounded-xl border space-y-2.5 ${
                isDark ? 'bg-sky-500/5 border-sky-400/25' : 'bg-sky-50/60 border-sky-200'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <Globe className="w-4 h-4 text-sky-400 shrink-0" />
                <span>
                  {isEn
                    ? '24/7 Cloud Run Webhook Connection'
                    : 'بەستنەوەی هەمیشەیی ٢٤/٧ (دوای Deploy لە Cloud Run)'}
                </span>
              </div>
              <input
                type="url"
                dir="ltr"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="https://your-app-name.run.app"
                className={`w-full h-10 px-3 rounded-xl border text-xs font-mono focus:outline-none ${
                  isDark
                    ? 'bg-[#070b14] border-sky-400/30 text-white placeholder:text-slate-500 focus:border-sky-400'
                    : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-sky-600'
                }`}
              />
              <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {status?.isPreviewOrigin && !customUrl.trim()
                  ? isEn
                    ? 'After clicking Deploy in AI Studio, open your deployed website (or paste its https://...run.app URL above) and click Connect Webhook.'
                    : 'دوای ئەوەی لە سەرەوەی AI Studio کلیک لە Deploy دەکەیت، وێبسایتە بڵاوکراوەکە بکەرەوە (یان لینکەکەی لە سەرەوە دابنێ) و کلیک لە بەستنەوەی وێبهووک بکە.'
                  : isEn
                  ? 'Leave the current deployed URL or enter your Cloud Run domain, then click Connect Webhook.'
                  : 'ئەم لینکە گشتییە یان دۆمەینی Cloud Runـی خۆت جێبهێڵە و کلیک لە بەستنەوە بکە.'}
              </p>
              <button
                type="button"
                onClick={handleConnectWebhook}
                disabled={acting !== null || !status?.botConfigured}
                className="preserve-contrast w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55"
              >
                {acting === 'webhook' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Link2 className="w-3.5 h-3.5" />
                )}
                <span>
                  {isEn ? 'Connect Webhook to Website (24/7)' : 'بەستنەوەی وێبهووک بە وێبسایتەوە (٢٤/٧)'}
                </span>
              </button>
            </div>

            {/* Live Polling option for testing right inside AI Studio Preview */}
            <div
              className={`p-3.5 rounded-xl border space-y-2.5 ${
                isDark ? 'bg-emerald-500/5 border-emerald-400/25' : 'bg-emerald-50/70 border-emerald-200'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <Radio className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  {isEn
                    ? 'Live Test Mode Inside AI Studio Preview'
                    : 'تاقیکردنەوەی ڕاستەوخۆ لێرە (بۆ ناو پێشبینینی AI Studio)'}
                </span>
              </div>
              <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {isEn
                  ? 'Lets the bot reply right away while this preview workspace is active (switching to polling disconnects any previous webhook until you re-connect a webhook after Deploy).'
                  : 'وا دەکات بۆتەکە هەر ئێستا لێرە وەڵام بداتەوە تا ئەم پەڕەیە کراوەیە (تێبینی: ئەمە وێبهووکە کۆنەکە دەپچڕێنێت تا دوای Deploy وێبهووکی نوێ دەبەستیتەوە).'}
              </p>
              <button
                type="button"
                onClick={handleTogglePolling}
                disabled={acting !== null || !status?.botConfigured}
                className={`preserve-contrast w-full py-2.5 px-4 rounded-xl font-bold text-xs shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 ${
                  status?.pollingActive
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                {acting === 'polling' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Radio className="w-3.5 h-3.5" />
                )}
                <span>
                  {status?.pollingActive
                    ? isEn
                      ? 'Stop Live Polling'
                      : 'وەستاندنی کارپێکردنی ڕاستەوخۆ'
                    : isEn
                    ? 'Start Live Bot Here Now'
                    : 'کارپێکردنی بۆت لێرە هەر ئێستا'}
                </span>
              </button>
            </div>

            {error && (
              <div
                className={`flex items-start gap-2 p-2.5 rounded-xl border text-xs ${
                  isDark
                    ? 'bg-rose-950/75 border-rose-500/60 text-rose-200'
                    : 'bg-rose-50 border-rose-300 text-rose-800'
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div
                className={`flex items-start gap-2 p-2.5 rounded-xl border text-xs font-bold ${
                  isDark
                    ? 'bg-emerald-950/75 border-emerald-500/60 text-emerald-200'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="break-all">{notice}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
