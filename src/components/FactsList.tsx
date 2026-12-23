import React, { useState, useMemo, useEffect, useCallback, useDeferredValue } from 'react';
import { FactItem, ERAS } from '../data/kurdishHistoryData';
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
  Image as ImageIcon,
  Images,
  Globe,
  Languages,
  Loader2,
  Check,
  AlertCircle,
  Shuffle,
  Send,
  Wand2,
  SlidersHorizontal,
  ArrowRight,
  ArrowLeft,
  ChevronDown,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';

const FactsListAdminModals = React.lazy(() =>
  import('./FactsListAdminModals').then((m) => ({
    default: m.FactsListAdminModals,
  }))
);

interface Props {
  facts: FactItem[];
  isLoading?: boolean;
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
  onOpenSmartTranslator?: () => void;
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

function getFactShortEra(fact: FactItem, isEn: boolean): string {
  const era = ERAS.find((e) => e.id === fact.eraId);
  if (era) return isEn ? era.titleEn : era.title;
  return fact.eraName || '';
}

function getDisplayDateLabel(fact: FactItem, isEn: boolean, language: 'ckb' | 'en'): string {
  const raw = fact.year?.trim() || fact.century?.trim() || '';
  if (raw) return formatDigits(raw, language);
  const era = ERAS.find((e) => e.id === fact.eraId);
  if (era) return isEn ? era.rangeEn : era.range;
  return isEn ? 'Historical Period' : 'سەردەمی مێژوویی';
}

interface ArchiveCardMediaProps {
  src: string | null;
  alt: string;
  catId: string;
  catColor: string;
  catLabel: string;
  aspectClass?: string;
  isDark?: boolean;
}

const ArchiveCardMedia: React.FC<ArchiveCardMediaProps> = ({
  src,
  alt,
  catId,
  catColor,
  catLabel,
  aspectClass = 'aspect-[16/9] max-h-[148px] sm:max-h-none sm:aspect-[16/10]',
  isDark = false,
}) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const CatIcon = getCategoryIconComponent(catId);
  const optimizedSrc = src ? getOptimizedImageUrl(src, 'thumb') : null;
  const showImage = Boolean(optimizedSrc && failedSrc !== optimizedSrc);

  return (
    <div
      className={`relative w-full overflow-hidden shrink-0 ${
        isDark ? 'bg-[#211F19]' : 'bg-[#EFECE3]'
      } ${aspectClass}`}
    >
      {showImage ? (
        <img
          src={optimizedSrc!}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(optimizedSrc)}
          className="w-full h-full object-cover object-center transition-opacity duration-300 group-hover:opacity-90"
        />
      ) : (
        <div
          className={`w-full h-full flex flex-col items-center justify-center gap-1.5 px-3 text-center relative ${
            isDark ? 'bg-[#1D1B16]' : 'bg-[#F2EFE7]'
          }`}
        >
          <div
            aria-hidden="true"
            className={`absolute inset-2 border pointer-events-none ${
              isDark ? 'border-[#2E2A22]' : 'border-[#E2DBCD]'
            }`}
          />
          <CatIcon
            className="w-4 h-4 opacity-75"
            style={{ color: getAccessibleCategoryColor(catColor, isDark) }}
          />
          <span
            className={`text-[9.5px] tracking-[0.12em] uppercase font-normal truncate max-w-[85%] ${
              isDark ? 'text-[#938C7E]' : 'text-[#898477]'
            }`}
          >
            {catLabel}
          </span>
        </div>
      )}
    </div>
  );
};

