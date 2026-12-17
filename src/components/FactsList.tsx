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
  getCleanLocationLabel,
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
  Layers,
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
import { KurdistanSearchButton } from './KurdistanSearchButton';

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

  const activeCategoryObj = useMemo(
    () => localizedCategories.find((c) => c.id === categoryFilter),
    [localizedCategories, categoryFilter]
  );

  const activeProvinceLabel = useMemo(() => {
    if (provinceFilter === 'all') return isEn ? 'All Provinces' : 'هەموو پارێزگاکان';
    const found =
      provincesWithCounts.kurdistanProvinces.find((p) => p.id === provinceFilter) ||
      provincesWithCounts.outsideProvinces.find((p) => p.id === provinceFilter);
    return found ? (isEn ? found.nameEn : found.name) : provinceFilter;
  }, [provincesWithCounts, provinceFilter, isEn]);

  const activeSortLabel = useMemo(() => {
    if (sortBy === 'year_desc') return isEn ? 'Newest → Oldest' : 'ساڵ (نوێ بۆ کۆن)';
    if (sortBy === 'latest_added') return isEn ? 'Recently Added' : 'نوێترین تۆمارکراو';
    if (sortBy === 'category') return isEn ? 'By Category' : 'بەپێی پۆلێن';
    if (sortBy === 'num') return isEn ? 'Default Order' : 'ڕیزبەندیی سەرەتا';
    return isEn ? 'Oldest → Newest' : 'ساڵ (کۆن بۆ نوێ)';
  }, [sortBy, isEn]);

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
        className={`pt-11 sm:pt-12 border-b shrink-0 z-20 shadow-sm transition-colors ${
          isDark
            ? 'bg-[#070b16]/95 border-white/[0.08]'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="max-w-7xl mx-auto px-2.5 sm:px-5 lg:px-6 py-2 sm:py-3 flex flex-col gap-2">
          {/* Unified Single-Row Archive Toolbar (Heading + Start-Anchored Search | Compact Filter Strip + View Toggle + Admin) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Start Cluster: Desktop Heading + Right-Anchored Expandable Search */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="hidden sm:flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${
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
                      {isEn ? 'Archive' : 'ئەرشیف'}
                    </h2>
                    <span className={`font-mono text-xs ${isDark ? 'text-slate-600' : 'text-slate-400'}`}>·</span>
                    <span className={`text-xs font-mono tabular-nums font-bold ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                      {formatDigits(filteredFacts.length, language)} / {formatDigits(facts.length, language)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Expandable Icon-Only Search with Right-to-Left Kurdistan -> Magnifier Morph */}
              <KurdistanSearchButton
                variant="archive"
                value={searchTerm}
                onChange={setSearchTerm}
                placeholder={
                  isEn
                    ? `Search (${formatDigits(filteredFacts.length, language)})...`
                    : `گەڕان (${formatDigits(filteredFacts.length, language)})...`
                }
                openAriaLabel={isEn ? 'Search archive' : 'گەڕان لە ئەرشیف'}
                clearOrCloseTitle={searchTerm ? (isEn ? 'Clear search' : 'سڕینەوە') : isEn ? 'Close search' : 'داخستن'}
              />
            </div>

            {/* End Cluster: Compact Icon Filter Strip + View Toggle + Admin Tools */}
            <div className="flex flex-wrap items-center gap-1.5 ms-auto justify-end min-w-0">

              {/* Compact Icon-Only Strip: Category | Province | Sort (+ Clear) */}
              <div
                className={`h-8.5 p-0.5 rounded-xl border flex items-center gap-0.5 shrink-0 ${
                  isDark
                    ? 'bg-white/[0.04] border-white/[0.1]'
                    : 'bg-slate-100/90 border-slate-300 shadow-xs'
                }`}
              >
                {/* 1. Category Icon Picker */}
                <div
                  className={`relative w-7.5 h-7.5 rounded-lg flex items-center justify-center transition-colors ${
                    categoryFilter !== 'all'
                      ? isDark
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-amber-100 text-amber-900'
                      : isDark
                      ? 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                      : 'text-slate-700 hover:bg-white hover:text-slate-950'
                  }`}
                  title={
                    categoryFilter !== 'all'
                      ? `${isEn ? 'Category' : 'پۆلێن'}: ${activeCategoryObj?.name || categoryFilter}`
                      : isEn
                      ? 'Filter by category'
                      : 'فلتەر بەپێی پۆلێن'
                  }
                >
                  <Layers className={`w-3.5 h-3.5 pointer-events-none ${categoryFilter !== 'all' ? (isDark ? 'text-amber-300' : 'text-amber-800') : ''}`} />
                  {categoryFilter !== 'all' && (
                    <span className="preserve-circle absolute top-1 end-1 w-1.5 h-1.5 rounded-full bg-amber-500 pointer-events-none" />
                  )}
                  <select
                    aria-label={isEn ? 'Filter by category' : 'فلتەر بەپێی پۆلێن'}
                    value={categoryFilter}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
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

                <div className={`w-[1px] h-4 ${isDark ? 'bg-white/10' : 'bg-slate-300'}`} />

                {/* 2. Province Icon Button */}
                <button
                  type="button"
                  onClick={() => setIsProvinceModalOpen(true)}
                  className={`relative w-7.5 h-7.5 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                    provinceFilter !== 'all'
                      ? isDark
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-amber-100 text-amber-900'
                      : isDark
                      ? 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                      : 'text-slate-700 hover:bg-white hover:text-slate-950'
                  }`}
                  title={
                    provinceFilter !== 'all'
                      ? `${isEn ? 'Province' : 'پارێزگا'}: ${activeProvinceLabel}`
                      : isEn
                      ? 'Filter by province'
                      : 'فلتەر بەپێی پارێزگا'
                  }
                  aria-label={isEn ? 'Filter by province' : 'فلتەر بەپێی پارێزگا'}
                >
                  <MapPin className={`w-3.5 h-3.5 ${provinceFilter !== 'all' ? (isDark ? 'text-amber-300' : 'text-amber-800') : ''}`} />
                  {provinceFilter !== 'all' && (
                    <span className="preserve-circle absolute top-1 end-1 w-1.5 h-1.5 rounded-full bg-amber-500" />
                  )}
                </button>

                <div className={`w-[1px] h-4 ${isDark ? 'bg-white/10' : 'bg-slate-300'}`} />

                {/* 3. Sort Order Icon Picker */}
                <div
                  className={`relative w-7.5 h-7.5 rounded-lg flex items-center justify-center transition-colors ${
                    sortBy !== 'year_asc'
                      ? isDark
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-amber-100 text-amber-900'
                      : isDark
                      ? 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                      : 'text-slate-700 hover:bg-white hover:text-slate-950'
                  }`}
                  title={`${isEn ? 'Sort' : 'ڕیزبەندی'}: ${activeSortLabel}`}
                >
                  <ArrowUpDown className={`w-3.5 h-3.5 pointer-events-none ${sortBy !== 'year_asc' ? (isDark ? 'text-amber-300' : 'text-amber-800') : ''}`} />
                  {sortBy !== 'year_asc' && (
                    <span className="preserve-circle absolute top-1 end-1 w-1.5 h-1.5 rounded-full bg-amber-500 pointer-events-none" />
                  )}
                  <select
                    aria-label={isEn ? 'Sort entries' : 'ڕیزبەندی بابەتەکان'}
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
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
                  <>
                    <div className={`w-[1px] h-4 ${isDark ? 'bg-white/10' : 'bg-slate-300'}`} />
                    <button
                      type="button"
                      onClick={() => {
                        handleCategoryChange('all');
                        handleProvinceChange('all');
                        setSearchTerm('');
                      }}
                      className={`w-7 h-7.5 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                        isDark
                          ? 'text-amber-300 hover:bg-amber-500/20'
                          : 'text-amber-800 hover:bg-amber-100'
                      }`}
                      title={isEn ? 'Clear all filters' : 'پاککردنەوەی فلتەر'}
                      aria-label={isEn ? 'Clear all filters' : 'پاککردنەوەی فلتەر'}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>

              {/* Cards / List Switcher (Icon-Only) */}
              <button
                type="button"
                onClick={() => setViewMode((prev) => (prev === 'grid' ? 'list' : 'grid'))}
                className={`h-8.5 w-8.5 flex items-center justify-center rounded-xl border transition-all cursor-pointer active:scale-95 shrink-0 ${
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
                aria-label={
                  viewMode === 'grid'
                    ? isEn
                      ? 'Switch to list view'
                      : 'گۆڕین بۆ لیست'
                    : isEn
                    ? 'Switch to card grid'
                    : 'گۆڕین بۆ کارتەکان'
                }
              >
                {viewMode === 'grid' ? (
                  <List className="w-4 h-4" />
                ) : (
                  <LayoutGrid className="w-4 h-4" />
                )}
              </button>

              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={openLocationFixModal}
                    className={`h-8.5 px-2 sm:px-2.5 flex items-center gap-1 rounded-xl border font-bold text-xs shadow-sm transition-all cursor-pointer active:scale-95 ${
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
                    <Shuffle className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden lg:inline">{isEn ? 'Fix Locations' : 'چاکسازی لۆکەیشن'}</span>
                    {overlappingLocationsCount > 0 && (
                      <span className="px-1 py-0.2 rounded-md bg-amber-500 text-slate-950 font-black text-[10px] tabular-nums">
                        {formatDigits(overlappingLocationsCount, language)}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={openDateFixModal}
                    className={`h-8.5 px-2 sm:px-2.5 flex items-center gap-1 rounded-xl border font-bold text-xs shadow-sm transition-all cursor-pointer active:scale-95 ${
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
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden lg:inline">{isEn ? 'Fix Dates' : 'چاکسازی سەدە'}</span>
                    {suspiciousDatesPreviewCount > 0 && (
                      <span className="px-1 py-0.2 rounded-md bg-rose-500 text-white font-black text-[10px] tabular-nums">
                        {formatDigits(suspiciousDatesPreviewCount, language)}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={openAiStudio}
                    className="preserve-contrast h-8.5 px-2 sm:px-2.5 flex items-center gap-1 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-xs shadow-sm transition-all cursor-pointer active:scale-95"
                    title={isEn ? 'AI Translation Studio' : 'ستۆدیۆی وەرگێڕانی AI'}
                  >
                    <Languages className="w-3.5 h-3.5" />
                    <span className="hidden xl:inline">{isEn ? 'AI Studio' : 'وەرگێڕانی AI'}</span>
                  </button>

                  {onOpenSubmittedPhotos && (
                    <button
                      type="button"
                      onClick={onOpenSubmittedPhotos}
                      className={`h-8.5 px-2 flex items-center gap-1 rounded-xl font-bold text-xs border transition-all cursor-pointer active:scale-95 ${
                        isDark
                          ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-400/40'
                          : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300'
                      }`}
                      title={isEn ? 'Photo submissions' : 'وێنە نێردراوەکان'}
                    >
                      <Images className="w-3.5 h-3.5 text-amber-500" />
                      {typeof pendingSubmissionsCount === 'number' && pendingSubmissionsCount > 0 && (
                        <span className="px-1 py-0.2 rounded bg-amber-500 text-slate-950 font-black text-[10px]">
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
                        className="h-8.5 px-2 sm:px-2.5 flex items-center gap-1 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 font-extrabold text-xs shadow-xs cursor-pointer active:scale-95"
                        title={isEn ? 'Add quick photo' : 'زیادکردنی وێنە'}
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span className="hidden xl:inline">{isEn ? 'Photo' : 'وێنە'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAddFact('standard')}
                        className={`h-8.5 px-2 sm:px-2.5 flex items-center gap-1 rounded-xl border font-bold text-xs cursor-pointer active:scale-95 ${
                          isDark
                            ? 'bg-white/[0.08] hover:bg-white/[0.14] border-white/10 text-white'
                            : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-900 shadow-xs'
                        }`}
                        title={isEn ? 'Add new topic' : 'بابەتی نوێ'}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span className="hidden xl:inline">{isEn ? 'Topic' : 'بابەت'}</span>
                      </button>
                    </>
                  )}

                  {onLogoutAdmin && (
                    <button
                      type="button"
                      onClick={onLogoutAdmin}
                      className={`h-8.5 px-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        isDark
                          ? 'text-rose-300 bg-rose-950/40 hover:bg-rose-900/50 border-rose-800/40'
                          : 'text-rose-700 bg-rose-50 hover:bg-rose-100 border-rose-300'
                      }`}
                      title={isEn ? 'Exit Admin' : 'دەرچوون لە ئەدمین'}
                    >
                      <span className="hidden md:inline">{isEn ? 'Logout' : 'دەرچوون'}</span>
                      <X className="w-3.5 h-3.5 md:hidden" />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Scrollable Content Area */}
      <main onScroll={handleScroll} className="flex-1 overflow-y-auto p-2 pb-24 sm:p-5 sm:pb-24 lg:p-6 lg:pb-24 custom-scrollbar">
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
                  onClick={() => onOpenDetail(fact)}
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
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className={`relative w-20 h-20 sm:w-24 sm:h-24 rounded-[4px] overflow-hidden shrink-0 border flex items-center justify-center shadow-xs ${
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
                          <CatIcon className="w-7 h-7 sm:w-8 sm:h-8" style={{ color: getAccessibleCategoryColor(catInfo.color, isDark) }} />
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
                        <span className={isDark ? 'text-slate-600 font-mono' : 'text-slate-400 font-mono'}>·</span>
                        <span className={`truncate text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                          {getCleanLocationLabel(fact, language)}
                        </span>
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
                  onClick={() => onOpenDetail(fact)}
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
                    <div className="flex items-start gap-3">
                      <div className={`relative w-20 h-20 sm:w-24 sm:h-24 rounded-[5px] overflow-hidden shrink-0 border flex items-center justify-center shadow-md group-hover:scale-105 transition-all ${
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
                            <CatIcon className="w-7 h-7 sm:w-8 sm:h-8" style={{ color: getAccessibleCategoryColor(catInfo.color, isDark) }} />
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

                        <div className={`flex items-center gap-1 text-[10px] truncate mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                          <MapPin className="w-3 h-3 text-amber-500 shrink-0" />
                          <span className="truncate">{getCleanLocationLabel(fact, language)}</span>
                        </div>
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

                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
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
