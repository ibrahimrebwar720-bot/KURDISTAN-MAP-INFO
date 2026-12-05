import React, { useState, useEffect } from 'react';
import {
  Map,
  BookOpen,
  SlidersHorizontal,
  History,
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  Sun,
  Moon,
} from 'lucide-react';
import { FactItem } from '../data/kurdishHistoryData';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';

// Automatically pick up local user-provided hero background images if present in src/assets/images/hero/
const localHeroImageModules = import.meta.glob('../assets/images/hero/*.{jpg,jpeg,png,webp,avif}', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

const LOCAL_HERO_IMAGES: string[] = Object.keys(localHeroImageModules)
  .sort()
  .map((key) => localHeroImageModules[key])
  .filter(Boolean);

const HERO_MOTION_CLASSES = [
  'hero-move-rtl',
  'hero-move-ltr',
  'hero-move-ttb',
  'hero-move-btt',
] as const;

interface Props {
  facts: FactItem[];
  onEnterMap: () => void;
  onOpenMenu: () => void;
  onOpenSettings: () => void;
  onOpenJourney?: () => void;
  onSelectFactFromHero?: (fact: FactItem) => void;
  onSearchToDirectory?: (query: string) => void;
}

const HeroSectionInner: React.FC<Props> = ({
  onEnterMap,
  onOpenMenu,
  onOpenSettings,
  onOpenJourney,
}) => {
  const { colorMode, toggleColorMode } = useTheme();
  const { language, isEn, dir, setLanguage } = useLanguage();
  const isDark = colorMode === 'dark';

  const [slideState, setSlideState] = useState<{
    activeIndex: number;
    prevIndex: number | null;
    step: number;
    motions: number[];
  }>(() => ({
    activeIndex: 0,
    prevIndex: null,
    step: 0,
    motions: LOCAL_HERO_IMAGES.map((_, idx) => idx % HERO_MOTION_CLASSES.length),
  }));

  const [loadedSlides, setLoadedSlides] = useState<Record<number, boolean>>({});
  const [isPageVisible, setIsPageVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : !document.hidden
  );
  const hasLocalPhotos = LOCAL_HERO_IMAGES.length > 0;
  const firstSlideLoaded = Boolean(loadedSlides[0]);

  useEffect(() => {
    const onVisChange = () => setIsPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, []);

  // Preload only the NEXT hero photo on idle after the active slide is visible,
  // skipping background preloads on Data-Saver or slow 2G mobile networks.
  useEffect(() => {
    if (LOCAL_HERO_IMAGES.length <= 1 || !firstSlideLoaded || !isPageVisible) return;
    const conn = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (conn?.saveData || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') {
      return;
    }

    const nextIdx = (slideState.activeIndex + 1) % LOCAL_HERO_IMAGES.length;
    if (loadedSlides[nextIdx]) return;

    let cancelled = false;
    let idleHandle: number | null = null;
    const winWithIdle = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    const startPreload = () => {
      if (cancelled) return;
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (!cancelled) {
          setLoadedSlides((prev) => (prev[nextIdx] ? prev : { ...prev, [nextIdx]: true }));
        }
      };
      img.src = LOCAL_HERO_IMAGES[nextIdx];
    };

    const timer = window.setTimeout(() => {
      if (winWithIdle.requestIdleCallback) {
        idleHandle = winWithIdle.requestIdleCallback(startPreload, { timeout: 1500 });
      } else {
        startPreload();
      }
    }, 650);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (idleHandle !== null && winWithIdle.cancelIdleCallback) {
        winWithIdle.cancelIdleCallback(idleHandle);
      }
    };
  }, [firstSlideLoaded, isPageVisible, slideState.activeIndex, loadedSlides]);

  useEffect(() => {
    if (LOCAL_HERO_IMAGES.length <= 1 || !firstSlideLoaded || !isPageVisible) return;
    const timer = window.setInterval(() => {
      setSlideState((prev) => {
        const nextIndex = (prev.activeIndex + 1) % LOCAL_HERO_IMAGES.length;
        const nextStep = prev.step + 1;
        const nextMotions = [...prev.motions];
        nextMotions[nextIndex] = nextStep % HERO_MOTION_CLASSES.length;
        return {
          activeIndex: nextIndex,
          prevIndex: prev.activeIndex,
          step: nextStep,
          motions: nextMotions,
        };
      });
    }, 7000);
    return () => window.clearInterval(timer);
  }, [firstSlideLoaded, isPageVisible]);

  const ForwardArrow = isEn ? ArrowRight : ArrowLeft;
  // Use dark editorial contrast whenever local photographs are shown OR dark mode is active
  const useDarkSurface = hasLocalPhotos || isDark;

  return (
    <section
      id="hero-section"
      dir={dir}
      className={`fixed inset-0 z-40 w-full h-full overflow-hidden flex flex-col font-sans transition-colors duration-200 ${
        useDarkSurface
          ? 'preserve-contrast bg-[#070a12] text-white'
          : 'bg-[#f6f3ec] text-slate-900'
      }`}
    >
      {/* Background: Local user-provided hero photos with smooth GPU motion only on active/transitioning slides */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none select-none">
        {hasLocalPhotos ? (
          <>
            {LOCAL_HERO_IMAGES.map((src, idx) => {
              const isActive = idx === slideState.activeIndex;
              const isPrev = idx === slideState.prevIndex;
              if (!isActive && !isPrev) return null;

              const motionIndex = slideState.motions[idx] ?? 0;
              const motionClass = loadedSlides[idx] ? HERO_MOTION_CLASSES[motionIndex] : '';
              const isVisible = isActive && Boolean(loadedSlides[idx]);
              return (
                <div
                  key={src}
                  className={`absolute inset-0 overflow-hidden transition-opacity duration-[1200ms] ease-in-out ${
                    isVisible ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  <img
                    src={src}
                    alt={`Kurdistan Info Map ${idx + 1}`}
                    loading="eager"
                    decoding="async"
                    fetchPriority={idx === 0 ? 'high' : 'low'}
                    onLoad={() =>
                      setLoadedSlides((prev) => (prev[idx] ? prev : { ...prev, [idx]: true }))
                    }
                    className={`w-full h-full object-cover object-center scale-[1.18] [backface-visibility:hidden] ${
                      isPageVisible ? motionClass : ''
                    }`}
                  />
                </div>
              );
            })}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(6,9,18,0.72) 0%, rgba(6,9,18,0.36) 46%, rgba(6,9,18,0.82) 100%)',
              }}
            />
          </>
        ) : (
          <div
            className="absolute inset-0"
            style={{
              background: isDark
                ? 'radial-gradient(ellipse 75% 55% at 50% 34%, rgba(245, 158, 11, 0.10) 0%, rgba(15, 23, 42, 0.45) 52%, rgba(7, 10, 18, 1) 100%)'
                : 'radial-gradient(ellipse 75% 55% at 50% 34%, rgba(180, 83, 9, 0.08) 0%, rgba(246, 243, 236, 0.6) 55%, rgba(246, 243, 236, 1) 100%)',
            }}
          />
        )}
      </div>

      {/* Scrollable Foreground Container (avoids nested fixed layers inside overflow-y-auto on mobile) */}
      <div
        className="relative z-10 flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden flex flex-col"
        style={{
          WebkitOverflowScrolling: 'touch',
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        {/* Minimal Top Utility Bar (no duplicate logo/brand text) */}
        <header className="relative z-20 w-full max-w-6xl mx-auto px-4 sm:px-8 pt-4 sm:pt-5 flex items-center justify-end shrink-0">
          <div className="flex items-center gap-2" dir="ltr">
            <button
              type="button"
              onClick={toggleColorMode}
              className={`h-9 w-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                useDarkSurface
                  ? 'bg-white/10 hover:bg-white/20 border-white/15 text-amber-300'
                  : 'bg-white/80 hover:bg-white border-slate-300/80 text-amber-700 shadow-xs'
              }`}
              title={isDark ? (isEn ? 'Light Mode' : 'دۆخی ڕووناک') : isEn ? 'Dark Mode' : 'دۆخی تاریک'}
              aria-label={isDark ? (isEn ? 'Light Mode' : 'دۆخی ڕووناک') : isEn ? 'Dark Mode' : 'دۆخی تاریک'}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div
              className={`flex items-center p-0.5 rounded-lg border ${
                useDarkSurface
                  ? 'bg-black/45 border-white/15'
                  : 'bg-white/80 border-slate-300/80 shadow-xs'
              }`}
            >
              <button
                type="button"
                onClick={() => setLanguage('ckb')}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  language === 'ckb'
                    ? useDarkSurface
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-amber-700 text-white'
                    : useDarkSurface
                    ? 'text-slate-200 hover:text-white'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                کوردی
              </button>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  language === 'en'
                    ? useDarkSurface
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-amber-700 text-white'
                    : useDarkSurface
                    ? 'text-slate-200 hover:text-white'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenSettings}
              className={`h-9 px-3 rounded-lg border flex items-center gap-1.5 text-xs font-bold transition-colors cursor-pointer ${
                useDarkSurface
                  ? 'bg-white/10 hover:bg-white/20 border-white/15 text-slate-100'
                  : 'bg-white/80 hover:bg-white border-slate-300/80 text-slate-800 shadow-xs'
              }`}
              title={isEn ? 'Settings' : 'ڕێکخستنەکان'}
            >
              <SlidersHorizontal
                className={`w-3.5 h-3.5 ${useDarkSurface ? 'text-amber-300' : 'text-amber-700'}`}
              />
              <span className="hidden sm:inline">{isEn ? 'Settings' : 'ڕێکخستن'}</span>
            </button>
          </div>
        </header>

        {/* Main Hero Area: Upper Emblem & Masthead + Bottom Navigation Actions */}
        <div className="relative z-20 flex-1 min-h-min flex flex-col items-center justify-between px-4 sm:px-6 pt-6 sm:pt-10 pb-8 sm:pb-12 text-center max-w-3xl mx-auto w-full">
          {/* Top Focal Masthead */}
          <div className="flex flex-col items-center">
            <img
              src="/pwa-512x512.png"
              alt="Kurdistan Info Map"
              width={512}
              height={501}
              decoding="async"
              className="w-24 h-24 sm:w-32 sm:h-32 md:w-36 md:h-36 rounded-2xl sm:rounded-3xl object-contain mb-4 drop-shadow-[0_8px_28px_rgba(245,158,11,0.38)]"
            />
            <h1
              dir="ltr"
              style={{ fontFamily: "'Cinzel', 'Playfair Display', 'Noto Serif', Georgia, serif" }}
              className={`font-bold text-3xl sm:text-5xl md:text-6xl tracking-wide leading-tight ${
                useDarkSurface
                  ? 'text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)]'
                  : 'text-slate-950'
              }`}
            >
              Kurdistan{' '}
              <span className={useDarkSurface ? 'text-amber-400' : 'text-amber-700'}>Info Map</span>
            </h1>
            <p
              dir={isEn ? 'ltr' : 'rtl'}
              className={`mt-2.5 text-xs sm:text-sm md:text-base font-medium ${
                isEn ? 'tracking-[0.22em] uppercase' : 'tracking-normal'
              } ${
                useDarkSurface
                  ? 'text-amber-100/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]'
                  : 'text-slate-700'
              }`}
            >
              {isEn ? 'KURDISTAN . CULTURE . HISTORY' : 'کوردستان . کلتوور . مێژوو'}
            </p>
          </div>

          {/* Bottom Primary CTA + Secondary Actions */}
          <div className="flex flex-col items-center gap-3.5 w-full pt-8">
            <button
              type="button"
              onClick={onEnterMap}
              className={`inline-flex items-center justify-center gap-2.5 px-10 py-3.5 rounded-xl font-black text-sm sm:text-base transition-all cursor-pointer active:scale-[0.98] ${
                useDarkSurface
                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-[0_10px_28px_rgba(245,158,11,0.30)]'
                  : 'bg-amber-700 hover:bg-amber-800 text-white shadow-[0_10px_24px_rgba(180,83,9,0.22)]'
              }`}
            >
              <Map className="w-5 h-5 shrink-0" />
              <span>{isEn ? 'Map' : 'نــەخشـە'}</span>
              <ForwardArrow className="w-4 h-4 shrink-0" />
            </button>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onOpenMenu}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  useDarkSurface
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-slate-200 hover:text-white'
                    : 'bg-white/80 hover:bg-white border-slate-300/80 text-slate-800 hover:text-slate-950 shadow-xs'
                }`}
              >
                <BookOpen
                  className={`w-4 h-4 shrink-0 ${useDarkSurface ? 'text-amber-400' : 'text-amber-700'}`}
                />
                <span>{isEn ? 'Archive Directory' : 'ئەرشیف و پێڕست'}</span>
              </button>

              <button
                type="button"
                onClick={() => (onOpenJourney ? onOpenJourney() : onEnterMap())}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  useDarkSurface
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-slate-200 hover:text-white'
                    : 'bg-white/80 hover:bg-white border-slate-300/80 text-slate-800 hover:text-slate-950 shadow-xs'
                }`}
              >
                <History
                  className={`w-4 h-4 shrink-0 ${useDarkSurface ? 'text-amber-400' : 'text-amber-700'}`}
                />
                <span>{isEn ? 'Info' : 'زانیاری'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Corner Telegram Invite Strip (single-line, compact on mobile, luminous, no @username) */}
        <div className="relative z-20 w-full max-w-6xl mx-auto px-3 sm:px-8 pb-3 sm:pb-5 pt-1 flex justify-start shrink-0">
          <a
            href="https://t.me/kurdistaninfohistorybot"
            target="_blank"
            rel="noopener noreferrer"
            className={`group preserve-contrast relative overflow-hidden inline-flex items-center gap-1.5 sm:gap-2 max-w-full px-2 py-1.5 sm:px-3 sm:py-1.5 rounded-lg border bg-gradient-to-br transition-all duration-300 hover:-translate-y-0.5 ${
              useDarkSurface
                ? 'from-[#0b182e]/95 via-[#10284a]/90 to-[#0b1b34]/95 border-sky-300/45 hover:border-sky-200/85 text-slate-50 shadow-[0_0_20px_rgba(56,189,248,0.26),0_4px_14px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(186,230,253,0.34)] hover:shadow-[0_0_28px_rgba(56,189,248,0.45),0_8px_20px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(224,242,254,0.55)]'
                : 'from-white via-[#f0f9ff] to-[#e0f2fe] border-sky-400/70 hover:border-sky-500 text-slate-900 shadow-[0_0_16px_rgba(14,165,233,0.18),0_3px_10px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,1)] hover:shadow-[0_0_24px_rgba(14,165,233,0.32),0_6px_16px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,1)]'
            }`}
          >
            {/* Top specular hairline */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-2.5 top-0 h-[1px] bg-gradient-to-r from-transparent ${
                useDarkSurface ? 'via-sky-200/85' : 'via-sky-400/75'
              } to-transparent`}
            />

            {/* Subtle compositor-only diagonal light sweep */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0 left-0 w-1/3 telegram-sheen-sweep motion-reduce:hidden ${
                useDarkSurface
                  ? 'bg-gradient-to-r from-transparent via-sky-200/20 to-transparent'
                  : 'bg-gradient-to-r from-transparent via-white/80 to-transparent'
              }`}
            />

            <span
              className={`relative w-5 h-5 sm:w-6 sm:h-6 rounded flex items-center justify-center shrink-0 bg-gradient-to-br from-sky-400 to-sky-600 transition-transform duration-300 group-hover:scale-105 ${
                useDarkSurface
                  ? 'shadow-[0_0_12px_rgba(56,189,248,0.55),inset_0_1px_0_rgba(255,255,255,0.45)]'
                  : 'shadow-[0_0_10px_rgba(14,165,233,0.35),inset_0_1px_0_rgba(255,255,255,0.5)]'
              }`}
              aria-hidden="true"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-white fill-current drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]"
                aria-hidden="true"
              >
                <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
              </svg>
            </span>

            <span
              className={`relative min-w-0 truncate whitespace-nowrap text-[9.5px] min-[390px]:text-[10.5px] sm:text-[11px] font-semibold leading-none ${
                useDarkSurface
                  ? 'text-slate-100 group-hover:text-white'
                  : 'text-slate-900 group-hover:text-slate-950'
              }`}
            >
              {isEn
                ? 'Join us on Telegram to stay updated with our latest posts'
                : 'بۆ ئاگاداربوون لە دوایین بڵاوکراوەکانمان لە تێلیگرام لەگەڵمان بن'}
            </span>

            <ArrowUpRight
              className={`relative w-3 h-3 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                useDarkSurface ? 'text-sky-300' : 'text-sky-600'
              }`}
              aria-hidden="true"
            />
          </a>
        </div>
      </div>
    </section>
  );
};

export const HeroSection = React.memo(HeroSectionInner);