const FactsListInner: React.FC<Props> = ({
  facts,
  isLoading = false,
  selectedFact,
  onSelectFact: _onSelectFact,
  onOpenDetail,
  onHoverFact,
  activeCategory,
  onSelectCategory,
  selectedProvince = 'all',
  onSelectProvince,
  isAdmin = false,
  translatedFactIds,
  onOpenAddFact,
  onOpenSmartTranslator,
  onOpenSubmittedPhotos,
  pendingSubmissionsCount,
  onOpenEditFact,
  onSendToTelegram,
  onLogoutAdmin,
  onFactsLocationsFixed,
  onFactsDatesFixed,
  initialSearchTerm,
}) => {
  const { language, isEn, dir, toggleLanguage } = useLanguage();
  const { colorMode } = useTheme();
  const isDark = colorMode === 'dark';

  const [searchTerm, setSearchTerm] = useState(initialSearchTerm || '');
  const [categoryFilter, setCategoryFilter] = useState<string>(activeCategory || 'all');
  const [provinceFilter, setProvinceFilter] = useState<string>(selectedProvince || 'all');
  const [eraFilter, setEraFilter] = useState<string>('all');
  const [yearFrom, setYearFrom] = useState<string>('');
  const [yearTo, setYearTo] = useState<string>('');
  const [isDateRangeOpen, setIsDateRangeOpen] = useState(false);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const [isProvinceModalOpen, setIsProvinceModalOpen] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('year_asc');

  useEffect(() => {
    if (typeof initialSearchTerm === 'string' && initialSearchTerm.trim().length > 0) {
      setSearchTerm(initialSearchTerm);
    }
  }, [initialSearchTerm]);

  const deferredSearchTerm = useDeferredValue(searchTerm);

  // Admin Modals & Quick Translation States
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
      setStudioNotice({ type: 'err', text: msg });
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

  useEffect(() => {
    if (activeCategory) setCategoryFilter(activeCategory);
  }, [activeCategory]);

  useEffect(() => {
    if (selectedProvince !== undefined) setProvinceFilter(selectedProvince);
  }, [selectedProvince]);

  const handleCategoryChange = (cat: string) => {
    setCategoryFilter(cat);
    if (onSelectCategory) onSelectCategory(cat);
  };

  const handleProvinceChange = (provId: string, prov?: ProvinceItem) => {
    setProvinceFilter(provId);
    if (onSelectProvince) onSelectProvince(provId, prov);
  };

  const [provinceCacheTick, setProvinceCacheTick] = useState<number>(0);

  useEffect(() => {
    const onUpdated = () => setProvinceCacheTick((t) => t + 1);
    window.addEventListener('google-province-cache-updated', onUpdated);
    return () => window.removeEventListener('google-province-cache-updated', onUpdated);
  }, []);

  const localizedCategories = useMemo(() => getUnifiedCategories(language), [language]);

  const provincesWithCounts = useMemo(
    () => getProvincesWithCounts(facts, language),
    [facts, language, provinceCacheTick]
  );

  const activeProvinceLabel = useMemo(() => {
    if (provinceFilter === 'all') return isEn ? 'Location: All' : 'شوێن: هەموو';
    const found =
      provincesWithCounts.kurdistanProvinces.find((p) => p.id === provinceFilter) ||
      provincesWithCounts.outsideProvinces.find((p) => p.id === provinceFilter);
    return found ? (isEn ? found.nameEn : found.name) : provinceFilter;
  }, [provincesWithCounts, provinceFilter, isEn]);

  // Pre-index search blobs, chronological years, categories, eras, and display images
  const indexedFacts = useMemo(() => {
    return facts.map((fact) => {
      const catInfo = getCategoryInfo(fact, language);
      const eraLabel = getFactShortEra(fact, isEn);
      const normBlob = normalizeKurdishSearchText(
        `${fact.name} ${fact.desc || ''} ${fact.fullText || ''} ${fact.additionalNotes || ''} ${fact.region || ''} ${fact.district || ''} ${fact.provinceId || ''} ${fact.eraName || ''} ${eraLabel} ${catInfo.name} ${fact.tag || ''} ${fact.year || ''} ${fact.century || ''} ${fact.num}`
      ).replace(/ه/g, 'ە');
      const hasLinks =
        (Array.isArray(fact.relatedFactIds) && fact.relatedFactIds.length > 0) ||
        typeof fact.parentFactId === 'number' ||
        (Array.isArray(fact.allyFactIds) && fact.allyFactIds.length > 0);
      return {
        fact,
        catInfo,
        eraLabel,
        chronoYear: getFactChronologicalYear(fact),
        normBlob,
        displayImage: getFactDisplayImage(fact),
        hasLinks,
      };
    });
  }, [facts, language, isEn]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: indexedFacts.length };
    indexedFacts.forEach((entry) => {
      counts[entry.catInfo.id] = (counts[entry.catInfo.id] || 0) + 1;
    });
    return counts;
  }, [indexedFacts]);

  const eraCounts = useMemo(() => {
    const counts: Record<string, number> = { all: indexedFacts.length };
    indexedFacts.forEach((entry) => {
      const key = String(entry.fact.eraId || '');
      if (key) counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [indexedFacts]);

  const parsedYearFrom = useMemo(() => {
    const trimmed = yearFrom.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  }, [yearFrom]);

  const parsedYearTo = useMemo(() => {
    const trimmed = yearTo.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  }, [yearTo]);

  const filteredEntries = useMemo(() => {
    let list = indexedFacts;

    if (eraFilter && eraFilter !== 'all') {
      const targetEra = Number(eraFilter);
      list = list.filter((entry) => entry.fact.eraId === targetEra);
    }

    if (categoryFilter && categoryFilter !== 'all') {
      list = list.filter((entry) => entry.catInfo.id === categoryFilter);
    }

    if (provinceFilter && provinceFilter !== 'all') {
      const matchingFactsSet = new Set(filterFactsByProvince(facts, provinceFilter).map((f) => f.id));
      list = list.filter((entry) => matchingFactsSet.has(entry.fact.id));
    }

    if (parsedYearFrom !== null) {
      list = list.filter((entry) => entry.chronoYear >= parsedYearFrom);
    }

    if (parsedYearTo !== null) {
      list = list.filter((entry) => entry.chronoYear <= parsedYearTo);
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
        return a.fact.num - b.fact.num;
      }
      if (sortBy === 'category') {
        const comp = a.catInfo.name.localeCompare(b.catInfo.name, isEn ? 'en' : 'ckb');
        if (comp !== 0) return comp;
        return a.chronoYear - b.chronoYear;
      }
      return a.fact.num - b.fact.num;
    });
  }, [
    indexedFacts,
    facts,
    eraFilter,
    categoryFilter,
    provinceFilter,
    parsedYearFrom,
    parsedYearTo,
    deferredSearchTerm,
    sortBy,
    provinceCacheTick,
    isEn,
  ]);

  const INITIAL_BATCH = 24;
  const BATCH_SIZE = 24;
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_BATCH);

  useEffect(() => {
    setVisibleCount(INITIAL_BATCH);
  }, [eraFilter, categoryFilter, provinceFilter, parsedYearFrom, parsedYearTo, deferredSearchTerm, sortBy, language]);

  const displayedEntries = useMemo(
    () => filteredEntries.slice(0, visibleCount),
    [filteredEntries, visibleCount]
  );

  const handleScroll = (e: React.UIEvent<HTMLElement>) => {
    const target = e.currentTarget;
    if (target.scrollTop + target.clientHeight >= target.scrollHeight - 400) {
      if (visibleCount < filteredEntries.length) {
        setVisibleCount((prev) => Math.min(prev + BATCH_SIZE, filteredEntries.length));
      }
    }
  };

  const activeFilterCount =
    (eraFilter !== 'all' ? 1 : 0) +
    (categoryFilter !== 'all' ? 1 : 0) +
    (provinceFilter !== 'all' ? 1 : 0) +
    (parsedYearFrom !== null || parsedYearTo !== null ? 1 : 0) +
    (sortBy !== 'year_asc' ? 1 : 0);

  const isAnyFilterActive =
    eraFilter !== 'all' ||
    categoryFilter !== 'all' ||
    provinceFilter !== 'all' ||
    parsedYearFrom !== null ||
    parsedYearTo !== null ||
    searchTerm.trim().length > 0;

  const resetAllFilters = () => {
    setEraFilter('all');
    handleCategoryChange('all');
    handleProvinceChange('all');
    setYearFrom('');
    setYearTo('');
    setSortBy('year_asc');
    setSearchTerm('');
  };

  const ExploreArrow = isEn ? ArrowRight : ArrowLeft;
  const serifClass = isEn ? "font-['Noto_Serif',_'Playfair_Display',_Georgia,_serif]" : 'font-sans';

  const t = isDark
    ? {
        page: 'bg-[#12110E] text-[#EFEAE0]',
        surface: 'bg-[#191713]',
        surfaceAlt: 'bg-[#12110E]',
        rowHover: 'hover:bg-[#211F19]',
        rowSelected: 'bg-[#26231B]',
        border: 'border-[#2E2A22]',
        borderSoft: 'border-[#383329]',
        borderHover: 'hover:border-[#524A3B]',
        divide: 'divide-[#2E2A22]',
        heading: 'text-[#EFEAE0]',
        body: 'text-[#C5BEB0]',
        muted: 'text-[#938C7E]',
        dot: 'text-[#4F493E]',
        accent: 'text-[#C9A05B]',
        accentHover: 'hover:text-[#C9A05B]',
        groupHoverAccent: 'group-hover:text-[#C9A05B]',
        accentFocus: 'focus:border-[#C9A05B]/75',
        accentOutline: 'focus-visible:outline-[#C9A05B]',
        accentActive: 'border-[#C9A05B]/55 bg-[#2A2419] text-[#E0BE80]',
        accentBorderHover: 'hover:border-[#C9A05B]/60',
        controlIdle: 'border-[#2E2A22] bg-[#191713] text-[#C5BEB0] hover:border-[#4A4336]',
        option: 'bg-[#191713] text-[#EFEAE0]',
        input: 'border-[#383329] bg-[#191713] text-[#EFEAE0] placeholder:text-[#7A7365] focus:border-[#C9A05B]/75',
        inputAlt: 'border-[#383329] bg-[#12110E] text-[#EFEAE0] focus:border-[#C9A05B]',
        adminBtn: 'border-[#383329] bg-[#191713] text-[#C5BEB0] hover:border-[#C9A05B]/60',
        ok: 'text-emerald-300',
        err: 'text-rose-300',
        noticeOk: 'bg-emerald-950/45 border-emerald-500/35 text-emerald-200',
        noticeErr: 'bg-rose-950/45 border-rose-500/35 text-rose-200',
        logoutHover: 'hover:bg-rose-950/40',
      }
    : {
        page: 'bg-[#F7F5EF] text-[#292821]',
        surface: 'bg-[#FCFBF8]',
        surfaceAlt: 'bg-[#F7F5EF]',
        rowHover: 'hover:bg-[#F7F4EC]',
        rowSelected: 'bg-[#F4EFE4]',
        border: 'border-[#E8E2D6]',
        borderSoft: 'border-[#E5DFD3]',
        borderHover: 'hover:border-[#CFC5B2]',
        divide: 'divide-[#E8E2D6]',
        heading: 'text-[#292821]',
        body: 'text-[#5E5A4F]',
        muted: 'text-[#898477]',
        dot: 'text-[#C8C1B3]',
        accent: 'text-[#A47B43]',
        accentHover: 'hover:text-[#A47B43]',
        groupHoverAccent: 'group-hover:text-[#A47B43]',
        accentFocus: 'focus:border-[#A47B43]/70',
        accentOutline: 'focus-visible:outline-[#A47B43]',
        accentActive: 'border-[#A47B43]/55 bg-[#F2ECE0] text-[#7D5C2F]',
        accentBorderHover: 'hover:border-[#A47B43]/60',
        controlIdle: 'border-[#E8E2D6] bg-[#FCFBF8] text-[#565348] hover:border-[#CFC5B2]',
        option: 'bg-[#FCFBF8] text-[#292821]',
        input: 'border-[#E5DFD3] bg-[#FCFBF8] text-[#292821] placeholder:text-[#9A9488] focus:border-[#A47B43]/70',
        inputAlt: 'border-[#E5DFD3] bg-[#F7F5EF] text-[#292821] focus:border-[#A47B43]',
        adminBtn: 'border-[#E5DFD3] bg-[#FCFBF8] text-[#565348] hover:border-[#A47B43]/60',
        ok: 'text-emerald-700',
        err: 'text-rose-700',
        noticeOk: 'bg-emerald-50 border-emerald-200 text-emerald-900',
        noticeErr: 'bg-rose-50 border-rose-200 text-rose-900',
        logoutHover: 'hover:bg-rose-50',
      };

  return (
    <div
      dir={dir}
      className={`flex flex-col h-full w-full text-start overflow-hidden overflow-x-hidden font-sans transition-colors ${t.page}`}
    >
      {/* Main Scrollable Archive Canvas */}
      <main
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar pt-11 sm:pt-12 pb-16 sm:pb-18"
      >
        <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6">
          {/* ================= DELICATE ARCHIVE INTRODUCTION ================= */}
          <header className={`pt-3.5 sm:pt-5 pb-3 sm:pb-4 border-b ${t.border}`}>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1.5 sm:gap-4">
              <div className="min-w-0 space-y-0.5">
                <h1
                  className={`text-[18px] sm:text-[21px] font-medium tracking-[0.01em] leading-snug ${t.heading} ${serifClass}`}
                >
                  {isEn ? 'Historical Archive' : 'ئەرشیفی مێژوویی'}
                </h1>
                <p className={`text-[11px] sm:text-[12px] font-normal leading-relaxed ${t.muted}`}>
                  {isEn
                    ? 'A curated chronicle of Kurdish civilizations, dynasties, scholars, fortresses, and historical events.'
                    : 'تۆمارێکی ڕێکخراو لە شارستانیەت، میرنشین، زانایان، قەڵا و ڕووداوە مێژووییەکانی کوردستان.'}
                </p>
              </div>

              <div className={`flex items-center gap-3 shrink-0 text-[10.5px] sm:text-[11px] tabular-nums ${t.muted}`}>
                <span>
                  <span className={`${t.heading} font-medium`}>
                    {formatDigits(filteredEntries.length, language)}
                  </span>
                  <span className="mx-1 opacity-50">/</span>
                  <span>{formatDigits(facts.length, language)}</span>
                  <span className="ms-1">{isEn ? 'entries' : 'تۆمار'}</span>
                </span>
              </div>
            </div>
          </header>

          {/* ================= COMPACT SEARCH & FILTERS ================= */}
          <section
            aria-label={isEn ? 'Search and filter archive' : 'گەڕان و فلتەری ئەرشیف'}
            className={`py-2.5 sm:py-3 border-b space-y-2 ${t.border}`}
          >
            {/* Primary Row: Thin Search + Mobile Filter Toggle */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <div className="relative flex-1 min-w-0">
                <Search
                  className={`w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none ${t.muted}`}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Search names, civilizations, locations, dates...'
                      : 'گەڕان بەدوای ناو، شارستانیەت، شوێن یان مێژوو...'
                  }
                  aria-label={isEn ? 'Search historical archive' : 'گەڕان لە ئەرشیفی مێژوویی'}
                  className={`bare-input w-full h-8.5 ps-8 pe-7 rounded-[2px] border text-[12px] font-normal focus:outline-none transition-colors ${t.input}`}
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    aria-label={isEn ? 'Clear search' : 'سڕینەوەی گەڕان'}
                    className={`w-6 h-6 flex items-center justify-center absolute top-1/2 -translate-y-1/2 end-1 cursor-pointer ${t.muted} ${isDark ? 'hover:text-[#EFEAE0]' : 'hover:text-[#292821]'}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Mobile Expandable Filter Toggle */}
              <button
                type="button"
                onClick={() => setIsMobileFiltersOpen((v) => !v)}
                aria-expanded={isMobileFiltersOpen}
                className={`md:hidden h-8.5 px-2.5 rounded-[2px] border text-[11px] font-normal inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                  isMobileFiltersOpen || activeFilterCount > 0
                    ? t.accentActive
                    : `${t.borderSoft} ${t.surface} ${t.heading}`
                }`}
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>{isEn ? 'Filters' : 'فلتەر'}</span>
                {activeFilterCount > 0 && (
                  <span className="tabular-nums">({formatDigits(activeFilterCount, language)})</span>
                )}
              </button>
            </div>

            {/* Desktop Minimal Filter Row */}
            <div className="hidden md:flex flex-wrap items-center gap-2">
              <div className="relative">
                <select
                  aria-label={isEn ? 'Historical period' : 'سەردەمی مێژوویی'}
                  value={eraFilter}
                  onChange={(e) => setEraFilter(e.target.value)}
                  className={`bare-input h-7.5 ps-2.5 pe-6 rounded-[2px] border text-[11px] font-normal appearance-none cursor-pointer focus:outline-none transition-colors ${
                    eraFilter !== 'all' ? t.accentActive : t.controlIdle
                  }`}
                >
                  <option value="all" className={t.option}>
                    {isEn ? 'Period: All' : 'سەردەم: هەموو'} ({formatDigits(facts.length, language)})
                  </option>
                  {ERAS.map((era) => (
                    <option key={era.id} value={String(era.id)} className={t.option}>
                      {isEn ? era.titleEn : era.title} ({formatDigits(eraCounts[String(era.id)] || 0, language)})
                    </option>
                  ))}
                </select>
                <ChevronDown className={`w-3 h-3 absolute top-1/2 -translate-y-1/2 end-1.5 pointer-events-none ${t.muted}`} />
              </div>

              <div className="relative">
                <select
                  aria-label={isEn ? 'Category' : 'پۆلێن'}
                  value={categoryFilter}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className={`bare-input h-7.5 ps-2.5 pe-6 rounded-[2px] border text-[11px] font-normal appearance-none cursor-pointer focus:outline-none transition-colors ${
                    categoryFilter !== 'all' ? t.accentActive : t.controlIdle
                  }`}
                >
                  <option value="all" className={t.option}>
                    {isEn ? 'Category: All' : 'پۆلێن: هەموو'} ({formatDigits(facts.length, language)})
                  </option>
                  {localizedCategories
                    .filter((c) => c.id !== 'all')
                    .map((cat) => (
                      <option key={cat.id} value={cat.id} className={t.option}>
                        {cat.name} ({formatDigits(categoryCounts[cat.id] || 0, language)})
                      </option>
                    ))}
                </select>
                <ChevronDown className={`w-3 h-3 absolute top-1/2 -translate-y-1/2 end-1.5 pointer-events-none ${t.muted}`} />
              </div>

              <button
                type="button"
                onClick={() => setIsProvinceModalOpen(true)}
                className={`h-7.5 px-2.5 rounded-[2px] border inline-flex items-center gap-1.5 text-[11px] font-normal cursor-pointer transition-colors ${
                  provinceFilter !== 'all' ? t.accentActive : t.controlIdle
                }`}
              >
                <MapPin className={`w-3 h-3 ${t.accent}`} />
                <span className="truncate max-w-[140px]">{activeProvinceLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsDateRangeOpen((v) => !v)}
                aria-expanded={isDateRangeOpen}
                className={`h-7.5 px-2.5 rounded-[2px] border inline-flex items-center gap-1.5 text-[11px] font-normal cursor-pointer transition-colors ${
                  parsedYearFrom !== null || parsedYearTo !== null || isDateRangeOpen
                    ? t.accentActive
                    : t.controlIdle
                }`}
              >
                <Calendar className={`w-3 h-3 ${t.accent}`} />
                <span>
                  {parsedYearFrom !== null || parsedYearTo !== null
                    ? `${yearFrom || '…'}–${yearTo || '…'}`
                    : isEn
                    ? 'Dates'
                    : 'ماوەی ساڵ'}
                </span>
              </button>

              <div className="relative ms-auto">
                <select
                  aria-label={isEn ? 'Sort entries' : 'ڕیزبەندی'}
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className={`bare-input h-7.5 ps-2.5 pe-6 rounded-[2px] border text-[11px] font-normal appearance-none cursor-pointer focus:outline-none transition-colors ${t.controlIdle}`}
                >
                  <option value="year_asc" className={t.option}>
                    {isEn ? 'Sort: Oldest first' : 'ڕیزبەندی: کۆن بۆ نوێ'}
                  </option>
                  <option value="year_desc" className={t.option}>
                    {isEn ? 'Sort: Newest first' : 'ڕیزبەندی: نوێ بۆ کۆن'}
                  </option>
                  <option value="latest_added" className={t.option}>
                    {isEn ? 'Sort: Recently added' : 'ڕیزبەندی: نوێترین'}
                  </option>
                  <option value="category" className={t.option}>
                    {isEn ? 'Sort: Category' : 'ڕیزبەندی: پۆلێن'}
                  </option>
                  <option value="num" className={t.option}>
                    {isEn ? 'Sort: Archive no.' : 'ڕیزبەندی: ژمارە'}
                  </option>
                </select>
                <ChevronDown className={`w-3 h-3 absolute top-1/2 -translate-y-1/2 end-1.5 pointer-events-none ${t.muted}`} />
              </div>

              {isAnyFilterActive && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className={`text-[11px] font-normal underline underline-offset-4 cursor-pointer px-1 transition-colors ${t.muted} ${t.accentHover}`}
                >
                  {isEn ? 'Clear' : 'پاککردنەوە'}
                </button>
              )}
            </div>

            {/* Expandable Desktop Date Range */}
            {isDateRangeOpen && (
              <div className={`hidden md:flex flex-wrap items-center gap-2.5 px-3 py-2 border rounded-[2px] ${t.border} ${t.surface}`}>
                <span className={`text-[11px] ${t.muted}`}>
                  {isEn ? 'Year range (negative for BCE):' : 'مەودای ساڵ (بۆ پ.ز نیشانەی - دابنێ):'}
                </span>
                <input
                  type="number"
                  value={yearFrom}
                  onChange={(e) => setYearFrom(e.target.value)}
                  placeholder={isEn ? 'From' : 'لە'}
                  aria-label={isEn ? 'From year' : 'لە ساڵی'}
                  className={`bare-input w-24 h-7 px-2 border rounded-[2px] text-[11px] tabular-nums focus:outline-none ${t.inputAlt}`}
                />
                <span className={`text-[11px] ${t.muted}`}>—</span>
                <input
                  type="number"
                  value={yearTo}
                  onChange={(e) => setYearTo(e.target.value)}
                  placeholder={isEn ? 'To' : 'تا'}
                  aria-label={isEn ? 'To year' : 'تا ساڵی'}
                  className={`bare-input w-24 h-7 px-2 border rounded-[2px] text-[11px] tabular-nums focus:outline-none ${t.inputAlt}`}
                />
                {(yearFrom || yearTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setYearFrom('');
                      setYearTo('');
                    }}
                    className={`text-[11px] hover:underline underline-offset-4 cursor-pointer ${t.accent}`}
                  >
                    {isEn ? 'Reset' : 'سڕینەوە'}
                  </button>
                )}
              </div>
            )}

            {/* Simple Inline Expandable Mobile Filter Panel */}
            {isMobileFiltersOpen && (
              <div className={`md:hidden p-3 border rounded-[2px] space-y-2.5 ${t.border} ${t.surface}`}>
                <div className="grid grid-cols-1 gap-2">
                  <select
                    aria-label={isEn ? 'Historical period' : 'سەردەمی مێژوویی'}
                    value={eraFilter}
                    onChange={(e) => setEraFilter(e.target.value)}
                    className={`bare-input w-full h-8 px-2.5 border rounded-[2px] text-[11px] focus:outline-none ${t.inputAlt}`}
                  >
                    <option value="all" className={t.option}>
                      {isEn ? 'All Periods' : 'هەموو سەردەمەکان'} ({formatDigits(facts.length, language)})
                    </option>
                    {ERAS.map((era) => (
                      <option key={era.id} value={String(era.id)} className={t.option}>
                        {isEn ? era.titleEn : era.title} ({formatDigits(eraCounts[String(era.id)] || 0, language)})
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label={isEn ? 'Category' : 'پۆلێن'}
                    value={categoryFilter}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className={`bare-input w-full h-8 px-2.5 border rounded-[2px] text-[11px] focus:outline-none ${t.inputAlt}`}
                  >
                    <option value="all" className={t.option}>
                      {isEn ? 'All Categories' : 'هەموو پۆلێنەکان'} ({formatDigits(facts.length, language)})
                    </option>
                    {localizedCategories
                      .filter((c) => c.id !== 'all')
                      .map((cat) => (
                        <option key={cat.id} value={cat.id} className={t.option}>
                          {cat.name} ({formatDigits(categoryCounts[cat.id] || 0, language)})
                        </option>
                      ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setIsProvinceModalOpen(true)}
                    className={`w-full h-8 px-2.5 border rounded-[2px] flex items-center justify-between text-[11px] cursor-pointer ${t.inputAlt}`}
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <MapPin className={`w-3 h-3 ${t.accent}`} />
                      <span className="truncate">{activeProvinceLabel}</span>
                    </span>
                    <span className={t.accent}>{isEn ? 'Select' : 'هەڵبژاردن'}</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={yearFrom}
                      onChange={(e) => setYearFrom(e.target.value)}
                      placeholder={isEn ? 'From year' : 'لە ساڵی'}
                      className={`bare-input h-8 px-2.5 border rounded-[2px] text-[11px] tabular-nums focus:outline-none ${t.inputAlt}`}
                    />
                    <input
                      type="number"
                      value={yearTo}
                      onChange={(e) => setYearTo(e.target.value)}
                      placeholder={isEn ? 'To year' : 'تا ساڵی'}
                      className={`bare-input h-8 px-2.5 border rounded-[2px] text-[11px] tabular-nums focus:outline-none ${t.inputAlt}`}
                    />
                  </div>

                  <select
                    aria-label={isEn ? 'Sort order' : 'ڕیزبەندی'}
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className={`bare-input w-full h-8 px-2.5 border rounded-[2px] text-[11px] focus:outline-none ${t.inputAlt}`}
                  >
                    <option value="year_asc" className={t.option}>{isEn ? 'Oldest → Newest' : 'کۆن بۆ نوێ'}</option>
                    <option value="year_desc" className={t.option}>{isEn ? 'Newest → Oldest' : 'نوێ بۆ کۆن'}</option>
                    <option value="latest_added" className={t.option}>{isEn ? 'Recently Added' : 'نوێترین'}</option>
                    <option value="category" className={t.option}>{isEn ? 'By Category' : 'بەپێی پۆلێن'}</option>
                    <option value="num" className={t.option}>{isEn ? 'Archive Order' : 'ژمارەی ئەرشیف'}</option>
                  </select>
                </div>

                {isAnyFilterActive && (
                  <div className="flex justify-end pt-0.5">
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className={`text-[11px] underline underline-offset-4 cursor-pointer ${t.accent}`}
                    >
                      {isEn ? 'Clear all filters' : 'پاککردنەوەی فلتەرەکان'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Admin-Only Quiet Strip */}
            {isAdmin && (
              <div className={`pt-2 border-t flex flex-wrap items-center gap-1.5 ${t.border}`}>
                <span className={`text-[9.5px] uppercase tracking-[0.14em] me-1 ${t.muted}`}>
                  {isEn ? 'Admin' : 'ئەدمین'}
                </span>

                <button
                  type="button"
                  onClick={openLocationFixModal}
                  className={`h-6.5 px-2 rounded-[2px] border text-[10.5px] inline-flex items-center gap-1 cursor-pointer ${t.adminBtn}`}
                >
                  <Shuffle className="w-3 h-3" />
                  <span>{isEn ? 'Locations' : 'لۆکەیشن'}</span>
                  {overlappingLocationsCount > 0 && (
                    <span className={`${t.accent} tabular-nums`}>({formatDigits(overlappingLocationsCount, language)})</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={openDateFixModal}
                  className={`h-6.5 px-2 rounded-[2px] border text-[10.5px] inline-flex items-center gap-1 cursor-pointer ${t.adminBtn}`}
                >
                  <Calendar className="w-3 h-3" />
                  <span>{isEn ? 'Dates' : 'سەدە'}</span>
                  {suspiciousDatesPreviewCount > 0 && (
                    <span className={`${t.err} tabular-nums`}>({formatDigits(suspiciousDatesPreviewCount, language)})</span>
                  )}
                </button>

                {onOpenSmartTranslator && (
                  <button
                    type="button"
                    onClick={onOpenSmartTranslator}
                    className={`h-6.5 px-2 rounded-[2px] border text-[10.5px] inline-flex items-center gap-1 cursor-pointer ${t.accentActive}`}
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>{isEn ? 'Smart AI' : 'وەرگێڕی زیرەک'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={openAiStudio}
                  className={`h-6.5 px-2 rounded-[2px] border text-[10.5px] inline-flex items-center gap-1 cursor-pointer ${t.adminBtn}`}
                >
                  <Languages className="w-3 h-3" />
                  <span>{isEn ? 'AI Studio' : 'وەرگێڕان'}</span>
                </button>

                {onOpenSubmittedPhotos && (
                  <button
                    type="button"
                    onClick={onOpenSubmittedPhotos}
                    className={`h-6.5 px-2 rounded-[2px] border text-[10.5px] inline-flex items-center gap-1 cursor-pointer ${t.adminBtn}`}
                  >
                    <Images className="w-3 h-3" />
                    <span>{isEn ? 'Photos' : 'وێنەکان'}</span>
                    {typeof pendingSubmissionsCount === 'number' && pendingSubmissionsCount > 0 && (
                      <span className={`${t.accent} tabular-nums`}>({formatDigits(pendingSubmissionsCount, language)})</span>
                    )}
                  </button>
                )}

                {onOpenAddFact && (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenAddFact('photo_only')}
                      className={`h-6.5 px-2 rounded-[2px] border text-[10.5px] inline-flex items-center gap-1 cursor-pointer ${t.adminBtn}`}
                    >
                      <ImageIcon className="w-3 h-3" />
                      <span>{isEn ? 'Photo' : 'وێنە'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAddFact('standard')}
                      className={`h-6.5 px-2 rounded-[2px] border text-[10.5px] inline-flex items-center gap-1 cursor-pointer ${t.adminBtn}`}
                    >
                      <Plus className="w-3 h-3" />
                      <span>{isEn ? 'Entry' : 'بابەت'}</span>
                    </button>
                  </>
                )}

                {onLogoutAdmin && (
                  <button
                    type="button"
                    onClick={onLogoutAdmin}
                    className={`h-6.5 px-2 ms-auto rounded-[2px] border text-[10.5px] cursor-pointer ${t.borderSoft} ${t.err} ${t.logoutHover}`}
                  >
                    {isEn ? 'Logout' : 'دەرچوون'}
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Notice Banner */}
          {activeAdminModal !== 'ai' && studioNotice && (
            <div
              role="status"
              className={`mt-3 px-3 py-2 text-[11px] flex items-center justify-between gap-2 border rounded-[2px] ${
                studioNotice.type === 'ok' ? t.noticeOk : t.noticeErr
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                {studioNotice.type === 'ok' ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{studioNotice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setStudioNotice(null)}
                className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                aria-label={isEn ? 'Dismiss notice' : 'داخستن'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* ================= COLLECTION ENTRIES ================= */}
          <section className="pt-4 sm:pt-5" aria-label={isEn ? 'Historical records' : 'تۆمارە مێژووییەکان'}>
            {isLoading && facts.length === 0 ? (
              <div className={`py-14 px-4 text-center border rounded-[2px] ${t.border} ${t.surface}`}>
                <Loader2 className={`w-5 h-5 mx-auto mb-3 animate-spin ${t.accent}`} />
                <p className={`text-[12px] font-normal ${t.muted}`}>
                  {isEn ? 'Loading historical archive...' : 'لە بارکردنی ئەرشیفی مێژوویی...'}
                </p>
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className={`py-14 px-4 text-center border rounded-[2px] ${t.border} ${t.surface}`}>
                {isEn && facts.length === 0 ? (
                  <Globe className={`w-5 h-5 mx-auto mb-3 ${t.accent}`} />
                ) : (
                  <Search className={`w-5 h-5 mx-auto mb-3 ${t.accent}`} />
                )}
                <h2 className={`text-sm sm:text-base font-medium ${t.heading} ${serifClass}`}>
                  {isEn && facts.length === 0
                    ? 'English Archive is Currently Empty'
                    : isEn
                    ? 'No matching entries found'
                    : 'هیچ تۆمارێک نەدۆزرایەوە'}
                </h2>
                <p className={`text-[11.5px] mt-1.5 max-w-sm mx-auto leading-relaxed ${t.muted}`}>
                  {isEn && facts.length === 0
                    ? isAdmin
                      ? 'Use the AI Translator Studio to translate Kurdish entries into English or add an entry manually.'
                      : 'The English edition is being curated. Switch to Kurdish Sorani in the meantime.'
                    : isEn
                    ? 'Try adjusting the filters, widening the year range, or clearing your search.'
                    : 'دەتوانیت فلتەرەکان بگۆڕیت یان وشەی گەڕانەکە پاک بکەیتەوە.'}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                  {isEn && facts.length === 0 && isAdmin && (
                    <button
                      type="button"
                      onClick={openAiStudio}
                      className={`h-8 px-3 border text-[11px] rounded-[2px] cursor-pointer ${t.accentActive}`}
                    >
                      Open AI Studio
                    </button>
                  )}
                  {isEn && facts.length === 0 && isAdmin && onOpenAddFact && (
                    <button
                      type="button"
                      onClick={() => onOpenAddFact('standard')}
                      className={`h-8 px-3 border text-[11px] rounded-[2px] cursor-pointer ${t.border} ${t.surface} ${t.heading}`}
                    >
                      Add English Topic
                    </button>
                  )}
                  {isEn && facts.length === 0 && (
                    <button
                      type="button"
                      onClick={toggleLanguage}
                      className={`h-8 px-3 border text-[11px] rounded-[2px] cursor-pointer ${t.border} ${t.surface} ${t.accent}`}
                    >
                      کوردی سۆرانی
                    </button>
                  )}
                  {isAnyFilterActive && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className={`h-8 px-3.5 border text-[11px] rounded-[2px] cursor-pointer ${t.accentActive}`}
                    >
                      {isEn ? 'Clear filters' : 'پاککردنەوەی فلتەر'}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              /* ================= DELICATE ACADEMIC LEDGER LIST ================= */
              <div className={`border-t border-b divide-y ${t.border} ${t.divide} ${t.surface}`}>
                {displayedEntries.map((entry) => {
                  const { fact, catInfo, displayImage, hasLinks } = entry;
                  const isSelected = selectedFact?.id === fact.id;
                  const isTranslating = !!translatingIds[fact.id];
                  const trFeedback = translatedFeedback[fact.id];
                  const isSendingTg = !!sendingTelegramIds[fact.id];
                  const tgFeedback = telegramFeedback[fact.id];
                  const dateLabel = getDisplayDateLabel(fact, isEn, language);

                  return (
                    <article
                      key={fact.id}
                      role="button"
                      tabIndex={0}
                      onMouseEnter={() => onHoverFact?.(fact)}
                      onClick={() => onOpenDetail(fact)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onOpenDetail(fact);
                        }
                      }}
                      className={`group flex items-start gap-3 sm:gap-4 p-2.5 sm:p-3 transition-colors cursor-pointer focus-visible:outline-1 ${t.accentOutline} ${
                        isSelected ? t.rowSelected : t.rowHover
                      }`}
                    >
                      <div className={`w-20 sm:w-28 shrink-0 border ${t.border}`}>
                        <ArchiveCardMedia
                          src={displayImage}
                          alt={fact.name}
                          catId={catInfo.id}
                          catColor={catInfo.color}
                          catLabel={catInfo.name}
                          aspectClass="aspect-[4/3]"
                          isDark={isDark}
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-1.5 text-[10px]">
                          <span className={`${t.accent} tracking-[0.06em] uppercase`}>{catInfo.name}</span>
                          <span aria-hidden="true" className={t.dot}>·</span>
                          <span className={`${t.muted} tabular-nums`}>{dateLabel}</span>
                        </div>

                        <h2
                          className={`text-[13.5px] sm:text-[14.5px] font-medium leading-snug line-clamp-1 transition-colors ${serifClass} ${
                            isSelected ? t.accent : `${t.heading} ${t.groupHoverAccent}`
                          }`}
                        >
                          {fact.name}
                        </h2>

                        <p className={`text-[11px] sm:text-[11.5px] font-normal leading-relaxed line-clamp-1 sm:line-clamp-2 ${t.body}`}>
                          {fact.desc || fact.fullText}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <span className={`inline-flex items-center gap-1 text-[10px] min-w-0 ${t.muted}`}>
                            <MapPin className={`w-2.5 h-2.5 shrink-0 ${t.accent}`} />
                            <span className="truncate">{getCleanLocationLabel(fact, language)}</span>
                            {hasLinks && (
                              <span className="inline-flex items-center gap-0.5 ms-2 tabular-nums">
                                <Link2 className="w-2.5 h-2.5" />
                                {formatDigits(fact.relatedFactIds?.length || 1, language)}
                              </span>
                            )}
                          </span>

                          <div
                            className="flex items-center gap-1.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {isAdmin && !isEn && !englishExistingIds.has(fact.id) && (
                              <button
                                type="button"
                                onClick={() => handleQuickTranslateCard(fact)}
                                disabled={isTranslating}
                                title="AI → EN"
                                className={`h-6 px-1.5 border rounded-[2px] text-[9.5px] cursor-pointer ${t.borderSoft} ${
                                  trFeedback === 'ok'
                                    ? t.ok
                                    : trFeedback === 'err'
                                    ? t.err
                                    : t.muted
                                }`}
                              >
                                {isTranslating ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : 'AI→EN'}
                              </button>
                            )}
                            {isAdmin && onSendToTelegram && (
                              <button
                                type="button"
                                onClick={() => handleSendCardToTelegram(fact)}
                                disabled={isSendingTg}
                                title={isEn ? 'Telegram' : 'تێلیگرام'}
                                className={`h-6 w-6 border rounded-[2px] inline-flex items-center justify-center cursor-pointer ${t.borderSoft} ${
                                  tgFeedback === 'ok'
                                    ? t.ok
                                    : tgFeedback === 'err'
                                    ? t.err
                                    : t.muted
                                }`}
                              >
                                {isSendingTg ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Send className="w-2.5 h-2.5" />}
                              </button>
                            )}
                            {isAdmin && onOpenEditFact && (
                              <button
                                type="button"
                                onClick={() => onOpenEditFact(fact)}
                                title={isEn ? 'Edit' : 'دەستکاری'}
                                className={`h-6 w-6 border rounded-[2px] inline-flex items-center justify-center cursor-pointer ${t.borderSoft} ${t.muted} ${t.accentHover}`}
                              >
                                <Edit3 className="w-2.5 h-2.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenDetail(fact)}
                              className={`inline-flex items-center gap-1 text-[10.5px] group-hover:underline underline-offset-4 cursor-pointer ${t.accent}`}
                            >
                              <span>{isEn ? 'Read' : 'خوێندنەوە'}</span>
                              <ExploreArrow className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Subtle Load More */}
            {visibleCount < filteredEntries.length && (
              <div className="pt-6 pb-2 flex justify-center">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((prev) => Math.min(prev + BATCH_SIZE * 2, filteredEntries.length))
                  }
                  className={`h-8.5 px-5 rounded-[2px] border text-[11px] font-normal inline-flex items-center gap-2 cursor-pointer transition-colors ${t.borderSoft} ${t.surface} ${t.accentBorderHover} ${t.accent}`}
                >
                  <span>{isEn ? 'Load more entries' : 'پیشاندانی تۆماری زیاتر'}</span>
                  <span className={`text-[10px] tabular-nums ${t.muted}`}>
                    ({formatDigits(filteredEntries.length - visibleCount, language)})
                  </span>
                </button>
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Province Selection Modal */}
      <ProvinceSelectorModal
        isOpen={isProvinceModalOpen}
        onClose={() => setIsProvinceModalOpen(false)}
        facts={facts}
        selectedProvinceId={provinceFilter}
        onSelectProvince={(provId, prov) => {
          handleProvinceChange(provId, prov);
        }}
      />

      {/* Lazy-loaded Admin Modals */}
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
