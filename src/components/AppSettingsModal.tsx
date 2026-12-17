import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Sun,
  Moon,
  Image as ImageIcon,
  Layers,
  Satellite,
  Compass,
  Palette,
  Shield,
  ShieldCheck,
  Plus,
  Images,
  Globe,
  Send,
  Bot,
  BarChart3,
  Library,
  Camera,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { THEME_LIST } from '../types/theme';
import { formatDigits } from '../utils/yearUtils';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  mapMode: 'dark' | 'satellite';
  setMapMode: (mode: 'dark' | 'satellite') => void;
  showAllMarkers: boolean;
  setShowAllMarkers: (val: boolean) => void;
  showPolygon: boolean;
  setShowPolygon: (val: boolean) => void;
  onReplayIntro?: () => void;
  onOpenTheme?: () => void;
  isAdmin: boolean;
  onTriggerAdminPin: () => void;
  onLogoutAdmin?: () => void;
  onOpenAddFact?: (mode?: 'photo_only' | 'standard') => void;
  onOpenSubmittedPhotos?: () => void;
  onOpenBroadcastDirectory?: () => void;
  onOpenTelegramConnection?: () => void;
  onOpenUserAnalytics?: () => void;
  onOpenManageSources?: () => void;
  sourcesCount?: number;
  pendingSubmissionsCount?: number;
  factsCount: number;
  onOpenHero?: () => void;
  cameraMouseEnabled?: boolean;
  onToggleCameraMouse?: () => void;
}

