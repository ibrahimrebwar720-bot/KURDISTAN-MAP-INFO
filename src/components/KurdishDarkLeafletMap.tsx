import React, { useEffect, useRef, useState, useMemo, useCallback, useDeferredValue } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { FactItem, GREAT_KURDISTAN_POLYGON } from '../data/kurdishHistoryData';
import {
  createCachedTileLayer,
  DARK_MAP_TILE_URL,
  LIGHT_MAP_TILE_URL,
  SATELLITE_MAP_TILE_URL,
} from '../services/mapTileCacheService';
import {
  Layers,
  Menu,
  Castle,
  Shield,
  ShieldCheck,
  Plus,
  Crosshair,
  Crown,
  Swords,
  SlidersHorizontal,
  X,
  Check,
  Hourglass,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Calendar,
  Landmark,
  Award,
  Briefcase,
  BookOpen,
  Compass,
  MapPin,
  Copy,
  ChevronDown,
  Sparkles,
  Camera,
  Maximize2,
  Image as ImageIcon,
  Images,
  ImagePlus,
  Medal,
  Palette,
  Link2,
  Share2,
  Globe,
  RotateCcw,
} from 'lucide-react';
import { SubmitPhotoModal } from './SubmitPhotoModal';
import { TimelineSlider } from './TimelineSlider';
import { kurdishSearchMatch } from '../utils/kurdishSearch';
import {
  filterFactsByActiveYear,
  formatKurdishYear,
  formatDigits,
} from '../utils/yearUtils';
import { KurdishMapBorderIllumination } from './KurdishMapBorderIllumination';
import { KurdistanSearchButton } from './KurdistanSearchButton';
import {
  getCategoryInfo,
  getAccessibleCategoryColor,
  PHOTO_ONLY_MARKER_COLOR,
  isPhotoOnlyFact,
} from '../types/history';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import {
  getKnowledgeGraphNetwork,
} from '../utils/factRelations';
import { THEME_LIST } from '../types/theme';
import { getFactDisplayImage } from '../utils/historicalImages';
import { getOptimizedImageUrl } from '../utils/imageUtils';
import { copyTopicToClipboard, getShareableTopicUrl } from '../utils/urlRouter';
import {
  ProvinceItem,
  getProvincesWithCounts,
  filterFactsByProvince,
  KURDISTAN_PROVINCES,
  getProvinceBounds,
  getCleanLocationLabel,
} from '../data/kurdishProvincesData';
import { ProvinceSelectorModal } from './ProvinceSelectorModal';

const ThemeSelectorModal = React.lazy(() =>
  import('./ThemeSelectorModal').then((m) => ({
    default: m.ThemeSelectorModal,
  }))
);

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface Props {
  facts: FactItem[];
  selectedFact: FactItem | null;
  onSelectFact: (fact: FactItem) => void;
  onDeselectFact?: () => void;
  onOpenDetail?: (fact: FactItem) => void;
  showAllMarkers: boolean;
  setShowAllMarkers: (val: boolean) => void;
  showPolygon: boolean;
  setShowPolygon: (val: boolean) => void;
  onOpenHero?: () => void;
  onOpenSettings?: () => void;
  onOpenMenu?: () => void;
  onOpenTheme?: () => void;
  mapMode?: 'dark' | 'satellite';
  setMapMode?: (mode: 'dark' | 'satellite') => void;
  activeTagFilter: string;
  setActiveTagFilter: (tag: string) => void;
  selectedProvince?: string;
  onSelectProvince?: (provinceId: string, province?: ProvinceItem) => void;
  // Year & Timeline Slider Props
  selectedYear?: number | 'all';
  onYearChange?: (year: number | 'all') => void;
  // Admin Props
  isAdmin?: boolean;
  onTriggerAdminPin: () => void;
  onOpenAddFact?: (mode?: 'photo_only' | 'standard') => void;
  onOpenSubmittedPhotos?: () => void;
  pendingSubmissionsCount?: number;
  onLogoutAdmin?: () => void;
  isPickingLocation?: boolean;
  onPickLocation?: (lat: number, lng: number) => void;
  onCancelPickLocation?: () => void;
  pickedCoords?: { lat: number; lng: number } | null;
  onReplayIntro?: () => void;
  playMapIntro?: boolean;
  onMapIntroComplete?: () => void;
  externalFlyTo?: { lat: number; lng: number; zoom?: number; id?: string } | null;
}

export const TAG_FILTER_OPTIONS = [
  {
    id: 'all',
    label: 'هەموو پۆلێنەکان',
    labelEn: 'All Categories',
    shortLabel: 'هەمووی',
    shortLabelEn: 'All',
    icon: SlidersHorizontal,
    color: '#f59e0b',
    accentClass: 'text-amber-400',
  },
  {
    id: 'principality',
    label: 'میرنشین - دەسەڵات - دەوڵەت - ئیمپراتۆرییەت',
    labelEn: 'Principalities, States & Empires',
    shortLabel: 'میرنشین و دەسەڵاتەکان',
    shortLabelEn: 'Principalities',
    icon: Crown,
    color: '#eab308',
    accentClass: 'text-amber-400',
  },
  {
    id: 'civilization',
    label: 'شارستانییەتەکان',
    labelEn: 'Civilizations',
    shortLabel: 'شارستانییەتەکان',
    shortLabelEn: 'Civilizations',
    icon: Landmark,
    color: '#10b981',
    accentClass: 'text-emerald-400',
  },
  {
    id: 'leader',
    label: 'سەرکردەکان',
    labelEn: 'Leaders & Rulers',
    shortLabel: 'سەرکردەکان',
    shortLabelEn: 'Leaders',
    icon: Medal,
    color: '#f43f5e',
    accentClass: 'text-rose-400',
  },
  {
    id: 'scholar',
    label: 'زانا و شاعیر و ئەدیبان',
    labelEn: 'Scholars, Poets & Historians',
    shortLabel: 'زانا و شاعیر و ئەدیبان',
    shortLabelEn: 'Scholars & Poets',
    icon: BookOpen,
    color: '#06b6d4',
    accentClass: 'text-cyan-400',
  },
  {
    id: 'official',
    label: 'وەزیر و کاربەدەستان',
    labelEn: 'Ministers & Statesmen',
    shortLabel: 'وەزیر و کاربەدەستان',
    shortLabelEn: 'Statesmen',
    icon: Award,
    color: '#3b82f6',
    accentClass: 'text-blue-400',
  },
  {
    id: 'other_figure',
    label: 'کەسایەتی تر',
    labelEn: 'Notable Figures',
    shortLabel: 'کەسایەتی تر',
    shortLabelEn: 'Figures',
    icon: Sparkles,
    color: '#ec4899',
    accentClass: 'text-pink-400',
  },
  {
    id: 'castle',
    label: 'قەڵاکان',
    labelEn: 'Castles & Citadels',
    shortLabel: 'قەڵاکان',
    shortLabelEn: 'Castles',
    icon: Castle,
    color: '#8b5cf6',
    accentClass: 'text-purple-400',
  },
  {
    id: 'battle',
    label: 'جەنگ و ڕووداوەکان',
    labelEn: 'Battles & Events',
    shortLabel: 'جەنگ و ڕووداوەکان',
    shortLabelEn: 'Battles',
    icon: Swords,
    color: '#ef4444',
    accentClass: 'text-rose-400',
  },
  {
    id: 'monument',
    label: 'شوێنەوار',
    labelEn: 'Archaeological Sites',
    shortLabel: 'شوێنەوار',
    shortLabelEn: 'Monuments',
    icon: Compass,
    color: '#14b8a6',
    accentClass: 'text-teal-400',
  },
  {
    id: 'photo',
    label: 'تەنها وێنە (وێنەی مێژوویی)',
    labelEn: 'Photos Only (Historical Images)',
    shortLabel: 'تەنها وێنە',
    shortLabelEn: 'Photos Only',
    icon: Camera,
    color: PHOTO_ONLY_MARKER_COLOR,
    accentClass: 'text-slate-300',
  },
];

