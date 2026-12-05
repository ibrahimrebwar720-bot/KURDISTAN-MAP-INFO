import React, { useState, useMemo, useEffect, useCallback, useDeferredValue } from 'react';
import { FactItem } from '../data/kurdishHistoryData';
import { CollectionItem, getUnifiedCategories, getCategoryInfo, getAccessibleCategoryColor } from '../types/history';
import { getFactChronologicalYear, formatDigits } from '../utils/yearUtils';
import { normalizeKurdishSearchText } from '../utils/kurdishSearch';
import { getFactDisplayImage } from '../utils/historicalImages';
import { getOptimizedImageUrl } from '../utils/imageUtils';
import {
  ProvinceItem,
  getProvincesWithCounts,
  filterFactsByProvince,
} from '../data/kurdishProvincesData';
import { ProvinceSelectorModal } from './ProvinceSelectorModal';
import type { AdminToolsModalKind } from './FactsListAdminModals';
import {
  Search,
  X,
  Plus,
  Edit3,
  MapPin,
  Calendar,
  ArrowUpDown,
  BookOpen,
  Crown,
  Landmark,
  Shield,
  Award,
  Castle,
  Swords,
  Compass,
  Sparkles,
  Link2,
  SlidersHorizontal,
  LayoutGrid,
  List,
  Image as ImageIcon,
  Images,
  Globe,
  Languages,
  Loader2,
  Check,
  AlertCircle,
  Shuffle,
  Send,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';

const FactsListAdminModals = React.lazy(() =>
  import('./FactsListAdminModals').then((m) => ({
    default: m.FactsListAdminModals,
  }))
);

interface Props {
  facts: FactItem[];
  selectedFact: FactItem | null;
  onSelectFact: (fact: FactItem) => void;
  onOpenDetail: (fact: FactItem) => void;
  onHoverFact?: (fact: FactItem) => void;
  isSplitMode?: boolean;
  onToggleSplitMode?: () => void;
  mobileSheetState?: 'peek' | 'half' | 'full';
  onToggleMobileSheet?: (state: 'peek' | 'half' | 'full') => void;
  collections?: CollectionItem[];
  selectedCollectionId?: string;
  onSelectCollection?: (id: string) => void;
  activeCategory?: string;
  onSelectCategory?: (id: string) => void;
  selectedProvince?: string;
  onSelectProvince?: (provinceId: string, province?: ProvinceItem) => void;
  isAdmin?: boolean;
  translatedFactIds?: Set<number>;
  onOpenAdminPin?: () => void;
  onOpenAddFact?: (mode?: 'photo_only' | 'standard') => void;
  onOpenSubmittedPhotos?: () => void;
  pendingSubmissionsCount?: number;
  onOpenEditFact?: (fact: FactItem) => void;
  onSendToTelegram?: (fact: FactItem) => Promise<'sent' | 'unlock_required' | 'error'>;
  onOpenCollectionManager?: () => void;
  onOpenTheme?: () => void;
  onOpenHero?: () => void;
  onClose?: () => void;
  onLogoutAdmin?: () => void;
  onFactsLocationsFixed?: (updatedFacts: FactItem[]) => void;
  onFactsDatesFixed?: (updatedFacts: FactItem[]) => void;
  initialSearchTerm?: string;
}

type SortOption = 'latest_added' | 'year_asc' | 'year_desc' | 'category' | 'num';

const getCategoryIconComponent = (catId: string) => {
  switch (catId) {
    case 'principality':
      return Crown;
    case 'civilization':
      return Landmark;
    case 'leader':
      return Shield;
    case 'scholar':
      return BookOpen;
    case 'official':
      return Award;
    case 'castle':
      return Castle;
    case 'battle':
      return Swords;
    case 'monument':
      return Compass;
    default:
      return Sparkles;
  }
};

const FactsListInner: React.FC<Props> = ({
  facts,
  selectedFact,
  onSelectFact,
  onOpenDetail,
  onHoverFact,
  activeCategory,
  onSelectCategory,
  selectedProvince = 'all',
  onSelectProvince,
  isAdmin = false,
  translatedFactIds,
  onOpenAddFact,
  onOpenSubmittedPhotos,
  pendingSubmissionsCount,
  onOpenEditFact,
  onSendToTelegram,
  onClose,
  onLogoutAdmin,
  onFactsLocationsFixed,
  onFactsDatesFixed,
  initialSearchTerm,
}) => {
  const { colorMode } = useTheme();
  const { language, isEn, dir, toggleLanguage } = useLanguage();
  const [searchTerm, setSearchTerm] = useState(initialSearchTerm || '');
  const [categoryFilter, setCategoryFilter] = useState<string>(activeCategory || 'all');
  const [provinceFilter, setProvinceFilter] = useState<string>(selectedProvince || 'all');
  const [isProvinceModalOpen, setIsProvinceModalOpen] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('year_asc');

  useEffect(() => {
    if (typeof initialSearchTerm === 'string' && initialSearchTerm.trim().length > 0) {
      setSearchTerm(initialSearchTerm);
    }
  }, [initialSearchTerm]);

  const deferredSearchTerm = useDeferredValue(searchTerm);

  // Admin Modals & Quick Translation States (heavy modals lazy-loaded in FactsListAdminModals)
  const [activeAdminModal, setActiveAdminModal] = useState<AdminToolsModalKind>(null);
  const [translatingIds, setTranslatingIds] = useState<Record<number, boolean>>({});
  const [translatedFeedback, setTranslatedFeedback] = useState<Record<number, 'ok' | 'err'>>({});
  const [englishExistingIds, setEnglishExistingIds] = useState<Set<number>>(
    () => new Set(translatedFactIds || [])
  );
  const [studioNotice, setStudioNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [overlappingLocationsCount, setOverlappingLocationsCount] = useState<number>(0);
  const [suspiciousDatesPreviewCount, setSuspiciousDatesPreviewCount] = useState<number>(0);

  useEffect(() => {
    if (!isAdmin) {
      setOverlappingLocationsCount(0);
      setSuspiciousDatesPreviewCount(0);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      Promise.all([
        import('../utils/locationDispersion'),
        import('../utils/centuryRepair'),
      ])
        .then(([{ analyzeOverlappingFactLocations }, { analyzeCorruptedCenturyFacts }]) => {
          if (cancelled) return;
          setOverlappingLocationsCount(analyzeOverlappingFactLocations(facts).length);
          setSuspiciousDatesPreviewCount(analyzeCorruptedCenturyFacts(facts, [], language).length);
        })
        .catch(() => {});
    }, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [facts, isAdmin, language]);

  useEffect(() => {
    if (translatedFactIds) {
      setEnglishExistingIds(new Set(translatedFactIds));
    }
  }, [translatedFactIds]);

  const handleEnglishIdsAdded = useCallback((ids: number[]) => {
    setEnglishExistingIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      return next;
    });
  }, []);

  const openLocationFixModal = () => setActiveAdminModal('locations');
  const openDateFixModal = () => setActiveAdminModal('dates');
  const openAiStudio = () => setActiveAdminModal('ai');

  const handleQuickTranslateCard = async (fact: FactItem) => {
    if (translatingIds[fact.id]) return;
    setTranslatingIds((prev) => ({ ...prev, [fact.id]: true }));
    setTranslatedFeedback((prev) => {
      const copy = { ...prev };
      delete copy[fact.id];
      return copy;
    });
    try {
      const { translateFactToEnglishDetailed } = await import('../services/aiTranslationService');
      await translateFactToEnglishDetailed(fact);
      setTranslatedFeedback((prev) => ({ ...prev, [fact.id]: 'ok' }));
      setEnglishExistingIds((prev) => {
        const next = new Set(prev);
        next.add(fact.id);
        return next;
      });
    } catch (err) {
      let msg = err instanceof Error ? err.message : String(err);
      try {
        const { TranslationApiError, formatTranslationError } = await import(
          '../services/aiTranslationService'
        );
        if (err instanceof TranslationApiError && err.isQuotaExceeded) {
          console.warn('Quick AI translate paused: quota exceeded (429).');
        } else {
          console.error('Quick AI translate failed:', err);
        }
        msg = formatTranslationError(err, language);
      } catch {
        console.error('Quick AI translate failed:', err);
      }
      setStudioNotice({
        type: 'err',
        text: msg,
      });
      setTranslatedFeedback((prev) => ({ ...prev, [fact.id]: 'err' }));
    } finally {
      setTranslatingIds((prev) => {
        const copy = { ...prev };
        delete copy[fact.id];
        return copy;
      });
    }
  };

  const [sendingTelegramIds, setSendingTelegramIds] = useState<Record<number, boolean>>({});
  const [telegramFeedback, setTelegramFeedback] = useState<Record<number, 'ok' | 'err'>>({});

  const handleSendCardToTelegram = async (fact: FactItem) => {
    if (!onSendToTelegram || sendingTelegramIds[fact.id]) return;
    setSendingTelegramIds((prev) => ({ ...prev, [fact.id]: true }));
    setTelegramFeedback((prev) => {
      const copy = { ...prev };
      delete copy[fact.id];
      return copy;
    });
    try {
      const status = await onSendToTelegram(fact);
      if (status === 'sent') {
        setTelegramFeedback((prev) => ({ ...prev, [fact.id]: 'ok' }));
      } else if (status === 'error') {
        setTelegramFeedback((prev) => ({ ...prev, [fact.id]: 'err' }));
      }
    } finally {
      setSendingTelegramIds((prev) => {
        const copy = { ...prev };
        delete copy[fact.id];
        return copy;
      });
    }
  };

  // Adaptive view mode: default to compact list on mobile, grid on desktop
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      return 'list';
    }
    return 'grid';
  });

  // Sync category filter if changed from outside
  useEffect(() => {
    if (activeCategory) {
      setCategoryFilter(activeCategory);
    }
  }, [activeCategory]);

  // Sync province filter if changed from outside
  useEffect(() => {
    if (selectedProvince !== undefined) {
      setProvinceFilter(selectedProvince);
    }
  }, [selectedProvince]);

  const handleCategoryChange = (cat: string) => {
    setCategoryFilter(cat);
    if (onSelectCategory) {
      onSelectCategory(cat);
    }
  };

  const handleProvinceChange = (provId: string, prov?: ProvinceItem) => {
    setProvinceFilter(provId);
    if (onSelectProvince) {
      onSelectProvince(provId, prov);
    }
  };

  const [provinceCacheTick, setProvinceCacheTick] = useState<number>(0);

  useEffect(() => {
    const onUpdated = () => setProvinceCacheTick((t) => t + 1);
    window.addEventListener('google-province-cache-updated', onUpdated);
    return () => window.removeEventListener('google-province-cache-updated', onUpdated);
  }, []);

  const localizedCategories = useMemo(() => getUnifiedCategories(language), [language]);

  // Compute provinces with counts
  const provincesWithCounts = useMemo(() => {
    return getProvincesWithCounts(facts, language);
  }, [facts, language, provinceCacheTick]);

  // Pre-index search blobs, chronological years, categories, and display thumbnails once per dataset/language change
  const indexedFacts = useMemo(() => {
    return facts.map((fact) => {
      const catInfo = getCategoryInfo(fact, language);
      const normBlob = normalizeKurdishSearchText(
        `${fact.name} ${fact.desc || ''} ${fact.fullText || ''} ${fact.additionalNotes || ''} ${fact.region || ''} ${fact.year || ''} ${fact.century || ''} ${fact.num}`
      ).replace(/ه/g, 'ە');
      const hasLinks =
        (Array.isArray(fact.relatedFactIds) && fact.relatedFactIds.length > 0) ||
        typeof fact.parentFactId === 'number' ||
        (Array.isArray(fact.allyFactIds) && fact.allyFactIds.length > 0);
      return {
        fact,
        catInfo,
        chronoYear: getFactChronologicalYear(fact),
        normBlob,
        displayImage: getFactDisplayImage(fact),
        hasLinks,
      };
    });
  }, [facts, language]);

  // Filter & Sort facts using deferred search term and pre-normalized search blobs
  const filteredEntries = useMemo(() => {
    let list = indexedFacts;

    if (categoryFilter && categoryFilter !== 'all') {
      list = list.filter((entry) => entry.catInfo.id === categoryFilter);
    }

    if (provinceFilter && provinceFilter !== 'all') {
      const matchingFactsSet = new Set(filterFactsByProvince(facts, provinceFilter).map((f) => f.id));
      list = list.filter((entry) => matchingFactsSet.has(entry.fact.id));
    }

    if (deferredSearchTerm.trim()) {
      const normQuery = normalizeKurdishSearchText(deferredSearchTerm.trim()).replace(/ه/g, 'ە');
      if (normQuery) {
        list = list.filter((entry) => entry.normBlob.includes(normQuery));
      }
    }

    return [...list].sort((a, b) => {
      if (sortBy === 'latest_added') {
        const isCustomA = !!a.fact.isCustom || a.fact.id > 1000000;
        const isCustomB = !!b.fact.isCustom || b.fact.id > 1000000;
        if (isCustomA && !isCustomB) return -1;
        if (!isCustomA && isCustomB) return 1;
        if (b.fact.id !== a.fact.id) return b.fact.id - a.fact.id;
        return b.fact.num - a.fact.num;
      }
      if (sortBy === 'year_asc') {
        if (a.chronoYear !== b.chronoYear) return a.chronoYear - b.chronoYear;
        return a.fact.num - b.fact.num;
      }
      if (sortBy === 'year_desc') {
        if (a.chronoYear !== b.chronoYear) return b.chronoYear - a.chronoYear;
        return b.fact.num - a.fact.num;
      }
      if (sortBy === 'category') {
        const comp = a.catInfo.name.localeCompare(b.catInfo.name, isEn ? 'en' : 'ckb');
        if (comp !== 0) return comp;
        return a.chronoYear - b.chronoYear;
      }
      return a.fact.num - b.fact.num;
    });
  }, [indexedFacts, facts, categoryFilter, provinceFilter, deferredSearchTerm, sortBy, provinceCacheTick, isEn]);

  const filteredFacts = filteredEntries;

  // Compute category counts for badge indicators from pre-indexed entries
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: indexedFacts.length };
    indexedFacts.forEach((entry) => {
      const cat = entry.catInfo.id;
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [indexedFacts]);

  const INITIAL_BATCH = 24;
  const BATCH_SIZE = 24;
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_BATCH);

  useEffect(() => {
    setVisibleCount(INITIAL_BATCH);
  }, [categoryFilter, provinceFilter, deferredSearchTerm, sortBy, language]);

  const displayedEntries = useMemo(() => {
    return filteredEntries.slice(0, visibleCount);
  }, [filteredEntries, visibleCount]);

  const handleScroll = (e: React.UIEvent<HTMLElement>) => {
    const target = e.currentTarget;
    if (target.scrollTop + target.clientHeight >= target.scrollHeight - 300) {
      if (visibleCount < filteredFacts.length) {
        setVisibleCount((prev) => Math.min(prev + BATCH_SIZE, filteredFacts.length));
      }
    }
  };

  const isFilterActive = categoryFilter !== 'all' || provinceFilter !== 'all' || searchTerm.trim().length > 0;
  const isDark = colorMode !== 'light';

  return (
    <div
      dir={dir}
      className={`flex flex-col h-full w-full text-start select-none font-sans overflow-hidden transition-colors ${
        isDark ? 'bg-[#030611] text-slate-100' : 'bg-[#f4f3ef] text-slate-900'
      }`}
    >
      {/* Unified Archive Catalog Search & Filter Header (Navbar handles global Home/Lang/Theme) */}
      <header
        className={`border-b shrink-0 z-20 shadow-sm transition-colors ${
          isDark
            ? 'bg-[#070b16]/95 border-white/[0.08]'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-5 lg:px-6 py-2.5 sm:py-3.5 flex flex-col gap-2.5">
          {/* Row 1: Section Heading + Live Search + View Toggle + Admin Tools */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                  isDark
                    ? 'bg-amber-500/15 border-amber-400/30 text-amber-300'
                    : 'bg-amber-100 border-amber-300 text-amber-800'
                }`}
              >
                <BookOpen className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className={`text-sm sm:text-base font-extrabold font-heading truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {isEn ? 'Archive Directory' : 'ئەرشیفی دەسەڵاتەکان'}
                  </h2>
                  <span className={`font-mono text-xs ${isDark ? 'text-slate-600' : 'text-slate-400'}`}>·</span>
                  <span className={`text-xs font-mono tabular-nums font-bold ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                    {formatDigits(filteredFacts.length, language)} / {formatDigits(facts.length, language)}
                  </span>
                </div>
              </div>
            </div>

            {/* Controls Cluster: Search Input next to Cards/List Switcher + Admin Tools */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 flex-1 sm:flex-initial justify-end">
              {/* Search Input next to Cards/List button */}
              <div className="relative flex-1 min-w-[160px] sm:w-56 md:w-64 sm:flex-initial">
                <Search className={`w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Search dynasty, leader, city, or year...'
                      : 'گەڕان بەپێی ناو، سەرکردە، شار یان ساڵ...'
                  }
                  className={`w-full text-xs ps-9 pe-8 py-2 rounded-xl border focus:outline-none transition-all text-start h-9 ${
                    isDark
                      ? 'bg-white/[0.05] hover:bg-white/[0.08] text-slate-100 placeholder:text-slate-500 border-white/[0.1] focus:border-amber-400'
                      : 'bg-slate-50 hover:bg-white text-slate-900 placeholder:text-slate-400 border-slate-300 focus:bg-white focus:border-amber-500 font-medium'
                  }`}
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className={`absolute end-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer ${
                      isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
                    }`}
                    title={isEn ? 'Clear search' : 'سڕینەوە'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setViewMode((prev) => (prev === 'grid' ? 'list' : 'grid'))}
                className={`h-9 px-2.5 sm:px-3 flex items-center gap-1.5 rounded-xl border transition-all cursor-pointer active:scale-95 text-xs font-bold shrink-0 ${
                  isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] text-amber-300 border-white/10'
                    : 'bg-slate-100 hover:bg-slate-200 text-amber-900 border-slate-300 shadow-xs'
                }`}
                title={
                  viewMode === 'grid'
                    ? isEn
                      ? 'Switch to list view'
                      : 'گۆڕین بۆ لیستی پوخت'
                    : isEn
                    ? 'Switch to card grid'
                    : 'گۆڕین بۆ کارتەکان'
                }
              >
                {viewMode === 'grid' ? (
                  <>
                    <List className="w-4 h-4" />
                    <span className="hidden md:inline">{isEn ? 'List' : 'لیست'}</span>
                  </>
                ) : (
                  <>
                    <LayoutGrid className="w-4 h-4" />
                    <span className="hidden md:inline">{isEn ? 'Cards' : 'کارتەکان'}</span>
                  </>
                )}
              </button>

              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={openLocationFixModal}
                    className={`h-9 px-2.5 sm:px-3 flex items-center gap-1.5 rounded-xl border font-bold text-xs shadow-sm transition-all cursor-pointer active:scale-95 ${
                      overlappingLocationsCount > 0
                        ? isDark
                          ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-400/45'
                          : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border-emerald-400'
                        : isDark
                        ? 'bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 border-white/15'
                        : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
                    }`}
                    title={isEn ? 'Disperse overlapping map locations inside province boundaries' : 'چاکسازی و پەرتکردنی لۆکەیشنە تێکەڵبووەکان لە ناو سنووری پارێزگاکاندا'}
                  >
                    <Shuffle className="w-4 h-4 shrink-0" />
                    <span>{isEn ? 'Fix Locations' : 'چاکسازی لۆکەیشن'}</span>
                    {overlappingLocationsCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-md bg-amber-500 text-slate-950 font-black text-[10px] tabular-nums">
                        {formatDigits(overlappingLocationsCount, language)}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={openDateFixModal}
                    className={`h-9 px-2.5 sm:px-3 flex items-center gap-1.5 rounded-xl border font-bold text-xs shadow-sm transition-all cursor-pointer active:scale-95 ${
                      suspiciousDatesPreviewCount > 0
                        ? isDark
                          ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-400/45'
                          : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-400'
                        : isDark
                        ? 'bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 border-white/15'
                        : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
                    }`}
                    title={isEn ? 'Audit and repair corrupted 1 CE centuries & dates' : 'پشکنین و چاکسازیکردنی سەدە و مێژووە تێکچووەکان (١ی زایینی)'}
                  >
                    <Calendar className="w-4 h-4 shrink-0" />
                    <span>{isEn ? 'Fix Dates' : 'چاکسازی سەدە'}</span>
                    {suspiciousDatesPreviewCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-md bg-rose-500 text-white font-black text-[10px] tabular-nums">
                        {formatDigits(suspiciousDatesPreviewCount, language)}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={openAiStudio}
                    className="preserve-contrast h-9 px-2.5 sm:px-3 flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-xs shadow-sm transition-all cursor-pointer active:scale-95"
                    title={isEn ? 'AI Translation Studio' : 'ستۆدیۆی وەرگێڕانی AI'}
                  >
                    <Languages className="w-4 h-4" />
                    <span className="hidden lg:inline">{isEn ? 'AI Studio' : 'وەرگێڕانی AI'}</span>
                  </button>

                  {onOpenSubmittedPhotos && (
                    <button
                      type="button"
                      onClick={onOpenSubmittedPhotos}
                      className={`h-9 px-2.5 flex items-center gap-1 rounded-xl font-bold text-xs border transition-all cursor-pointer active:scale-95 ${
                        isDark
                          ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-400/40'
                          : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300'
                      }`}
                      title={isEn ? 'Photo submissions' : 'وێنە نێردراوەکان'}
                    >
                      <Images className="w-4 h-4 text-amber-500" />
                      {typeof pendingSubmissionsCount === 'number' && pendingSubmissionsCount > 0 && (
                        <span className="px-1.5 py-0.2 rounded bg-amber-500 text-slate-950 font-black text-[10px]">
                          {formatDigits(pendingSubmissionsCount, language)}
                        </span>
                      )}
                    </button>
                  )}

                  {onOpenAddFact && (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenAddFact('photo_only')}
                        className="h-9 px-2.5 sm:px-3 flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 font-extrabold text-xs shadow-xs cursor-pointer active:scale-95"
                        title={isEn ? 'Add quick photo' : 'زیادکردنی وێنە'}
                      >
                        <ImageIcon className="w-4 h-4" />
                        <span className="hidden md:inline">{isEn ? 'Photo' : 'وێنە'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAddFact('standard')}
                        className={`h-9 px-2.5 sm:px-3 flex items-center gap-1.5 rounded-xl border font-bold text-xs cursor-pointer active:scale-95 ${
                          isDark
                            ? 'bg-white/[0.08] hover:bg-white/[0.14] border-white/10 text-white'
                            : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-900 shadow-xs'
                        }`}
                        title={isEn ? 'Add new topic' : 'بابەتی نوێ'}
                      >
                        <Plus className="w-4 h-4" />
                        <span className="hidden md:inline">{isEn ? 'Topic' : 'بابەت'}</span>
                      </button>
                    </>
                  )}

                  {onLogoutAdmin && (
                    <button
                      type="button"
                      onClick={onLogoutAdmin}
                      className={`h-9 px-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        isDark
                          ? 'text-rose-300 bg-rose-950/40 hover:bg-rose-900/50 border-rose-800/40'
                          : 'text-rose-700 bg-rose-50 hover:bg-rose-100 border-rose-300'
                      }`}
                      title={isEn ? 'Exit Admin' : 'دەرچوون لە ئەدمین'}
                    >
                      {isEn ? 'Logout' : 'دەرچوون'}
                    </button>
                  )}
                </>
              )}

              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className={`hidden sm:flex h-9 w-9 items-center justify-center rounded-xl border transition-all cursor-pointer active:scale-95 ${
                    isDark
                      ? 'bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 hover:text-white border-white/[0.1]'
                      : 'bg-white hover:bg-slate-100 text-slate-700 hover:text-slate-950 border-slate-300 shadow-xs'
                  }`}
                  title={isEn ? 'Back to Map' : 'گەڕانەوە بۆ نەخشە'}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Clean Unified Filters (Category, Province, Sort, Clear) */}
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-0.5">
            {/* Category Filter */}
            <div className={`flex items-center gap-1.5 rounded-xl px-2.5 h-9 border text-xs shrink-0 transition-colors ${
              categoryFilter !== 'all'
                ? isDark
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                  : 'bg-amber-100 border-amber-400 text-amber-950 shadow-xs'
                : isDark
                ? 'bg-white/[0.04] hover:bg-white/[0.07] border-white/[0.09]'
                : 'bg-slate-50 hover:bg-white border-slate-300 shadow-xs'
            }`}>
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <select
                value={categoryFilter}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className={`bare-input bg-transparent text-xs font-bold focus:outline-none cursor-pointer pe-1 max-w-[140px] sm:max-w-[180px] truncate ${
                  isDark ? 'text-slate-100' : 'text-slate-900'
                }`}
                title={isEn ? 'Filter by category' : 'فلتەر بەپێی پۆلێن'}
              >
                <option value="all" className={isDark ? 'bg-[#0c101d] text-slate-100' : 'bg-white text-slate-900'}>
                  {isEn ? `All Categories (${formatDigits(facts.length, language)})` : `هەموو پۆلێنەکان (${facts.length})`}
                </option>
                {localizedCategories.filter((c) => c.id !== 'all').map((cat) => (
                  <option key={cat.id} value={cat.id} className={isDark ? 'bg-[#0c101d] text-slate-100' : 'bg-white text-slate-900'}>
                    {cat.name} ({formatDigits(categoryCounts[cat.id] || 0, language)})
                  </option>
                ))}
              </select>
            </div>

            {/* Province Filter */}
            <div className={`flex items-center gap-1.5 rounded-xl px-2.5 h-9 border text-xs shrink-0 transition-colors ${
              provinceFilter !== 'all'
                ? isDark
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                  : 'bg-amber-100 border-amber-400 text-amber-950 shadow-xs'
                : isDark
                ? 'bg-white/[0.04] hover:bg-white/[0.07] border-white/[0.09]'
                : 'bg-slate-50 hover:bg-white border-slate-300 shadow-xs'
            }`}>
              <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <select
                value={provinceFilter}
                onChange={(e) => handleProvinceChange(e.target.value)}
                className={`bare-input bg-transparent text-xs font-bold focus:outline-none cursor-pointer pe-1 max-w-[130px] sm:max-w-[165px] truncate ${
                  isDark ? 'text-slate-100' : 'text-slate-900'
                }`}
                title={isEn ? 'Filter by province' : 'فلتەر بەپێی پارێزگا'}
              >
                <option value="all" className={isDark ? 'bg-[#0c101d] text-slate-100' : 'bg-white text-slate-900'}>
                  {isEn ? 'All Provinces' : 'هەموو پارێزگاکان'}
                </option>
                <optgroup label={isEn ? 'Southern Kurdistan' : 'باشووری کوردستان'} className={isDark ? 'bg-[#0c101d] text-emerald-400 font-bold' : 'bg-slate-100 text-emerald-700 font-bold'}>
                  {provincesWithCounts.kurdistanProvinces
                    .filter((p) => p.part === 'south')
                    .map((p) => (
                      <option key={p.id} value={p.id} className={isDark ? 'bg-[#0c101d] text-slate-100' : 'bg-white text-slate-900'}>
                        {isEn ? p.nameEn : p.name}
                      </option>
                    ))}
                </optgroup>
                <optgroup label={isEn ? 'Northern Kurdistan' : 'باکووری کوردستان'} className={isDark ? 'bg-[#0c101d] text-amber-400 font-bold' : 'bg-slate-100 text-amber-700 font-bold'}>
                  {provincesWithCounts.kurdistanProvinces
                    .filter((p) => p.part === 'north')
                    .map((p) => (
                      <option key={p.id} value={p.id} className={isDark ? 'bg-[#0c101d] text-slate-100' : 'bg-white text-slate-900'}>
                        {isEn ? p.nameEn : p.name}
                      </option>
                    ))}
                </optgroup>
                <optgroup label={isEn ? 'Eastern Kurdistan' : 'ڕۆژهەڵاتی کوردستان'} className={isDark ? 'bg-[#0c101d] text-cyan-400 font-bold' : 'bg-slate-100 text-cyan-700 font-bold'}>
                  {provincesWithCounts.kurdistanProvinces
                    .filter((p) => p.part === 'east')
                    .map((p) => (
                      <option key={p.id} value={p.id} className={isDark ? 'bg-[#0c101d] text-slate-100' : 'bg-white text-slate-900'}>
                        {isEn ? p.nameEn : p.name}
                      </option>
                    ))}
                </optgroup>
                <optgroup label={isEn ? 'Western Kurdistan' : 'ڕۆژئاوای کوردستان'} className={isDark ? 'bg-[#0c101d] text-purple-400 font-bold' : 'bg-slate-100 text-purple-700 font-bold'}>
                  {provincesWithCounts.kurdistanProvinces
                    .filter((p) => p.part === 'west')
                    .map((p) => (
                      <option key={p.id} value={p.id} className={isDark ? 'bg-[#0c101d] text-slate-100' : 'bg-white text-slate-900'}>
                        {isEn ? p.nameEn : p.name}
                      </option>
                    ))}
                </optgroup>
                {provincesWithCounts.outsideProvinces.length > 0 && (
                  <optgroup label={isEn ? 'Outside Kurdistan' : 'دەرەوەی کوردستان'} className={isDark ? 'bg-[#0c101d] text-rose-400 font-bold' : 'bg-slate-100 text-rose-700 font-bold'}>
                    {provincesWithCounts.outsideProvinces.map((p) => (
                      <option key={p.id} value={p.id} className={isDark ? 'bg-[#0c101d] text-slate-100' : 'bg-white text-slate-900'}>
                        {isEn ? p.nameEn : p.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              <button
                type="button"
                onClick={() => setIsProvinceModalOpen(true)}
                className={`p-1 rounded-lg cursor-pointer transition-colors ${
                  isDark ? 'hover:bg-white/10 text-amber-400' : 'hover:bg-slate-200 text-amber-700'
                }`}
                title={isEn ? 'Browse all provinces' : 'بینینی هەموو پارێزگاکان'}
              >
                <Compass className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Sort Dropdown */}
            <div className={`flex items-center gap-1.5 rounded-xl px-2.5 h-9 border text-xs shrink-0 transition-colors ${
              isDark ? 'bg-white/[0.04] hover:bg-white/[0.07] border-white/[0.09]' : 'bg-slate-50 hover:bg-white border-slate-300 shadow-xs'
            }`}>
              <ArrowUpDown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className={`bare-input bg-transparent text-xs font-bold focus:outline-none cursor-pointer pe-1 ${
                  isDark ? 'text-slate-100' : 'text-slate-900'
                }`}
                title={isEn ? 'Sort entries' : 'ڕیزبەندی بابەتەکان'}
              >
                <option value="year_asc" className={isDark ? 'bg-[#0c101d] text-slate-100' : 'bg-white text-slate-900'}>
                  {isEn ? 'Oldest → Newest' : 'ساڵ (کۆن بۆ نوێ)'}
                </option>
                <option value="year_desc" className={isDark ? 'bg-[#0c101d] text-slate-100' : 'bg-white text-slate-900'}>
                  {isEn ? 'Newest → Oldest' : 'ساڵ (نوێ بۆ کۆن)'}
                </option>
                <option value="latest_added" className={isDark ? 'bg-[#0c101d] text-amber-300 font-bold' : 'bg-white text-amber-900 font-bold'}>
                  {isEn ? 'Recently Added' : 'نوێترین تۆمارکراو'}
                </option>
                <option value="category" className={isDark ? 'bg-[#0c101d] text-slate-100' : 'bg-white text-slate-900'}>
                  {isEn ? 'By Category' : 'بەپێی پۆلێن'}
                </option>
                <option value="num" className={isDark ? 'bg-[#0c101d] text-slate-100' : 'bg-white text-slate-900'}>
                  {isEn ? 'Default Order' : 'ڕیزبەندیی سەرەتا'}
                </option>
              </select>
            </div>

            {isFilterActive && (
              <button
                type="button"
                onClick={() => {
                  handleCategoryChange('all');
                  handleProvinceChange('all');
                  setSearchTerm('');
                }}
                className={`flex items-center gap-1 px-3 h-9 rounded-xl text-xs font-bold cursor-pointer border shrink-0 transition-all ${
                  isDark
                    ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-400/30'
                    : 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300 shadow-xs'
                }`}
                title={isEn ? 'Clear all filters' : 'پاککردنەوەی فلتەر'}
              >
                <X className="w-3.5 h-3.5" />
                <span>{isEn ? 'Reset' : 'پاککردنەوە'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Scrollable Content Area */}
      <main onScroll={handleScroll} className="flex-1 overflow-y-auto p-2 sm:p-5 lg:p-6 custom-scrollbar">
        {activeAdminModal !== 'ai' && studioNotice && (
          <div
            className={`max-w-4xl mx-auto mb-3 p-2.5 px-3 rounded-xl text-xs font-medium flex items-center justify-between gap-2 border ${
              studioNotice.type === 'ok'
                ? isDark
                  ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : isDark
                ? 'bg-rose-500/15 border-rose-400/30 text-rose-200'
                : 'bg-rose-50 border-rose-300 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {studioNotice.type === 'ok' ? (
                <Check className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} />
              ) : (
                <AlertCircle className={`w-4 h-4 shrink-0 ${isDark ? 'text-rose-400' : 'text-rose-700'}`} />
              )}
              <span>{studioNotice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setStudioNotice(null)}
              className="p-1 rounded-lg opacity-75 hover:opacity-100 cursor-pointer shrink-0"
              aria-label={isEn ? 'Dismiss notice' : 'داخستن'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {filteredFacts.length === 0 ? (
          <div className="h-full min-h-[300px] flex flex-col items-center justify-center p-6 text-center space-y-3">
            <div className={`w-14 h-14 rounded-[4px] mx-auto flex items-center justify-center border ${
              isDark ? 'bg-[#101626] border-white/10 text-amber-400' : 'bg-white border-slate-200 text-amber-600 shadow-sm'
            }`}>
              {isEn && facts.length === 0 ? (
                <Globe className="w-7 h-7 stroke-[1.8]" />
              ) : (
                <Search className="w-7 h-7 stroke-[1.8]" />
              )}
            </div>
            <div>
              <h4 className={`font-extrabold text-base font-heading ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {isEn && facts.length === 0
                  ? 'English Archive is Currently Empty'
                  : (isEn ? 'No Matching Entries Found' : 'هیچ بابەتێک نەدۆزرایەوە')}
              </h4>
              <p className={`text-xs mt-1 max-w-md leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {isEn && facts.length === 0
                  ? (isAdmin
                      ? 'Use the AI Kurdish → English Translator Studio to translate Kurdish historical entries into English while keeping exact map coordinates and image URLs, or add a new English entry manually.'
                      : 'The independent English edition is being curated. You can switch to Kurdish Sorani in the meantime.')
                  : (isEn
                      ? 'Try switching categories, adjusting province filters, or clearing your search query.'
                      : 'دەتوانیت پۆلێنەکە بگۆڕیت، شێوازی ڕیزبەندی ڕێکبخەیتەوە یان وشەی گەڕانەکەت پاک بکەیتەوە.')}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {isEn && facts.length === 0 && isAdmin && (
                <button
                  onClick={openAiStudio}
                  className="preserve-contrast px-4 py-2 rounded-[4px] bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-extrabold text-xs cursor-pointer transition-all shadow-md active:scale-95 flex items-center gap-1.5"
                >
                  <Languages className="w-4 h-4" />
                  <span>Open AI Translator Studio</span>
                </button>
              )}
              {isEn && facts.length === 0 && isAdmin && onOpenAddFact && (
                <button
                  onClick={() => onOpenAddFact('standard')}
                  className="px-4 py-2 rounded-[4px] bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-extrabold text-xs cursor-pointer transition-all shadow-md active:scale-95 flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add English Topic</span>
                </button>
              )}
              {isEn && facts.length === 0 && (
                <button
                  onClick={toggleLanguage}
                  className={`px-4 py-2 rounded-[4px] border text-xs font-bold cursor-pointer transition-all ${
                    isDark
                      ? 'bg-white/10 hover:bg-white/15 border-white/15 text-amber-300'
                      : 'bg-white hover:bg-slate-100 border-slate-300 text-amber-900'
                  }`}
                >
                  کوردی سۆرانی
                </button>
              )}
              {isFilterActive && (
                <button
                  onClick={() => {
                    handleCategoryChange('all');
                    handleProvinceChange('all');
                    setSearchTerm('');
                  }}
                  className="px-4 py-2 rounded-[4px] bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-extrabold text-xs cursor-pointer transition-all shadow-md active:scale-95"
                >
                  {isEn ? 'Clear Filters' : 'پاککردنەوەی فلتەر'}
                </button>
              )}
            </div>
          </div>
        ) : viewMode === 'list' ? (
          /* ================= HIGH-DENSITY COMPACT LIST VIEW ================= */
          <div className="flex flex-col gap-2 max-w-4xl mx-auto">
            {displayedEntries.map((entry) => {
              const { fact, catInfo, displayImage, hasLinks } = entry;
              const isSelected = selectedFact?.id === fact.id;
              const CatIcon = getCategoryIconComponent(catInfo.id);
              const isTranslating = !!translatingIds[fact.id];
              const trFeedback = translatedFeedback[fact.id];
              const isSendingTg = !!sendingTelegramIds[fact.id];
              const tgFeedback = telegramFeedback[fact.id];

              return (
                <div
                  key={fact.id}
                  onMouseEnter={() => {
                    if (onHoverFact) onHoverFact(fact);
                  }}
                  onClick={() => onSelectFact(fact)}
                  className={`cv-row group relative rounded-[4px] p-2.5 sm:p-3 flex items-center justify-between gap-3 transition-[transform,background-color,border-color] duration-150 cursor-pointer border text-start ${
                    isSelected
                      ? (isDark
                          ? 'bg-amber-500/[0.16] border-amber-400/80 shadow-[0_0_24px_rgba(245,158,11,0.25)] ring-1 ring-amber-400/40 -translate-y-0.5'
                          : 'bg-amber-100/80 border-amber-500 shadow-md ring-1 ring-amber-500 -translate-y-0.5')
                      : (isDark
                          ? 'bg-[#0b0f1c] hover:bg-[#101626] border-amber-500/20 hover:border-amber-400/50 shadow-xs'
                          : 'bg-white hover:bg-amber-50/40 border-slate-200 hover:border-amber-400 shadow-xs')
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className={`relative w-12 h-12 rounded-[3px] overflow-hidden shrink-0 border flex items-center justify-center shadow-xs ${
                      isDark ? 'border-white/10 bg-[#050814]' : 'border-slate-200 bg-slate-100'
                    }`}>
                      {displayImage ? (
                        <img
                          src={getOptimizedImageUrl(displayImage, 'thumb')}
                          alt={fact.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <div
                          className="w-full h-full flex items-center justify-center"
                          style={{ backgroundColor: `${catInfo.color}20` }}
                        >
                          <CatIcon className="w-5 h-5" style={{ color: getAccessibleCategoryColor(catInfo.color, isDark) }} />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className={`text-xs sm:text-sm font-extrabold font-heading transition-colors truncate ${
                          isSelected
                            ? (isDark ? 'text-amber-300' : 'text-amber-900 font-black')
                            : (isDark ? 'text-slate-100 group-hover:text-amber-300' : 'text-slate-900 group-hover:text-amber-800 font-bold')
                        }`}>
                          {fact.name}
                        </h3>
                        {(() => {
                          const catColor = getAccessibleCategoryColor(catInfo.color, isDark);
                          return (
                            <span
                              className="text-[10px] font-mono px-1.5 py-0.5 rounded-[3px] font-semibold shrink-0"
                              style={{
                                backgroundColor: isDark ? `${catInfo.color}20` : `${catColor}14`,
                                color: catColor,
                                border: `1px solid ${catColor}45`,
                              }}
                            >
                              {catInfo.name}
                            </span>
                          );
                        })()}
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px] mt-0.5 truncate">
                        <span className={`font-mono tabular-nums font-bold shrink-0 ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                          {fact.year || fact.century || (isEn ? 'Ancient Era' : 'سەردەمی دێرین')}
                        </span>
                        {fact.desc && (
                          <>
                            <span className={isDark ? 'text-slate-600 font-mono' : 'text-slate-400 font-mono'}>·</span>
                            <span className={`truncate text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>{fact.desc}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {hasLinks && (
                      <span
                        className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-[3px] border ${
                          isDark ? 'bg-amber-400/10 text-amber-300/90 border-amber-400/20' : 'bg-amber-100 text-amber-900 border-amber-300'
                        }`}
                        title={isEn ? 'Has linked entries' : 'خاوەنی بابەتی بەستراوە'}
                      >
                        <Link2 className="w-3 h-3 text-amber-500" />
                        <span className="tabular-nums">{isEn ? 'Linked' : 'بەستراو'}</span>
                      </span>
                    )}

                    {/* Quick AI Translate to English button (Admin in Kurdish mode, hidden if already translated) */}
                    {isAdmin && !isEn && !englishExistingIds.has(fact.id) && (
                      <button
                        type="button"
                        onClick={() => handleQuickTranslateCard(fact)}
                        disabled={isTranslating}
                        title="وەرگێڕان بۆ ئینگلیزی لە ڕێگەی AI (بە هەمان وێنە و پۆینتی نەخشە)"
                        className={`px-2 py-1 rounded-[3px] text-[10px] font-bold flex items-center gap-1 border transition-all cursor-pointer ${
                          trFeedback === 'ok'
                            ? (isDark ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' : 'bg-emerald-100 text-emerald-800 border-emerald-300')
                            : trFeedback === 'err'
                            ? (isDark ? 'bg-rose-500/20 text-rose-300 border-rose-400/40' : 'bg-rose-100 text-rose-800 border-rose-300')
                            : (isDark ? 'bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-300 border-indigo-400/40' : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-300')
                        }`}
                      >
                        {isTranslating ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : trFeedback === 'ok' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Languages className="w-3 h-3" />
                        )}
                        <span>{trFeedback === 'ok' ? 'EN ✓' : 'AI → EN'}</span>
                      </button>
                    )}

                    {isAdmin && onSendToTelegram && (
                      <button
                        type="button"
                        onClick={() => handleSendCardToTelegram(fact)}
                        disabled={isSendingTg}
                        title={
                          isEn
                            ? 'Send this topic as a message to Telegram bot subscribers'
                            : 'ناردنی ئەم بابەتە بۆ بەکارهێنەرانی بۆتی تێلیگرام'
                        }
                        className={`px-2 py-1 rounded-[3px] text-[10px] font-bold flex items-center gap-1 border transition-all cursor-pointer disabled:opacity-60 ${
                          tgFeedback === 'ok'
                            ? isDark
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                              : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : tgFeedback === 'err'
                            ? isDark
                              ? 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                              : 'bg-rose-100 text-rose-800 border-rose-300'
                            : isDark
                            ? 'bg-sky-500/15 hover:bg-sky-500/30 text-sky-300 border-sky-400/40'
                            : 'bg-sky-50 hover:bg-sky-100 text-sky-700 border-sky-300'
                        }`}
                      >
                        {isSendingTg ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : tgFeedback === 'ok' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Send className="w-3 h-3" />
                        )}
                        <span className="hidden sm:inline">
                          {tgFeedback === 'ok'
                            ? isEn
                              ? 'Sent'
                              : 'نێردرا'
                            : isEn
                            ? 'Telegram'
                            : 'تێلیگرام'}
                        </span>
                      </button>
                    )}

                    {isAdmin && onOpenEditFact && (
                      <button
                        onClick={() => onOpenEditFact(fact)}
                        title={isEn ? 'Edit entry' : 'دەستکاریکردنی ئەم دەسەڵاتە'}
                        className={`p-1.5 rounded-[3px] transition-colors cursor-pointer ${
                          isDark ? 'text-slate-400 hover:text-amber-300 hover:bg-white/[0.08]' : 'text-slate-500 hover:text-amber-800 hover:bg-slate-100'
                        }`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      onClick={() => onOpenDetail(fact)}
                      title={isEn ? 'Open full dossier' : 'بینینی تەواوی زانیاری و سەرچاوەکان'}
                      className={`px-2.5 py-1.5 rounded-[4px] text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 border ${
                        isDark
                          ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 hover:text-white border-amber-400/30'
                          : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300 shadow-xs'
                      }`}
                    >
                      <span>{isEn ? 'Details' : 'زانیاری'}</span>
                      <BookOpen className="w-3 h-3 text-amber-500" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* ================= RESPONSIVE GRID CARDS VIEW ================= */
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4">
            {displayedEntries.map((entry) => {
              const { fact, catInfo, displayImage, hasLinks } = entry;
              const isSelected = selectedFact?.id === fact.id;
              const CatIcon = getCategoryIconComponent(catInfo.id);
              const isTranslating = !!translatingIds[fact.id];
              const trFeedback = translatedFeedback[fact.id];
              const isSendingTg = !!sendingTelegramIds[fact.id];
              const tgFeedback = telegramFeedback[fact.id];

              return (
                <div
                  key={fact.id}
                  onMouseEnter={() => {
                    if (onHoverFact) onHoverFact(fact);
                  }}
                  onClick={() => onSelectFact(fact)}
                  className={`cv-card group relative rounded-[4px] p-3 sm:p-4 flex flex-col justify-between transition-[transform,background-color,border-color] duration-150 cursor-pointer text-start border ${
                    isSelected
                      ? (isDark
                          ? 'bg-amber-500/[0.12] border-amber-400/80 shadow-[0_0_30px_rgba(245,158,11,0.22)] ring-1 ring-amber-400/40 -translate-y-0.5'
                          : 'bg-amber-100/70 border-2 border-amber-500 shadow-md -translate-y-0.5')
                      : (isDark
                          ? 'bg-[#0b0f1c] hover:bg-[#101626] border-amber-500/20 hover:border-amber-400/50 shadow-xs hover:-translate-y-0.5'
                          : 'bg-white hover:bg-amber-50/40 border-slate-200 hover:border-amber-400 shadow-xs hover:-translate-y-0.5')
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <div className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-[4px] overflow-hidden shrink-0 border flex items-center justify-center shadow-md group-hover:scale-105 transition-all ${
                        isDark ? 'border-white/[0.12] bg-[#050814] group-hover:border-amber-400/60' : 'border-slate-200 bg-slate-100 group-hover:border-amber-500'
                      }`}>
                        {displayImage ? (
                          <img
                            src={getOptimizedImageUrl(displayImage, 'thumb')}
                            alt={fact.name}
                            className="w-full h-full object-cover"
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <div
                            className="w-full h-full flex items-center justify-center"
                            style={{ backgroundColor: `${catInfo.color}18` }}
                          >
                            <CatIcon className="w-5 h-5" style={{ color: getAccessibleCategoryColor(catInfo.color, isDark) }} />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3
                          className={`text-xs sm:text-[13px] font-extrabold font-heading line-clamp-1 transition-colors ${
                            isSelected
                              ? (isDark ? 'text-amber-300' : 'text-amber-900 font-black')
                              : (isDark ? 'text-slate-100 group-hover:text-amber-300' : 'text-slate-900 group-hover:text-amber-800 font-bold')
                          }`}
                        >
                          {fact.name}
                        </h3>

                        <div className="flex items-center gap-1.5 text-[11px] mt-0.5">
                          <span className="font-semibold truncate" style={{ color: getAccessibleCategoryColor(catInfo.color, isDark) }}>
                            {catInfo.name}
                          </span>
                          <span aria-hidden="true" className={isDark ? 'text-slate-600 font-mono' : 'text-slate-400 font-mono'}>·</span>
                          <span className={`font-mono tabular-nums font-bold shrink-0 ${isDark ? 'text-amber-300/90' : 'text-amber-800'}`}>
                            {fact.year || fact.century || (isEn ? 'Ancient Era' : 'سەردەمی دێرین')}
                          </span>
                        </div>

                        {fact.desc && (
                          <div className={`flex items-center gap-1 text-[10px] truncate mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                            <MapPin className="w-3 h-3 text-amber-500 shrink-0" />
                            <span className="truncate">{fact.desc}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <p className={`text-[11px] line-clamp-2 leading-relaxed font-normal ${isDark ? 'text-slate-300/85' : 'text-slate-700'}`}>
                      {fact.fullText || fact.desc}
                    </p>
                  </div>

                  {/* Card Bottom */}
                  <div className={`mt-3 pt-2 border-t flex items-center justify-between gap-2 ${
                    isDark ? 'border-amber-500/15' : 'border-slate-200'
                  }`}>
                    <div className={`flex items-center gap-2 min-w-0 text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {hasLinks && (
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[10px] font-semibold ${
                            isDark ? 'text-amber-300/90' : 'text-amber-900'
                          }`}
                          title={isEn ? 'Linked historical topics' : 'خاوەنی بابەتی پەیوەندیدارە'}
                        >
                          <Link2 className="w-3 h-3 text-amber-500" />
                          <span className="tabular-nums">
                            {formatDigits(fact.relatedFactIds?.length || 1, language)} {isEn ? 'links' : 'بەستراو'}
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isAdmin && !isEn && !englishExistingIds.has(fact.id) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleQuickTranslateCard(fact);
                          }}
                          disabled={isTranslating}
                          title="وەرگێڕان بۆ ئینگلیزی لە ڕێگەی AI"
                          className={`px-2 py-1 rounded-[3px] text-[10px] font-bold flex items-center gap-1 border transition-all cursor-pointer ${
                            trFeedback === 'ok'
                              ? (isDark ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' : 'bg-emerald-100 text-emerald-800 border-emerald-300')
                              : trFeedback === 'err'
                              ? (isDark ? 'bg-rose-500/20 text-rose-300 border-rose-400/40' : 'bg-rose-100 text-rose-800 border-rose-300')
                              : (isDark ? 'bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-300 border-indigo-400/40' : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-300')
                          }`}
                        >
                          {isTranslating ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : trFeedback === 'ok' ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Languages className="w-3 h-3" />
                          )}
                          <span>{trFeedback === 'ok' ? 'EN ✓' : 'AI → EN'}</span>
                        </button>
                      )}

                      {isAdmin && onSendToTelegram && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSendCardToTelegram(fact);
                          }}
                          disabled={isSendingTg}
                          title={
                            isEn
                              ? 'Send this topic as a message to Telegram bot subscribers'
                              : 'ناردنی ئەم بابەتە بۆ بەکارهێنەرانی بۆتی تێلیگرام'
                          }
                          className={`px-2 py-1 rounded-[3px] text-[10px] font-bold flex items-center gap-1 border transition-all cursor-pointer disabled:opacity-60 ${
                            tgFeedback === 'ok'
                              ? isDark
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                                : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : tgFeedback === 'err'
                              ? isDark
                                ? 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                                : 'bg-rose-100 text-rose-800 border-rose-300'
                              : isDark
                              ? 'bg-sky-500/15 hover:bg-sky-500/30 text-sky-300 border-sky-400/40'
                              : 'bg-sky-50 hover:bg-sky-100 text-sky-700 border-sky-300'
                          }`}
                        >
                          {isSendingTg ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : tgFeedback === 'ok' ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Send className="w-3 h-3" />
                          )}
                          <span>
                            {tgFeedback === 'ok'
                              ? isEn
                                ? 'Sent'
                                : 'نێردرا'
                              : isEn
                              ? 'Bot'
                              : 'بۆت'}
                          </span>
                        </button>
                      )}

                      {isAdmin && onOpenEditFact && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenEditFact(fact);
                          }}
                          title={isEn ? 'Edit entry' : 'دەستکاریکردنی ئەم دەسەڵاتە'}
                          className={`p-1.5 rounded-[3px] transition-colors cursor-pointer ${
                            isDark ? 'text-slate-400 hover:text-amber-300 hover:bg-white/[0.08]' : 'text-slate-500 hover:text-amber-800 hover:bg-slate-100'
                          }`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenDetail(fact);
                        }}
                        title={isEn ? 'Open full dossier' : 'بینینی تەواوی زانیاری و سەرچاوەکان'}
                        className={`px-2.5 py-1 rounded-[4px] transition-all cursor-pointer flex items-center gap-1 text-[10px] font-bold border ${
                          isDark
                            ? 'bg-white/[0.06] hover:bg-white/[0.12] text-amber-300 hover:text-white border-white/[0.08]'
                            : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300 shadow-xs'
                        }`}
                      >
                        <span>{isEn ? 'Details' : 'زانیاری'}</span>
                        <BookOpen className="w-3 h-3 text-amber-500" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Progressive Load More */}
        {visibleCount < filteredFacts.length && (
          <div className="py-6 flex flex-col items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => Math.min(prev + BATCH_SIZE * 2, filteredFacts.length))}
              className={`px-6 py-2.5 rounded-[4px] border text-xs font-bold transition-all cursor-pointer active:scale-95 shadow-md flex items-center gap-2 ${
                isDark
                  ? 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-amber-300 hover:text-white'
                  : 'bg-white hover:bg-slate-100 border-slate-300 text-amber-900 shadow-xs'
              }`}
            >
              <span>{isEn ? 'Show More' : 'نیشاندانی زیاتر'}</span>
              <span className="font-mono text-[11px] opacity-75">
                ({formatDigits(filteredFacts.length - visibleCount, language)} {isEn ? 'remaining' : 'بابەتی تر ماوە'})
              </span>
            </button>
          </div>
        )}
      </main>

      {/* Full Province Selection Modal */}
      <ProvinceSelectorModal
        isOpen={isProvinceModalOpen}
        onClose={() => setIsProvinceModalOpen(false)}
        facts={facts}
        selectedProvinceId={provinceFilter}
        onSelectProvince={(provId, prov) => {
          handleProvinceChange(provId, prov);
        }}
      />

      {/* Lazy-loaded Admin Modals (AI Studio, Location Dispersion, Date & Century Repair) */}
      {isAdmin && activeAdminModal !== null && (
        <React.Suspense fallback={null}>
          <FactsListAdminModals
            activeModal={activeAdminModal}
            onClose={() => setActiveAdminModal(null)}
            facts={facts}
            isDark={isDark}
            isEn={isEn}
            dir={dir}
            language={language}
            englishExistingIds={englishExistingIds}
            onEnglishIdsAdded={handleEnglishIdsAdded}
            onFactsLocationsFixed={onFactsLocationsFixed}
            onFactsDatesFixed={onFactsDatesFixed}
            onOpenEditFact={onOpenEditFact}
          />
        </React.Suspense>
      )}
    </div>
  );
};

export const FactsList = React.memo(FactsListInner);