export const AppSettingsModal: React.FC<Props> = ({
  isOpen,
  onClose,
  mapMode,
  setMapMode,
  showAllMarkers,
  setShowAllMarkers,
  onOpenTheme,
  isAdmin,
  onTriggerAdminPin,
  onLogoutAdmin,
  onOpenAddFact,
  onOpenSubmittedPhotos,
  onOpenBroadcastDirectory,
  onOpenTelegramConnection,
  onOpenUserAnalytics,
  onOpenManageSources,
  sourcesCount,
  pendingSubmissionsCount,
  factsCount,
  onOpenHero,
  cameraMouseEnabled = false,
  onToggleCameraMouse,
}) => {
  const { theme, themeId, setTheme, colorMode, setColorMode } = useTheme();
  const { language, isEn, dir, setLanguage } = useLanguage();

  // Admin secret 6-tap tracking
  const [adminTapCount, setAdminTapCount] = useState(0);
  const tapTimeoutRef = useRef<any>(null);

  useEffect(() => {
    if (!isOpen && tapTimeoutRef.current) {
      clearTimeout(tapTimeoutRef.current);
      tapTimeoutRef.current = null;
      setAdminTapCount(0);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (tapTimeoutRef.current) clearTimeout(tapTimeoutRef.current);
    };
  }, []);

  if (!isOpen) return null;

  const handleAdminTap = () => {
    if (isAdmin) {
      if (onLogoutAdmin) onLogoutAdmin();
      return;
    }
    const next = adminTapCount + 1;
    setAdminTapCount(next);
    if (tapTimeoutRef.current) clearTimeout(tapTimeoutRef.current);
    if (next >= 6) {
      setAdminTapCount(0);
      onTriggerAdminPin();
      onClose();
    } else {
      tapTimeoutRef.current = setTimeout(() => {
        setAdminTapCount(0);
      }, 4000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1220] flex items-center justify-center p-4 bg-black/85 animate-fade-in"
      onClick={onClose}
    >
      <div
        className={`relative w-full max-w-md rounded-[4px] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.85)] max-h-[90vh] overflow-y-auto text-start flex flex-col gap-4 animate-scale-in ${
          colorMode === 'light'
            ? 'bg-[#ffffff] text-slate-900 border border-slate-200 border-t-amber-500/50'
            : 'bg-[#0a0e1a] text-slate-100 border border-white/10 border-t-amber-500/40'
        }`}
        onClick={(e) => e.stopPropagation()}
        dir={dir}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/10 dark:border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenHero?.();
              }}
              className="w-8 h-8 rounded-xl p-1 bg-amber-500/15 hover:bg-amber-500/25 flex items-center justify-center border border-amber-500/30 overflow-hidden shadow-xs cursor-pointer transition-transform hover:scale-105 active:scale-95 shrink-0"
              title={isEn ? 'Back to Home Page' : 'گەڕانەوە بۆ پەڕەی سەرەکی'}
            >
              <img
                src="/pwa-192x192.png"
                alt="Logo"
                className="w-full h-full object-contain"
              />
            </button>
            <div>
              <h2 className="font-heading font-extrabold text-sm sm:text-base">
                {isEn ? 'Settings & Tools' : 'ڕێکخستنەکان و ئامرازەکان'}
              </h2>
              <p className="text-[10px] text-slate-600 dark:text-slate-400">
                {isEn
                  ? 'Language, map style, appearance & preferences'
                  : 'ڕێکخستنی زمان، شێوازی نەخشە، دیمەن و ڕووکار'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            title={isEn ? 'Close' : 'داخستن'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 0. Language Selector (کوردی سۆرانی / English) */}
        <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              <span>{isEn ? 'Language' : 'زمان'}</span>
            </span>
            <span className="text-[11px] font-bold text-amber-800 dark:text-amber-400">
              {isEn ? 'English' : 'کوردی'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setLanguage('ckb')}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer border ${
                language === 'ckb'
                  ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-md font-extrabold'
                  : 'bg-white dark:bg-white/[0.06] text-slate-800 dark:text-slate-200 border-slate-300 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/15'
              }`}
            >
              <span>کوردی سۆرانی</span>
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer border ${
                language === 'en'
                  ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-md font-extrabold'
                  : 'bg-white dark:bg-white/[0.06] text-slate-800 dark:text-slate-200 border-slate-300 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/15'
              }`}
            >
              <span>English</span>
            </button>
          </div>
        </div>

        {/* 1. Color Mode */}
        <div className="p-3 rounded-2xl bg-black/5 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5">
              {colorMode === 'light' ? (
                <Sun className="w-4 h-4 text-amber-700" />
              ) : (
                <Moon className="w-4 h-4 text-amber-400" />
              )}
              <span>{isEn ? 'Color Mode (Light / Dark)' : 'دۆخی دیمەن (ڕووناک / تاریک)'}</span>
            </span>
            <span className="text-[11px] font-bold text-amber-800 dark:text-amber-400">
              {isEn ? (colorMode === 'light' ? 'Light' : 'Dark') : colorMode === 'light' ? 'ڕووناک' : 'تاریک'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setColorMode('light')}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer border ${
                colorMode === 'light'
                  ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-md font-extrabold'
                  : 'bg-white dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 border-slate-300 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>{isEn ? 'Light Mode' : 'ڕووناک'}</span>
            </button>
            <button
              type="button"
              onClick={() => setColorMode('dark')}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer border ${
                colorMode === 'dark'
                  ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-md font-extrabold'
                  : 'bg-white dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 border-slate-300 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>{isEn ? 'Dark Mode' : 'تاریک (Dark)'}</span>
            </button>
          </div>
        </div>

        {/* 2. Base Map Layer */}
        <div className="p-3 rounded-2xl bg-black/5 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <Satellite className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              <span>{isEn ? 'Base Map Tiles' : 'تایلی نەخشەی بنەڕەت'}</span>
            </span>
            <span className="text-[11px] font-bold text-amber-800 dark:text-amber-400">
              {isEn ? (mapMode === 'satellite' ? 'Satellite' : 'Standard') : mapMode === 'satellite' ? 'مانگی دەستکرد' : 'نەخشەی ئەسڵی'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMapMode('dark')}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer border ${
                mapMode === 'dark'
                  ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-md font-extrabold'
                  : 'bg-white dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 border-slate-300 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{isEn ? 'Atlas Map' : 'نەخشەی ئەسڵی'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMapMode('satellite')}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer border ${
                mapMode === 'satellite'
                  ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-md font-extrabold'
                  : 'bg-white dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 border-slate-300 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
            >
              <Satellite className="w-3.5 h-3.5" />
              <span>{isEn ? 'Satellite' : 'مانگی دەستکرد'}</span>
            </button>
          </div>
        </div>

        {/* 4. Theme & Colors */}
        <div className="p-3 rounded-2xl bg-black/5 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              <span>{isEn ? 'Accent Theme & Palette' : 'ڕەنگی سەرەکی و ڕووکار'}</span>
            </span>
            {onOpenTheme && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTheme();
                }}
                className="text-[11px] text-amber-800 dark:text-amber-400 hover:underline font-bold cursor-pointer"
              >
                {isEn ? 'All Themes' : 'هەموو ستایلەکان'}
              </button>
            )}
          </div>
          <div className="flex items-center justify-between px-1 py-1">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 truncate max-w-[140px]">
              {isEn ? theme.englishName : theme.name}
            </span>
            <div className="flex items-center gap-1.5">
              {THEME_LIST.map((t) => {
                const isCur = themeId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTheme(t.id)}
                    className={`w-5 h-5 rounded-full transition-all cursor-pointer border ${
                      isCur
                        ? 'scale-125 border-white ring-2 ring-amber-500 shadow-md z-10'
                        : 'border-black/30 dark:border-black/60 opacity-80 hover:opacity-100 hover:scale-110'
                    }`}
                    style={{ backgroundColor: t.primaryColor }}
                    title={isEn ? t.englishName : `${t.name} (${t.englishName})`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* 5. Map Controls */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setShowAllMarkers(!showAllMarkers)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs bg-black/5 dark:bg-white/[0.04] hover:bg-black/10 dark:hover:bg-white/[0.08] transition-colors cursor-pointer border border-black/5 dark:border-white/10"
          >
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              <span className="font-bold">{isEn ? 'Markers Visibility' : 'نیشاندانی مارکەرەکان'}</span>
            </div>
            <span className="text-[11px] px-2 py-0.5 rounded-lg bg-slate-200 dark:bg-white/10 text-slate-800 dark:text-slate-200 font-bold">
              {showAllMarkers
                ? isEn
                  ? `All (${formatDigits(factsCount, language)})`
                  : `هەمووی (${factsCount})`
                : isEn
                ? 'Selected Only'
                : 'یەک پۆینت'}
            </span>
          </button>

          {onToggleCameraMouse && (
            <button
              type="button"
              onClick={() => {
                onToggleCameraMouse();
                onClose();
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-colors cursor-pointer border ${
                cameraMouseEnabled
                  ? 'bg-amber-500/15 border-amber-500/45 text-amber-950 dark:text-amber-200'
                  : 'bg-black/5 dark:bg-white/[0.04] hover:bg-black/10 dark:hover:bg-white/[0.08] border-black/5 dark:border-white/10'
              }`}
            >
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <div className="text-start">
                  <span className="block font-bold">
                    {isEn ? 'Camera Mouse (Hand Pointer)' : 'ماوس کامێرا (کۆنترۆڵ بە پەنجە)'}
                  </span>
                  <span className="block text-[10px] text-slate-600 dark:text-slate-400">
                    {isEn
                      ? 'Starts at center · Pinch two fingers to click'
                      : 'لە ناوەڕاست دەست پێدەکات · دوو پەنجە پێکەوە بنێ بۆ کلیک'}
                  </span>
                </div>
              </div>
              <span
                className={`text-[11px] px-2.5 py-0.5 rounded-lg font-extrabold shrink-0 ${
                  cameraMouseEnabled
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-200 dark:bg-white/10 text-slate-800 dark:text-slate-200'
                }`}
              >
                {cameraMouseEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
          )}
        </div>

        {/* 6. Admin Controls */}
        <div className="pt-2 border-t border-black/10 dark:border-white/10">
          {isAdmin && onOpenSubmittedPhotos && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSubmittedPhotos();
              }}
              className="w-full mb-2 py-2 px-3 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-400 border border-amber-600/35 dark:border-amber-500/40 flex items-center justify-between transition-all cursor-pointer shadow-xs active:scale-98"
            >
              <div className="flex items-center gap-2">
                <Images className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <span>{isEn ? 'Submitted Photos & Topics' : 'وێنە و بابەتە نێردراوەکان'}</span>
              </div>
              {typeof pendingSubmissionsCount === 'number' && pendingSubmissionsCount > 0 ? (
                <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-bold text-[10px] animate-pulse">
                  {formatDigits(pendingSubmissionsCount, language)} {isEn ? 'New' : 'نوێ'}
                </span>
              ) : (
                <span className="text-[10px] text-slate-600 dark:text-slate-400">{isEn ? 'View' : 'بینین'}</span>
              )}
            </button>
          )}

          {isAdmin && onOpenAddFact && (
            <div className="grid grid-cols-2 gap-2 mb-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAddFact('photo_only');
                }}
                className="py-2 px-3 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-400 border border-amber-600/35 dark:border-amber-500/40 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>{isEn ? 'Photo Entry' : 'فۆڕمی وێنە'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAddFact('standard');
                }}
                className="py-2 px-3 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-400 border border-emerald-600/35 dark:border-emerald-500/40 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'New Entry' : 'بابەتی نوێ'}</span>
              </button>
            </div>
          )}

          {isAdmin && onOpenBroadcastDirectory && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBroadcastDirectory();
              }}
              className="w-full mb-2 py-2 px-3 rounded-xl text-xs font-bold bg-sky-500/15 hover:bg-sky-500/25 text-sky-800 dark:text-sky-300 border border-sky-600/35 dark:border-sky-400/40 flex items-center justify-between transition-all cursor-pointer shadow-xs active:scale-98"
            >
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                <span>
                  {isEn
                    ? 'Send Saved Topics to Telegram Bot'
                    : 'ناردنی بابەتە تۆمارکراوەکان بۆ تێلیگرام'}
                </span>
              </div>
              <span className="text-[10px] text-sky-700 dark:text-sky-300 font-bold">
                {isEn ? 'Browse' : 'هەڵبژاردن'}
              </span>
            </button>
          )}

          {isAdmin && onOpenTelegramConnection && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTelegramConnection();
              }}
              className="w-full mb-2 py-2 px-3 rounded-xl text-xs font-bold bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-800 dark:text-indigo-300 border border-indigo-600/35 dark:border-indigo-400/40 flex items-center justify-between transition-all cursor-pointer shadow-xs active:scale-98"
            >
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                <span>
                  {isEn
                    ? 'Connect Telegram Bot to This Website'
                    : 'بەستنەوەی بۆتی تێلیگرام بەم وێبسایتەوە'}
                </span>
              </div>
              <span className="text-[10px] text-indigo-700 dark:text-indigo-300 font-bold">
                {isEn ? 'Setup' : 'ڕێکخستن'}
              </span>
            </button>
          )}

          {isAdmin && onOpenManageSources && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenManageSources();
              }}
              className="w-full mb-2 py-2 px-3 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-300 border border-amber-600/35 dark:border-amber-400/40 flex items-center justify-between transition-all cursor-pointer shadow-xs active:scale-98"
            >
              <div className="flex items-center gap-2">
                <Library className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <span>
                  {isEn
                    ? 'Manage Sources & Bibliography'
                    : 'بەڕێوەبردن و زیادکردنی سەرچاوەکان'}
                </span>
              </div>
              <span className="text-[10px] text-amber-800 dark:text-amber-300 font-bold tabular-nums">
                {typeof sourcesCount === 'number'
                  ? `${formatDigits(sourcesCount, language)} · ${isEn ? 'Add' : 'زیادکردن'}`
                  : isEn
                  ? 'Manage'
                  : 'بەڕێوەبردن'}
              </span>
            </button>
          )}

          {isAdmin && onOpenUserAnalytics && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenUserAnalytics();
              }}
              className="w-full mb-2 py-2 px-3 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-900 dark:text-emerald-300 border border-emerald-600/35 dark:border-emerald-400/40 flex items-center justify-between transition-all cursor-pointer shadow-xs active:scale-98"
            >
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>
                  {isEn
                    ? 'User & Visitor Analytics'
                    : 'ڕێژەی بەکارهێنەران و سەردانیکەران'}
                </span>
              </div>
              <span className="text-[10px] text-emerald-800 dark:text-emerald-300 font-bold">
                {isEn ? 'Stats' : 'ئامار'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleAdminTap}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all cursor-pointer ${
              isAdmin
                ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border border-emerald-600/35 dark:border-emerald-500/40 font-bold'
                : 'bg-black/5 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:text-amber-800 dark:hover:text-amber-400 border border-slate-200 dark:border-white/10'
            }`}
          >
            <div className="flex items-center gap-2">
              {isAdmin ? (
                <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              ) : (
                <Shield className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              )}
              <span>
                {isAdmin
                  ? isEn
                    ? 'Admin Mode Active (Tap to sign out)'
                    : 'دۆخی ئەدمین چالاکە (داگرە بۆ دەرچوون)'
                  : adminTapCount > 0
                  ? isEn
                    ? `Admin Mode (${adminTapCount}/6)`
                    : `دۆخی ئەدمین (${adminTapCount}/6)`
                  : isEn
                  ? 'Admin Access'
                  : 'چوونەژوورەوەی ئەدمین'}
              </span>
            </div>
            {isAdmin && (
              <span className="text-[10px] text-emerald-800 dark:text-emerald-400 font-bold">
                {isEn ? 'Sign Out' : 'دەرچوون'}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