const KurdishDarkLeafletMapInner: React.FC<Props> = ({
  facts,
  selectedFact,
  onSelectFact,
  onDeselectFact,
  onOpenDetail,
  showAllMarkers,
  setShowAllMarkers,
  showPolygon,
  setShowPolygon,
  onOpenHero,
  onOpenSettings,
  onOpenMenu,
  onOpenTheme,
  mapMode: externalMapMode,
  activeTagFilter,
  setActiveTagFilter,
  selectedProvince = 'all',
  onSelectProvince,
  selectedYear = 'all',
  onYearChange,
  isAdmin = false,
  onTriggerAdminPin,
  onOpenAddFact,
  onOpenSubmittedPhotos,
  pendingSubmissionsCount,
  onLogoutAdmin,
  isPickingLocation = false,
  onPickLocation,
  onCancelPickLocation,
  pickedCoords,
  onReplayIntro,
  playMapIntro = false,
  onMapIntroComplete,
  externalFlyTo,
}) => {
  const { language, isEn, dir, toggleLanguage } = useLanguage();
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const [leafletMap, setLeafletMap] = useState<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const currentTileUrlRef = useRef<string>('');
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const markerPoolRef = useRef<Map<number, { marker: L.CircleMarker; fact: FactItem; sig: string }>>(new Map());
  const sharedTooltipRef = useRef<L.Tooltip | null>(null);
  const onSelectFactRef = useRef(onSelectFact);
  onSelectFactRef.current = onSelectFact;
  const selectedMarkerLayerRef = useRef<L.LayerGroup | null>(null);
  const provincesCanvasRendererRef = useRef<L.Canvas | null>(null);
  const vectorCanvasRendererRef = useRef<L.Canvas | null>(null);
  const polygonLayerRef = useRef<L.Polygon | null>(null);
  const allProvincesLayerRef = useRef<L.LayerGroup | null>(null);
  const provinceLabelsLayerRef = useRef<L.LayerGroup | null>(null);
  const provincePolygonLayerRef = useRef<L.Polygon | null>(null);
  const pickedMarkerRef = useRef<L.Marker | null>(null);
  const knowledgeGraphLayerRef = useRef<L.LayerGroup | null>(null);
  const [showKnowledgeGraphLines, setShowKnowledgeGraphLines] = useState<boolean>(true);
  const [provinceCacheTick, setProvinceCacheTick] = useState<number>(0);

  useEffect(() => {
    const onUpdated = () => setProvinceCacheTick((t) => t + 1);
    window.addEventListener('google-province-cache-updated', onUpdated);
    return () => window.removeEventListener('google-province-cache-updated', onUpdated);
  }, []);

  // Category Selector Modal directly on map (دوگمەی پۆلێنەکان)
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState<boolean>(false);

  // Province Selector Modal & Filter on map (پۆلێنی پارێزگاکان)
  const [localProvince, setLocalProvince] = useState<string>(selectedProvince || 'all');
  const activeProvince = selectedProvince ?? localProvince;
  const [isProvinceModalOpen, setIsProvinceModalOpen] = useState<boolean>(false);

  useEffect(() => {
    if (selectedProvince !== undefined) {
      setLocalProvince(selectedProvince);
    }
  }, [selectedProvince]);

  const handleSelectProvince = (provId: string, prov?: ProvinceItem) => {
    setLocalProvince(provId);
    if (onSelectProvince) {
      onSelectProvince(provId, prov);
    }
    const targetProv = prov || KURDISTAN_PROVINCES.find((p) => p.id === provId);
    if (targetProv && mapInstanceRef.current) {
      if (targetProv.polygon && targetProv.polygon.length >= 3) {
        mapInstanceRef.current.flyToBounds(getProvinceBounds(targetProv), {
          padding: [42, 42],
          maxZoom: 10,
          duration: 1.2,
        });
      } else if (targetProv.center) {
        mapInstanceRef.current.flyTo(targetProv.center, targetProv.zoom || 9, {
          duration: 1.4,
          easeLinearity: 0.25,
        });
      }
    }
  };

  const currentProvinceObj = useMemo(() => {
    return KURDISTAN_PROVINCES.find((p) => p.id === activeProvince);
  }, [activeProvince]);

  // Principality / Authority Focus Isolation Mode (فۆکەسی دەسەڵات: تەنها پەیوەندیدارەکانی دەردەکەون)
  const [isPrincipalityFocusActive, setIsPrincipalityFocusActive] = useState<boolean>(true);

  // Map Mode: 'dark' (Esri Dark Canvas) or 'satellite' (Esri Dark Satellite) — controlled via Settings
  const mapMode = externalMapMode ?? 'dark';

  // Quick Topic Map Bubble state & anchored 60fps position refs
  const [showQuickSummary, setShowQuickSummary] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const copiedSummaryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bubbleAnchorRef = useRef<HTMLDivElement>(null);
  const bubbleCardRef = useRef<HTMLDivElement>(null);
  const bubbleArrowBottomRef = useRef<HTMLDivElement>(null);
  const bubbleArrowTopRef = useRef<HTMLDivElement>(null);
  const bubbleBaseZoomRef = useRef<number>(7.5);
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    caption?: string;
    title: string;
  } | null>(null);
  const [factToSubmitPhoto, setFactToSubmitPhoto] = useState<FactItem | null>(null);

  // Inline Map Instant Search state
  const [mapSearchQuery, setMapSearchQuery] = useState('');
  const [showMapSearchResults, setShowMapSearchResults] = useState(false);
  const mapSearchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (mapSearchRef.current && !mapSearchRef.current.contains(e.target as Node)) {
        setShowMapSearchResults(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const mapSearchMatches = useMemo(() => {
    const q = mapSearchQuery.trim();
    if (!q) return [];
    return facts
      .filter(
        (f) =>
          kurdishSearchMatch(f.name, q) ||
          kurdishSearchMatch(f.desc, q) ||
          kurdishSearchMatch(f.region || '', q) ||
          kurdishSearchMatch(f.year || '', q)
      )
      .slice(0, 6);
  }, [facts, mapSearchQuery]);

  // Dynamic Era Atmosphere & Lighting based on timeline year
  const eraAtmosphere = useMemo(() => {
    if (selectedYear === 'all' || typeof selectedYear !== 'number') {
      return null;
    }
    if (selectedYear < 0) {
      return {
        name: isEn ? 'Ancient Era (BCE)' : 'سەردەمی دێرین (بەرلە زایین)',
        tintClass: 'bg-gradient-to-t from-amber-950/25 via-amber-900/15 to-transparent',
        glowColor: 'rgba(217, 119, 6, 0.18)',
        borderColor: 'border-amber-500/40',
      };
    }
    if (selectedYear <= 1250) {
      return {
        name: isEn ? 'Islamic & Medieval Era' : 'سەردەمی ئیسلامی و ناوەڕاست',
        tintClass: 'bg-gradient-to-t from-emerald-950/20 via-teal-900/12 to-transparent',
        glowColor: 'rgba(16, 185, 129, 0.15)',
        borderColor: 'border-emerald-500/40',
      };
    }
    if (selectedYear <= 1850) {
      return {
        name: isEn ? 'Kurdish Principalities Era' : 'سەردەمی میرنشینەکان',
        tintClass: 'bg-gradient-to-t from-amber-950/20 via-rose-950/12 to-transparent',
        glowColor: 'rgba(245, 158, 11, 0.16)',
        borderColor: 'border-orange-500/40',
      };
    }
    return {
      name: isEn ? 'Modern Era' : 'سەردەمی هاوچەرخ',
      tintClass: 'bg-gradient-to-t from-blue-950/20 via-indigo-950/15 to-transparent',
      glowColor: 'rgba(59, 130, 246, 0.15)',
      borderColor: 'border-blue-500/40',
    };
  }, [selectedYear, isEn]);

  // Handle external flyTo requests (e.g. from Documentary Tour or Split Screen)
  useEffect(() => {
    if (!externalFlyTo || !mapInstanceRef.current) return;
    try {
      mapInstanceRef.current.flyTo([externalFlyTo.lat, externalFlyTo.lng], externalFlyTo.zoom || 8, {
        animate: true,
        duration: 2.2,
        easeLinearity: 0.25,
      });
    } catch (err) {
      console.warn('externalFlyTo error:', err);
    }
  }, [externalFlyTo]);

  // Theme Context & Modal state
  const { theme, themeId, setTheme, colorMode, setColorMode } = useTheme();
  const isDark = colorMode === 'dark';
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);

  // Menu state
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);

  // Admin secret 6-tap tracking
  const [adminTapCount, setAdminTapCount] = useState(0);
  const tapTimeoutRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      if (tapTimeoutRef.current) clearTimeout(tapTimeoutRef.current);
      if (copiedSummaryTimeoutRef.current) clearTimeout(copiedSummaryTimeoutRef.current);
    };
  }, []);

  // Compute fact counts per unified category
  const tagCounts = useMemo(() => {
    const counts: Record<string, number> = { all: facts.length, photo: 0 };
    facts.forEach((f) => {
      const catId = getCategoryInfo(f, language).id;
      counts[catId] = (counts[catId] || 0) + 1;
      if (isPhotoOnlyFact(f)) {
        counts.photo = (counts.photo || 0) + 1;
      }
    });
    return counts;
  }, [facts, language]);

  // Active filter object definition
  const currentFilterObj = useMemo(() => {
    return (
      TAG_FILTER_OPTIONS.find((opt) => opt.id === activeTagFilter) ||
      TAG_FILTER_OPTIONS[0]
    );
  }, [activeTagFilter]);

  // Check if a fact belongs to principality / authority / state / empire
  const isPrincipalityFact = useCallback((fact: FactItem | null | undefined): boolean => {
    if (!fact) return false;
    const cat = getCategoryInfo(fact).id;
    if (cat === 'principality' || cat === 'empire') return true;
    const tag = (fact.tag || '').toLowerCase();
    const name = (fact.name || '').toLowerCase();
    return (
      tag.includes('principality') ||
      tag.includes('emirate') ||
      tag.includes('kingdom') ||
      tag.includes('dynasty') ||
      tag.includes('empire') ||
      tag.includes('state') ||
      tag.includes('میرنشین') ||
      tag.includes('دەوڵەت') ||
      tag.includes('دەسەڵات') ||
      tag.includes('ئیمپراتۆریەت') ||
      name.includes('principality') ||
      name.includes('emirate') ||
      name.includes('kingdom') ||
      name.includes('dynasty') ||
      name.includes('empire') ||
      name.includes('میرنشین') ||
      name.includes('دەوڵەت') ||
      name.includes('دەسەڵات') ||
      name.includes('ئیمپراتۆریەت')
    );
  }, []);

  // Compute the related fact IDs set for the selected principality/state
  // When clicked, only this state + its related items (figures, castles, battles, scholars, allies) remain on the map
  const relatedFactIdsSet = useMemo(() => {
    if (!selectedFact) return null;

    const isDirectPrincipality = isPrincipalityFact(selectedFact);
    const parentFact =
      typeof selectedFact.parentFactId === 'number'
        ? facts.find((f) => f.id === selectedFact.parentFactId)
        : null;
    const isParentPrincipality = parentFact && isPrincipalityFact(parentFact);

    // If neither selectedFact nor its parent is a principality, do not isolate
    if (!isDirectPrincipality && !isParentPrincipality) {
      return null;
    }

    const targetEntity = isDirectPrincipality ? selectedFact : parentFact!;
    const idSet = new Set<number>();
    idSet.add(targetEntity.id);
    idSet.add(selectedFact.id);

    // 1. Explicit relatedFactIds in targetEntity
    if (Array.isArray(targetEntity.relatedFactIds)) {
      targetEntity.relatedFactIds.forEach((rid) => {
        if (typeof rid === 'number') idSet.add(rid);
      });
    }

    // 2. Explicit parentFactId in targetEntity
    if (typeof targetEntity.parentFactId === 'number') {
      idSet.add(targetEntity.parentFactId);
    }

    // 3. Explicit allyFactIds in targetEntity
    if (Array.isArray(targetEntity.allyFactIds)) {
      targetEntity.allyFactIds.forEach((aid) => {
        if (typeof aid === 'number') idSet.add(aid);
      });
    }

    // 4. Reverse lookup across all facts in the dataset
    facts.forEach((other) => {
      if (other.id === targetEntity.id) return;

      if (other.parentFactId === targetEntity.id) {
        idSet.add(other.id);
      }
      if (Array.isArray(other.relatedFactIds) && other.relatedFactIds.includes(targetEntity.id)) {
        idSet.add(other.id);
      }
      if (Array.isArray(other.allyFactIds) && other.allyFactIds.includes(targetEntity.id)) {
        idSet.add(other.id);
      }
    });

    // 5. Also include relations from selectedFact if different from targetEntity
    if (selectedFact.id !== targetEntity.id) {
      if (Array.isArray(selectedFact.relatedFactIds)) {
        selectedFact.relatedFactIds.forEach((rid) => {
          if (typeof rid === 'number') idSet.add(rid);
        });
      }
      if (Array.isArray(selectedFact.allyFactIds)) {
        selectedFact.allyFactIds.forEach((aid) => {
          if (typeof aid === 'number') idSet.add(aid);
        });
      }
    }

    // 6. Name root safety fallback (e.g. "ئەییووبی" / "ئەیوبی" / "Principality of ...")
    const cleanName = targetEntity.name
      .replace(/میرنشینی|دەوڵەتی|ئیمپراتۆریەتی|دەسەڵاتی|principality of|emirate of|kingdom of|empire of|dynasty of|state of|\(.*?\)/gi, '')
      .trim()
      .toLowerCase();

    if (cleanName.length >= 3) {
      facts.forEach((f) => {
        if (idSet.has(f.id)) return;
        const fn = f.name.toLowerCase();
        if (
          fn.includes(cleanName) ||
          (cleanName.includes('ئەیوب') && (fn.includes('ئەییووب') || fn.includes('ئەیوب'))) ||
          (cleanName.includes('ayyub') && fn.includes('ayyub'))
        ) {
          idSet.add(f.id);
        }
      });
    }

    return idSet;
  }, [selectedFact, facts, isPrincipalityFact]);

  // When a principality or related item is selected, activate focus isolation
  useEffect(() => {
    if (selectedFact && isPrincipalityFact(selectedFact)) {
      setIsPrincipalityFocusActive(true);
    }
  }, [selectedFact?.id, isPrincipalityFact]);

  // Handle changing filter
  const handleSelectTagFilter = (tagId: string) => {
    setActiveTagFilter(tagId);
    setIsMoreMenuOpen(false);
    setIsCategoryModalOpen(false);
  };

  const handleAdminIconClick = () => {
    if (isAdmin) {
      if (onLogoutAdmin) {
        onLogoutAdmin();
      }
      return;
    }

    const nextCount = adminTapCount + 1;
    setAdminTapCount(nextCount);

    if (tapTimeoutRef.current) {
      clearTimeout(tapTimeoutRef.current);
    }

    if (nextCount >= 6) {
      setAdminTapCount(0);
      onTriggerAdminPin();
    } else {
      tapTimeoutRef.current = setTimeout(() => {
        setAdminTapCount(0);
      }, 4000);
    }
  };

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    // Center on Greater Kurdistan (Bakur, Bashur, Rojava, Rojhelat)
    // Prefer Canvas renderer & deferred tile updates during active zoom/pan for zero stutter
    const map = L.map(mapContainerRef.current, {
      center: [36.2, 43.8],
      zoom: 5.5,
      minZoom: 4,
      maxZoom: 16,
      preferCanvas: true,
      zoomControl: false,
      attributionControl: false,
      zoomAnimation: true,
      zoomAnimationThreshold: 6,
      fadeAnimation: false,
      markerZoomAnimation: true,
      inertia: true,
      inertiaDeceleration: 3000,
      inertiaMaxSpeed: 1800,
      easeLinearity: 0.2,
      zoomSnap: 0.5,
      zoomDelta: 0.5,
      wheelDebounceTime: 60,
      wheelPxPerZoomLevel: 120,
    });

    // TileLayer with native browser cache + deferred zoom loading
    const initialTileUrl = colorMode === 'light' ? LIGHT_MAP_TILE_URL : DARK_MAP_TILE_URL;
    const initialTileLayer = createCachedTileLayer(initialTileUrl, {
      maxZoom: 16,
    });

    initialTileLayer.addTo(map);
    tileLayerRef.current = initialTileLayer;
    currentTileUrlRef.current = initialTileUrl;

    // Non-interactive panes for 38 province patchwork & labels under markers
    const provincesPane = map.createPane('kurdistan-provinces-pane');
    provincesPane.style.zIndex = '340';
    provincesPane.style.pointerEvents = 'none';

    const provinceLabelsPane = map.createPane('kurdistan-province-labels-pane');
    provinceLabelsPane.style.zIndex = '355';
    provinceLabelsPane.style.pointerEvents = 'none';

    // Shared Canvas renderers eliminate SVG/DOM overhead on 4,300+ polygon vertices & 289+ point markers
    const provincesCanvasRenderer = L.canvas({
      pane: 'kurdistan-provinces-pane',
      padding: 0.25,
      tolerance: 0,
    });
    provincesCanvasRendererRef.current = provincesCanvasRenderer;

    const vectorCanvasRenderer = L.canvas({
      padding: 0.25,
      tolerance: 8,
    });
    vectorCanvasRendererRef.current = vectorCanvasRenderer;

    const allProvincesLayer = L.layerGroup().addTo(map);
    allProvincesLayerRef.current = allProvincesLayer;

    const provinceLabelsLayer = L.layerGroup().addTo(map);
    provinceLabelsLayerRef.current = provinceLabelsLayer;

    // Layer Groups for base markers vs single active selected marker
    const markersLayer = L.layerGroup().addTo(map);
    markersLayerRef.current = markersLayer;

    const selectedMarkerLayer = L.layerGroup().addTo(map);
    selectedMarkerLayerRef.current = selectedMarkerLayer;

    // Layer Group for Knowledge Graph connection lines
    const knowledgeGraphLayer = L.layerGroup().addTo(map);
    knowledgeGraphLayerRef.current = knowledgeGraphLayer;

    // Frame all of Greater Kurdistan cleanly so the whole map is clearly visible upon opening
    const kurdistanBounds = L.latLngBounds(GREAT_KURDISTAN_POLYGON);
    map.fitBounds(kurdistanBounds, {
      padding: [20, 20],
      maxZoom: 6.2,
    });

    // Invalidate size after layout settles without triggering pan recalcs
    let resizeRafId: number | null = null;
    const scheduleInvalidateSize = () => {
      if (resizeRafId !== null) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = null;
        try {
          map.invalidateSize({ animate: false, pan: false });
        } catch {}
      });
    };

    const timer1 = setTimeout(scheduleInvalidateSize, 100);
    const timer2 = setTimeout(scheduleInvalidateSize, 400);

    window.addEventListener('resize', scheduleInvalidateSize);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
      resizeObserver = new ResizeObserver(scheduleInvalidateSize);
      resizeObserver.observe(mapContainerRef.current);
    }

    mapInstanceRef.current = map;
    setLeafletMap(map);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      if (resizeRafId !== null) cancelAnimationFrame(resizeRafId);
      window.removeEventListener('resize', scheduleInvalidateSize);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      allProvincesLayerRef.current = null;
      provinceLabelsLayerRef.current = null;
      markersLayerRef.current = null;
      markerPoolRef.current.clear();
      sharedTooltipRef.current = null;
      selectedMarkerLayerRef.current = null;
      provincesCanvasRendererRef.current = null;
      vectorCanvasRendererRef.current = null;
      knowledgeGraphLayerRef.current = null;
      map.remove();
      mapInstanceRef.current = null;
      setLeafletMap(null);
    };
  }, []);

  // Map Click Listener for picking location & deselecting point when tapping empty space
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const handleMapClick = (e: L.LeafletMouseEvent) => {
      if (isPickingLocation && onPickLocation) {
        onPickLocation(e.latlng.lat, e.latlng.lng);
        return;
      }

      // Close floating menus if open
      setIsMoreMenuOpen(false);
      setIsCategoryModalOpen(false);

      // Deselect point and dismiss quick summary card when clicking on empty map
      setShowQuickSummary(false);
      setIsPrincipalityFocusActive(false);
      if (onDeselectFact) {
        onDeselectFact();
      }
    };

    map.on('click', handleMapClick);

    return () => {
      map.off('click', handleMapClick);
    };
  }, [isPickingLocation, onPickLocation, onDeselectFact]);

  // Display picked marker on map
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (pickedMarkerRef.current) {
      map.removeLayer(pickedMarkerRef.current);
      pickedMarkerRef.current = null;
    }

    if (pickedCoords) {
      const lat = Number(pickedCoords.lat);
      const lng = Number(pickedCoords.lng);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        return;
      }

      const customIcon = L.divIcon({
        html: `
          <div class="preserve-contrast relative w-5 h-5 flex items-center justify-center select-none pointer-events-none map-pin-circle">
            <div class="absolute -inset-1 rounded-full bg-amber-400/35 animate-ping"></div>
            <div class="relative w-3 h-3 rounded-full bg-amber-500 border-[1.5px] border-white shadow-[0_0_10px_rgba(245,158,11,0.9)] flex items-center justify-center">
              <div class="w-1 h-1 rounded-full bg-black"></div>
            </div>
            <div class="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 px-2 py-0.5 rounded-none bg-black border border-amber-500 text-[10px] font-bold text-amber-300 whitespace-nowrap" dir="${dir}">
              ${isEn ? 'Selected Location' : 'پۆینتی دەستنیشانکراو'}
            </div>
          </div>
        `,
        className: 'custom-picked-marker',
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });

      try {
        const marker = L.marker([lat, lng], {
          icon: customIcon,
          zIndexOffset: 2000,
        }).addTo(map);

        pickedMarkerRef.current = marker;
      } catch (err) {
        console.warn('Failed to place picked marker:', err);
      }
    }
  }, [pickedCoords, dir, isEn]);

  // Switch Tile Layer when mapMode or colorMode changes (Cached & Smooth)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    let targetTileUrl = '';
    if (mapMode === 'satellite') {
      targetTileUrl = SATELLITE_MAP_TILE_URL;
    } else {
      targetTileUrl = colorMode === 'light' ? LIGHT_MAP_TILE_URL : DARK_MAP_TILE_URL;
    }

    // Do not unnecessarily remove and re-add layer if URL hasn't changed
    if (targetTileUrl === currentTileUrlRef.current && tileLayerRef.current) {
      return;
    }

    const oldLayer = tileLayerRef.current;

    const nextLayer = createCachedTileLayer(targetTileUrl, {
      maxZoom: 16,
      subdomains: ['server', 'services'],
    });
    nextLayer.addTo(map);
    tileLayerRef.current = nextLayer;
    currentTileUrlRef.current = targetTileUrl;

    if (oldLayer) {
      setTimeout(() => {
        try {
          if (map.hasLayer(oldLayer)) {
            map.removeLayer(oldLayer);
          }
        } catch {}
      }, 120);
    }
  }, [mapMode, colorMode]);

  // Update Kurdistan Territory Polygon & 38-Province Inner Patchwork
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (polygonLayerRef.current) {
      map.removeLayer(polygonLayerRef.current);
      polygonLayerRef.current = null;
    }
    if (allProvincesLayerRef.current) {
      allProvincesLayerRef.current.clearLayers();
    }
    if (provinceLabelsLayerRef.current) {
      provinceLabelsLayerRef.current.clearLayers();
    }

    if (showPolygon) {
      const shadePalette = ['#d97706', '#92400e', '#ea580c', '#b45309', '#f59e0b'];
      const isLight = colorMode === 'light';
      const borderColor = isLight ? '#b45309' : theme.primaryColor || '#f59e0b';
      const provRenderer = provincesCanvasRendererRef.current || undefined;

      if (allProvincesLayerRef.current && provinceLabelsLayerRef.current) {
        KURDISTAN_PROVINCES.forEach((prov, idx) => {
          const rings =
            prov.polygons && prov.polygons.length > 0
              ? prov.polygons
              : prov.polygon && prov.polygon.length >= 3
              ? [prov.polygon]
              : null;

          const fillTint = shadePalette[idx % shadePalette.length];

          if (rings) {
            const innerPoly = L.polygon(rings as L.LatLngExpression[][], {
              pane: 'kurdistan-provinces-pane',
              renderer: provRenderer,
              smoothFactor: 1.5,
              color: borderColor,
              weight: 0.9,
              opacity: isLight ? 0.55 : 0.42,
              fillColor: fillTint,
              fillOpacity: isLight ? 0.08 : 0.055,
              interactive: false,
            });
            allProvincesLayerRef.current?.addLayer(innerPoly);
          }

          const labelText =
            language === 'en'
              ? prov.shortNameEn || prov.nameEn || prov.name
              : prov.shortName || prov.name;

          if (labelText && prov.center) {
            const labelIcon = L.divIcon({
              className: 'kurdistan-province-map-label',
              iconSize: [0, 0],
              iconAnchor: [0, 0],
              html: `<div style="transform:translate(-50%,-50%);white-space:nowrap;pointer-events:none;font-size:10px;font-weight:700;color:${
                isLight ? 'rgba(69,26,3,0.82)' : 'rgba(253,230,138,0.75)'
              };text-shadow:${
                isLight ? '0 1px 1px rgba(255,255,255,0.9)' : '0 1px 2px rgba(0,0,0,0.9)'
              };">${escapeHtml(labelText)}</div>`,
            });
            const labelMarker = L.marker(prov.center, {
              icon: labelIcon,
              pane: 'kurdistan-province-labels-pane',
              interactive: false,
            });
            provinceLabelsLayerRef.current?.addLayer(labelMarker);
          }
        });
      }

      const polygon = L.polygon(GREAT_KURDISTAN_POLYGON, {
        pane: 'kurdistan-provinces-pane',
        renderer: provRenderer,
        smoothFactor: 1.5,
        color: theme.primaryColor || '#f59e0b',
        weight: 2.2,
        opacity: 0.92,
        fillColor: theme.primaryColor || '#f59e0b',
        fillOpacity: 0.03,
        dashArray: '8, 8',
        interactive: false,
      }).addTo(map);

      polygonLayerRef.current = polygon;
    }
  }, [showPolygon, theme.primaryColor, colorMode, language]);

  // Show 38 province labels only at overview-to-regional zooms so detail views remain uncluttered
  useEffect(() => {
    const map = mapInstanceRef.current;
    const labelsLayer = provinceLabelsLayerRef.current;
    if (!map || !labelsLayer) return;

    const syncLabelVisibility = () => {
      const z = map.getZoom();
      const shouldShow = showPolygon && z >= 5.2 && z <= 11.5;
      if (shouldShow && !map.hasLayer(labelsLayer)) {
        labelsLayer.addTo(map);
      } else if (!shouldShow && map.hasLayer(labelsLayer)) {
        map.removeLayer(labelsLayer);
      }
    };

    syncLabelVisibility();
    map.on('zoomend', syncLabelVisibility);
    return () => {
      map.off('zoomend', syncLabelVisibility);
    };
  }, [leafletMap, showPolygon]);

  // Highlight Selected Province Administrative Boundary on Map
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (provincePolygonLayerRef.current) {
      map.removeLayer(provincePolygonLayerRef.current);
      provincePolygonLayerRef.current = null;
    }

    if (activeProvince && activeProvince !== 'all') {
      const targetProv = KURDISTAN_PROVINCES.find((p) => p.id === activeProvince);
      const rings =
        targetProv?.polygons && targetProv.polygons.length > 0
          ? targetProv.polygons
          : targetProv?.polygon && targetProv.polygon.length >= 3
          ? [targetProv.polygon]
          : null;
      if (rings) {
        const provPoly = L.polygon(rings as L.LatLngExpression[][], {
          pane: 'kurdistan-provinces-pane',
          renderer: provincesCanvasRendererRef.current || undefined,
          smoothFactor: 1.5,
          color: '#fbbf24',
          weight: 2.5,
          opacity: 0.95,
          fillColor: '#f59e0b',
          fillOpacity: 0.14,
          dashArray: '5, 5',
          interactive: false,
        }).addTo(map);
        provincePolygonLayerRef.current = provPoly;
      }
    }
  }, [activeProvince]);

  const deferredYear = useDeferredValue(selectedYear);

  // Filter facts based on Principality Focus Isolation, Category Tag, Province, and Active Year
  const visibleFacts = useMemo(() => {
    let list = facts;

    // 1. Principality / Authority Focus Isolation
    if (isPrincipalityFocusActive && relatedFactIdsSet && relatedFactIdsSet.size > 0) {
      list = list.filter((fact) => relatedFactIdsSet.has(fact.id));
      return list;
    }

    // 2. Category Filter (پۆلێن)
    if (activeTagFilter === 'photo') {
      list = list.filter((fact) => isPhotoOnlyFact(fact));
    } else if (activeTagFilter !== 'all') {
      list = list.filter((fact) => getCategoryInfo(fact).id === activeTagFilter);
    }

    // 2.5. Province Filter (پۆلێنی پارێزگا)
    if (activeProvince !== 'all') {
      list = filterFactsByProvince(list, activeProvince);
    }

    // 3. Active Year Filter (deferred during fast timeline scrubbing)
    if (deferredYear !== 'all') {
      list = filterFactsByActiveYear(list, deferredYear);
    }

    return list;
  }, [facts, isPrincipalityFocusActive, relatedFactIdsSet, activeTagFilter, activeProvince, deferredYear, provinceCacheTick]);

  // Pooled Canvas circleMarkers + 1 shared hover Tooltip (avoids destroying/recreating 350+ markers per filter/year change)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    if (!showAllMarkers) {
      if (sharedTooltipRef.current) {
        map.closeTooltip(sharedTooltipRef.current);
      }
      markersLayer.clearLayers();
      return;
    }

    if (!sharedTooltipRef.current) {
      sharedTooltipRef.current = L.tooltip({
        direction: 'top',
        offset: [0, -6],
        opacity: 0.95,
      });
    }

    const pool = markerPoolRef.current;
    const canvasRenderer = vectorCanvasRendererRef.current || undefined;
    const nextIds = new Set<number>();

    visibleFacts.forEach((fact) => {
      const lat = Number(fact.lat);
      const lng = Number(fact.lng);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        return;
      }

      nextIds.add(fact.id);
      const isPhotoPin = isPhotoOnlyFact(fact);
      const catInfo = getCategoryInfo(fact, language);
      const tagColor = isPhotoPin ? PHOTO_ONLY_MARKER_COLOR : catInfo.color;
      const sig = `${lat}:${lng}:${tagColor}`;
      const existing = pool.get(fact.id);

      if (existing) {
        existing.fact = fact;
        if (existing.sig !== sig) {
          existing.marker.setLatLng([lat, lng]);
          existing.marker.setStyle({ fillColor: tagColor });
          existing.sig = sig;
        }
        if (!markersLayer.hasLayer(existing.marker)) {
          markersLayer.addLayer(existing.marker);
        }
        return;
      }

      try {
        const circle = L.circleMarker([lat, lng], {
          renderer: canvasRenderer,
          radius: 3.6,
          color: '#0b0f1c',
          weight: 1.1,
          opacity: 0.9,
          fillColor: tagColor,
          fillOpacity: 0.95,
        });

        const entry = { marker: circle, fact, sig };
        pool.set(fact.id, entry);

        circle.on('mouseover', () => {
          const tip = sharedTooltipRef.current;
          const activeFact = entry.fact;
          if (tip && activeFact.name) {
            tip.setLatLng(circle.getLatLng()).setContent(escapeHtml(activeFact.name));
            map.openTooltip(tip);
          }
        });

        circle.on('mouseout', () => {
          const tip = sharedTooltipRef.current;
          if (tip) {
            map.closeTooltip(tip);
          }
        });

        circle.on('click', (e) => {
          if (e && e.originalEvent) {
            L.DomEvent.stopPropagation(e);
          }
          setIsPrincipalityFocusActive(true);
          onSelectFactRef.current(entry.fact);
          setShowQuickSummary(true);
        });

        markersLayer.addLayer(circle);
      } catch (err) {
        console.warn('Failed to add canvas marker:', err);
      }
    });

    // Remove hidden markers from the layer without destroying their pooled instances
    pool.forEach((entry, id) => {
      if (!nextIds.has(id) && markersLayer.hasLayer(entry.marker)) {
        markersLayer.removeLayer(entry.marker);
      }
    });
  }, [visibleFacts, showAllMarkers, language]);

  // Clear quick bubble state if selectedFact is deselected externally (e.g. tab switch)
  useEffect(() => {
    if (!selectedFact) {
      setShowQuickSummary(false);
    }
  }, [selectedFact]);

  // Update Single Active Selected Marker Separately (never rebuilds all base markers on click)
  useEffect(() => {
    const selectedLayer = selectedMarkerLayerRef.current;
    if (!selectedLayer) return;

    selectedLayer.clearLayers();
    if (!selectedFact) return;

    const lat = Number(selectedFact.lat);
    const lng = Number(selectedFact.lng);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return;
    }

    const isSelectedPhotoPin = isPhotoOnlyFact(selectedFact);
    const catInfo = getCategoryInfo(selectedFact, language);
    const tagColor = isSelectedPhotoPin ? PHOTO_ONLY_MARKER_COLOR : catInfo.color;
    const glowColor = `${tagColor}d9`;
    const safeName = escapeHtml(selectedFact.name || '');
    const alignClass = isEn ? 'text-left' : 'text-right';

    const iconSize: [number, number] = [20, 20];
    const iconAnchor: [number, number] = [10, 10];
    const iconHtml = `
      <div class="preserve-contrast relative w-5 h-5 flex items-center justify-center select-none pointer-events-auto animate-marker-pop map-pin-circle">
        <div class="absolute -inset-1.5 rounded-full pointer-events-none opacity-45 animate-ping" style="background-color: ${glowColor};"></div>
        <div class="relative w-3.5 h-3.5 rounded-full border-[1.5px] border-white flex items-center justify-center cursor-pointer shadow-lg z-10" style="background-color: ${tagColor};">
          <div class="w-1 h-1 rounded-full bg-white"></div>
        </div>
        ${
          !showQuickSummary
            ? `<div class="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 pointer-events-auto z-50">
                <div class="w-2 h-2 rotate-45 bg-[#080c14] border-t border-l border-amber-400/50 mx-auto -mb-1"></div>
                <div dir="${dir}" class="px-3 py-1 bg-[#080c14] border border-amber-500/60 whitespace-nowrap ${alignClass} shadow-lg">
                  <span class="text-xs font-black text-white tracking-wide font-heading">${safeName}</span>
                </div>
              </div>`
            : ''
        }
      </div>
    `;

    const customIcon = L.divIcon({
      html: iconHtml,
      className: 'kurdish-map-marker-container',
      iconSize,
      iconAnchor,
    });

    try {
      const marker = L.marker([lat, lng], {
        icon: customIcon,
        zIndexOffset: 1000,
      });

      marker.on('click', (e) => {
        if (e && e.originalEvent) {
          L.DomEvent.stopPropagation(e);
        }
        setIsPrincipalityFocusActive(true);
        const currentZ = mapInstanceRef.current?.getZoom() ?? 7.5;
        const targetZ = Math.max(currentZ, 7.5);
        bubbleBaseZoomRef.current = targetZ;
        if (mapInstanceRef.current && currentZ < 7.5) {
          const size = mapInstanceRef.current.getSize();
          const projected = mapInstanceRef.current.project([lat, lng], targetZ);
          const bubbleOffsetPx = Math.min(138, Math.max(88, Math.round(size.y * 0.17)));
          const targetLatLng = mapInstanceRef.current.unproject(
            L.point(projected.x, projected.y - bubbleOffsetPx),
            targetZ
          );
          mapInstanceRef.current.flyTo(targetLatLng, targetZ, {
            animate: true,
            duration: 0.9,
            easeLinearity: 0.25,
          });
        }
        onSelectFact(selectedFact);
        setShowQuickSummary(true);
      });

      selectedLayer.addLayer(marker);
    } catch (err) {
      console.warn('Failed to add selected marker:', err);
    }
  }, [selectedFact, language, dir, isEn, showQuickSummary]);

  // Smooth camera flyTo on selectedFact change (offset slightly north so the bubble sits cleanly above the pin)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !selectedFact || playMapIntro) return;

    const lat = Number(selectedFact.lat);
    const lng = Number(selectedFact.lng);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return;
    }

    try {
      const size = map.getSize();
      if (!size || size.x === 0 || size.y === 0) {
        bubbleBaseZoomRef.current = 8;
        map.setView([lat, lng], 8);
        return;
      }
      const currentZoom = map.getZoom();
      const safeZoom = Number.isFinite(currentZoom) ? Math.max(currentZoom, 7.5) : 7.5;
      bubbleBaseZoomRef.current = safeZoom;
      const projected = map.project([lat, lng], safeZoom);
      const bubbleOffsetPx = Math.min(138, Math.max(88, Math.round(size.y * 0.17)));
      const targetLatLng = map.unproject(
        L.point(projected.x, projected.y - bubbleOffsetPx),
        safeZoom
      );

      map.flyTo(targetLatLng, safeZoom, {
        animate: true,
        duration: 1.05,
        easeLinearity: 0.25,
      });
    } catch {
      try {
        bubbleBaseZoomRef.current = 7.5;
        map.setView([lat, lng], 7.5);
      } catch {}
    }
  }, [selectedFact?.id, selectedFact?.lat, selectedFact?.lng, playMapIntro]);

  // Real-time 60fps DOM synchronization anchoring the bubble directly to map coordinates & scaling with zoom
  useEffect(() => {
    const map = mapInstanceRef.current;
    const anchorEl = bubbleAnchorRef.current;
    if (!map || !anchorEl || !selectedFact || !showQuickSummary) return;

    const lat = Number(selectedFact.lat);
    const lng = Number(selectedFact.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    let rafId: number | null = null;

    const applyBubbleTransform = (
      targetCenter: L.LatLngExpression,
      targetZoom: number,
      animateZoom: boolean
    ) => {
      const anchor = bubbleAnchorRef.current;
      const card = bubbleCardRef.current;
      const activeMap = mapInstanceRef.current;
      if (!anchor || !activeMap) return;

      const mapSize = activeMap.getSize();
      if (!mapSize || mapSize.x === 0 || mapSize.y === 0) return;

      const ptLatLng = activeMap.project([lat, lng], targetZoom);
      const ptCenter = activeMap.project(targetCenter, targetZoom);
      const ptX = ptLatLng.x - ptCenter.x + mapSize.x / 2;
      const ptY = ptLatLng.y - ptCenter.y + mapSize.y / 2;

      const baseZoom = bubbleBaseZoomRef.current || 7.5;
      const rawScale = Math.pow(2, targetZoom - baseZoom);
      const scale = Math.min(2.6, Math.max(0.06, rawScale));

      const baseW = card?.offsetWidth || (mapSize.x < 640 ? Math.min(420, mapSize.x - 16) : 540);
      const baseH = (card?.offsetHeight || 234) + 20;
      const scaledW = baseW * scale;
      const scaledH = baseH * scale;

      const offscreen =
        ptX + scaledW / 2 < -40 ||
        ptX - scaledW / 2 > mapSize.x + 40 ||
        ptY < -40 ||
        ptY - scaledH > mapSize.y + 40;

      anchor.style.transition = animateZoom
        ? 'transform 0.25s cubic-bezier(0, 0, 0.25, 1), opacity 150ms ease'
        : 'opacity 150ms ease';

      if (offscreen) {
        anchor.style.opacity = '0';
        anchor.style.pointerEvents = 'none';
      } else {
        anchor.style.opacity = '1';
        anchor.style.pointerEvents = 'auto';
      }

      anchor.style.transform = `translate3d(${ptX.toFixed(2)}px, ${ptY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;

      if (bubbleArrowBottomRef.current) {
        bubbleArrowBottomRef.current.style.display = 'flex';
        bubbleArrowBottomRef.current.style.transform = 'translateX(0px)';
      }
      if (bubbleArrowTopRef.current) {
        bubbleArrowTopRef.current.style.display = 'none';
      }
    };

    const syncBubblePosition = () => {
      rafId = null;
      const activeMap = mapInstanceRef.current;
      if (!activeMap || (activeMap as any)._animatingZoom) return;
      applyBubbleTransform(activeMap.getCenter(), activeMap.getZoom(), false);
    };

    const scheduleSync = () => {
      if ((map as any)._animatingZoom) return;
      if (rafId !== null) return;
      rafId = requestAnimationFrame(syncBubblePosition);
    };

    const handleZoomAnim = (e: L.ZoomAnimEvent) => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      applyBubbleTransform(e.center, e.zoom, true);
    };

    syncBubblePosition();
    map.on('move', scheduleSync);
    map.on('zoom', scheduleSync);
    map.on('zoomanim', handleZoomAnim);
    map.on('zoomend', syncBubblePosition);
    map.on('viewreset', syncBubblePosition);
    map.on('moveend', scheduleSync);
    map.on('resize', scheduleSync);

    let cardObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && bubbleCardRef.current) {
      cardObserver = new ResizeObserver(scheduleSync);
      cardObserver.observe(bubbleCardRef.current);
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      map.off('move', scheduleSync);
      map.off('zoom', scheduleSync);
      map.off('zoomanim', handleZoomAnim);
      map.off('zoomend', syncBubblePosition);
      map.off('viewreset', syncBubblePosition);
      map.off('moveend', scheduleSync);
      map.off('resize', scheduleSync);
      if (cardObserver) cardObserver.disconnect();
    };
  }, [selectedFact, showQuickSummary, leafletMap]);

  // On-Map Spiderweb / Constellation Knowledge Graph Laser Lines Renderer
  useEffect(() => {
    const map = mapInstanceRef.current;
    const kgLayer = knowledgeGraphLayerRef.current;
    if (!map || !kgLayer) return;

    kgLayer.clearLayers();

    if (!selectedFact || !showKnowledgeGraphLines) return;

    const network = getKnowledgeGraphNetwork(selectedFact, facts, language);
    if (!network || network.links.length === 0) return;

    // Render clean laser lines for explicit user-linked facts
    network.links.forEach((link) => {
      const lat1 = Number(link.source.lat);
      const lng1 = Number(link.source.lng);
      const lat2 = Number(link.target.lat);
      const lng2 = Number(link.target.lng);

      if (
        !Number.isFinite(lat1) ||
        !Number.isFinite(lng1) ||
        !Number.isFinite(lat2) ||
        !Number.isFinite(lng2)
      ) {
        return;
      }

      // Static clean connection line on Canvas
      const connectionLine = L.polyline(
        [
          [lat1, lng1],
          [lat2, lng2],
        ],
        {
          renderer: vectorCanvasRendererRef.current || undefined,
          color: link.color,
          weight: link.isDirectParent ? 3 : 2.2,
          opacity: 0.9,
          lineCap: 'round',
          interactive: true,
        }
      );
      connectionLine.on('click', () => {
        onSelectFact(link.target);
        setShowQuickSummary(true);
      });
      kgLayer.addLayer(connectionLine);

      // Midpoint Relation Badge Tag
      const midLat = (lat1 + lat2) / 2;
      const midLng = (lng1 + lng2) / 2;
      const badgeIcon = L.divIcon({
        className: 'knowledge-graph-midpoint-badge',
        html: `
          <div class="preserve-contrast px-2.5 py-0.5 text-[9px] font-black text-white border flex items-center gap-1 cursor-pointer select-none map-pin-circle"
               style="background-color: #060a16; border-color: ${link.color};" dir="${dir}">
            <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: ${link.color}"></span>
            <span class="whitespace-nowrap font-bold">${escapeHtml(link.label)}</span>
          </div>
        `,
        iconSize: [84, 22],
        iconAnchor: [42, 11],
      });
      const badgeMarker = L.marker([midLat, midLng], {
        icon: badgeIcon,
        interactive: true,
      });
      badgeMarker.on('click', () => {
        onSelectFact(link.target);
        setShowQuickSummary(true);
      });
      kgLayer.addLayer(badgeMarker);
    });
  }, [selectedFact, facts, showKnowledgeGraphLines, language, dir]);

  // Reset Camera to full view of Greater Kurdistan
  const handleResetCamera = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    try {
      const kurdistanBounds = L.latLngBounds(GREAT_KURDISTAN_POLYGON);
      map.fitBounds(kurdistanBounds, {
        padding: [25, 25],
        maxZoom: 6.2,
        animate: true,
      });
    } catch {
      try {
        map.setView([36.2, 43.8], 5.5);
      } catch {}
    }
  };

  const FilterIconComponent = currentFilterObj.icon;

  return (
    <div
      className={`relative z-0 w-full h-full overflow-hidden select-none ${
        colorMode === 'light' ? 'bg-[#eae7de]' : 'bg-[#12161f]'
      } ${isPickingLocation ? 'cursor-crosshair' : ''}`}
    >
      {/* 1. Leaflet Map Viewport */}
      <div
        ref={mapContainerRef}
        id="kurdish-leaflet-map-host"
        className="w-full h-full z-0 leaflet-container"
        style={{
          width: '100%',
          height: '100%',
          position: 'absolute',
          inset: 0,
          direction: 'ltr',
        }}
      />

      {/* Dynamic Era Atmosphere Lighting & Vignette Overlay (Dark mode only, lightweight radial gradient) */}
      {eraAtmosphere && colorMode !== 'light' && (
        <div
          className={`absolute inset-0 pointer-events-none z-10 ${eraAtmosphere.tintClass}`}
          style={{
            background: `radial-gradient(circle at center, transparent 58%, ${eraAtmosphere.glowColor} 100%)`,
          }}
        />
      )}

      {/* Dynamic Spatial Category Ambient Color Bleed (lightweight gradient instead of blurred inset shadow) */}
      {selectedFact && (
        <div
          className="absolute inset-0 pointer-events-none z-10"
          style={{
            background: `radial-gradient(circle at center, transparent 62%, ${(isPhotoOnlyFact(selectedFact) ? PHOTO_ONLY_MARKER_COLOR : getCategoryInfo(selectedFact, language).color)}1f 100%)`,
          }}
        />
      )}

      {/* 2. 4-Second Kurdistan Border Light Beam Motion Graphic & Illumination directly on real map */}
      <KurdishMapBorderIllumination
        map={leafletMap}
        isActive={!!playMapIntro}
        onComplete={() => {
          if (onMapIntroComplete) onMapIntroComplete();
        }}
        durationMs={4000}
      />

      {/* 3. Unified Calm Top Map Search & Compact Icon Strip (Navbar handles Home/Lang/Theme/Settings) */}
      <div
        className="absolute top-13.5 inset-x-2.5 sm:top-15 sm:inset-x-3 z-30 pointer-events-none flex flex-wrap items-center justify-between gap-1.5 sm:gap-2"
        dir={dir}
      >
        {/* Start Cluster: Expandable Map Search + Compact Icon Strip */}
        <div className="pointer-events-auto flex items-center gap-1.5 min-w-0 max-w-full">
          {/* Expandable Icon-Only Search with Kurdistan -> Magnifier Morph */}
          <KurdistanSearchButton
            variant="map"
            containerRef={mapSearchRef}
            value={mapSearchQuery}
            onFocusInput={() => setShowMapSearchResults(true)}
            onChange={(val) => {
              setMapSearchQuery(val);
              setShowMapSearchResults(true);
            }}
            onAfterClear={() => setShowMapSearchResults(false)}
            placeholder={isEn ? 'Search map...' : 'گەڕان لە نەخشە...'}
            openAriaLabel={isEn ? 'Search map' : 'گەڕان لە نەخشە'}
            clearOrCloseTitle={mapSearchQuery ? (isEn ? 'Clear search' : 'سڕینەوە') : isEn ? 'Close search' : 'داخستن'}
          >
            {/* Live Search Dropdown */}
            {showMapSearchResults && mapSearchQuery.trim().length > 0 && (
              <div
                className={`absolute top-full mt-1.5 start-0 w-72 sm:w-80 rounded-2xl border p-1.5 shadow-2xl backdrop-blur-xl z-50 max-h-72 overflow-y-auto custom-scrollbar ${
                  isDark
                    ? 'bg-[#0b1020]/98 border-white/15 text-slate-100'
                    : 'bg-white/98 border-slate-300 text-slate-900'
                }`}
              >
                {mapSearchMatches.length === 0 ? (
                  <p className={`text-xs px-3 py-3 text-center ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isEn ? 'No matching places found.' : 'هیچ شوێنێک نەدۆزرایەوە.'}
                  </p>
                ) : (
                  <div className="space-y-0.5">
                    {mapSearchMatches.map((match) => {
                      const cat = getCategoryInfo(match, language);
                      const img = getFactDisplayImage(match);
                      return (
                        <button
                          key={match.id}
                          type="button"
                          onClick={() => {
                            onSelectFact(match);
                            setShowQuickSummary(true);
                            setShowMapSearchResults(false);
                            setMapSearchQuery('');
                          }}
                          className={`w-full flex items-center gap-2.5 p-2 rounded-xl text-start transition-colors cursor-pointer ${
                            isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-amber-50'
                          }`}
                        >
                          <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 border border-amber-500/30 bg-black/80 flex items-center justify-center">
                            {img ? (
                              <img src={getOptimizedImageUrl(img, 'thumb')} alt={match.name} className="w-full h-full object-cover" />
                            ) : (
                              <MapPin className="w-4 h-4 text-amber-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold truncate">{match.name}</p>
                            <p className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                              {cat.name}
                              {(match.year || match.century) ? ` · ${match.year || match.century}` : ''}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </KurdistanSearchButton>

          {/* Compact Icon-Only Strip: Category | Province | Reset Camera */}
          <div className="glass-dock-2026 rounded-xl p-0.5 flex items-center gap-0.5 shadow-lg shrink-0">
            <button
              type="button"
              onClick={() => setIsCategoryModalOpen((prev) => !prev)}
              className={`relative flex items-center justify-center w-8 h-7.5 rounded-lg transition-all cursor-pointer active:scale-95 ${
                activeTagFilter !== 'all'
                  ? isDark
                    ? 'bg-amber-400/25 text-amber-300'
                    : 'bg-amber-100 text-amber-950'
                  : isDark
                  ? 'text-slate-200 hover:text-amber-300 hover:bg-white/[0.08]'
                  : 'text-slate-800 hover:text-amber-900 hover:bg-amber-50'
              }`}
              title={
                activeTagFilter === 'all'
                  ? isEn
                    ? 'Filter by category'
                    : 'پۆلێنەکان'
                  : `${isEn ? 'Category' : 'پۆلێن'}: ${isEn ? currentFilterObj.shortLabelEn : currentFilterObj.shortLabel}`
              }
              aria-label={isEn ? 'Filter by category' : 'پۆلێنەکان'}
            >
              <Layers className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
              {activeTagFilter !== 'all' && (
                <span
                  className="preserve-circle absolute top-1 end-1 w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: getAccessibleCategoryColor(currentFilterObj.color, isDark) }}
                />
              )}
            </button>

            <div className={`w-[1px] h-4 ${isDark ? 'bg-white/10' : 'bg-slate-300'}`} />

            <button
              type="button"
              onClick={() => setIsProvinceModalOpen((prev) => !prev)}
              className={`relative flex items-center justify-center w-8 h-7.5 rounded-lg transition-all cursor-pointer active:scale-95 ${
                activeProvince !== 'all'
                  ? isDark
                    ? 'bg-amber-400/25 text-amber-300'
                    : 'bg-amber-100 text-amber-950'
                  : isDark
                  ? 'text-slate-200 hover:text-amber-300 hover:bg-white/[0.08]'
                  : 'text-slate-800 hover:text-amber-900 hover:bg-amber-50'
              }`}
              title={
                activeProvince === 'all'
                  ? isEn
                    ? 'Filter by province'
                    : 'پارێزگاکان'
                  : `${isEn ? 'Province' : 'پارێزگا'}: ${isEn ? currentProvinceObj?.nameEn || currentProvinceObj?.name : currentProvinceObj?.name}`
              }
              aria-label={isEn ? 'Filter by province' : 'پارێزگاکان'}
            >
              <MapPin className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
              {activeProvince !== 'all' && (
                <span className="preserve-circle absolute top-1 end-1 w-1.5 h-1.5 rounded-full bg-amber-500" />
              )}
            </button>

            <div className={`w-[1px] h-4 ${isDark ? 'bg-white/10' : 'bg-slate-300'}`} />

            <button
              type="button"
              onClick={handleResetCamera}
              className={`flex items-center justify-center w-8 h-7.5 rounded-lg transition-all cursor-pointer active:scale-95 ${
                isDark
                  ? 'text-slate-200 hover:text-amber-300 hover:bg-white/[0.08]'
                  : 'text-slate-800 hover:text-amber-900 hover:bg-amber-50'
              }`}
              title={isEn ? 'Reset map view to Greater Kurdistan' : 'گەڕانەوەی دیدی نەخشە بۆ کوردستانی گەورە'}
              aria-label={isEn ? 'Reset map view' : 'گەڕانەوەی دیدی نەخشە'}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* End Cluster: Admin Quick Bar when active */}
        {isAdmin && (
          <div className="pointer-events-auto flex items-center gap-1.5 flex-wrap">
            <div
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded-xl glass-dock-2026 border shadow-lg ${
                isDark ? 'border-amber-400/30' : 'border-amber-400/50'
              }`}
            >
              <span className={`preserve-circle w-2 h-2 rounded-full animate-pulse shrink-0 ${isDark ? 'bg-amber-400' : 'bg-amber-600'}`} />
              {onOpenSubmittedPhotos && (
                <button
                  type="button"
                  onClick={onOpenSubmittedPhotos}
                  className={`flex items-center gap-1 px-2 h-7.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    isDark
                      ? 'bg-amber-500/20 hover:bg-amber-500/35 text-amber-200'
                      : 'bg-amber-100 hover:bg-amber-200 text-amber-950'
                  }`}
                  title={isEn ? 'Submitted photos' : 'وێنە نێردراوەکان'}
                >
                  <Images className="w-3.5 h-3.5" />
                  {typeof pendingSubmissionsCount === 'number' && pendingSubmissionsCount > 0 && (
                    <span className="preserve-contrast px-1.5 rounded-full bg-amber-600 text-white font-black text-[10px]">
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
                    className={`flex items-center gap-1 px-2 h-7.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      isDark ? 'text-slate-200 hover:bg-white/10' : 'text-slate-800 hover:bg-slate-100'
                    }`}
                    title={isEn ? 'Add quick photo' : 'وێنەی نوێ'}
                  >
                    <ImageIcon className={`w-3.5 h-3.5 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
                    <span className="hidden lg:inline">{isEn ? 'Photo' : 'وێنە'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAddFact('standard')}
                    className={`flex items-center gap-1 px-2 h-7.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      isDark ? 'text-slate-200 hover:bg-white/10' : 'text-slate-800 hover:bg-slate-100'
                    }`}
                    title={isEn ? 'Add topic' : 'بابەتی نوێ'}
                  >
                    <Plus className={`w-3.5 h-3.5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} />
                    <span className="hidden lg:inline">{isEn ? 'Topic' : 'بابەت'}</span>
                  </button>
                </>
              )}
              {onLogoutAdmin && (
                <button
                  type="button"
                  onClick={onLogoutAdmin}
                  className={`flex items-center gap-1 px-2 h-7.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                    isDark ? 'text-rose-300 hover:bg-rose-950/60' : 'text-rose-700 hover:bg-rose-100'
                  }`}
                  title={isEn ? 'Exit Admin' : 'دەرچوون'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3B. Status Pills Below Top Toolbar: Pick Mode / Category Filter / Authority Focus / Empty EN Helper */}
      <div className="absolute top-[52px] sm:top-[58px] left-1/2 -translate-x-1/2 z-20 pointer-events-none flex flex-col items-center gap-1.5 max-w-[92vw]" dir={dir}>
        {/* A. Picking Location Prompt */}
        {isPickingLocation ? (
          <div className="preserve-contrast flex items-center gap-2 pointer-events-auto px-4 py-2 rounded-xl bg-amber-500/95 text-slate-950 font-bold text-xs shadow-[0_0_30px_rgba(245,158,11,0.5)] border border-amber-300 animate-bounce">
            <Crosshair className="w-4 h-4 text-slate-950 animate-spin shrink-0" />
            <span>
              {isEn
                ? 'Click anywhere on the map to place coordinates'
                : 'کلیک لەسەر هەر شوێنێکی نەخشە بکە بۆ دانانی پۆینتی دەسەڵات'}
            </span>
            {onCancelPickLocation && (
              <button
                onClick={onCancelPickLocation}
                className="ms-2 px-2 py-0.5 rounded bg-black text-amber-300 text-[10px] font-mono cursor-pointer shrink-0"
              >
                {isEn ? 'Cancel' : 'پەشیمانبوونەوە'}
              </button>
            )}
          </div>
        ) : null}

        {/* B. Active Filter Persistent Badge */}
        {activeTagFilter !== 'all' && (
          <div className={`pointer-events-auto flex items-center gap-2 px-3.5 py-1.5 rounded-full liquid-glass-dock border shadow-lg animate-fade-in text-start ${
            isDark ? 'border-white/20' : 'border-slate-300'
          }`}>
            <span
              className="w-2 h-2 rounded-full shrink-0 shadow-[0_0_8px_currentColor]"
              style={{
                backgroundColor: getAccessibleCategoryColor(currentFilterObj.color, isDark),
                color: getAccessibleCategoryColor(currentFilterObj.color, isDark),
              }}
            />
            <FilterIconComponent
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: getAccessibleCategoryColor(currentFilterObj.color, isDark) }}
            />
            <span className={`text-xs font-bold tracking-wide truncate max-w-[180px] sm:max-w-xs ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}>
              {isEn ? currentFilterObj.labelEn : currentFilterObj.label}
            </span>
            <span className={`text-[10px] font-mono font-semibold px-1.5 py-0.2 rounded-full border shrink-0 ${
              isDark
                ? 'liquid-glass-subtle text-amber-300 border-white/10'
                : 'bg-amber-100 text-amber-900 border-amber-300'
            }`}>
              {formatDigits(visibleFacts.length, language)} {isEn ? 'sites' : 'شوێن'}
            </span>
            <button
              onClick={() => handleSelectTagFilter('all')}
              className={`p-1 -me-1 rounded-full transition-colors cursor-pointer ${
                isDark
                  ? 'text-amber-400 hover:text-white hover:bg-white/10'
                  : 'text-amber-800 hover:text-slate-950 hover:bg-amber-100'
              }`}
              title={isEn ? 'Clear category filter' : 'لابردنی فلتەر و پیشاندانی هەمووی'}
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* C. Principality / Authority Focus Isolation Indicator */}
        {isPrincipalityFocusActive && relatedFactIdsSet && selectedFact && isPrincipalityFact(selectedFact) && (
          <div className={`pointer-events-auto flex items-center gap-2 px-3.5 py-1.5 rounded-full liquid-glass-dock border shadow-lg animate-fade-in text-start ${
            isDark ? 'border-amber-400/50' : 'border-amber-500/50'
          }`}>
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isDark ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]' : 'bg-amber-600'
              }`}
            />
            <Crown className={`w-4 h-4 shrink-0 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
            <span className={`text-xs font-bold font-heading truncate max-w-[160px] sm:max-w-xs ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}>
              {isEn ? 'Focus: ' : 'فۆکەس: '}
              <span className={`font-extrabold ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>{selectedFact.name}</span>
            </span>
            <button
              onClick={() => setIsPrincipalityFocusActive(false)}
              className={`flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ms-1 border shrink-0 ${
                isDark
                  ? 'bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 hover:text-white border-amber-400/30'
                  : 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300'
              }`}
              title={isEn ? 'Show all historical sites on map' : 'پیشاندانی هەموو شوێنەکانی تر لەسەر نەخشە'}
            >
              <X className={`w-3 h-3 ${isDark ? 'text-amber-300' : 'text-amber-800'}`} />
              <span>{isEn ? 'Show All' : 'پیشاندانی هەمووی'}</span>
            </button>
          </div>
        )}

        {/* D. Empty English Dataset Helper Card */}
        {isEn && facts.length === 0 && (
          <div className={`pointer-events-auto mt-2 px-4 py-3 rounded-2xl glass-dock-2026 border shadow-2xl flex flex-col sm:flex-row items-center gap-3 text-start max-w-lg animate-fade-in ${
            isDark ? 'border-amber-400/40' : 'border-amber-400/60'
          }`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${
                isDark ? 'bg-amber-500/20 border-amber-400/40' : 'bg-amber-100 border-amber-300'
              }`}>
                <Globe className={`w-4 h-4 ${isDark ? 'text-amber-300' : 'text-amber-800'}`} />
              </div>
              <div className="min-w-0">
                <p className={`text-xs font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>English Historical Archive</p>
                <p className={`text-[11px] leading-snug ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  {isAdmin
                    ? 'This independent English archive is empty. Open Directory to AI-translate Kurdish entries or add English topics.'
                    : 'No English historical entries have been published yet. Switch to Kurdish Sorani or check back soon.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {isAdmin && onOpenMenu && (
                <button
                  type="button"
                  onClick={onOpenMenu}
                  className="preserve-contrast px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-extrabold text-[11px] transition-all cursor-pointer active:scale-95 whitespace-nowrap"
                >
                  Open AI Translator
                </button>
              )}
              <button
                type="button"
                onClick={toggleLanguage}
                className={`px-3 py-1.5 rounded-xl border font-bold text-[11px] transition-all cursor-pointer active:scale-95 whitespace-nowrap ${
                  colorMode === 'light'
                    ? 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-400'
                    : 'bg-white/10 hover:bg-white/20 text-amber-200 border-white/15'
                }`}
              >
                کوردی
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. iOS 26 Liquid Glass Horizontal Capsule Bubble anchored above the selected point */}
      {selectedFact && showQuickSummary && (() => {
        const displayImg = getFactDisplayImage(selectedFact);
        const isPhotoPin = isPhotoOnlyFact(selectedFact);
        const categoryInfo = getCategoryInfo(selectedFact, language);
        const pointAccentColor = isPhotoPin ? PHOTO_ONLY_MARKER_COLOR : categoryInfo.color;
        const rawTitle = (selectedFact.name || '').trim();
        const rawCaption = (selectedFact.imageCaption || '').trim();
        const genericPhotoTitles = new Set(['وێنەی مێژوویی', 'Historical Photograph', 'Historical Photo']);
        const displayTitle =
          isPhotoPin && (!rawTitle || genericPhotoTitles.has(rawTitle)) && rawCaption
            ? rawCaption
            : rawTitle || rawCaption || (isEn ? 'Historical Point' : 'خاڵی مێژوویی');

        const cleanLocation = getCleanLocationLabel(selectedFact, language);
        const yearOrCentury = selectedFact.year || selectedFact.century;

        // Deduplicate repeated title/location prefixes from summary; omit summary entirely for photo-only pins
        let dedupedSummary = '';
        if (!isPhotoPin) {
          let rawSummary = (selectedFact.fullText || selectedFact.desc || '').trim();
          if (displayTitle && rawSummary) {
            const escapedTitle = displayTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            rawSummary = rawSummary
              .replace(new RegExp(`^${escapedTitle}\\s*[:：\\-–—،,.\\s]*`, 'i'), '')
              .trim();
          }
          const normalizedTitle = displayTitle.toLowerCase();
          const normalizedSummary = rawSummary.toLowerCase();
          const normalizedLoc = (cleanLocation || '').trim().toLowerCase();
          if (
            rawSummary &&
            normalizedSummary !== normalizedTitle &&
            normalizedSummary !== normalizedLoc
          ) {
            dedupedSummary = rawSummary;
          }
        }

        const handleCopyBubbleTopic = async () => {
          let ok = await copyTopicToClipboard(selectedFact, language);
          if (!ok) {
            try {
              if (navigator?.clipboard?.writeText) {
                await navigator.clipboard.writeText(
                  isEn
                    ? `📌 «${displayTitle}»\n\n${selectedFact.fullText || selectedFact.desc}\n\n📍 Location: ${selectedFact.desc}\n🔗 ${getShareableTopicUrl(selectedFact.id, language)}\n\nSource: kurdistan info map`
                    : `📌 «${displayTitle}»\n\n${selectedFact.fullText || selectedFact.desc}\n\n📍 شوێن: ${selectedFact.desc}\n🔗 ${getShareableTopicUrl(selectedFact.id, language)}\n\nسەرچاوە: نەخشە زانیاری کوردستان-kurdistan info map`
                );
                ok = true;
              }
            } catch {
              // ignore clipboard failure
            }
          }
          if (ok) {
            setCopiedSummary(true);
            if (copiedSummaryTimeoutRef.current) clearTimeout(copiedSummaryTimeoutRef.current);
            copiedSummaryTimeoutRef.current = setTimeout(() => setCopiedSummary(false), 2000);
          }
        };

        return (
          <div
            ref={bubbleAnchorRef}
            dir={dir}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              if (e.touches.length <= 1) e.stopPropagation();
            }}
            className="absolute top-0 left-0 z-40 will-change-transform"
            style={{ opacity: 0, pointerEvents: 'none', transformOrigin: '0 0' }}
          >
            <div
              ref={bubbleCardRef}
              className="preserve-contrast relative w-[min(420px,calc(100vw-16px))] sm:w-[540px] text-start select-text"
              style={{ transform: 'translate(-50%, calc(-100% - 14px))' }}
            >
              {/* Luminous Liquid-Glass Stem & Droplet Connector aligned directly to the map pin */}
              <div
                ref={bubbleArrowTopRef}
                aria-hidden="true"
                className="hidden absolute left-1/2 -top-3.5 -ml-1.5 w-3 flex-col items-center pointer-events-none z-0"
              >
                <span className="w-2 h-2 rounded-full bg-amber-300/95 border border-white/80 shadow-[0_0_12px_rgba(251,191,36,0.95)]" />
                <span className="w-px h-2 bg-gradient-to-b from-amber-300/90 to-white/40" />
              </div>
              <div
                ref={bubbleArrowBottomRef}
                aria-hidden="true"
                className="flex absolute left-1/2 -bottom-3.5 -ml-1.5 w-3 flex-col items-center pointer-events-none z-0"
              >
                <span className="w-px h-2 bg-gradient-to-t from-amber-300/90 to-white/40" />
                <span className="w-2 h-2 rounded-full bg-amber-300/95 border border-white/80 shadow-[0_0_12px_rgba(251,191,36,0.95)]" />
              </div>

              {/* Liquid Glass Horizontal Capsule */}
              <div className="relative z-10 rounded-[28px] p-3 sm:p-3.5 overflow-hidden map-glass-bubble">
                {/* Refractive Specular Rim Glow */}
                <div className="pointer-events-none absolute inset-x-10 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-white/75 to-transparent z-20" />
                <div className="pointer-events-none absolute inset-x-12 bottom-0 h-px bg-gradient-to-r from-transparent via-amber-300/55 to-transparent z-20" />

                {/* Floating Crystal Close Pill */}
                <button
                  type="button"
                  onClick={() => setShowQuickSummary(false)}
                  className="absolute top-3 end-3 z-20 w-7 h-7 rounded-full bg-white/15 hover:bg-white/28 backdrop-blur-md border border-white/30 text-white hover:text-amber-200 flex items-center justify-center transition-all cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]"
                  title={isEn ? 'Close' : 'داخستن'}
                  aria-label={isEn ? 'Close' : 'داخستن'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>

                {/* Single Horizontal Row: Image + Text/Actions Side by Side */}
                <div className="relative z-10 flex items-stretch gap-3 sm:gap-4">
                  {/* Photo Slot (2x larger) */}
                  {displayImg ? (
                    <div
                      onClick={() =>
                        setLightboxImage({
                          url: displayImg,
                          caption: selectedFact.imageCaption,
                          title: displayTitle,
                        })
                      }
                      className="relative w-[156px] h-[168px] sm:w-[216px] sm:h-[208px] self-stretch rounded-[20px] shrink-0 overflow-hidden bg-black/40 border border-white/25 shadow-[0_8px_22px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.35)] group cursor-pointer"
                    >
                      <img
                        src={getOptimizedImageUrl(displayImg, 'thumb')}
                        alt={selectedFact.imageCaption || displayTitle}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-white/10" />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxImage({
                            url: displayImg,
                            caption: selectedFact.imageCaption,
                            title: displayTitle,
                          });
                        }}
                        className="absolute bottom-2 end-2 w-7 h-7 rounded-full bg-black/50 hover:bg-black/75 backdrop-blur-md border border-white/35 text-amber-200 flex items-center justify-center transition-colors cursor-pointer"
                        title={isEn ? 'Enlarge photo' : 'گەورەکردنی وێنە'}
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setFactToSubmitPhoto(selectedFact)}
                      className="w-[144px] min-h-[156px] sm:w-[196px] sm:min-h-[192px] self-stretch rounded-[20px] shrink-0 bg-white/[0.1] hover:bg-amber-400/18 border border-dashed border-amber-300/45 hover:border-amber-300/75 flex flex-col items-center justify-center gap-2 px-3 text-center transition-all cursor-pointer active:scale-95"
                      title={isEn ? 'Suggest Image URL' : 'ناردنی لینکی وێنە'}
                    >
                      <Camera className="w-6 h-6 text-amber-300" />
                      <span className="text-xs font-bold text-amber-100 leading-tight">
                        {isEn ? 'Add photo' : 'ناردنی وێنە'}
                      </span>
                    </button>
                  )}

                  {/* Content & Actions Column */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2 py-0.5">
                    <div>
                      <h3
                        className={`pe-8 text-[14.5px] sm:text-[15.5px] font-extrabold font-heading text-white leading-snug ${
                          isPhotoPin ? 'line-clamp-2' : 'line-clamp-1'
                        }`}
                      >
                        {displayTitle}
                      </h3>

                      <div className="flex items-center gap-1.5 text-[11px] sm:text-[11.5px] text-amber-100/95 mt-0.5 truncate">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0 shadow-[0_0_6px_currentColor]"
                          style={{ backgroundColor: pointAccentColor, color: pointAccentColor }}
                        />
                        {cleanLocation && (
                          <span className="truncate font-semibold">{cleanLocation}</span>
                        )}
                        {cleanLocation && yearOrCentury && (
                          <span aria-hidden="true" className="text-white/45 font-mono">·</span>
                        )}
                        {yearOrCentury && (
                          <span className="font-mono tabular-nums font-bold text-amber-300 shrink-0">
                            {yearOrCentury}
                          </span>
                        )}
                      </div>

                      {dedupedSummary && (
                        <p className="mt-1.5 text-[12px] sm:text-[12.5px] leading-[1.52] text-slate-100 line-clamp-3">
                          {dedupedSummary}
                        </p>
                      )}
                    </div>

                    {/* Two Compact Modern Liquid Glass Pill Buttons */}
                    <div className="flex items-center gap-2 pt-0.5">
                      {onOpenDetail && (
                        <button
                          type="button"
                          onClick={() => onOpenDetail(selectedFact)}
                          className="map-glass-btn-gold flex-1 h-8 px-3.5 rounded-full text-white font-bold text-[11.5px] sm:text-[12px] flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.96]"
                        >
                          <BookOpen className="w-3.5 h-3.5 stroke-[2.2] text-amber-200 shrink-0" />
                          <span className="truncate">{isEn ? 'More Info' : 'زانیاری زیاتر'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleCopyBubbleTopic}
                        className={`h-8 px-3.5 rounded-full text-[11.5px] sm:text-[12px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.96] shrink-0 ${
                          copiedSummary
                            ? 'bg-emerald-500/30 border border-emerald-300/65 text-emerald-100 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]'
                            : 'map-glass-btn-crystal text-white'
                        }`}
                        title={isEn ? 'Copy share link & summary' : 'کۆپیکردنی بەستەر و کورتە'}
                      >
                        {copiedSummary ? (
                          <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                        )}
                        <span>
                          {copiedSummary
                            ? isEn
                              ? 'Copied'
                              : 'کۆپی کرا'
                            : isEn
                              ? 'Copy'
                              : 'کۆپی'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 5. Bottom Timeline Slider Dock */}
      <div
        className="absolute z-30 pointer-events-auto flex flex-col items-center gap-1 transition-all left-1.5 right-1.5 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-full sm:max-w-xl"
        style={{
          bottom: 'max(4.55rem, calc(env(safe-area-inset-bottom, 0px) + 4.35rem))',
        }}
      >
        {/* Timeline Slider Component */}
        <TimelineSlider
          facts={facts}
          selectedYear={selectedYear}
          onYearChange={(newYear) => {
            if (onYearChange) onYearChange(newYear);
          }}
          filteredCount={visibleFacts.length}
          totalCount={facts.length}
        />

        {/* Selected Fact Capsule (when inspector is minimized) */}
        {selectedFact && !showQuickSummary && (
          <button
            dir={dir}
            onClick={() => {
              const map = mapInstanceRef.current;
              const lat = Number(selectedFact.lat);
              const lng = Number(selectedFact.lng);
              if (map && Number.isFinite(lat) && Number.isFinite(lng)) {
                const currentZ = map.getZoom();
                const targetZ = Math.max(currentZ, 7.5);
                bubbleBaseZoomRef.current = targetZ;
                const size = map.getSize();
                const projected = map.project([lat, lng], targetZ);
                const bubbleOffsetPx = Math.min(138, Math.max(88, Math.round(size.y * 0.17)));
                const targetLatLng = map.unproject(
                  L.point(projected.x, projected.y - bubbleOffsetPx),
                  targetZ
                );
                map.flyTo(targetLatLng, targetZ, {
                  animate: true,
                  duration: 0.9,
                  easeLinearity: 0.25,
                });
              }
              setShowQuickSummary(true);
            }}
            className="group relative flex items-center gap-2 px-3.5 py-2 rounded-2xl liquid-glass-btn shadow-lg cursor-pointer transition-all duration-200 active:scale-95 animate-fade-in text-start overflow-hidden"
            title={isEn ? 'Open topic inspector' : 'کردنەوەی زانیاریی شوێنی هەڵبژێردراو'}
          >
            <div className="w-3.5 h-2.5 rounded-xs bg-gradient-to-b from-red-600 via-white to-emerald-600 flex items-center justify-center shadow-xs shrink-0">
              <span className="text-[5px] text-amber-500 font-bold leading-none select-none">☀️</span>
            </div>

            <span
              className={`text-xs font-bold tracking-wide transition-colors truncate max-w-[160px] sm:max-w-xs ${
                isDark ? 'text-white group-hover:text-amber-300' : 'text-slate-900 group-hover:text-amber-800'
              }`}
            >
              {selectedFact.name}
            </span>

            {(selectedFact.year || selectedFact.century) && (
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${
                  isDark
                    ? 'text-amber-300 bg-white/10 border-white/15'
                    : 'text-amber-900 bg-amber-100 border-amber-300 font-bold'
                }`}
              >
                {selectedFact.year || selectedFact.century}
              </span>
            )}

            <span
              className={`text-[10px] font-bold flex items-center gap-0.5 ms-0.5 ps-1.5 border-s shrink-0 ${
                isDark ? 'text-amber-400 border-white/15' : 'text-amber-800 border-slate-300'
              }`}
            >
              <span>{isEn ? 'Open' : 'کردنەوە'}</span>
              <ChevronUp className="w-3 h-3" />
            </span>
          </button>
        )}
      </div>

      {/* Full-Screen Lightbox Modal for Topic Image */}
      {lightboxImage && (
        <div
          dir={dir}
          className="preserve-contrast fixed inset-0 z-[1500] flex items-center justify-center p-4 bg-black/85 backdrop-blur-2xl animate-fade-in text-start"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-3xl w-full liquid-glass-card rounded-3xl p-4 sm:p-6 shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_25px_80px_rgba(0,0,0,0.95),0_0_40px_rgba(245,158,11,0.2)] backdrop-blur-3xl flex flex-col items-center overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="glass-specular-ray" />
            <div className="w-full flex items-center justify-between pb-3 mb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl liquid-glass-btn flex items-center justify-center text-amber-300">
                  <Camera className="w-4 h-4" />
                </div>
                <h4 className="text-sm sm:text-base font-bold text-white">
                  {lightboxImage.title}
                </h4>
              </div>
              <button
                onClick={() => setLightboxImage(null)}
                className="w-8 h-8 rounded-xl liquid-glass-btn flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
                title={isEn ? 'Close' : 'داخستن'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative rounded-2xl overflow-hidden border border-white/20 max-h-[65vh] w-full flex items-center justify-center bg-black/90 shadow-2xl">
              <img
                src={getOptimizedImageUrl(lightboxImage.url, 'full')}
                alt={lightboxImage.caption || lightboxImage.title}
                loading="eager"
                decoding="async"
                className="max-h-[65vh] w-auto max-w-full object-contain"
              />
            </div>

            {lightboxImage.caption && (
              <div className="mt-3.5 w-full p-2.5 px-3.5 rounded-xl liquid-glass-subtle text-amber-200 text-xs sm:text-[13px] backdrop-blur-md flex items-center gap-2">
                <Camera className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="font-medium">{lightboxImage.caption}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Theme Selector Modal */}
      <React.Suspense fallback={null}>
        <ThemeSelectorModal
          isOpen={isThemeModalOpen}
          onClose={() => setIsThemeModalOpen(false)}
        />
      </React.Suspense>

      {/* Category Selection Popover Modal */}
      {isCategoryModalOpen && (
        <div
          className={`fixed inset-0 z-[1200] flex items-center justify-center p-3 sm:p-4 backdrop-blur-md animate-fade-in text-start ${
            isDark ? 'bg-black/75' : 'bg-slate-900/45'
          }`}
          onClick={() => setIsCategoryModalOpen(false)}
        >
          <div
            className={`relative w-full max-w-md liquid-glass-panel rounded-3xl p-4 sm:p-5 border max-h-[90dvh] flex flex-col overflow-hidden ${
              isDark
                ? 'border-white/20 shadow-[0_25px_70px_rgba(0,0,0,0.95),0_0_35px_rgba(245,158,11,0.2)]'
                : 'border-slate-300 shadow-[0_25px_70px_rgba(15,23,42,0.22)]'
            }`}
            onClick={(e) => e.stopPropagation()}
            dir={dir}
          >
            <div className="glass-specular-ray" />

            {/* Header */}
            <div className={`flex items-center justify-between pb-3 mb-3 border-b shrink-0 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl liquid-glass-btn flex items-center justify-center border ${
                    isDark ? 'text-amber-400 border-amber-400/30' : 'text-amber-700 border-amber-400/60'
                  }`}
                >
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h3 className={`text-sm sm:text-base font-extrabold font-heading ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {isEn ? 'Map Historical Categories' : 'پۆلێنی شوێنەکان لەسەر نەخشە'}
                  </h3>
                  <p className={`text-[11px] font-light ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {isEn
                      ? 'Select a category to filter sites displayed on the map'
                      : 'یەک جۆر پۆلێن دیاریبکە بۆ پیشاندانی تەنها ئەو بابەتانە'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsCategoryModalOpen(false)}
                className={`w-8 h-8 rounded-xl liquid-glass-btn flex items-center justify-center transition-colors cursor-pointer ${
                  isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-950'
                }`}
                title={isEn ? 'Close' : 'داخستن'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Category Options List */}
            <div className="space-y-1.5 overflow-y-auto pe-1 custom-scrollbar flex-1">
              {TAG_FILTER_OPTIONS.map((opt) => {
                const isSelected = activeTagFilter === opt.id;
                const count = tagCounts[opt.id] ?? 0;
                const IconComp = opt.icon;
                const accessibleOptColor = getAccessibleCategoryColor(opt.color, isDark);

                return (
                  <button
                    key={opt.id}
                    onClick={() => {
                      handleSelectTagFilter(opt.id);
                    }}
                    className={`w-full flex items-center justify-between p-2.5 sm:p-3 rounded-2xl transition-all cursor-pointer text-start group border ${
                      isSelected
                        ? 'liquid-glass-btn-active shadow-md border-amber-400/80 font-bold'
                        : `liquid-glass-btn ${
                            isDark
                              ? 'hover:border-amber-400/40 text-slate-200 hover:text-white'
                              : 'hover:border-amber-500/60 text-slate-800 hover:text-slate-950'
                          }`
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                          isSelected
                            ? isDark
                              ? 'bg-black/15 border-black/20'
                              : 'bg-white/20 border-white/30'
                            : isDark
                              ? 'bg-white/5 border-white/10'
                              : 'bg-slate-100 border-slate-200'
                        }`}
                        style={!isSelected ? { color: accessibleOptColor, borderColor: `${accessibleOptColor}40` } : undefined}
                      >
                        <IconComp className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span
                          className={`block text-xs sm:text-sm font-heading font-bold truncate ${
                            isSelected
                              ? 'font-extrabold'
                              : isDark
                                ? 'text-white group-hover:text-amber-300'
                                : 'text-slate-900 group-hover:text-amber-800'
                          }`}
                        >
                          {isEn ? opt.labelEn : opt.label}
                        </span>
                        {opt.id !== 'all' && (
                          <span
                            className={`block text-[10px] truncate ${
                              isSelected
                                ? 'opacity-85 font-medium'
                                : isDark
                                  ? 'text-slate-400 font-light'
                                  : 'text-slate-600 font-normal'
                            }`}
                          >
                            {isEn ? opt.shortLabelEn : opt.shortLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                          isSelected
                            ? isDark
                              ? 'bg-black/20 border-black/30'
                              : 'bg-white/20 border-white/30'
                            : isDark
                              ? 'bg-white/10 text-amber-300 border-white/10'
                              : 'bg-amber-100 text-amber-900 border-amber-300'
                        }`}
                      >
                        {formatDigits(count, language)} {isEn ? 'sites' : 'شوێن'}
                      </span>
                      {isSelected && <Check className="w-4 h-4 ms-1 stroke-[3]" />}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Reset Footer */}
            {activeTagFilter !== 'all' && (
              <div className={`pt-3 mt-3 border-t flex justify-end shrink-0 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
                <button
                  onClick={() => {
                    handleSelectTagFilter('all');
                  }}
                  className={`px-3.5 py-1.5 rounded-xl liquid-glass-btn text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border ${
                    isDark
                      ? 'text-amber-300 hover:text-white border-white/10'
                      : 'text-amber-900 hover:text-slate-950 border-slate-300'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                  <span>
                    {isEn ? 'Clear filter & show all sites' : 'لابردنی فلتەر و پیشاندانی هەموو شوێنەکان'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Submit Photo Suggestion Modal for facts without image on map */}
      {factToSubmitPhoto && (
        <SubmitPhotoModal
          fact={factToSubmitPhoto}
          isOpen={!!factToSubmitPhoto}
          onClose={() => setFactToSubmitPhoto(null)}
        />
      )}

      {/* Province Selector Modal on Map */}
      <ProvinceSelectorModal
        isOpen={isProvinceModalOpen}
        onClose={() => setIsProvinceModalOpen(false)}
        facts={facts}
        selectedProvinceId={activeProvince}
        onSelectProvince={handleSelectProvince}
      />
    </div>
  );
};

export const KurdishDarkLeafletMap = React.memo(KurdishDarkLeafletMapInner);
