import React, { useRef } from 'react';
import {
  Home,
  Map,
  BookOpen,
  Globe,
  SlidersHorizontal,
  Library,
  Send,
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
  morphTransition?: TabMorphTransition | null;
  onMorphComplete?: (id: number) => void;
  factsCount?: number;
  forceLight?: boolean;
  archiveStyle?: boolean;
  // Backward-compatible optional props if referenced elsewhere
  onOpenMenu?: () => void;
  isMenuOpen?: boolean;
}

const LOGO_WHITE = '/clean-logo-white.svg';
const LOGO_DARK = '/clean-logo-dark.svg';
const noopComplete = () => {};

const NavbarInner: React.FC<Props> = ({
  onOpenHero,
  onOpenSettings,
  forceLight = false,
  archiveStyle = false,
}) => {
  const { language, isEn, dir, toggleLanguage } = useLanguage();
  const { colorMode } = useTheme();
  const isArchive = archiveStyle || forceLight;
  const isDark = !forceLight && colorMode === 'dark';

  return (
    <header
      dir={dir}
      className={`absolute top-0 inset-x-0 z-40 transition-colors ${
        isArchive
          ? isDark
            ? 'bg-[#12110E]/98 border-b border-[#2E2A22] text-[#EFEAE0]'
            : 'bg-[#F7F5EF]/98 border-b border-[#E8E2D6] text-[#292821]'
          : `clear-glass-header ${isDark ? 'preserve-contrast text-white' : 'text-slate-900'}`
      }`}
    >
      <div
        className={`w-full ${
          isArchive
            ? 'max-w-[1440px] mx-auto px-3.5 sm:px-6 h-10 sm:h-11'
            : 'max-w-[1600px] mx-auto px-3 sm:px-5 h-11 sm:h-12'
        } flex items-center justify-between gap-2.5`}
      >
        {/* Brand Mark (Returns Home) */}
        <button
          type="button"
          onClick={onOpenHero}
          className={`flex items-center gap-2 shrink-0 cursor-pointer group focus:outline-none focus-visible:ring-1 py-0.5 pe-1 ${
            isDark ? 'focus-visible:ring-[#C9A05B]' : 'focus-visible:ring-[#A47B43]'
          }`}
          title={isEn ? 'Back to Home Page' : 'گەڕانەوە بۆ پەڕەی سەرەکی'}
        >
          <img
            src={isDark ? LOGO_WHITE : LOGO_DARK}
            alt="Kurdistan Info Map"
            className={`${
              isArchive
                ? 'h-6 w-auto'
                : 'h-7 sm:h-8 w-auto'
            } object-contain shrink-0 transition-opacity group-hover:opacity-80 ${
              isDark ? 'drop-shadow-[0_1px_6px_rgba(217,170,54,0.3)]' : ''
            }`}
          />
          <span
            dir="ltr"
            style={{
              fontFamily: isArchive
                ? "'Playfair Display', 'Noto Serif', Georgia, serif"
                : "'UnifrakturMaguntia', 'Playfair Display', Georgia, serif",
            }}
            className={`whitespace-nowrap shrink-0 transition-colors ${
              isArchive
                ? isDark
                  ? 'text-[13.5px] sm:text-[15px] font-medium tracking-[0.01em] text-[#EFEAE0] group-hover:text-[#C9A05B]'
                  : 'text-[13.5px] sm:text-[15px] font-medium tracking-[0.01em] text-[#292821] group-hover:text-[#A47B43]'
                : isDark
                ? 'text-base sm:text-lg font-normal text-white group-hover:text-amber-300'
                : 'text-base sm:text-lg font-normal text-slate-900 group-hover:text-amber-800'
            }`}
          >
            Kurdistan Info Map
          </span>
        </button>

        {/* Quick Comfort Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleLanguage}
            className={`flex items-center gap-1 border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isArchive
                ? isDark
                  ? 'h-7 px-2 rounded-[2px] text-[10.5px] font-normal bg-[#191713] hover:bg-[#24211B] border-[#2E2A22] text-[#EFEAE0]'
                  : 'h-7 px-2 rounded-[2px] text-[10.5px] font-normal bg-[#FCFBF8] hover:bg-[#EFECE4] border-[#E8E2D6] text-[#292821]'
                : isDark
                ? 'h-9 px-2.5 rounded-lg text-xs font-bold bg-white/10 hover:bg-white/20 border-white/20 text-white'
                : 'h-9 px-2.5 rounded-lg text-xs font-bold bg-white/60 hover:bg-white/85 border-slate-900/15 text-slate-900'
            }`}
            title={language === 'en' ? 'گۆڕین بۆ زمانی کوردی سۆرانی' : 'Switch to English'}
          >
            <Globe
              className={`${
                isArchive
                  ? isDark
                    ? 'w-3 h-3 text-[#C9A05B]'
                    : 'w-3 h-3 text-[#A47B43]'
                  : isDark
                  ? 'w-3.5 h-3.5 text-amber-300'
                  : 'w-3.5 h-3.5 text-amber-700'
              } shrink-0`}
            />
            <span className={isArchive ? 'tracking-wide' : 'font-mono'}>{isEn ? 'کوردی' : 'EN'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className={`flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
              isArchive
                ? isDark
                  ? 'h-7 w-7 rounded-[2px] bg-[#191713] hover:bg-[#24211B] border-[#2E2A22] text-[#938C7E] hover:text-[#C9A05B]'
                  : 'h-7 w-7 rounded-[2px] bg-[#FCFBF8] hover:bg-[#EFECE4] border-[#E8E2D6] text-[#898477] hover:text-[#A47B43]'
                : isDark
                ? 'h-9 w-9 rounded-lg bg-white/10 hover:bg-white/20 border-white/20 text-amber-300 hover:text-white'
                : 'h-9 w-9 rounded-lg bg-white/60 hover:bg-white/85 border-slate-900/15 text-amber-700 hover:text-amber-900'
            }`}
            title={isEn ? 'Settings, Themes & Map Styles' : 'ڕێکخستنەکان، ڕووکار و شێوازی نەخشە'}
            aria-label={isEn ? 'Settings' : 'ڕێکخستنەکان'}
          >
            <SlidersHorizontal className={isArchive ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'} />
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
  forceLight?: boolean;
  archiveStyle?: boolean;
}> = ({
  activeView,
  onSelectView,
  onOpenHero,
  onOpenSources,
  morphTransition = null,
  onMorphComplete = noopComplete,
  forceDark = false,
  forceLight = false,
  archiveStyle = false,
}) => {
  const { isEn, dir } = useLanguage();
  const { colorMode } = useTheme();
  const isArchive = archiveStyle || forceLight;
  const isDark = !forceLight && (forceDark || colorMode === 'dark');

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
      className={`absolute bottom-0 inset-x-0 z-40 w-full transition-colors overflow-visible ${
        isArchive
          ? isDark
            ? 'bg-[#12110E]/98 border-t border-[#2E2A22] text-[#EFEAE0]'
            : 'bg-[#F7F5EF]/98 border-t border-[#E8E2D6] text-[#292821]'
          : `clear-glass-nav ${isDark ? 'preserve-contrast text-white' : 'text-slate-900'}`
      }`}
      style={{ paddingBottom: isArchive ? 'max(0.2rem, env(safe-area-inset-bottom))' : 'max(0.35rem, env(safe-area-inset-bottom))' }}
    >
      <div
        className={`w-full max-w-3xl mx-auto ${
          isArchive
            ? 'px-1 sm:px-6 py-1 grid grid-cols-5 sm:flex sm:items-center sm:justify-center gap-0.5 sm:gap-5'
            : 'px-1.5 sm:px-6 pt-1.5 pb-1 grid grid-cols-5 sm:flex sm:items-center sm:justify-center gap-0.5 sm:gap-2.5'
        }`}
      >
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
              className={`relative flex flex-col sm:flex-row items-center justify-center transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 ${
                isDark ? 'focus-visible:ring-[#C9A05B]/75' : 'focus-visible:ring-[#A47B43]/75'
              } ${
                isArchive
                  ? `min-h-[38px] sm:min-h-[34px] gap-0.5 sm:gap-1.5 px-1 sm:px-2 py-1 text-[9.5px] sm:text-[11px] ${
                      isActive
                        ? isDark
                          ? 'text-[#C9A05B] font-medium'
                          : 'text-[#A47B43] font-medium'
                        : isDark
                        ? 'text-[#938C7E] hover:text-[#EFEAE0] font-normal'
                        : 'text-[#898477] hover:text-[#292821] font-normal'
                    }`
                  : `min-h-[44px] sm:min-h-[40px] gap-1 sm:gap-1.5 px-1 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-[10px] xs:text-[11px] sm:text-[13px] font-bold ${
                      isActive
                        ? isDark
                          ? 'text-amber-300 bg-white/15 border border-white/25'
                          : 'text-amber-900 bg-slate-900/10 border border-slate-900/15'
                        : isDark
                        ? 'text-white/85 hover:text-white hover:bg-white/15'
                        : 'text-slate-800 hover:text-slate-950 hover:bg-white/55'
                    }`
              }`}
            >
              <span
                ref={(el) => {
                  iconSlotRefs.current[item.id] = el;
                }}
                className={`relative shrink-0 inline-flex items-center justify-center ${
                  isArchive ? 'w-3.5 h-3.5' : 'w-4 h-4'
                }`}
              >
                <Icon
                  className={`shrink-0 transition-opacity duration-150 ${
                    isArchive ? 'w-3.5 h-3.5 stroke-[1.6]' : 'w-4 h-4'
                  } ${
                    isMorphingIntoTab
                      ? 'opacity-0'
                      : isActive
                      ? isArchive
                        ? isDark
                          ? 'text-[#C9A05B] opacity-100'
                          : 'text-[#A47B43] opacity-100'
                        : isDark
                        ? 'text-amber-300 opacity-100'
                        : 'text-amber-700 opacity-100'
                      : 'opacity-85'
                  }`}
                />
              </span>
              <span className="truncate max-w-full leading-tight">
                {isEn ? item.labelEn : item.label}
              </span>
              {isActive && (
                <span
                  className={`absolute bottom-0 ${
                    isArchive
                      ? isDark
                        ? 'inset-x-2 sm:inset-x-0 h-[1.5px] bg-[#C9A05B]'
                        : 'inset-x-2 sm:inset-x-0 h-[1.5px] bg-[#A47B43]'
                      : `hidden sm:block inset-x-2.5 h-0.5 rounded-full ${isDark ? 'bg-amber-400' : 'bg-amber-600'}`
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

