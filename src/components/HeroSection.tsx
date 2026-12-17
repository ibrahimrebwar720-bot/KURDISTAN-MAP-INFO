import React, { useState, useEffect } from 'react';
import { Camera, SlidersHorizontal } from 'lucide-react';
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

export const HAS_LOCAL_HERO_PHOTOS = LOCAL_HERO_IMAGES.length > 0;

const HERO_MOTION_CLASSES = [
  'hero-move-rtl',
  'hero-move-ltr',
  'hero-move-ttb',
  'hero-move-btt',
] as const;

interface Props {
  facts: FactItem[];
  onEnterMap?: () => void;
  onOpenMenu?: () => void;
  onOpenSettings: () => void;
  onOpenSources?: () => void;
  onSelectFactFromHero?: (fact: FactItem) => void;
  onSearchToDirectory?: (query: string) => void;
  cameraMouseEnabled?: boolean;
  onToggleCameraMouse?: () => void;
}

const HeroSectionInner: React.FC<Props> = ({
  onOpenSettings,
  cameraMouseEnabled = false,
  onToggleCameraMouse,
}) => {
  const { colorMode } = useTheme();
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

  // Use dark editorial contrast whenever local photographs are shown OR dark mode is active
  const useDarkSurface = hasLocalPhotos || isDark;

  return (
    <section
      id="hero-section"
      dir={dir}
      className={`absolute inset-0 z-30 w-full h-full overflow-hidden flex flex-col font-sans transition-colors duration-200 ${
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
                  'linear-gradient(180deg, rgba(6,9,18,0.58) 0%, rgba(6,9,18,0.34) 46%, rgba(6,9,18,0.52) 100%)',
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

      {/* Scrollable Foreground Container + Grounded Bottom Navigation */}
      <div
        className="relative z-10 flex-1 min-h-0 w-full flex flex-col overflow-hidden"
        style={{
          paddingTop: 'env(safe-area-inset-top)',
        }}
      >
        {/* Top Utility Bar (Language Switcher & Settings) */}
        <header className="relative z-20 w-full max-w-6xl mx-auto px-3 sm:px-6 pt-3.5 sm:pt-4 flex items-center justify-end gap-2 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0" dir="ltr">
            <div
              className={`clear-glass-pill flex items-center p-0.5 rounded-lg ${
                useDarkSurface ? 'preserve-contrast' : ''
              }`}
            >
              <button
                type="button"
                onClick={() => setLanguage('ckb')}
                className={`px-2 sm:px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  language === 'ckb'
                    ? useDarkSurface
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-amber-700 text-white preserve-contrast'
                    : useDarkSurface
                    ? 'text-white/90 hover:text-white'
                    : 'text-slate-800 hover:text-slate-950'
                }`}
              >
                کوردی
              </button>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2 sm:px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  language === 'en'
                    ? useDarkSurface
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-amber-700 text-white preserve-contrast'
                    : useDarkSurface
                    ? 'text-white/90 hover:text-white'
                    : 'text-slate-800 hover:text-slate-950'
                }`}
              >
                EN
              </button>
            </div>

            {onToggleCameraMouse && (
              <button
                type="button"
                onClick={onToggleCameraMouse}
                aria-pressed={cameraMouseEnabled}
                className={`clear-glass-pill h-9 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/75 ${
                  cameraMouseEnabled
                    ? useDarkSurface
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-amber-700 text-white preserve-contrast'
                    : useDarkSurface
                    ? 'preserve-contrast text-white hover:bg-white/15'
                    : 'text-slate-800 hover:text-slate-950'
                }`}
                title={
                  isEn
                    ? 'Camera Mouse (control cursor with your finger)'
                    : 'ماوس کامێرا (کۆنترۆڵکردنی ماوس بە پەنجە)'
                }
              >
                <Camera
                  className={`w-4 h-4 shrink-0 ${
                    cameraMouseEnabled
                      ? 'text-current'
                      : useDarkSurface
                      ? 'text-amber-300'
                      : 'text-amber-700'
                  }`}
                />
                <span>
                  {isEn
                    ? cameraMouseEnabled
                      ? 'Cam ON'
                      : 'Camera Mouse'
                    : cameraMouseEnabled
                    ? 'ماوس کامێرا ON'
                    : 'ماوس کامێرا'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenSettings}
              className={`clear-glass-pill h-9 w-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/75 ${
                useDarkSurface
                  ? 'preserve-contrast text-white hover:bg-white/15'
                  : 'text-slate-800 hover:text-slate-950'
              }`}
              title={isEn ? 'Settings' : 'ڕێکخستنەکان'}
              aria-label={isEn ? 'Settings' : 'ڕێکخستنەکان'}
            >
              <SlidersHorizontal
                className={`w-4 h-4 ${useDarkSurface ? 'text-amber-300' : 'text-amber-700'}`}
              />
            </button>
          </div>
        </header>

        {/* Main Hero Center Area: Emblem, Masthead & Telegram Link */}
        <div
          className="relative z-10 flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden flex flex-col pb-20 sm:pb-24"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <div className="relative z-20 flex-1 min-h-min flex flex-col items-center justify-center px-4 sm:px-6 py-6 sm:py-10 text-center max-w-3xl mx-auto w-full">
            {/* Focal Masthead */}
            <div className="flex flex-col items-center">
              <img
                src="/pwa-192x192.png"
                alt="Kurdistan Info Map"
                width={192}
                height={188}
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

            {/* Telegram Link */}
            <div className="flex flex-col items-center w-full mt-8 sm:mt-10">
              <a
                href="https://t.me/kurdistaninfohistorybot"
                target="_blank"
                rel="noopener noreferrer"
                title={isEn ? 'We are on Telegram . Get the latest topics' : 'ئێمە لە تێلیگرام . نوێترین بابەتت پێ دەگات'}
                className={`group inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-xs sm:text-sm font-bold transition-colors backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/75 ${
                  useDarkSurface
                    ? 'bg-white/[0.08] hover:bg-white/[0.14] border-white/15 hover:border-sky-300/50 text-slate-100 hover:text-white'
                    : 'bg-white/85 hover:bg-white border-slate-300/80 hover:border-sky-500/60 text-slate-800 hover:text-slate-950 shadow-xs'
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className={`w-4 h-4 shrink-0 fill-current transition-colors ${
                    useDarkSurface ? 'text-sky-400 group-hover:text-sky-300' : 'text-sky-600'
                  }`}
                  aria-hidden="true"
                >
                  <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
                </svg>
                <span>
                  {isEn
                    ? 'We are on Telegram . Get latest topics'
                    : 'ئێمە لە تێلیگرام . نوێترین بابەتت پێ دەگات'}
                </span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export const HeroSection = React.memo(HeroSectionInner);



