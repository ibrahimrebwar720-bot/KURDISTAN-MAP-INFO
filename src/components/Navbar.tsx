import React, { useRef } from 'react';
import {
  Home,
  Map,
  BookOpen,
  Globe,
  SlidersHorizontal,
  Library,
  Send,
  Camera,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { TabBarThreadMorph, TabMorphTransition } from './TabBarThreadMorph';

export type AppWorkspaceView = 'hero' | 'map' | 'menu' | 'sources' | 'submit';

interface Props {
  activeView: AppWorkspaceView;
  onSelectView: (view: AppWorkspaceView) => void;
  onOpenHero: () => void;
  onOpenSettings: () => void;
  cameraMouseEnabled?: boolean;
  onToggleCameraMouse?: () => void;
  morphTransition?: TabMorphTransition | null;
  onMorphComplete?: (id: number) => void;
  factsCount?: number;
  // Backward-compatible optional props if referenced elsewhere
  onOpenMenu?: () => void;
  isMenuOpen?: boolean;
}

const KURD_MAP_ICON = '/pwa-192x192.png';
const noopComplete = () => {};

const NavbarInner: React.FC<Props> = ({
  onOpenHero,
  onOpenSettings,
  cameraMouseEnabled = false,
  onToggleCameraMouse,
}) => {
  const { language, isEn, dir, toggleLanguage } = useLanguage();
  const { colorMode } = useTheme();
  const isDark = colorMode === 'dark';

  return (
    <header
      dir={dir}
      className={`clear-glass-header absolute top-0 inset-x-0 z-40 transition-colors ${
        isDark ? 'preserve-contrast text-white' : 'text-slate-900'
      }`}
    >
      <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 h-11 sm:h-12 flex items-center justify-between gap-3">
        {/* Brand Mark (Returns Home) */}
        <button
          type="button"
          onClick={onOpenHero}
          className="flex items-center gap-2.5 shrink-0 cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-lg py-1 pe-1.5"
          title={isEn ? 'Back to Home Page' : 'گەڕانەوە بۆ پەڕەی سەرەکی'}
        >
          <img
            src={KURD_MAP_ICON}
            alt="Kurdistan Info Map"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-md object-contain group-hover:scale-105 transition-transform shrink-0"
          />
          <span
            dir="ltr"
            style={{ fontFamily: "'UnifrakturMaguntia', 'Playfair Display', Georgia, serif" }}
            className={`text-base sm:text-lg font-normal tracking-normal whitespace-nowrap shrink-0 ${
              isDark ? 'text-white group-hover:text-amber-300' : 'text-slate-900 group-hover:text-amber-800'
            }`}
          >
            Kurdistan Info Map
          </span>
        </button>

        {/* Quick Comfort Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleCameraMouse && (
            <button
              type="button"
              onClick={onToggleCameraMouse}
              aria-pressed={cameraMouseEnabled}
              className={`h-9 px-2.5 flex items-center gap-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                cameraMouseEnabled
                  ? isDark
                    ? 'bg-amber-400 border-amber-300 text-slate-950'
                    : 'bg-amber-700 border-amber-800 text-white preserve-contrast'
                  : isDark
                  ? 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
                  : 'bg-white/60 hover:bg-white/85 border-slate-900/15 text-slate-900'
              }`}
              title={
                isEn
                  ? 'Control mouse cursor with camera & finger pinch'
                  : 'کۆنترۆڵکردنی ماوس بە کامێرا و جوڵەی پەنجە'
              }
            >
              <Camera
                className={`w-3.5 h-3.5 shrink-0 ${
                  cameraMouseEnabled
                    ? 'text-current'
                    : isDark
                    ? 'text-amber-300'
                    : 'text-amber-700'
                }`}
              />
              <span className="hidden xs:inline">
                {isEn ? (cameraMouseEnabled ? 'Cam ON' : 'Cam Mouse') : cameraMouseEnabled ? 'ماوس کامێرا ON' : 'ماوس کامێرا'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleLanguage}
            className={`h-9 px-2.5 flex items-center gap-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isDark
                ? 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
                : 'bg-white/60 hover:bg-white/85 border-slate-900/15 text-slate-900'
            }`}
            title={language === 'en' ? 'گۆڕین بۆ زمانی کوردی سۆرانی' : 'Switch to English'}
          >
            <Globe className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-amber-300' : 'text-amber-700'}`} />
            <span className="font-mono">{isEn ? 'کوردی' : 'EN'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className={`h-9 w-9 flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
              isDark
                ? 'bg-white/10 hover:bg-white/20 border-white/20 text-amber-300 hover:text-white'
                : 'bg-white/60 hover:bg-white/85 border-slate-900/15 text-amber-700 hover:text-amber-900'
            }`}
            title={isEn ? 'Settings, Themes & Map Styles' : 'ڕێکخستنەکان، ڕووکار و شێوازی نەخشە'}
            aria-label={isEn ? 'Settings' : 'ڕێکخستنەکان'}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    </header>
  );
};

export const Navbar = React.memo(NavbarInner);

const MobileBottomNavInner: React.FC<{
  activeView: AppWorkspaceView;
  onSelectView: (view: AppWorkspaceView) => void;
  onOpenHero: () => void;
  onOpenSources?: () => void;
  morphTransition?: TabMorphTransition | null;
  onMorphComplete?: (id: number) => void;
  forceDark?: boolean;
}> = ({
  activeView,
  onSelectView,
  onOpenHero,
  onOpenSources,
  morphTransition = null,
  onMorphComplete = noopComplete,
  forceDark = false,
}) => {
  const { isEn, dir } = useLanguage();
  const { colorMode } = useTheme();
  const isDark = forceDark || colorMode === 'dark';

  const navRef = useRef<HTMLElement | null>(null);
  const iconSlotRefs = useRef<Partial<Record<AppWorkspaceView, HTMLSpanElement | null>>>({});

  const navItems: {
    id: AppWorkspaceView;
    label: string;
    labelEn: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'hero', label: 'سەرەکی', labelEn: 'Home', icon: Home },
    { id: 'map', label: 'نەخشە', labelEn: 'Map', icon: Map },
    { id: 'menu', label: 'ئەرشیف', labelEn: 'Archive', icon: BookOpen },
    { id: 'sources', label: 'سەرچاوە', labelEn: 'Sources', icon: Library },
    { id: 'submit', label: 'ناردنی بابەت', labelEn: 'Send Topic', icon: Send },
  ];

  return (
    <nav
      ref={navRef}
      dir={dir}
      aria-label={isEn ? 'Main Navigation' : 'بەشە سەرەکییەکان'}
      className={`clear-glass-nav absolute bottom-0 inset-x-0 z-40 w-full transition-colors overflow-visible ${
        isDark ? 'preserve-contrast text-white' : 'text-slate-900'
      }`}
      style={{ paddingBottom: 'max(0.35rem, env(safe-area-inset-bottom))' }}
    >
      <div className="w-full max-w-3xl mx-auto px-1.5 sm:px-6 pt-1.5 pb-1 grid grid-cols-5 sm:flex sm:items-center sm:justify-center gap-0.5 sm:gap-2.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          const isMorphingIntoTab = Boolean(
            morphTransition && morphTransition.to === item.id
          );
          const handleTabClick = () => {
            if (item.id === 'hero') {
              onOpenHero();
            } else if (item.id === 'sources' && onOpenSources) {
              onOpenSources();
            } else {
              onSelectView(item.id);
            }
          };
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={handleTabClick}
              title={
                item.id === 'sources'
                  ? isEn
                    ? 'Sources & Bibliography'
                    : 'سەرچاوە بەکارهاتووەکان'
                  : item.id === 'submit'
                  ? isEn
                    ? 'Send a Topic'
                    : 'ناردنی بابەت'
                  : undefined
              }
              className={`relative min-h-[44px] sm:min-h-[40px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-1 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-[10px] xs:text-[11px] sm:text-[13px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/75 ${
                isActive
                  ? isDark
                    ? 'text-amber-300 bg-white/15 border border-white/25'
                    : 'text-amber-900 bg-slate-900/10 border border-slate-900/15'
                  : isDark
                  ? 'text-white/85 hover:text-white hover:bg-white/15'
                  : 'text-slate-800 hover:text-slate-950 hover:bg-white/55'
              }`}
            >
              <span
                ref={(el) => {
                  iconSlotRefs.current[item.id] = el;
                }}
                className="relative w-4 h-4 shrink-0 inline-flex items-center justify-center"
              >
                <Icon
                  className={`w-4 h-4 shrink-0 transition-opacity duration-150 ${
                    isMorphingIntoTab
                      ? 'opacity-0'
                      : isActive
                      ? isDark
                        ? 'text-amber-300 opacity-100'
                        : 'text-amber-700 opacity-100'
                      : 'opacity-90'
                  }`}
                />
              </span>
              <span className="truncate max-w-full leading-tight">
                {isEn ? item.labelEn : item.label}
              </span>
              {isActive && (
                <span
                  className={`hidden sm:block absolute bottom-0 inset-x-2.5 h-0.5 rounded-full ${
                    isDark ? 'bg-amber-400' : 'bg-amber-600'
                  }`}
                />
              )}
            </button>
          );
        })}

      </div>

      <TabBarThreadMorph
        transition={morphTransition}
        navRef={navRef}
        iconSlotRefs={iconSlotRefs}
        onComplete={onMorphComplete}
        forceDark={forceDark}
      />
    </nav>
  );
};

export const MobileBottomNav = React.memo(MobileBottomNavInner);

