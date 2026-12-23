import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { FactItem } from './data/kurdishHistoryData';
import { CategoryId, CollectionItem, HistoricalSource, PhotoSubmission, TopicSubmission } from './types/history';
import {
  loadStoredFacts,
  loadStoredCollections,
  clearLegacyAdminStorage,
} from './services/historyStorageService';
import {
  getAdminAuthIdToken,
  signOutAdmin,
  subscribeToAdminAuth,
} from './services/firebase';
import {
  loadCachedSources,
  syncCloudSourcesWithCache,
  subscribeToCloudSources,
} from './services/firestoreSourcesService';
import {
  subscribeToTopicSubmissions,
  updateTopicSubmissionStatus,
} from './services/firestoreTopicSubmissionsService';
import {
  syncCloudFactsWithCache,
  syncCloudCollectionsWithCache,
  subscribeToCloudFacts,
  saveFactToCloud,
  deleteFactFromCloud,
  saveNotesToCloud,
  updateFactRelationsInCloud,
  subscribeToCloudCollections,
  saveCollectionToCloud,
  deleteCollectionFromCloud,
  subscribeToPhotoSubmissions,
  subscribeToTranslatedFactIds,
  getFactFromCloud,
} from './services/firestoreHistoryService';
import { HeroSection, HAS_LOCAL_HERO_PHOTOS } from './components/HeroSection';
import { Navbar, MobileBottomNav, AppWorkspaceView } from './components/Navbar';
import { TabMorphTransition } from './components/TabBarThreadMorph';

// Resilient dynamic import helper with automatic retry for network or dev-server transient hiccups
function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<any>,
  namedExport?: string
) {
  return React.lazy(async () => {
    try {
      const mod = await importer();
      const component =
        (namedExport && mod[namedExport]) ||
        mod.default ||
        Object.values(mod).find((v) => typeof v === 'function');
      return { default: component as T };
    } catch (error) {
      console.warn('Initial dynamic import failed, retrying...', error);
      await new Promise((resolve) => setTimeout(resolve, 750));
      const mod = await importer();
      const component =
        (namedExport && mod[namedExport]) ||
        mod.default ||
        Object.values(mod).find((v) => typeof v === 'function');
      return { default: component as T };
    }
  });
}

// Code-split heavy workspace views & secondary modals for instant zero-lag initial page load
const KurdishDarkLeafletMap = lazyWithRetry(
  () => import('./components/KurdishDarkLeafletMap'),
  'KurdishDarkLeafletMap'
);
const FactsList = lazyWithRetry(() => import('./components/FactsList'), 'FactsList');
const FactDetailModal = lazyWithRetry(() => import('./components/FactDetailModal'), 'FactDetailModal');
const AdminPinModal = lazyWithRetry(() => import('./components/AdminPinModal'), 'AdminPinModal');
const FactEditorModal = lazyWithRetry(() => import('./components/FactEditorModal'), 'FactEditorModal');
const CollectionManagerModal = lazyWithRetry(() => import('./components/CollectionManagerModal'), 'CollectionManagerModal');
const ThemeSelectorModal = lazyWithRetry(() => import('./components/ThemeSelectorModal'), 'ThemeSelectorModal');
const AppSettingsModal = lazyWithRetry(() => import('./components/AppSettingsModal'), 'AppSettingsModal');
const SubmittedPhotosModal = lazyWithRetry(() => import('./components/SubmittedPhotosModal'), 'SubmittedPhotosModal');
const CrossLangSyncModal = lazyWithRetry(() => import('./components/CrossLangSyncModal'), 'CrossLangSyncModal');
const TelegramBroadcastUnlockModal = lazyWithRetry(
  () => import('./components/TelegramBroadcastUnlockModal'),
  'TelegramBroadcastUnlockModal'
);
const TelegramConnectionModal = lazyWithRetry(
  () => import('./components/TelegramConnectionModal'),
  'TelegramConnectionModal'
);
const UserAnalyticsModal = lazyWithRetry(
  () => import('./components/UserAnalyticsModal'),
  'UserAnalyticsModal'
);
const SourcesModal = lazyWithRetry(
  () => import('./components/SourcesModal'),
  'SourcesModal'
);
const SubmitTopicModal = lazyWithRetry(
  () => import('./components/SubmitTopicModal'),
  'SubmitTopicModal'
);
const SmartTranslatorModal = lazyWithRetry(
  () => import('./components/SmartTranslatorModal').then((m) => ({ default: m.SmartTranslatorModal })),
  'SmartTranslatorModal'
);
import type { SmartTranslatorPrefillDraft } from './components/SmartTranslatorModal';
import { recordSiteVisitOncePerSession } from './services/userAnalyticsService';
import { useTheme } from './context/ThemeContext';
import { AppLanguage, useLanguage, getInitialLanguage } from './context/LanguageContext';
import type { TranslatableFactField } from './services/aiTranslationService';
import {
  parseCurrentUrl,
  updateBrowserUrl,
} from './utils/urlRouter';
import { updateDynamicSeo } from './services/seoManager';
import {
  broadcastNewTopicToTelegram,
  BroadcastTopicResult,
  BroadcastTopicSnapshot,
  buildBroadcastTopicSnapshot,
  clearInMemoryBroadcastToken,
  getInMemoryBroadcastToken,
} from './services/telegramBroadcastService';

