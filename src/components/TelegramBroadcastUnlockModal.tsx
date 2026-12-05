import React, { useEffect, useState } from 'react';
import {
  Send,
  Lock,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  KeyRound,
  RotateCcw,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  authenticateBroadcastAdmin,
  broadcastNewTopicToTelegram,
  BroadcastTopicResult,
  BroadcastTopicSnapshot,
  fetchBroadcastAuthStatus,
  resetBroadcastPasscode,
} from '../services/telegramBroadcastService';

interface Props {
  isOpen: boolean;
  factId: number | null;
  factName: string;
  factLang: 'ckb' | 'en';
  force?: boolean;
  broadcastKind?: 'new' | 'existing';
  factSnapshot?: BroadcastTopicSnapshot;
  onClose: () => void;
  onBroadcastSuccess: (result: BroadcastTopicResult) => void;
}

export const TelegramBroadcastUnlockModal: React.FC<Props> = ({
  isOpen,
  factId,
  factName,
  factLang,
  force = false,
  broadcastKind = 'new',
  factSnapshot,
  onClose,
  onBroadcastSuccess,
}) => {
  const { isEn, dir } = useLanguage();
  const { colorMode } = useTheme();
  const isDark = colorMode === 'dark';

  const [mode, setMode] = useState<'env' | 'claimed' | 'unclaimed'>('claimed');
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [isResetView, setIsResetView] = useState(false);
  const [recoverySecret, setRecoverySecret] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setPasscode('');
    setRecoverySecret('');
    setNewPasscode('');
    setIsResetView(false);
    setError(null);
    setSuccessInfo(null);
    setLoadingStatus(true);

    fetchBroadcastAuthStatus()
      .then((status) => {
        if (!active) return;
        setMode(status.mode);
      })
      .catch(() => {
        if (!active) return;
        setMode('claimed');
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, factId]);

  if (!isOpen || !factId) return null;

  const isClaimMode = mode === 'unclaimed';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isResetView) {
      if (mode === 'env') {
        setError(
          isEn
            ? 'ADMIN_PASSCODE is currently locked by Cloudflare Variables & Secrets. Edit or remove it in your Cloudflare Worker settings.'
            : 'کۆدی ADMIN_PASSCODE لە ڕێکخستنەکانی Cloudflare Secrets دانراوە. لەوێ بیگۆڕە یان بیسڕەوە تا بتوانیت لێرەوە دایبنێیت.'
        );
        return;
      }

      if (!recoverySecret.trim()) {
        setError(
          isEn
            ? 'Please enter your Telegram Bot Token or Webhook Secret.'
            : 'تکایە تۆکنی بۆتی تێلیگرام (Bot Token) یان کۆدی Webhook بنووسە.'
        );
        return;
      }

      if (newPasscode.trim().length < 4) {
        setError(
          isEn
            ? 'Please enter at least 4 characters for the new passcode.'
            : 'کۆدی نوێ دەبێت بە لایەنی کەم ٤ پیت یان ژمارە بێت.'
        );
        return;
      }

      setSubmitting(true);
      setError(null);
      try {
        await resetBroadcastPasscode(recoverySecret, newPasscode);
        const result = await broadcastNewTopicToTelegram(
          factId,
          factLang,
          force,
          broadcastKind,
          factSnapshot
        );
        setSuccessInfo(
          isEn
            ? `Passcode updated & sent to ${result.sentUsers} user(s) and ${result.sentGroups} group(s).`
            : `کۆدە نوێکە جێگیر کرا و بۆ ${result.sentUsers} بەکارهێنەر و ${result.sentGroups} گرووپ نێردرا.`
        );
        setTimeout(() => {
          onBroadcastSuccess(result);
          onClose();
        }, 650);
      } catch (err) {
        const errWithCode = err as Error & { code?: string };
        if (errWithCode?.code === 'INVALID_RECOVERY_SECRET') {
          setError(
            isEn
              ? 'Invalid Telegram Bot Token or Webhook Secret.'
              : 'تۆکنی بۆت یان کۆدی Webhook هەڵەیە.'
          );
        } else if (errWithCode?.code === 'ENV_PASSCODE_LOCKED') {
          setMode('env');
          setError(
            isEn
              ? 'ADMIN_PASSCODE is set in Cloudflare environment variables. Update it there.'
              : 'کۆدی ADMIN_PASSCODE لە ڕێکخستنەکانی Cloudflare دانراوە و دەبێت لەوێ بگۆڕدرێت.'
          );
        } else {
          setError(err instanceof Error ? err.message : 'Failed to reset passcode.');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const trimmed = passcode.trim();
    if (trimmed.length < 4) {
      setError(
        isEn
          ? 'Please enter at least 4 characters for the passcode.'
          : 'تکایە کۆدەکە بە لایەنی کەم ٤ پیت یان ژمارە بێت.'
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await authenticateBroadcastAdmin(trimmed, isClaimMode ? 'claim' : 'login');
      const result = await broadcastNewTopicToTelegram(
        factId,
        factLang,
        force,
        broadcastKind,
        factSnapshot
      );
      setSuccessInfo(
        isEn
          ? `Sent to ${result.sentUsers} user(s) and ${result.sentGroups} group(s).`
          : `بۆ ${result.sentUsers} بەکارهێنەر و ${result.sentGroups} گرووپ نێردرا.`
      );
      setTimeout(() => {
        onBroadcastSuccess(result);
        onClose();
      }, 650);
    } catch (err) {
      const errWithCode = err as Error & { code?: string; status?: number; mode?: 'env' | 'claimed' };
      if (errWithCode?.mode) {
        setMode(errWithCode.mode);
      }
      if (errWithCode?.code === 'ADMIN_UNCLAIMED') {
        setMode('unclaimed');
        setError(
          isEn
            ? 'No server broadcast passcode is set yet. Choose one now to activate Telegram broadcasts.'
            : 'هێشتا کۆدی سێرڤەر دانەنراوە. ئێستا کۆدێک دیاری بکە بۆ چالاککردنی ناردنی ئۆتۆماتیکی.'
        );
      } else if (errWithCode?.code === 'INVALID_PASSCODE' || errWithCode?.status === 401) {
        const effectiveMode = errWithCode?.mode ?? mode;
        setError(
          effectiveMode === 'env'
            ? isEn
              ? 'Incorrect broadcast passcode. This server uses the ADMIN_PASSCODE secret: if you changed it in Cloudflare Secrets, redeploy your site (note: Cloudflare Secrets do not affect AI Studio preview).'
              : 'کۆدی ناردن هەڵەیە! ئەم سێرڤەرە کۆدی ADMIN_PASSCODE بەکاردەهێنێت: ئەگەر لە Cloudflare Secrets زیادیشت کردبێت، دەبێت ماڵپەڕەکەت دووبارە دیپلۆی بکەیتەوە (لێرە لە پێشبینینی AI Studio، سێکریتەکانی Cloudflare کار ناکەن).'
            : isEn
            ? 'Incorrect broadcast passcode. Another passcode is saved in the database — click below to reset it or send /resetcode to your bot.'
            : 'کۆدی ناردن هەڵەیە! کۆدێکی تر پێشتر لە بنکەی زانیاری تۆمارکراوە — لە خوارەوە دەتوانیت کۆدەکە بگۆڕیت یان فەرمانی /resetcode بۆ بۆت بنێریت.'
        );
      } else {
        setError(err instanceof Error ? err.message : 'Failed to unlock and send broadcast.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir={dir}
      className={`fixed inset-0 z-[1420] flex items-center justify-center p-4 animate-fade-in text-start ${
        isDark ? 'bg-black/80 backdrop-blur-xs' : 'bg-slate-900/50 backdrop-blur-xs'
      }`}
      onClick={onClose}
    >
      <div
        className={`relative w-full max-w-md rounded-2xl border p-6 shadow-2xl space-y-4 ${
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

        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              isDark
                ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                : 'bg-sky-50 border-sky-300 text-sky-700'
            }`}
          >
            {isResetView ? (
              <RotateCcw className="w-5 h-5" />
            ) : isClaimMode ? (
              <ShieldCheck className="w-5 h-5" />
            ) : (
              <Send className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0 pe-6">
            <h3 className="text-sm font-extrabold">
              {isResetView
                ? isEn
                  ? 'Reset Broadcast Passcode'
                  : 'گۆڕین و دانانەوەی کۆدی ناردن'
                : isClaimMode
                ? isEn
                  ? 'Set Telegram Broadcast Passcode'
                  : 'دانانی کۆدی ناردن بۆ بۆتی تێلیگرام'
                : broadcastKind === 'existing'
                ? isEn
                  ? 'Unlock & Send Topic to Telegram Bot'
                  : 'ناردنی بابەت بۆ بۆتی تێلیگرام'
                : isEn
                ? 'Unlock & Send to Telegram Users'
                : 'ناردنی بابەتە نوێکە بۆ بۆتی تێلیگرام'}
            </h3>
            <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {isResetView
                ? mode === 'env'
                  ? isEn
                    ? 'Your broadcast passcode is currently managed by the ADMIN_PASSCODE secret in Cloudflare Worker Settings.'
                    : 'ئێستا کۆدی ناردن لە ڕێگەی ADMIN_PASSCODE لە ڕێکخستنەکانی Cloudflare Secrets بەڕێوەدەبرێت؛ لەوێ دەتوانیت بیگۆڕیت یان بیسڕیتەوە.'
                  : isEn
                  ? 'Verify ownership with your Telegram Bot Token (or Webhook Secret) to set a new passcode, or send /setcode NEW_CODE privately to your bot on Telegram.'
                  : 'تۆکنی بۆتی تێلیگرام (TELEGRAM_BOT_TOKEN) یان کۆدی Webhook بنووسە بۆ دانانی کۆدێکی نوێ، یان لە ناو تێلیگرام فەرمانی /setcode بنێرە بۆ بۆتەکەت.'
                : isClaimMode
                ? isEn
                  ? `First-time setup: set a server passcode so "${factName}" and future topics broadcast directly to Telegram users.`
                  : `تەنها یەک جار کۆدێکی نهێنی بۆ سێرڤەر دیاری بکە تا «${factName}» و بابەتە هەڵبژێردراوەکان ڕاستەوخۆ بۆ بەکارهێنەران بڕۆن.`
                : isEn
                ? `Enter your server broadcast passcode once for this session to send "${factName}" to Telegram users.`
                : `کۆدی سێرڤەری بۆت بنووسە بۆ ناردنی «${factName}» بە شێوەی ڕاستەوخۆ بۆ بەکارهێنەرانی تێلیگرام.`}
            </p>
          </div>
        </div>

        {loadingStatus ? (
          <div className="flex items-center justify-center py-6 gap-2 text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
            <span>{isEn ? 'Checking server status...' : 'پشکنینی دۆخی سێرڤەر...'}</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {!isResetView ? (
              <div className="relative">
                <input
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  autoFocus
                  placeholder={
                    isClaimMode
                      ? isEn
                        ? 'Choose a passcode (e.g. your PIN)...'
                        : 'کۆدێک هەڵبژێرە...'
                      : isEn
                      ? 'Enter broadcast passcode...'
                      : 'کۆدی ناردن بنووسە...'
                  }
                  className={`w-full h-11 ps-3 pe-10 rounded-xl border text-sm font-medium focus:outline-none ${
                    isDark
                      ? 'bg-[#070b14] border-sky-400/35 text-white placeholder:text-slate-500 focus:border-sky-400'
                      : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-500 focus:border-sky-600'
                  }`}
                />
                <Lock className="w-4 h-4 absolute end-3.5 top-1/2 -translate-y-1/2 text-sky-400 pointer-events-none" />
              </div>
            ) : mode !== 'env' ? (
              <div className="space-y-2.5">
                <div className="relative">
                  <input
                    type="password"
                    value={recoverySecret}
                    onChange={(e) => setRecoverySecret(e.target.value)}
                    autoFocus
                    placeholder={
                      isEn
                        ? 'Telegram Bot Token or Webhook Secret...'
                        : 'تۆکنی بۆتی تێلیگرام (Bot Token)...'
                    }
                    className={`w-full h-11 ps-3 pe-10 rounded-xl border text-xs font-medium focus:outline-none ${
                      isDark
                        ? 'bg-[#070b14] border-sky-400/35 text-white placeholder:text-slate-500 focus:border-sky-400'
                        : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-500 focus:border-sky-600'
                    }`}
                  />
                  <KeyRound className="w-4 h-4 absolute end-3.5 top-1/2 -translate-y-1/2 text-sky-400 pointer-events-none" />
                </div>
                <div className="relative">
                  <input
                    type="password"
                    value={newPasscode}
                    onChange={(e) => setNewPasscode(e.target.value)}
                    placeholder={
                      isEn ? 'Enter new broadcast passcode...' : 'کۆدی نوێی ناردن بنووسە...'
                    }
                    className={`w-full h-11 ps-3 pe-10 rounded-xl border text-sm font-medium focus:outline-none ${
                      isDark
                        ? 'bg-[#070b14] border-sky-400/35 text-white placeholder:text-slate-500 focus:border-sky-400'
                        : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-500 focus:border-sky-600'
                    }`}
                  />
                  <Lock className="w-4 h-4 absolute end-3.5 top-1/2 -translate-y-1/2 text-sky-400 pointer-events-none" />
                </div>
              </div>
            ) : null}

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

            {successInfo && (
              <div
                className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-bold ${
                  isDark
                    ? 'bg-emerald-950/75 border-emerald-500/60 text-emerald-200'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successInfo}</span>
              </div>
            )}

            {!isClaimMode && (
              <div className="flex items-center justify-between pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsResetView((prev) => !prev);
                    setError(null);
                  }}
                  className={`text-[11px] font-semibold underline underline-offset-2 cursor-pointer ${
                    isDark ? 'text-sky-300 hover:text-sky-200' : 'text-sky-700 hover:text-sky-900'
                  }`}
                >
                  {isResetView
                    ? isEn
                      ? 'Back to passcode login'
                      : 'گەڕانەوە بۆ نووسینی کۆد'
                    : isEn
                    ? 'Forgot or want to change passcode?'
                    : 'کۆدت بیرچووە یان دەتەوێ بیگۆڕیت؟'}
                </button>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer disabled:opacity-50 ${
                  isDark
                    ? 'border-white/15 text-slate-300 hover:bg-white/5'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {isEn ? 'Skip for Now' : 'بەجێهێشتن'}
              </button>
              {(!isResetView || mode !== 'env') && (
                <button
                  type="submit"
                  disabled={submitting}
                  className="preserve-contrast flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md transition-colors cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{isEn ? 'Sending...' : 'دەنێردرێت...'}</span>
                    </>
                  ) : (
                    <>
                      {isResetView ? (
                        <RotateCcw className="w-3.5 h-3.5" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isResetView
                          ? isEn
                            ? 'Save & Send Now'
                            : 'گۆڕین و ناردن'
                          : isClaimMode
                          ? isEn
                            ? 'Activate & Send Now'
                            : 'چالاککردن و ناردن'
                          : isEn
                          ? 'Send to Telegram'
                          : 'ناردن بۆ بەکارهێنەران'}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

