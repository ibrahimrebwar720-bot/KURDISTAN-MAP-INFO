import React, { useState, useEffect, useRef } from 'react';
import { ShieldCheck, X, Lock, AlertCircle, CheckCircle2, Loader2, LogIn } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { signInAdminWithGoogle, auth, isVerifiedAdminUser } from '../services/firebase';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const AdminPinModal: React.FC<Props> = ({ isOpen, onClose, onSuccess }) => {
  const { isEn, dir } = useLanguage();
  const { colorMode } = useTheme();
  const isDark = colorMode === 'dark';
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = () => {
    if (successTimerRef.current) {
      clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setSuccess(false);
      setLoading(false);
      if (isVerifiedAdminUser(auth.currentUser)) {
        setSuccess(true);
        clearTimers();
        successTimerRef.current = setTimeout(() => {
          onSuccess();
          onClose();
        }, 450);
      }
    } else {
      clearTimers();
    }
  }, [isOpen, onClose, onSuccess]);

  useEffect(() => {
    return () => clearTimers();
  }, []);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    if (loading) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInAdminWithGoogle();
      setSuccess(true);
      clearTimers();
      successTimerRef.current = setTimeout(() => {
        onSuccess();
        onClose();
      }, 600);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'UNAUTHORIZED_ADMIN_EMAIL') {
        setErrorMsg(
          isEn
            ? 'This Google account is not authorized for Administrator access.'
            : 'ئەم هەژمارەی گووگڵە مۆڵەتی بەڕێوەبەری (ئەدمین) نییە.'
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg(
          isEn
            ? 'Sign-in popup was closed. Please try again.'
            : 'پەنجەرەی چوونەژوورەوە داخرا، دووبارە هەوڵ بدەرەوە.'
        );
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg(
          isEn
            ? 'Popup blocked by your browser. Please allow popups for this site and try again.'
            : 'براوزەرەکەت ڕێگری لە پەنجەرەی چوونەژوورەوە کرد، تکایە ڕێگەی پێبدە و دووبارە هەوڵ بدەرەوە.'
        );
      } else {
        setErrorMsg(
          isEn
            ? 'Google sign-in failed. Please try again.'
            : 'چوونەژوورەوە بە گووگڵ سەرکەوتوو نەبوو، دووبارە هەوڵ بدەرەوە.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[1300] flex items-center justify-center p-3.5 animate-fade-in text-start ${
        isDark ? 'bg-black/85' : 'bg-slate-900/50'
      }`}
      dir={dir}
      onClick={onClose}
    >
      <div
        className={`relative w-full max-w-sm rounded-[4px] p-6 overflow-hidden animate-modal-spring border ${
          isDark
            ? 'bg-[#0b0f1c] border-amber-500/30 border-t-amber-400/50 text-slate-100 shadow-[0_25px_80px_rgba(0,0,0,0.95)]'
            : 'bg-white border-slate-300 border-t-amber-600/60 text-slate-900 shadow-[0_24px_60px_rgba(15,23,42,0.18)]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          type="button"
          className={`absolute top-4 end-4 w-8 h-8 rounded-[4px] flex items-center justify-center border transition-colors cursor-pointer ${
            isDark
              ? 'text-slate-300 hover:text-white bg-[#101626] border-amber-500/20 hover:border-amber-400/50'
              : 'text-slate-600 hover:text-slate-950 bg-slate-100 border-slate-300 hover:border-amber-600'
          }`}
          title={isEn ? 'Close' : 'داخستن'}
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex flex-col items-center text-center mb-5">
          <div
            className={`w-13 h-13 rounded-[4px] border flex items-center justify-center mb-3 ${
              isDark
                ? 'bg-[#101626] border-amber-500/30 text-amber-400 shadow-[0_0_25px_rgba(245,158,11,0.2)]'
                : 'bg-amber-50 border-amber-300 text-amber-800 shadow-xs'
            }`}
          >
            <Lock className="w-6 h-6" />
          </div>
          <h3 className={`text-base font-bold tracking-wide ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {isEn ? 'Administrator Verification' : 'پشتڕاستکردنەوەی بەڕێوەبەر (ئەدمین)'}
          </h3>
          <p className={`text-xs mt-1.5 max-w-[280px] leading-relaxed ${isDark ? 'text-amber-200/80' : 'text-slate-600'}`}>
            {isEn
              ? 'Sign in with the verified administrator Google account to manage entries, sources, and AI translations.'
              : 'بۆ بەڕێوەبردنی بابەتەکان، سەرچاوەکان و وەرگێڕانی AI، بە هەژمارە متمانەپێکراوەکەی گووگڵی ئەدمین بچۆ ژوورەوە.'}
          </p>
        </div>

        <div className="space-y-4">
          {errorMsg && (
            <div
              className={`flex items-start gap-2 py-2.5 px-3 rounded-[4px] border text-xs animate-shake font-medium ${
                isDark
                  ? 'bg-red-950/80 border-red-500/70 text-red-200'
                  : 'bg-red-50 border-red-300 text-red-800'
              }`}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {success && (
            <div
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-[4px] border text-xs animate-fade-in font-bold ${
                isDark
                  ? 'bg-emerald-950/80 border-emerald-500/70 text-emerald-300'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {isEn
                  ? 'Verified! Unlocking administrator controls...'
                  : 'پشتڕاستکرایەوە! دەروازەی ئەدمین دەکرێتەوە...'}
              </span>
            </div>
          )}

          <button
            type="button"
            disabled={loading || success}
            onClick={handleGoogleSignIn}
            className={`w-full py-3 px-4 rounded-[4px] font-extrabold text-xs transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 ${
              isDark
                ? 'bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 shadow-[0_0_25px_rgba(245,158,11,0.35)]'
                : 'bg-gradient-to-r from-amber-700 to-amber-600 hover:from-amber-600 hover:to-amber-500 text-white shadow-md preserve-contrast'
            }`}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isEn ? 'Verifying Google account...' : 'پشکنینی هەژماری گووگڵ...'}</span>
              </>
            ) : success ? (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>{isEn ? 'Administrator Verified' : 'ئەدمین چالاک بوو'}</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                <span>{isEn ? 'Sign in with Google' : 'چوونەژوورەوە بە گووگڵ (Google)'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