export default function App() {
  const { colorMode } = useTheme();
  const { language, isEn, setLanguage } = useLanguage();
  const [showIntro, setShowIntro] = useState<boolean>(false);

  // Initial URL parsing for deep-linking & direct article loading
  const initialUrlRef = useRef(parseCurrentUrl());
  const initialTopicFact = useRef<FactItem | null>(null);

  const [facts, setFacts] = useState<FactItem[]>(() => {
    const initLang = getInitialLanguage();
    const loaded = loadStoredFacts(initLang);
    if (initialUrlRef.current.topicId) {
      const match = loaded.find((f) => f.id === initialUrlRef.current.topicId);
      if (match) {
        initialTopicFact.current = match;
      }
    }
    return loaded;
  });
  const [isFactsLoading, setIsFactsLoading] = useState<boolean>(
    () => loadStoredFacts(getInitialLanguage()).length === 0
  );

  const [collections, setCollections] = useState<CollectionItem[]>(() =>
    loadStoredCollections(getInitialLanguage())
  );
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [translatedFactIds, setTranslatedFactIds] = useState<Set<number>>(
    () => new Set(loadStoredFacts('en').map((f) => f.id))
  );
  const [photoSubmissions, setPhotoSubmissions] = useState<PhotoSubmission[]>([]);
  const [isSubmittedPhotosOpen, setIsSubmittedPhotosOpen] = useState(false);
  const [topicSubmissions, setTopicSubmissions] = useState<TopicSubmission[]>([]);
  const [isSubmitTopicOpen, setIsSubmitTopicOpen] = useState<boolean>(
    () => initialUrlRef.current.view === 'submit'
  );
  const [factEditorPrefill, setFactEditorPrefill] = useState<{
    name?: string;
    desc?: string;
    category?: CategoryId;
    timeSpanType?: 'single_year' | 'year_range' | 'single_century' | 'century_range';
    startYear?: number;
    endYear?: number;
    isBC?: boolean;
    startCentury?: number;
    endCentury?: number;
    startCenturyBC?: boolean;
    endCenturyBC?: boolean;
    provinceId?: string;
    region?: string;
    districtId?: string;
    lat?: number;
    lng?: number;
    fullText?: string;
    additionalNotes?: string;
    imageUrl?: string;
    imageCaption?: string;
  } | null>(null);
  const [importingTopicSubmissionId, setImportingTopicSubmissionId] = useState<string | null>(null);
  const [crossLangSyncTarget, setCrossLangSyncTarget] = useState<{
    fact: FactItem;
    sourceLang: AppLanguage;
    syncMode?: 'ai_text' | 'partial_text' | 'non_text';
    changedFields?: TranslatableFactField[];
    changedLabelsKu?: string[];
    changedLabelsEn?: string[];
  } | null>(null);
  const [untranslatedTopicNotice, setUntranslatedTopicNotice] = useState<{
    id: number;
    name?: string;
    translating?: boolean;
    error?: string;
  } | null>(null);
  const [syncToast, setSyncToast] = useState<string | null>(null);
  const [broadcastUnlockTarget, setBroadcastUnlockTarget] = useState<{
    factId: number;
    factName: string;
    factLang: AppLanguage;
    force?: boolean;
    broadcastKind?: 'new' | 'existing';
    factSnapshot?: BroadcastTopicSnapshot;
  } | null>(null);
  const syncToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingTopicSwitchRef = useRef<{ id: number; name?: string } | null>(null);
  const prevLanguageRef = useRef<AppLanguage>(language);
  const pendingCloudSavesRef = useRef<Map<number, Promise<void>>>(new Map());

  useEffect(() => {
    return () => {
      if (syncToastTimerRef.current) {
        clearTimeout(syncToastTimerRef.current);
      }
    };
  }, []);

  const showSyncToast = useCallback((msg: string) => {
    if (syncToastTimerRef.current) {
      clearTimeout(syncToastTimerRef.current);
    }
    setSyncToast(msg);
    syncToastTimerRef.current = setTimeout(() => {
      setSyncToast((cur) => (cur === msg ? null : cur));
      syncToastTimerRef.current = null;
    }, 4200);
  }, []);

  const [selectedFact, setSelectedFact] = useState<FactItem | null>(() => initialTopicFact.current);
  const [detailFact, setDetailFact] = useState<FactItem | null>(() => initialTopicFact.current);
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(() => initialUrlRef.current.view === 'menu');
  const [directorySearchTerm, setDirectorySearchTerm] = useState<string>('');

  // Map FlyTo bridge
  const [externalFlyTo, setExternalFlyTo] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    id?: string;
  } | null>(() => {
    if (initialTopicFact.current) {
      return {
        lat: initialTopicFact.current.lat,
        lng: initialTopicFact.current.lng,
        zoom: 8.5,
        id: `init-${initialTopicFact.current.id}`,
      };
    }
    return null;
  });

  const [showAllMarkers, setShowAllMarkers] = useState(true);
  const [showPolygon, setShowPolygon] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedProvince, setSelectedProvince] = useState<string>(
    () => initialUrlRef.current.province || 'all'
  );
  const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');

  // Hero Section & Settings Modal State
  // If URL has a direct topic, province, or specific view, open directly into that view (classic website behavior!)
  const [isHeroOpen, setIsHeroOpen] = useState<boolean>(() => {
    if (initialUrlRef.current.topicId || initialUrlRef.current.province) return false;
    if (
      initialUrlRef.current.view === 'map' ||
      initialUrlRef.current.view === 'menu' ||
      initialUrlRef.current.view === 'sources' ||
      initialUrlRef.current.view === 'submit'
    ) {
      return false;
    }
    return true;
  });

  // Defer initializing Leaflet/markers/timeline until user enters the workspace (or opens a deep link)
  // so fresh mobile cold starts never flash or contend with heavy map rendering behind Hero.
  const [hasEnteredWorkspace, setHasEnteredWorkspace] = useState<boolean>(() => !isHeroOpen);

  useEffect(() => {
    if (!isHeroOpen) {
      setHasEnteredWorkspace(true);
    }
  }, [isHeroOpen]);

  // Idle-prefetch map chunk after Hero renders so clicking "Map" feels instantaneous
  useEffect(() => {
    if (hasEnteredWorkspace) return;
    const conn = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (conn?.saveData || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') {
      return;
    }
    let idleId: number | null = null;
    const winWithIdle = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const timer = window.setTimeout(() => {
      const prefetch = () => {
        import('./components/KurdishDarkLeafletMap').catch(() => {});
      };
      if (winWithIdle.requestIdleCallback) {
        idleId = winWithIdle.requestIdleCallback(prefetch, { timeout: 2500 });
      } else {
        prefetch();
      }
    }, 1100);
    return () => {
      window.clearTimeout(timer);
      if (idleId !== null && winWithIdle.cancelIdleCallback) {
        winWithIdle.cancelIdleCallback(idleId);
      }
    };
  }, [hasEnteredWorkspace]);

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Map mode shared between Leaflet map and Settings Modal
  const [mapMode, setMapMode] = useState<'dark' | 'satellite'>('dark');

  // Admin Modals state
  const [isAdminPinModalOpen, setIsAdminPinModalOpen] = useState(false);
  const [isFactEditorOpen, setIsFactEditorOpen] = useState(false);
  const [factToEdit, setFactToEdit] = useState<FactItem | null>(null);
  const [isCollectionManagerOpen, setIsCollectionManagerOpen] = useState(false);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [isTelegramConnectionOpen, setIsTelegramConnectionOpen] = useState(false);
  const [isUserAnalyticsOpen, setIsUserAnalyticsOpen] = useState(false);
  const [isSmartTranslatorOpen, setIsSmartTranslatorOpen] = useState(false);
  const [sources, setSources] = useState<HistoricalSource[]>(() => loadCachedSources());
  const [sourcesLoading, setSourcesLoading] = useState<boolean>(true);
  const [sourcesError, setSourcesError] = useState<string | null>(null);
  const [isSourcesOpen, setIsSourcesOpen] = useState<boolean>(
    () => initialUrlRef.current.view === 'sources'
  );
  const [openSourcesWithForm, setOpenSourcesWithForm] = useState(false);

  // Map Point Picking state
  const [isPickingLocation, setIsPickingLocation] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  // Google Maps Platform Quota Exceeded Alert State
  const [isGmpQuotaExceeded, setIsGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setIsGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Privacy-friendly website visitor counter (persists once per browser session, skips admin browsers)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void recordSiteVisitOncePerSession(language, isAdmin);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [language, isAdmin]);

  // Synchronize SEO meta tags, OpenGraph, canonical URL & Schema.org JSON-LD (debounced off main render path)
  useEffect(() => {
    const activeView: AppWorkspaceView = isHeroOpen
      ? 'hero'
      : isSourcesOpen
      ? 'sources'
      : isSubmitTopicOpen
      ? 'submit'
      : isMenuOpen
      ? 'menu'
      : 'map';

    const timer = window.setTimeout(() => {
      updateDynamicSeo({
        detailFact,
        selectedProvinceId: selectedProvince,
        activeView,
        facts,
        language,
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [detailFact, selectedProvince, isHeroOpen, isMenuOpen, isSourcesOpen, isSubmitTopicOpen, facts, language]);

  const handleProvinceChange = useCallback(
    (provId: string) => {
      setSelectedProvince(provId);
      updateBrowserUrl({
        province: provId === 'all' ? null : provId,
        view: isHeroOpen ? 'hero' : 'map',
        lang: language,
        replace: false,
      });
    },
    [isHeroOpen, language]
  );

  // Global copy event listener: whenever someone copies text from the app, append source attribution
  useEffect(() => {
    const handleCopy = (e: ClipboardEvent) => {
      // Don't intercept inside input fields, textareas, or admin editable elements
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const selection = window.getSelection();
      if (!selection || selection.rangeCount === 0) return;
      const selectedText = selection.toString().trim();
      if (!selectedText) return;

      const attribution = isEn
        ? '\n\nSource: kurdistan info map'
        : '\n\nسەرچاوە: نەخشە زانیاری کوردستان-kurdistan info map';
      if (
        selectedText.includes('سەرچاوە: نەخشە زانیاری کوردستان-kurdistan info map') ||
        selectedText.includes('Source: kurdistan info map')
      ) {
        return;
      }

      if (e.clipboardData) {
        e.clipboardData.setData('text/plain', `${selectedText}${attribution}`);
        e.preventDefault();
      }
    };

    document.addEventListener('copy', handleCopy);
    return () => document.removeEventListener('copy', handleCopy);
  }, [isEn]);

  // 1. Low-read version-checked cloud sync for public visitors (isolated per language).
  // Live onSnapshot listeners are attached strictly when verified Admin is signed in (below).
  useEffect(() => {
    let cancelled = false;

    if (prevLanguageRef.current !== language) {
      if (detailFact) {
        pendingTopicSwitchRef.current = { id: detailFact.id, name: detailFact.name };
      } else if (selectedFact) {
        pendingTopicSwitchRef.current = { id: selectedFact.id, name: selectedFact.name };
      }
      prevLanguageRef.current = language;
    }

    const cachedFacts = loadStoredFacts(language);
    setFacts(cachedFacts);
    setIsFactsLoading(cachedFacts.length === 0);
    setCollections(loadStoredCollections(language));
    setSelectedFact((prev) => (prev ? cachedFacts.find((f) => f.id === prev.id) || null : null));
    setDetailFact((prev) => (prev ? cachedFacts.find((f) => f.id === prev.id) || null : null));
    setIsFactEditorOpen(false);
    setUntranslatedTopicNotice(null);

    const applyFactsUpdate = (cloudFacts: FactItem[]) => {
      if (cancelled) return;
      setFacts(cloudFacts);
      setIsFactsLoading(false);

      // Handle cross-language open-topic preservation gracefully
      if (pendingTopicSwitchRef.current) {
        const pending = pendingTopicSwitchRef.current;
        pendingTopicSwitchRef.current = null;
        const matched = cloudFacts.find((f) => f.id === pending.id);
        if (matched) {
          setSelectedFact(matched);
          setDetailFact(matched);
          setUntranslatedTopicNotice(null);
          updateBrowserUrl({
            topicId: matched.id,
            factName: matched.name,
            view: 'map',
            lang: language,
            replace: true,
          });
          return;
        } else if (language === 'en') {
          setUntranslatedTopicNotice({ id: pending.id, name: pending.name });
        }
      }

      // Keep selected fact synced
      setSelectedFact((prev) => {
        if (!prev) return null;
        const found = cloudFacts.find((f) => f.id === prev.id);
        return found || null;
      });
      // Keep detail fact synced or resolve deep-linked topic if not found locally
      setDetailFact((prev) => {
        if (prev) {
          const found = cloudFacts.find((f) => f.id === prev.id);
          return found || null;
        }
        if (initialUrlRef.current.topicId) {
          const foundFromUrl = cloudFacts.find((f) => f.id === initialUrlRef.current.topicId);
          if (foundFromUrl) {
            setIsHeroOpen(false);
            updateBrowserUrl({
              topicId: foundFromUrl.id,
              factName: foundFromUrl.name,
              view: 'map',
              lang: language,
              replace: true,
            });
            return foundFromUrl;
          }
        }
        return null;
      });
    };

    if (isAdmin) {
      const unsubFacts = subscribeToCloudFacts(applyFactsUpdate, language);
      const unsubCollections = subscribeToCloudCollections((cloudCols) => {
        if (!cancelled) setCollections(cloudCols);
      }, language);

      return () => {
        cancelled = true;
        unsubFacts();
        unsubCollections();
      };
    }

    void syncCloudFactsWithCache(language)
      .then(applyFactsUpdate)
      .finally(() => {
        if (!cancelled) setIsFactsLoading(false);
      });
    void syncCloudCollectionsWithCache(language).then((cloudCols) => {
      if (!cancelled) setCollections(cloudCols);
    });

    return () => {
      cancelled = true;
    };
  }, [language, isAdmin]);

  // Verified Firebase Google Admin authentication state listener (sole source of truth for isAdmin)
  useEffect(() => {
    clearLegacyAdminStorage();
    const unsubAuth = subscribeToAdminAuth((verifiedAdmin) => {
      setIsAdmin(verifiedAdmin);
      if (!verifiedAdmin) {
        setPhotoSubmissions([]);
        setIsSubmittedPhotosOpen(false);
        setTopicSubmissions([]);
        setIsTelegramConnectionOpen(false);
        setIsUserAnalyticsOpen(false);
        setIsSmartTranslatorOpen(false);
      }
    });
    return () => unsubAuth();
  }, []);

  // Real-time subscription to translated English fact IDs, photo submissions, and topic submissions when Admin is active
  useEffect(() => {
    if (!isAdmin) return;
    const unsubTranslatedIds = subscribeToTranslatedFactIds((ids) => {
      setTranslatedFactIds(ids);
    });
    const unsubSubmissions = subscribeToPhotoSubmissions((subs) => {
      setPhotoSubmissions(subs);
    });
    const unsubTopicSubmissions = subscribeToTopicSubmissions((subs) => {
      setTopicSubmissions(subs);
    });
    return () => {
      unsubTranslatedIds();
      unsubSubmissions();
      unsubTopicSubmissions();
    };
  }, [isAdmin]);

  // Historical bibliography sources:
  // - Admin: live onSnapshot listener for real-time moderation.
  // - Public visitors: lazy version-checked sync ONLY when the Sources view is opened (0 reads on startup).
  useEffect(() => {
    if (isAdmin) {
      setSourcesLoading(true);
      const unsubSources = subscribeToCloudSources(
        (cloudSources) => {
          setSources(cloudSources);
          setSourcesLoading(false);
          setSourcesError(null);
        },
        (errInfo) => {
          setSourcesLoading(false);
          setSourcesError(errInfo.error);
        }
      );
      return () => {
        unsubSources();
      };
    }

    if (!isSourcesOpen) return;

    let cancelled = false;
    setSourcesLoading(true);
    void syncCloudSourcesWithCache()
      .then((cloudSources) => {
        if (cancelled) return;
        setSources(cloudSources);
        setSourcesLoading(false);
        setSourcesError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setSourcesLoading(false);
        setSourcesError(err instanceof Error ? err.message : String(err));
      });

    return () => {
      cancelled = true;
    };
  }, [isAdmin, isSourcesOpen]);

  // 2. Initial mount effect: synchronize deep link, title and external flyTo
  useEffect(() => {
    const initLang = getInitialLanguage();
    if (initialTopicFact.current) {
      updateBrowserUrl({
        topicId: initialTopicFact.current.id,
        factName: initialTopicFact.current.name,
        view: 'map',
        lang: initLang,
        replace: true,
      });
    } else if (initialUrlRef.current.view || initialUrlRef.current.province) {
      updateBrowserUrl({
        view: initialUrlRef.current.view,
        province: initialUrlRef.current.province,
        lang: initLang,
        replace: true,
      });
    }
  }, []);

  // 3. Browser Back/Forward history navigation (Classic Website Navigation Support!)
  useEffect(() => {
    const handlePopState = () => {
      const urlState = parseCurrentUrl();
      setSelectedProvince(urlState.province || 'all');
      if (urlState.topicId) {
        const found = facts.find((f) => f.id === urlState.topicId);
        if (found) {
          setDetailFact(found);
          setSelectedFact(found);
          setIsHeroOpen(false);
          setIsMenuOpen(false);
          setIsSourcesOpen(false);
          setIsSubmitTopicOpen(false);
        }
      } else {
        setDetailFact(null);
        if (urlState.view === 'sources') {
          setIsSourcesOpen(true);
          setIsSubmitTopicOpen(false);
          setIsMenuOpen(false);
          setIsHeroOpen(false);
        } else if (urlState.view === 'submit') {
          setIsSubmitTopicOpen(true);
          setIsSourcesOpen(false);
          setIsMenuOpen(false);
          setIsHeroOpen(false);
        } else if (urlState.view === 'menu') {
          setIsMenuOpen(true);
          setIsSourcesOpen(false);
          setIsSubmitTopicOpen(false);
          setIsHeroOpen(false);
        } else if (urlState.view === 'map') {
          setIsHeroOpen(false);
          setIsMenuOpen(false);
          setIsSourcesOpen(false);
          setIsSubmitTopicOpen(false);
        } else if (urlState.view === 'hero' || !urlState.view) {
          setIsHeroOpen(true);
          setIsMenuOpen(false);
          setIsSourcesOpen(false);
          setIsSubmitTopicOpen(false);
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [facts]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isPickingLocation) {
          setIsPickingLocation(false);
          setIsFactEditorOpen(true);
        } else if (isAdminPinModalOpen) {
          setIsAdminPinModalOpen(false);
        } else if (isUserAnalyticsOpen) {
          setIsUserAnalyticsOpen(false);
        } else if (isSmartTranslatorOpen) {
          setIsSmartTranslatorOpen(false);
        } else if (isSubmittedPhotosOpen) {
          setIsSubmittedPhotosOpen(false);
        } else if (isFactEditorOpen) {
          setIsFactEditorOpen(false);
          setFactEditorPrefill(null);
          setImportingTopicSubmissionId(null);
        } else if (isCollectionManagerOpen) {
          setIsCollectionManagerOpen(false);
        } else if (detailFact) {
          handleCloseDetail();
        } else if (isMenuOpen) {
          handleCloseMenu();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    detailFact,
    isMenuOpen,
    isAdminPinModalOpen,
    isUserAnalyticsOpen,
    isSmartTranslatorOpen,
    isSubmittedPhotosOpen,
    isFactEditorOpen,
    isCollectionManagerOpen,
    isPickingLocation,
    isHeroOpen,
  ]);

  // Fact Selection & Smooth Map FlyTo Bridge
  const handleSelectFact = useCallback((fact: FactItem) => {
    setSelectedFact(fact);
    setExternalFlyTo({
      lat: fact.lat,
      lng: fact.lng,
      zoom: 8.5,
      id: `fact-${fact.id}-${Date.now()}`,
    });
  }, []);

  const handleDeselectFact = useCallback(() => {
    setSelectedFact(null);
  }, []);

  // URL-synchronized View & Detail Navigation Handlers
  const handleOpenDetail = useCallback(
    (fact: FactItem) => {
      setDetailFact(fact);
      setSelectedFact(fact);
      updateBrowserUrl({
        topicId: fact.id,
        factName: fact.name,
        view: 'map',
        lang: language,
        replace: false,
      });
    },
    [language]
  );

  const handleCloseDetail = useCallback(() => {
    setDetailFact(null);
    updateBrowserUrl({
      topicId: null,
      view: isHeroOpen
        ? 'hero'
        : isSourcesOpen
        ? 'sources'
        : isSubmitTopicOpen
        ? 'submit'
        : isMenuOpen
        ? 'menu'
        : 'map',
      lang: language,
      replace: false,
    });
  }, [isHeroOpen, isMenuOpen, isSourcesOpen, isSubmitTopicOpen, language]);

  const handleEnterMap = useCallback(() => {
    setIsHeroOpen(false);
    setIsMenuOpen(false);
    setIsSourcesOpen(false);
    setIsSubmitTopicOpen(false);
    updateBrowserUrl({
      topicId: detailFact?.id || null,
      view: 'map',
      factName: detailFact?.name,
      lang: language,
    });
  }, [detailFact, language]);

  const handleReturnToHero = useCallback(() => {
    setIsHeroOpen(true);
    setDetailFact(null);
    setSelectedFact(null);
    setIsMenuOpen(false);
    setIsSettingsOpen(false);
    setIsFactEditorOpen(false);
    setIsCollectionManagerOpen(false);
    setIsThemeModalOpen(false);
    setIsSubmittedPhotosOpen(false);
    setIsSubmitTopicOpen(false);
    setIsUserAnalyticsOpen(false);
    setIsSourcesOpen(false);
    updateBrowserUrl({
      topicId: null,
      view: 'hero',
      lang: language,
    });
  }, [language]);

  const handleOpenMenu = useCallback(() => {
    setIsHeroOpen(false);
    setIsSourcesOpen(false);
    setIsSubmitTopicOpen(false);
    setDetailFact(null);
    setSelectedFact(null);
    setIsMenuOpen(true);
    updateBrowserUrl({
      topicId: null,
      view: 'menu',
      lang: language,
    });
  }, [language]);

  const handleCloseMenu = useCallback(() => {
    setIsMenuOpen(false);
    updateBrowserUrl({
      view: isHeroOpen ? 'hero' : isSourcesOpen ? 'sources' : isSubmitTopicOpen ? 'submit' : 'map',
      lang: language,
    });
  }, [isHeroOpen, isSourcesOpen, isSubmitTopicOpen, language]);

  const handleOpenSources = useCallback(() => {
    setOpenSourcesWithForm(false);
    setIsHeroOpen(false);
    setIsMenuOpen(false);
    setIsSubmitTopicOpen(false);
    setDetailFact(null);
    setSelectedFact(null);
    setIsSourcesOpen(true);
    updateBrowserUrl({
      topicId: null,
      view: 'sources',
      lang: language,
    });
  }, [language]);

  const handleOpenSubmitTopic = useCallback(() => {
    setIsHeroOpen(false);
    setIsMenuOpen(false);
    setIsSourcesOpen(false);
    setDetailFact(null);
    setSelectedFact(null);
    setIsSubmitTopicOpen(true);
    updateBrowserUrl({
      topicId: null,
      view: 'submit',
      lang: language,
    });
  }, [language]);

  const handleSelectWorkspaceView = useCallback(
    (view: AppWorkspaceView) => {
      if (view === 'hero') {
        handleReturnToHero();
      } else if (view === 'map') {
        handleEnterMap();
      } else if (view === 'menu') {
        handleOpenMenu();
      } else if (view === 'sources') {
        handleOpenSources();
      } else if (view === 'submit') {
        handleOpenSubmitTopic();
      }
    },
    [handleReturnToHero, handleEnterMap, handleOpenMenu, handleOpenSources, handleOpenSubmitTopic]
  );

  const handleSelectFactFromHero = useCallback(
    (fact: FactItem) => {
      setIsHeroOpen(false);
      setIsMenuOpen(false);
      setIsSourcesOpen(false);
      setIsSubmitTopicOpen(false);
      handleSelectFact(fact);
      handleOpenDetail(fact);
    },
    [handleSelectFact, handleOpenDetail]
  );

  const handleSearchToDirectory = (query: string) => {
    setDirectorySearchTerm(query);
    setIsHeroOpen(false);
    setIsSourcesOpen(false);
    setIsSubmitTopicOpen(false);
    setDetailFact(null);
    setSelectedFact(null);
    setIsMenuOpen(true);
    updateBrowserUrl({
      topicId: null,
      view: 'menu',
      lang: language,
    });
  };

  // Detail Modal Navigation with URL sync
  const handleModalNavigate = (direction: 'next' | 'prev') => {
    if (!detailFact || facts.length === 0) return;
    const currentIndex = facts.findIndex((f) => f.id === detailFact.id);
    const targetIndex =
      direction === 'next'
        ? (currentIndex + 1) % facts.length
        : (currentIndex - 1 + facts.length) % facts.length;
    const targetFact = facts[targetIndex];
    setDetailFact(targetFact);
    setSelectedFact(targetFact);
    updateBrowserUrl({
      topicId: targetFact.id,
      factName: targetFact.name,
      lang: language,
      replace: false,
    });
  };

  // Admin Google Sign-In Success
  const handleAdminSuccess = useCallback(() => {
    setIsAdminPinModalOpen(false);
  }, []);

  const handleAdminLogout = useCallback(() => {
    void signOutAdmin().catch(() => {});
    setIsAdmin(false);
    setPhotoSubmissions([]);
    setIsSubmittedPhotosOpen(false);
    setTopicSubmissions([]);
    setIsTelegramConnectionOpen(false);
    setIsUserAnalyticsOpen(false);
    clearInMemoryBroadcastToken();
  }, []);

  const [factEditorMode, setFactEditorMode] = useState<'photo_only' | 'standard'>('photo_only');

  // Add / Edit Fact (Immediately opens form!)
  const handleOpenAddFact = useCallback((mode: 'photo_only' | 'standard' = 'photo_only') => {
    setFactToEdit(null);
    setPickedCoords(null);
    setFactEditorPrefill(null);
    setImportingTopicSubmissionId(null);
    setIsMenuOpen(false);
    setIsSourcesOpen(false);
    setIsSubmitTopicOpen(false);
    setIsPickingLocation(false);
    setFactEditorMode(mode);
    setIsFactEditorOpen(true);
  }, []);

  const handleOpenEditFact = useCallback((fact: FactItem) => {
    setFactToEdit(fact);
    setPickedCoords({ lat: fact.lat, lng: fact.lng });
    setFactEditorPrefill(null);
    setImportingTopicSubmissionId(null);
    setIsFactEditorOpen(true);
  }, []);

  const handleOpenSmartTranslator = useCallback(() => {
    setIsSmartTranslatorOpen(true);
  }, []);

  const handleImportSmartTranslatorToEditor = useCallback((draft: SmartTranslatorPrefillDraft) => {
    setFactToEdit(null);
    setFactEditorMode('standard');
    setFactEditorPrefill(draft);
    setPickedCoords(
      typeof draft.lat === 'number' && typeof draft.lng === 'number'
        ? { lat: draft.lat, lng: draft.lng }
        : null
    );
    setIsFactEditorOpen(true);
  }, []);

  const handleImportTopicSubmissionToEditor = useCallback((sub: TopicSubmission) => {
    const notesParts: string[] = [];
    if (sub.additionalNotes) {
      notesParts.push(sub.additionalNotes);
    }
    if (sub.senderName) {
      notesParts.push(`نێردراو لەلایەن: ${sub.senderName}`);
    }
    if (sub.topicUrl) {
      notesParts.push(`لینکی سەرچاوە: ${sub.topicUrl}`);
    }
    const locParts = [sub.locationDesc, sub.district, sub.region].filter(Boolean);
    setFactEditorPrefill({
      name: sub.title,
      desc: locParts.join(' — '),
      category: sub.categoryId,
      timeSpanType: sub.timeSpanType,
      startYear: sub.startYear,
      endYear: sub.endYear,
      isBC: sub.isBC,
      startCentury: sub.startCentury,
      endCentury: sub.endCentury,
      startCenturyBC: sub.startCenturyBC,
      endCenturyBC: sub.endCenturyBC,
      provinceId: sub.provinceId,
      region: sub.region,
      districtId: sub.districtId,
      lat: sub.lat,
      lng: sub.lng,
      fullText: sub.topicText || (sub.topicUrl ? `سەرچاوە: ${sub.topicUrl}` : ''),
      additionalNotes: notesParts.join('\n'),
      imageUrl: sub.imageUrl || '',
      imageCaption: sub.imageCaption || (sub.senderName ? `نێردراو لەلایەن: ${sub.senderName}` : ''),
    });
    setImportingTopicSubmissionId(sub.id);
    setFactToEdit(null);
    setPickedCoords(null);
    setIsMenuOpen(false);
    setIsSourcesOpen(false);
    setIsSubmitTopicOpen(false);
    setIsPickingLocation(false);
    setIsSubmittedPhotosOpen(false);
    setFactEditorMode('standard');
    setIsFactEditorOpen(true);
  }, []);

  const handleOpenSettings = useCallback(() => setIsSettingsOpen(true), []);
  const handleOpenTheme = useCallback(() => setIsThemeModalOpen(true), []);
  const handleTriggerAdminPin = useCallback(() => setIsAdminPinModalOpen(true), []);
  const handleOpenSubmittedPhotos = useCallback(() => setIsSubmittedPhotosOpen(true), []);
  const handleOpenCollectionManager = useCallback(() => setIsCollectionManagerOpen(true), []);

  const triggerTelegramBroadcast = useCallback(
    async (
      fact: FactItem,
      factLang: AppLanguage,
      options?: { force?: boolean; broadcastKind?: 'new' | 'existing' }
    ): Promise<'sent' | 'unlock_required' | 'error'> => {
      const pendingSave = pendingCloudSavesRef.current.get(fact.id);
      if (pendingSave) {
        await pendingSave.catch(() => {});
      }

      const force = Boolean(options?.force);
      const broadcastKind: 'new' | 'existing' = options?.broadcastKind || 'new';
      const factSnapshot = buildBroadcastTopicSnapshot(fact);

      const authToken = getInMemoryBroadcastToken() || (await getAdminAuthIdToken());
      if (!authToken) {
        setBroadcastUnlockTarget({
          factId: fact.id,
          factName: fact.name,
          factLang,
          force,
          broadcastKind,
          factSnapshot,
        });
        return 'unlock_required';
      }

      try {
        const res = await broadcastNewTopicToTelegram(
          fact.id,
          factLang,
          force,
          broadcastKind,
          factSnapshot
        );
        if (!res.alreadyBroadcasted) {
          if (res.totalSent === 0 && (res.failed || 0) > 0) {
            showSyncToast(
              factLang === 'en'
                ? `Telegram rejected delivery for ${res.failed} recipient(s). Check TELEGRAM_BOT_TOKEN.`
                : `تێلیگرام ناردنی بۆ ${res.failed} وەرگر ڕەتکردەوە؛ دڵنیابە لە تۆکنی بۆت (TELEGRAM_BOT_TOKEN).`
            );
            return 'error';
          }
          showSyncToast(
            factLang === 'en'
              ? `📢 Sent "${fact.name}" to ${res.sentUsers} user(s) & ${res.sentGroups} group(s) on Telegram ✓`
              : `📢 بابەتی «${fact.name}» ڕاستەوخۆ بۆ ${res.sentUsers} بەکارهێنەر و ${res.sentGroups} گرووپ نێردرا ✓`
          );
        }
        return 'sent';
      } catch (err) {
        const errWithMeta = err as Error & { status?: number; code?: string };
        if (errWithMeta?.status === 401) {
          setBroadcastUnlockTarget({
            factId: fact.id,
            factName: fact.name,
            factLang,
            force,
            broadcastKind,
            factSnapshot,
          });
          return 'unlock_required';
        } else {
          console.warn('Telegram broadcast error:', err);
          const errCode = errWithMeta?.code;
          if (errCode === 'BOT_TOKEN_MISSING') {
            showSyncToast(
              factLang === 'en'
                ? 'Telegram Bot Token (TELEGRAM_BOT_TOKEN) is not configured on this server.'
                : 'تۆکنی بۆتی تێلیگرام (TELEGRAM_BOT_TOKEN) لە سێرڤەر دانەنراوە.'
            );
          } else if (errCode === 'STORE_UNAVAILABLE') {
            showSyncToast(
              factLang === 'en'
                ? 'Server database store is currently unavailable.'
                : 'بنکەی زانیاریی سێرڤەر لە ئێستادا بەردەست نییە.'
            );
          } else if (errCode === 'TOPIC_NOT_FOUND') {
            showSyncToast(
              factLang === 'en'
                ? 'Topic was not found in the server archive.'
                : 'بابەتەکە لە ئەرشیفی سێرڤەردا نەدۆزرایەوە.'
            );
          } else {
            const detail = errWithMeta?.message ? ` (${errWithMeta.message})` : '';
            showSyncToast(
              factLang === 'en'
                ? `Could not send Telegram notification.${detail}`
                : `ناردنی نامەکە بۆ بۆتی تێلیگرام سەرکەوتوو نەبوو.${detail}`
            );
          }
          return 'error';
        }
      }
    },
    []
  );

  const handleSaveFact = (
    savedFact: FactItem,
    options?: {
      isEdit?: boolean;
      skipCrossLangPrompt?: boolean;
      notifyTelegram?: boolean;
      deferBroadcast?: boolean;
    }
  ) => {
    const prevFact = facts.find((f) => f.id === savedFact.id);
    const exists = Boolean(prevFact);
    const updatedList = exists
      ? facts.map((f) => (f.id === savedFact.id ? savedFact : f))
      : [savedFact, ...facts];

    setFacts(updatedList);
    setSelectedFact(savedFact);
    if (detailFact && detailFact.id === savedFact.id) {
      setDetailFact(savedFact);
    }
    setPickedCoords(null);

    const isEditFlow = options?.isEdit ?? exists;
    const importedSubId = !isEditFlow ? importingTopicSubmissionId : null;
    if (importedSubId) {
      setImportingTopicSubmissionId(null);
      setFactEditorPrefill(null);
    }
    const shouldBroadcastOnSave =
      isAdmin &&
      !options?.deferBroadcast &&
      (isEditFlow ? options?.notifyTelegram === true : options?.notifyTelegram !== false);

    // Persist text/topic data to Firestore cloud (URLs only, zero binary uploads)
    const cloudSavePromise = saveFactToCloud(savedFact, language)
      .then(async () => {
        if (importedSubId) {
          void updateTopicSubmissionStatus(importedSubId, 'approved').catch((err) => {
            console.warn('Failed to mark topic submission as approved:', err);
          });
        }
        if (shouldBroadcastOnSave) {
          await triggerTelegramBroadcast(savedFact, language, {
            force: isEditFlow,
            broadcastKind: isEditFlow ? 'existing' : 'new',
          });
        }
      })
      .catch((err) => {
        console.error('Failed to sync fact to cloud:', err);
        showSyncToast(
          language === 'en'
            ? 'Failed to save changes to cloud database.'
            : 'پاشەکەوتکردن لە بنکەی داتای هەوردا سەرکەوتوو نەبوو.'
        );
      })
      .finally(() => {
        if (pendingCloudSavesRef.current.get(savedFact.id) === cloudSavePromise) {
          pendingCloudSavesRef.current.delete(savedFact.id);
        }
      });
    pendingCloudSavesRef.current.set(savedFact.id, cloudSavePromise);

    // Bidirectional cross-language sync (`ckb <-> en`) for edits & new entries
    const targetLang: AppLanguage = language === 'ckb' ? 'en' : 'ckb';
    if (isAdmin && !options?.skipCrossLangPrompt) {
      const isEditFlow = options?.isEdit ?? exists;
      if (!isEditFlow) {
        // Brand-new entry: offer full translation & sync to the other language
        setCrossLangSyncTarget({
          fact: savedFact,
          sourceLang: language,
          syncMode: 'ai_text',
        });
      } else {
        import('./services/aiTranslationService')
          .then(async ({ getFactFieldDiff, syncFactNonTextFieldsToLanguage }) => {
            const diff = getFactFieldDiff(prevFact, savedFact);

            if (diff.changedTextFields.length === 0 && diff.hasStructureChange) {
              // Non-text edit (image, coords, dates, polygon, category, relations): sync directly WITHOUT AI quota!
              const updated = await syncFactNonTextFieldsToLanguage(savedFact, targetLang);
              if (updated) {
                showSyncToast(
                  language === 'en'
                    ? 'Images/location/dates synced to Kurdish Sorani without AI ✓'
                    : 'وێنە/شوێن/مێژووی بابەتەکە بێ AI لە بەشی ئینگلیزیش نوێکرایەوە ✓'
                );
              } else {
                // Target entry does not exist in the other language yet: offer to translate & create it
                setCrossLangSyncTarget({
                  fact: savedFact,
                  sourceLang: language,
                  syncMode: 'ai_text',
                });
              }
            } else if (diff.changedTextFields.length > 0) {
              setCrossLangSyncTarget({
                fact: savedFact,
                sourceLang: language,
                syncMode: diff.hasSummaryOrFullTextChange ? 'ai_text' : 'partial_text',
                changedFields: diff.changedTextFields,
                changedLabelsKu: diff.changedLabelsKu,
                changedLabelsEn: diff.changedLabelsEn,
              });
            }
          })
          .catch((err) => {
            console.error('Non-text cross-lang sync failed:', err);
            showSyncToast(
              language === 'en'
                ? 'Failed to sync non-text changes to Kurdish Sorani.'
                : 'هاوکاتکردنی گۆڕانکارییەکان لە بەشی ئینگلیزیدا سەرکەوتوو نەبوو.'
            );
          });
      }
    }
  };

  const handleDeleteFact = (
    factId: number,
    options?: { deleteFromEnglish?: boolean }
  ) => {
    const updatedList = facts.filter((f) => f.id !== factId);
    setFacts(updatedList);

    if (selectedFact?.id === factId) {
      setSelectedFact(updatedList.length > 0 ? updatedList[0] : null);
    }
    if (detailFact?.id === factId) {
      setDetailFact(null);
    }

    // Persist delete to Firestore cloud
    deleteFactFromCloud(factId, language).catch((err) => {
      console.error('Failed to delete fact from cloud:', err);
    });

    // Cascade delete to the other language collection if chosen (`ckb <-> en`)
    if (options?.deleteFromEnglish) {
      const otherLang: AppLanguage = language === 'ckb' ? 'en' : 'ckb';
      deleteFactFromCloud(factId, otherLang).catch((err) => {
        console.error(`Failed to cascade delete fact from ${otherLang} cloud:`, err);
      });
    }
  };

  // Save additional notes inline
  const handleSaveNotes = (factId: number, notes: string) => {
    const targetFact = facts.find((f) => f.id === factId);
    const updatedFact = targetFact ? { ...targetFact, additionalNotes: notes } : null;
    const updatedList = facts.map((f) => {
      if (f.id === factId) {
        return { ...f, additionalNotes: notes };
      }
      return f;
    });

    setFacts(updatedList);

    if (selectedFact && selectedFact.id === factId) {
      setSelectedFact({ ...selectedFact, additionalNotes: notes });
    }
    if (detailFact && detailFact.id === factId) {
      setDetailFact({ ...detailFact, additionalNotes: notes });
    }

    // Persist to Firestore cloud
    saveNotesToCloud(factId, notes, targetFact, language).catch((err) => {
      console.error('Failed to save notes to cloud:', err);
      showSyncToast(
        language === 'en'
          ? 'Failed to save notes to cloud database.'
          : 'پاشەکەوتکردنی تێبینی لە هەوردا سەرکەوتوو نەبوو.'
      );
    });

    if (isAdmin && updatedFact) {
      import('./services/aiTranslationService')
        .then(({ hasFactTextChanged }) => {
          if (hasFactTextChanged(targetFact, updatedFact)) {
            setCrossLangSyncTarget({
              fact: updatedFact,
              sourceLang: language,
              syncMode: 'partial_text',
              changedFields: ['additionalNotes'],
              changedLabelsKu: ['تێبینی زیاتر'],
              changedLabelsEn: ['Additional Notes'],
            });
          }
        })
        .catch(() => {});
    }
  };

  // Save relations / topic linking (Strictly Admin only; syncs non-text IDs to EN without AI)
  const handleSaveLinks = async (
    sourceFactId: number,
    targetFactIds: number[],
    parentFactId?: number,
    allyFactIds?: number[]
  ) => {
    if (!isAdmin) {
      console.warn('Unauthorized: Only Admin can link or modify topic relationships.');
      return;
    }

    const existingFact = facts.find((f) => f.id === sourceFactId);
    const normalizedParentId = typeof parentFactId === 'number' ? parentFactId : undefined;
    const normalizedAllyIds = Array.isArray(allyFactIds) ? allyFactIds : undefined;
    const updatedFact: FactItem | null = existingFact
      ? {
          ...existingFact,
          relatedFactIds: targetFactIds,
          parentFactId: normalizedParentId,
          allyFactIds: normalizedAllyIds,
        }
      : null;

    // 1. Optimistic local update
    setFacts((prev) =>
      prev.map((f) => {
        if (f.id === sourceFactId) {
          return {
            ...f,
            relatedFactIds: targetFactIds,
            parentFactId: normalizedParentId,
            allyFactIds: normalizedAllyIds,
          };
        }
        return f;
      })
    );

    if (selectedFact && selectedFact.id === sourceFactId) {
      setSelectedFact((prev) =>
        prev
          ? {
              ...prev,
              relatedFactIds: targetFactIds,
              parentFactId: normalizedParentId,
              allyFactIds: normalizedAllyIds,
            }
          : null
      );
    }

    if (detailFact && detailFact.id === sourceFactId) {
      setDetailFact((prev) =>
        prev
          ? {
              ...prev,
              relatedFactIds: targetFactIds,
              parentFactId: normalizedParentId,
              allyFactIds: normalizedAllyIds,
            }
          : null
      );
    }

    // 2. Cloud Firestore update
    await updateFactRelationsInCloud(sourceFactId, targetFactIds, parentFactId, allyFactIds, language).catch((err) => {
      console.error('Failed to sync fact relations to cloud:', err);
    });

    // 3. Relations are non-text IDs: sync directly across languages (`ckb <-> en`) without burning AI quota
    if (updatedFact) {
      const otherLang: AppLanguage = language === 'ckb' ? 'en' : 'ckb';
      const { syncFactNonTextFieldsToLanguage } = await import('./services/aiTranslationService');
      const synced = await syncFactNonTextFieldsToLanguage(updatedFact, otherLang).catch((err) => {
        console.error(`Failed to sync relations to ${otherLang}:`, err);
        return false;
      });
      if (synced) {
        showSyncToast(
          language === 'en'
            ? 'Linked topics synced to Kurdish Sorani without AI ✓'
            : 'پەیوەندییەکانی بابەتەکە بێ AI لە بەشی ئینگلیزیش هاوکات کران ✓'
        );
      }
    }
  };

  const handleConfirmCrossLangSync = async () => {
    if (!crossLangSyncTarget) return;
    const targetLang: AppLanguage = crossLangSyncTarget.sourceLang === 'ckb' ? 'en' : 'ckb';
    const { syncFactNonTextFieldsToLanguage, translateFactToLanguageDetailed } = await import(
      './services/aiTranslationService'
    );
    if (crossLangSyncTarget.syncMode === 'non_text') {
      await syncFactNonTextFieldsToLanguage(crossLangSyncTarget.fact, targetLang);
    } else {
      await translateFactToLanguageDetailed(crossLangSyncTarget.fact, targetLang, {
        fieldsToTranslate: crossLangSyncTarget.changedFields,
      });
    }
    if (targetLang === 'en') {
      setTranslatedFactIds((prev) => {
        const next = new Set(prev);
        next.add(crossLangSyncTarget.fact.id);
        return next;
      });
    }
    setCrossLangSyncTarget(null);
    showSyncToast(
      language === 'en'
        ? targetLang === 'en'
          ? 'Changes synced to English ✓'
          : 'Changes synced to Kurdish Sorani ✓'
        : targetLang === 'en'
        ? 'گۆڕانکارییەکان لە بەشی ئینگلیزیش هاوتا کران ✓'
        : 'گۆڕانکارییەکان لە بەشی کوردیش هاوتا کران ✓'
    );
  };

  // Map Point Picking flow
  const handleStartPickLocation = () => {
    setIsFactEditorOpen(false);
    setIsMenuOpen(false);
    setIsPickingLocation(true);
  };

  const handlePickLocationOnMap = useCallback((lat: number, lng: number) => {
    setPickedCoords({ lat, lng });
    setIsPickingLocation(false);
    setIsFactEditorOpen(true);
  }, []);

  const handleCancelPickLocation = useCallback(() => {
    setIsPickingLocation(false);
    setIsFactEditorOpen(true);
  }, []);

  const handleReplayIntro = useCallback(() => setShowIntro(true), []);
  const handleMapIntroComplete = useCallback(() => setShowIntro(false), []);

  // Collections handlers (Synced to Firestore cloud; bidirectional `ckb <-> en` cascade)
  const handleAddCollection = (newCol: CollectionItem) => {
    const updated = [...collections, newCol];
    setCollections(updated);
    saveCollectionToCloud(newCol, language).catch((err) => {
      console.error('Failed to save collection to cloud:', err);
    });
    const otherLang: AppLanguage = language === 'ckb' ? 'en' : 'ckb';
    import('./services/aiTranslationService')
      .then(({ translateCollectionToLanguage }) => translateCollectionToLanguage(newCol, otherLang))
      .then((translatedCol) => saveCollectionToCloud(translatedCol, otherLang))
      .catch((err) => console.warn(`Failed to sync new collection to ${otherLang}:`, err));
  };

  const handleUpdateCollection = (updatedCol: CollectionItem) => {
    const updated = collections.map((c) =>
      c.id === updatedCol.id ? updatedCol : c
    );
    setCollections(updated);
    saveCollectionToCloud(updatedCol, language).catch((err) => {
      console.error('Failed to update collection in cloud:', err);
    });
    const otherLang: AppLanguage = language === 'ckb' ? 'en' : 'ckb';
    const prevCol = collections.find((c) => c.id === updatedCol.id);
    const shouldForceRetranslate =
      language === 'ckb' &&
      Boolean(prevCol) &&
      prevCol?.name !== updatedCol.name &&
      prevCol?.nameEn === updatedCol.nameEn;
    import('./services/aiTranslationService')
      .then(({ translateCollectionToLanguage }) =>
        translateCollectionToLanguage(updatedCol, otherLang, shouldForceRetranslate)
      )
      .then((translatedCol) => saveCollectionToCloud(translatedCol, otherLang))
      .catch((err) => console.warn(`Failed to sync updated collection to ${otherLang}:`, err));
  };

  const handleDeleteCollection = (colId: string) => {
    const updated = collections.filter((c) => c.id !== colId);
    setCollections(updated);
    if (selectedCategory === colId) {
      setSelectedCategory('all');
    }
    deleteCollectionFromCloud(colId, language).catch((err) => {
      console.error('Failed to delete collection from cloud:', err);
    });
    const otherLang: AppLanguage = language === 'ckb' ? 'en' : 'ckb';
    deleteCollectionFromCloud(colId, otherLang).catch((err) => {
      console.warn(`Failed to cascade delete collection from ${otherLang}:`, err);
    });
  };

  const handleSelectFactFromDirectory = useCallback(
    (fact: FactItem) => {
      handleEnterMap();
      handleSelectFact(fact);
      setIsMenuOpen(false);
    },
    [handleEnterMap, handleSelectFact]
  );

  const handleSendToTelegramStable = useCallback(
    (fact: FactItem) => {
      triggerTelegramBroadcast(fact, language, {
        force: true,
        broadcastKind: 'existing',
      });
    },
    [triggerTelegramBroadcast, language]
  );

  const handleFactsLocationsFixed = useCallback(
    (updatedList: FactItem[]) => {
      const updatedById = new Map(updatedList.map((f) => [f.id, f]));
      setFacts((prev) => prev.map((f) => updatedById.get(f.id) || f));
      setSelectedFact((prev) => (prev && updatedById.get(prev.id)) || prev);
      setDetailFact((prev) => (prev && updatedById.get(prev.id)) || prev);
      showSyncToast(
        language === 'en'
          ? `Dispersed ${updatedList.length} overlapping map pins ✓`
          : `${updatedList.length} پۆینتی تێکەڵبوو بەسەر پارێزگاکاندا پەرت کران ✓`
      );
    },
    [language, showSyncToast]
  );

  const handleFactsDatesFixed = useCallback(
    (updatedList: FactItem[]) => {
      const updatedById = new Map(updatedList.map((f) => [f.id, f]));
      setFacts((prev) => prev.map((f) => updatedById.get(f.id) || f));
      setSelectedFact((prev) => (prev && updatedById.get(prev.id)) || prev);
      setDetailFact((prev) => (prev && updatedById.get(prev.id)) || prev);
      showSyncToast(
        language === 'en'
          ? `Repaired ${updatedList.length} date & century entries ✓`
          : `${updatedList.length} سەدە و مێژوو بە سەرکەوتوویی چاک کرانەوە ✓`
      );
    },
    [language, showSyncToast]
  );

  const pendingSubmissionsCount = photoSubmissions.filter((s) => s.status === 'pending').length;
  const pendingTopicSubmissionsCount = topicSubmissions.filter((s) => s.status === 'pending').length;
  const totalPendingSubmissionsCount = pendingSubmissionsCount + pendingTopicSubmissionsCount;
  const activeWorkspaceView: AppWorkspaceView = isHeroOpen
    ? 'hero'
    : isSourcesOpen
    ? 'sources'
    : isSubmitTopicOpen
    ? 'submit'
    : isMenuOpen
    ? 'menu'
    : 'map';

  const prevWorkspaceViewRef = useRef<AppWorkspaceView>(activeWorkspaceView);
  const tabMorphSeqRef = useRef<number>(0);
  const [tabMorphTransition, setTabMorphTransition] = useState<TabMorphTransition | null>(null);

  useLayoutEffect(() => {
    const prev = prevWorkspaceViewRef.current;
    if (prev !== activeWorkspaceView) {
      prevWorkspaceViewRef.current = activeWorkspaceView;
      tabMorphSeqRef.current += 1;
      const seq = tabMorphSeqRef.current;
      setTabMorphTransition({
        id: seq,
        from: prev,
        to: activeWorkspaceView,
      });
    }
  }, [activeWorkspaceView]);

  const handleCompleteTabMorph = useCallback((completedId: number) => {
    setTabMorphTransition((cur) => (cur && cur.id === completedId ? null : cur));
  }, []);

  return (
    <div
      className={`relative h-full h-[100dvh] w-full overflow-hidden flex flex-col font-sans selection:bg-amber-500 selection:text-black text-xs ${
        colorMode === 'light' ? 'bg-[#f7f6f2] text-slate-900' : 'bg-[#05070e] text-slate-100'
      }`}
    >
      {/* Persistent Top Navigation Tabs when outside Hero (includes Home button) */}
      {!isHeroOpen && (
        <Navbar
          activeView={activeWorkspaceView}
          onSelectView={handleSelectWorkspaceView}
          onOpenHero={handleReturnToHero}
          onOpenSettings={handleOpenSettings}
          morphTransition={tabMorphTransition}
          onMorphComplete={handleCompleteTabMorph}
          factsCount={facts.length}
          archiveStyle={activeWorkspaceView === 'menu'}
        />
      )}

      {/* Main Screen Workspace */}
      <main className="relative flex-1 min-h-0 w-full h-full overflow-hidden">
        {/* Full Viewport Interactive Kurdish Clean Dark Map (lazy-loaded & mounted only after leaving Hero) */}
        {hasEnteredWorkspace && (
          <React.Suspense fallback={null}>
            <KurdishDarkLeafletMap
              facts={facts}
              selectedFact={selectedFact}
              onSelectFact={handleSelectFact}
              onDeselectFact={handleDeselectFact}
              onOpenDetail={handleOpenDetail}
              showAllMarkers={showAllMarkers}
              setShowAllMarkers={setShowAllMarkers}
              showPolygon={showPolygon}
              setShowPolygon={setShowPolygon}
              onOpenHero={handleReturnToHero}
              onOpenSettings={handleOpenSettings}
              mapMode={mapMode}
              setMapMode={setMapMode}
              onOpenMenu={handleOpenMenu}
              onOpenTheme={handleOpenTheme}
              activeTagFilter={selectedCategory}
              setActiveTagFilter={setSelectedCategory}
              selectedProvince={selectedProvince}
              onSelectProvince={handleProvinceChange}
              selectedYear={selectedYear}
              onYearChange={setSelectedYear}
              isAdmin={isAdmin}
              onTriggerAdminPin={handleTriggerAdminPin}
              onOpenAddFact={handleOpenAddFact}
              onOpenSubmittedPhotos={handleOpenSubmittedPhotos}
              pendingSubmissionsCount={totalPendingSubmissionsCount}
              onLogoutAdmin={handleAdminLogout}
              isPickingLocation={isPickingLocation}
              onPickLocation={handlePickLocationOnMap}
              onCancelPickLocation={handleCancelPickLocation}
              pickedCoords={pickedCoords}
              onReplayIntro={handleReplayIntro}
              playMapIntro={showIntro}
              onMapIntroComplete={handleMapIntroComplete}
              externalFlyTo={externalFlyTo}
            />
          </React.Suspense>
        )}

        {/* Workspace View for Archive Directory (پێڕست) */}
        {isMenuOpen && (
          <div
            className={`absolute inset-0 z-30 flex flex-col overflow-hidden transition-colors ${
              colorMode === 'light'
                ? 'bg-[#F7F5EF] text-[#292821]'
                : 'bg-[#12110E] text-[#EFEAE0]'
            }`}
          >
            <React.Suspense fallback={null}>
              <FactsList
                facts={facts}
                isLoading={isFactsLoading}
                selectedFact={selectedFact}
                onSelectFact={handleSelectFactFromDirectory}
                onOpenDetail={handleOpenDetail}
                collections={collections}
                selectedCollectionId={selectedCategory}
                onSelectCollection={setSelectedCategory}
                activeCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                selectedProvince={selectedProvince}
                onSelectProvince={handleProvinceChange}
                isAdmin={isAdmin}
                translatedFactIds={translatedFactIds}
                onOpenAddFact={handleOpenAddFact}
                onOpenSmartTranslator={isAdmin ? handleOpenSmartTranslator : undefined}
                onOpenSubmittedPhotos={handleOpenSubmittedPhotos}
                pendingSubmissionsCount={totalPendingSubmissionsCount}
                onOpenEditFact={handleOpenEditFact}
                onSendToTelegram={isAdmin ? handleSendToTelegramStable : undefined}
                onOpenCollectionManager={handleOpenCollectionManager}
                onOpenTheme={handleOpenTheme}
                onOpenHero={handleReturnToHero}
                onClose={handleCloseMenu}
                onLogoutAdmin={handleAdminLogout}
                onFactsLocationsFixed={handleFactsLocationsFixed}
                onFactsDatesFixed={handleFactsDatesFixed}
                initialSearchTerm={directorySearchTerm}
              />
            </React.Suspense>
          </div>
        )}

        {/* Workspace View for Sources & Bibliography (سەرچاوە) */}
        {isSourcesOpen && (
          <div
            className={`absolute inset-0 z-30 flex flex-col overflow-hidden ${
              colorMode === 'light' ? 'bg-[#f4f3ef] text-slate-900' : 'bg-[#030611] text-slate-100'
            }`}
          >
            <React.Suspense fallback={null}>
              <SourcesModal
                variant="page"
                isOpen={isSourcesOpen}
                onClose={handleEnterMap}
                sources={sources}
                isAdmin={isAdmin}
                initialOpenForm={openSourcesWithForm}
                loading={sourcesLoading}
                error={sourcesError}
                onSourcesChanged={setSources}
              />
            </React.Suspense>
          </div>
        )}

        {/* Workspace View for Public Topic Submission (ناردنی بابەت) */}
        {isSubmitTopicOpen && (
          <div
            className={`absolute inset-0 z-30 flex flex-col overflow-hidden ${
              colorMode === 'light' ? 'bg-[#f4f3ef] text-slate-900' : 'bg-[#030611] text-slate-100'
            }`}
          >
            <React.Suspense fallback={null}>
              <SubmitTopicModal
                variant="page"
                isOpen={isSubmitTopicOpen}
                onClose={handleEnterMap}
              />
            </React.Suspense>
          </div>
        )}

        {/* Entrance Hero Section (rendered inside workspace so bottom bar & thread morph stay seamless across all 5 tabs) */}
        {isHeroOpen && (
          <HeroSection
            facts={facts}
            onEnterMap={handleEnterMap}
            onOpenMenu={handleOpenMenu}
            onOpenSettings={handleOpenSettings}
            onOpenSources={handleOpenSources}
            onSelectFactFromHero={handleSelectFactFromHero}
            onSearchToDirectory={handleSearchToDirectory}
          />
        )}

      </main>

      {/* Unified Persistent Bottom Navigation Tabs Across All Views (Home, Map, Archive, Sources, Send Topic) */}
      <MobileBottomNav
        activeView={activeWorkspaceView}
        onSelectView={handleSelectWorkspaceView}
        onOpenHero={handleReturnToHero}
        onOpenSources={handleOpenSources}
        morphTransition={tabMorphTransition}
        onMorphComplete={handleCompleteTabMorph}
        forceDark={isHeroOpen && HAS_LOCAL_HERO_PHOTOS}
        archiveStyle={activeWorkspaceView === 'menu'}
      />

      {/* Lazy loaded modals suspended seamlessly without blocking initial page render */}
      <React.Suspense fallback={null}>
        {/* Fact Detail Modal (With Related Topics & Documents) */}
        <FactDetailModal
          fact={detailFact}
          onClose={handleCloseDetail}
          onNavigate={handleModalNavigate}
          onFlyToMap={(fact: FactItem) => {
            handleEnterMap();
            handleSelectFact(fact);
          }}
          isAdmin={isAdmin}
          translatedFactIds={translatedFactIds}
          onEditFact={(fact: FactItem) => {
            handleCloseDetail();
            handleOpenEditFact(fact);
          }}
          onSendToTelegram={
            isAdmin
              ? (fact: FactItem) =>
                  triggerTelegramBroadcast(fact, language, {
                    force: true,
                    broadcastKind: 'existing',
                  })
              : undefined
          }
          onSaveNotes={handleSaveNotes}
          totalFactsCount={facts.length}
          allFacts={facts}
          onSelectFact={(fact: FactItem) => {
            handleOpenDetail(fact);
          }}
          onSaveLinks={handleSaveLinks}
          onFactTranslated={(translatedFact: FactItem) => {
            setTranslatedFactIds((prev) => {
              const next = new Set(prev);
              next.add(translatedFact.id);
              return next;
            });
            if (language === 'en') {
              setFacts((prev) => {
                const exists = prev.some((f) => f.id === translatedFact.id);
                return exists
                  ? prev.map((f) => (f.id === translatedFact.id ? translatedFact : f))
                  : [translatedFact, ...prev];
              });
              setDetailFact((prev) => (prev && prev.id === translatedFact.id ? translatedFact : prev));
              setSelectedFact((prev) => (prev && prev.id === translatedFact.id ? translatedFact : prev));
            }
          }}
        />

        {/* Admin Secret PIN Verification Modal */}
        <AdminPinModal
          isOpen={isAdminPinModalOpen}
          onClose={() => setIsAdminPinModalOpen(false)}
          onSuccess={handleAdminSuccess}
        />

        {/* Fact Editor Modal (Add/Edit Fact, Relations Linking, Coordinates, Notes) */}
        <FactEditorModal
          isOpen={isFactEditorOpen}
          onClose={() => {
            setIsFactEditorOpen(false);
            setFactEditorPrefill(null);
            setImportingTopicSubmissionId(null);
          }}
          factToEdit={factToEdit}
          initialMode={factEditorMode}
          collections={collections}
          allFacts={facts}
          onSave={handleSaveFact}
          onBroadcastNewTopic={(
            fact: FactItem,
            lang: AppLanguage,
            broadcastOpts?: { force?: boolean; broadcastKind?: 'new' | 'existing' }
          ) => {
            if (isAdmin) {
              triggerTelegramBroadcast(fact, lang, broadcastOpts);
            }
          }}
          onDelete={handleDeleteFact}
          onStartPickLocation={handleStartPickLocation}
          pickedCoords={pickedCoords}
          totalFactsCount={facts.length}
          translatedFactIds={translatedFactIds}
          prefillDraft={factEditorPrefill}
        />

        {/* Collection Manager Modal (Manage collections for Menu) */}
        <CollectionManagerModal
          isOpen={isCollectionManagerOpen}
          onClose={() => setIsCollectionManagerOpen(false)}
          collections={collections}
          onAddCollection={handleAddCollection}
          onUpdateCollection={handleUpdateCollection}
          onDeleteCollection={handleDeleteCollection}
        />

        {/* App Theme & Color Customizer Modal (بەشی ڕووکار) */}
        <ThemeSelectorModal
          isOpen={isThemeModalOpen}
          onClose={() => setIsThemeModalOpen(false)}
        />

        {/* App Settings Modal (ڕێکخستنەکان) */}
        <AppSettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          onOpenHero={handleReturnToHero}
          mapMode={mapMode}
          setMapMode={setMapMode}
          showAllMarkers={showAllMarkers}
          setShowAllMarkers={setShowAllMarkers}
          showPolygon={showPolygon}
          setShowPolygon={setShowPolygon}
          onReplayIntro={() => {
            setIsSettingsOpen(false);
            setIsHeroOpen(false);
            setShowIntro(true);
          }}
          onOpenTheme={() => {
            setIsSettingsOpen(false);
            setIsThemeModalOpen(true);
          }}
          isAdmin={isAdmin}
          onTriggerAdminPin={() => {
            setIsSettingsOpen(false);
            setIsAdminPinModalOpen(true);
          }}
          onLogoutAdmin={handleAdminLogout}
          onOpenAddFact={handleOpenAddFact}
          onOpenSubmittedPhotos={() => {
            setIsSettingsOpen(false);
            setIsSubmittedPhotosOpen(true);
          }}
          onOpenBroadcastDirectory={() => {
            setIsSettingsOpen(false);
            setIsHeroOpen(false);
            setIsSourcesOpen(false);
            setIsSubmitTopicOpen(false);
            setIsMenuOpen(true);
          }}
          onOpenTelegramConnection={() => {
            setIsSettingsOpen(false);
            setIsTelegramConnectionOpen(true);
          }}
          onOpenUserAnalytics={() => {
            setIsSettingsOpen(false);
            setIsUserAnalyticsOpen(true);
          }}
          onOpenSmartTranslator={() => {
            setIsSettingsOpen(false);
            setIsSmartTranslatorOpen(true);
          }}
          onOpenManageSources={() => {
            setIsSettingsOpen(false);
            setIsHeroOpen(false);
            setIsMenuOpen(false);
            setIsSubmitTopicOpen(false);
            setOpenSourcesWithForm(true);
            setIsSourcesOpen(true);
            updateBrowserUrl({
              view: 'sources',
              lang: language,
            });
          }}
          sourcesCount={sources.length}
          pendingSubmissionsCount={totalPendingSubmissionsCount}
          factsCount={facts.length}
        />
      </React.Suspense>

      {/* Lazy loaded secondary modals */}
      <React.Suspense fallback={null}>

      {/* Admin Submitted Photos & Topics Moderation Modal (وێنە و بابەتە نێردراوەکان) */}
      {isAdmin && isSubmittedPhotosOpen && (
        <SubmittedPhotosModal
          isOpen={isSubmittedPhotosOpen}
          onClose={() => setIsSubmittedPhotosOpen(false)}
          submissions={photoSubmissions}
          topicSubmissions={topicSubmissions}
          initialTab={pendingSubmissionsCount === 0 && pendingTopicSubmissionsCount > 0 ? 'topics' : 'photos'}
          allFacts={facts}
          onFactUpdated={(updatedFact: FactItem) => {
            setFacts((prev) => prev.map((f) => (f.id === updatedFact.id ? updatedFact : f)));
            if (selectedFact?.id === updatedFact.id) setSelectedFact(updatedFact);
            if (detailFact?.id === updatedFact.id) setDetailFact(updatedFact);
          }}
          onSelectFact={(fact: FactItem) => {
            handleSelectFact(fact);
            handleOpenDetail(fact);
          }}
          onImportTopicToEditor={handleImportTopicSubmissionToEditor}
        />
      )}

      {/* Cross-Language Edit Sync Confirmation Modal */}
      {crossLangSyncTarget && (
        <CrossLangSyncModal
          isOpen={Boolean(crossLangSyncTarget)}
          fact={crossLangSyncTarget.fact}
          sourceLang={crossLangSyncTarget.sourceLang}
          syncMode={crossLangSyncTarget.syncMode}
          changedLabelsKu={crossLangSyncTarget.changedLabelsKu}
          changedLabelsEn={crossLangSyncTarget.changedLabelsEn}
          onConfirmYes={handleConfirmCrossLangSync}
          onDeclineNo={() => setCrossLangSyncTarget(null)}
        />
      )}

      {/* Telegram Broadcast Unlock / One-Time Passcode Setup Modal */}
      {broadcastUnlockTarget && (
        <TelegramBroadcastUnlockModal
          isOpen={Boolean(broadcastUnlockTarget)}
          factId={broadcastUnlockTarget.factId}
          factName={broadcastUnlockTarget.factName}
          factLang={broadcastUnlockTarget.factLang}
          force={broadcastUnlockTarget.force}
          broadcastKind={broadcastUnlockTarget.broadcastKind}
          factSnapshot={broadcastUnlockTarget.factSnapshot}
          onClose={() => setBroadcastUnlockTarget(null)}
          onBroadcastSuccess={(res: BroadcastTopicResult) => {
            showSyncToast(
              language === 'en'
                ? `📢 Broadcast sent to ${res.sentUsers} user(s) & ${res.sentGroups} group(s) on Telegram ✓`
                : `📢 بابەتەکە ڕاستەوخۆ بۆ ${res.sentUsers} بەکارهێنەر و ${res.sentGroups} گرووپ نێردرا ✓`
            );
          }}
        />
      )}

      {/* Telegram Bot Connection / Webhook & Polling Setup Modal */}
      {isAdmin && isTelegramConnectionOpen && (
        <TelegramConnectionModal
          isOpen={isTelegramConnectionOpen}
          onClose={() => setIsTelegramConnectionOpen(false)}
        />
      )}

      {/* Admin User & Visitor Analytics Modal (ڕێژەی بەکارهێنەران) */}
      {isAdmin && isUserAnalyticsOpen && (
        <UserAnalyticsModal
          isOpen={isUserAnalyticsOpen}
          onClose={() => setIsUserAnalyticsOpen(false)}
        />
      )}

      {/* Admin Smart Translator Modal (بەشی وەرگێڕی زیرەک) */}
      {isAdmin && isSmartTranslatorOpen && (
        <React.Suspense fallback={null}>
          <SmartTranslatorModal
            isOpen={isSmartTranslatorOpen}
            onClose={() => setIsSmartTranslatorOpen(false)}
            totalFactsCount={facts.length}
            onSaveFactDirect={(
              fact: FactItem,
              opts?: { isEdit?: boolean; notifyTelegram?: boolean }
            ) => {
              handleSaveFact(fact, {
                isEdit: opts?.isEdit ?? false,
                notifyTelegram: opts?.notifyTelegram,
              });
            }}
            onOpenInFullEditor={handleImportSmartTranslatorToEditor}
          />
        </React.Suspense>
      )}

      {/* Historical Bibliography now renders inline as a workspace tab inside <main> */}

      {/* Untranslated Topic Notice when switching to English on a topic only in Master ckb */}
      {untranslatedTopicNotice && (
        <div
          dir={isEn ? 'ltr' : 'rtl'}
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[1400] w-[92vw] max-w-md rounded-2xl border p-4 shadow-2xl backdrop-blur-md space-y-2.5 animate-fade-in ${
            colorMode === 'light'
              ? 'bg-white/95 border-amber-500/60 text-slate-900'
              : 'bg-[#0b1020]/95 border-amber-400/50 text-slate-100'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <p
                className={`text-xs font-extrabold ${
                  colorMode === 'light' ? 'text-amber-800' : 'text-amber-300'
                }`}
              >
                {untranslatedTopicNotice.name
                  ? `"${untranslatedTopicNotice.name}" is not yet translated into English`
                  : 'This entry is not yet translated into English'}
              </p>
              <p
                className={`text-[11px] leading-snug ${
                  colorMode === 'light' ? 'text-slate-600' : 'text-slate-300'
                }`}
              >
                This topic exists in the Central Kurdish (ckb) knowledge base and has not been translated into English yet.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setUntranslatedTopicNotice(null)}
              className={`text-xs px-1.5 py-0.5 cursor-pointer rounded-md ${
                colorMode === 'light'
                  ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                  : 'text-slate-400 hover:text-white hover:bg-white/10'
              }`}
              aria-label="Close"
            >
              ✕
            </button>
          </div>
          {untranslatedTopicNotice.error && (
            <p
              className={`text-[11px] border rounded-lg px-2.5 py-1.5 ${
                colorMode === 'light'
                  ? 'text-rose-800 bg-rose-50 border-rose-300'
                  : 'text-rose-300 bg-rose-950/60 border-rose-500/40'
              }`}
            >
              {untranslatedTopicNotice.error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                pendingTopicSwitchRef.current = {
                  id: untranslatedTopicNotice.id,
                  name: untranslatedTopicNotice.name,
                };
                setUntranslatedTopicNotice(null);
                setLanguage('ckb');
              }}
              className={`px-3 py-1.5 rounded-xl font-extrabold text-xs cursor-pointer transition-colors ${
                colorMode === 'light'
                  ? 'preserve-contrast bg-amber-700 hover:bg-amber-800 text-white'
                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
              }`}
            >
              Read in کوردی
            </button>
            {isAdmin && (
              <button
                type="button"
                disabled={untranslatedTopicNotice.translating}
                onClick={async () => {
                  const targetId = untranslatedTopicNotice.id;
                  setUntranslatedTopicNotice((prev) =>
                    prev ? { ...prev, translating: true, error: undefined } : null
                  );
                  try {
                    const ckbSource = await getFactFromCloud(targetId, 'ckb');
                    if (!ckbSource) {
                      throw new Error('Kurdish source entry not found.');
                    }
                    const { translateFactToLanguageDetailed } = await import(
                      './services/aiTranslationService'
                    );
                    const outcome = await translateFactToLanguageDetailed(ckbSource, 'en');
                    setUntranslatedTopicNotice(null);
                    setDetailFact(outcome.fact);
                    setSelectedFact(outcome.fact);
                  } catch (err) {
                    let formattedError = 'Translation failed';
                    try {
                      const { formatTranslationError } = await import(
                        './services/aiTranslationService'
                      );
                      formattedError = formatTranslationError(err, language);
                    } catch {
                      formattedError = err instanceof Error ? err.message : String(err);
                    }
                    setUntranslatedTopicNotice((prev) =>
                      prev
                        ? {
                            ...prev,
                            translating: false,
                            error: formattedError,
                          }
                        : null
                    );
                  }
                }}
                className="preserve-contrast px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs cursor-pointer transition-colors"
              >
                {untranslatedTopicNotice.translating ? 'Translating...' : 'Translate Now (AI)'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Subtle Non-AI Sync Toast */}
      {syncToast && (
        <div
          dir={isEn ? 'ltr' : 'rtl'}
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-[1450] px-4 py-2 rounded-xl border text-xs font-bold shadow-xl backdrop-blur-md animate-fade-in ${
            colorMode === 'light'
              ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
              : 'bg-emerald-950/95 border-emerald-400/50 text-emerald-200'
          }`}
        >
          {syncToast}
        </div>
      )}
      </React.Suspense>
    </div>
  );
}
