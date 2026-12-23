import { ALL_FACTS, FactItem } from '../data/kurdishHistoryData';
import {
  CollectionItem,
  getUnifiedCategories,
  getCategoryInfo,
  isPhotoOnlyFact,
  PhotoSubmission,
} from '../types/history';
import { inferCenturyAndYearForFact } from '../utils/centuryUtils';
import { reconcileFactCenturyFields } from '../utils/centuryRepair';
import { resolveImageUrl } from '../utils/imageUtils';
import type { AppLanguage } from '../context/LanguageContext';

const STORAGE_KEYS = {
  FACTS: 'kurdish_history_facts_v1',
  FACTS_EN: 'kurdish_history_facts_en_v1',
  COLLECTIONS: 'kurdish_history_collections_v1',
  COLLECTIONS_EN: 'kurdish_history_collections_en_v1',
  PHOTO_SUBMISSIONS: 'kurdish_history_photo_submissions_v1',
};

function getFactsStorageKey(lang: AppLanguage = 'ckb'): string {
  return lang === 'en' ? STORAGE_KEYS.FACTS_EN : STORAGE_KEYS.FACTS;
}

function getCollectionsStorageKey(lang: AppLanguage = 'ckb'): string {
  return lang === 'en' ? STORAGE_KEYS.COLLECTIONS_EN : STORAGE_KEYS.COLLECTIONS;
}

export function hasStoredFactsCache(lang: AppLanguage = 'ckb'): boolean {
  try {
    const raw = localStorage.getItem(getFactsStorageKey(lang));
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0;
  } catch {
    return false;
  }
}

export function hasStoredCollectionsCache(lang: AppLanguage = 'ckb'): boolean {
  try {
    const raw = localStorage.getItem(getCollectionsStorageKey(lang));
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0;
  } catch {
    return false;
  }
}

// Helper: infer initial collection for default facts
export function inferCollectionForFact(fact: FactItem): string {
  if (fact.collectionId) return fact.collectionId;

  const n = fact.name.toLowerCase();
  const d = fact.desc.toLowerCase();

  if (
    fact.tag === 'leader' ||
    n.includes('سەرکردە') ||
    n.includes('فەرماندە') ||
    n.includes('پێشەوا') ||
    n.includes('ڕابەر') ||
    n.includes('قازی محەمەد') ||
    n.includes('شێخ مەحموود') ||
    n.includes('شێخ مەحمود') ||
    n.includes('مستەفا بارزانی') ||
    n.includes('شێخ سەعید') ||
    n.includes('سەید ڕەزا') ||
    n.includes('ئیحسان نوری') ||
    n.includes('سمکۆ') ||
    n.includes('شێخ عوبەیدوڵڵا')
  ) {
    return 'leader';
  }

  if (
    n.includes('پاشا') ||
    n.includes('ئەتابەگ') ||
    n.includes('سوڵتان') ||
    n.includes('میر') ||
    n.includes('مەلیک') ||
    n.includes('خان') ||
    n.includes('شاخ') ||
    n.includes('خوسرەو') ||
    n.includes('سەردار')
  ) {
    return 'rulers';
  }

  if (
    fact.tag === 'minister' ||
    n.includes('وەزیر') ||
    n.includes('وزیر') ||
    n.includes('ڕاوێژکار') ||
    d.includes('وەزیر')
  ) {
    return 'ministers';
  }

  if (
    fact.tag === 'official' ||
    n.includes('کاربەدەست') ||
    n.includes('دەستەڵاتدار') ||
    n.includes('فەرمانڕەوا') ||
    n.includes('والی') ||
    n.includes('حاکم') ||
    n.includes('سەردار')
  ) {
    return 'officials';
  }

  if (
    fact.tag === 'scholar' ||
    n.includes('زانا') ||
    n.includes('فەیلەسوف') ||
    n.includes('شاعیر') ||
    n.includes('مێژوونووس') ||
    n.includes('ئەحمەدی خانی') ||
    n.includes('مەلای جزیری') ||
    n.includes('شەرەفخان') ||
    n.includes('دینەوەری') ||
    n.includes('ئیبن ئەسیری') ||
    n.includes('زەریاب') ||
    n.includes('مەستوورە')
  ) {
    return 'scholars';
  }

  if (
    fact.tag === 'figure' ||
    n.includes('شێخ') ||
    n.includes('پێشەوا') ||
    n.includes('سەڵاحەدین') ||
    n.includes('ڕابەر') ||
    n.includes('قازی')
  ) {
    return 'figures';
  }

  if (
    fact.tag === 'capital' ||
    n.includes('قەڵا') ||
    n.includes('پایتەخت') ||
    n.includes('شوێنەوار') ||
    n.includes('تەپە') ||
    n.includes('ئەشکەوت') ||
    n.includes('شار') ||
    n.includes('چۆغا')
  ) {
    return 'monuments';
  }

  if (
    fact.tag === 'battle' ||
    n.includes('جەنگ') ||
    n.includes('شەڕ') ||
    n.includes('پەیماننامە') ||
    n.includes('شۆڕش') ||
    d.includes('شەڕ')
  ) {
    return 'battles';
  }

  return 'powers';
}

export function loadStoredCollections(lang: AppLanguage = 'ckb'): CollectionItem[] {
  const base = getUnifiedCategories(lang);
  try {
    const raw = localStorage.getItem(getCollectionsStorageKey(lang));
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const map = new Map<string, CollectionItem>();
      base.forEach((b) => map.set(b.id, b));
      parsed.forEach((p: CollectionItem) => {
        if (p && typeof p.id === 'string') {
          if (map.has(p.id)) {
            const orig = map.get(p.id)!;
            map.set(p.id, {
              ...orig,
              ...p,
              name: lang === 'en' ? p.nameEn || p.name || orig.name : p.name || orig.name,
            });
          } else {
            map.set(p.id, p);
          }
        }
      });
      return Array.from(map.values());
    }
  } catch {
    // ignore storage read error
  }
  return base;
}

export function saveStoredCollections(collections: CollectionItem[], lang: AppLanguage = 'ckb'): void {
  try {
    localStorage.setItem(getCollectionsStorageKey(lang), JSON.stringify(collections));
  } catch (e) {
    console.warn('LocalStorage notice for collections storage:', e);
  }
}

function normalizeCoordinatePair(pt: any): [number, number] | null {
  if (Array.isArray(pt) && pt.length >= 2) {
    const lat = Number(pt[0]);
    const lng = Number(pt[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return [lat, lng];
  } else if (pt && typeof pt === 'object') {
    const lat = Number(pt.lat ?? pt.latitude ?? pt[0]);
    const lng = Number(pt.lng ?? pt.lon ?? pt.longitude ?? pt[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return [lat, lng];
  }
  return null;
}

function normalizePolygonFromCloud(raw: any): [number, number][] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const pts = raw.map(normalizeCoordinatePair).filter((p): p is [number, number] => p !== null);
  return pts.length > 0 ? pts : undefined;
}

function normalizeOverlayBoundsFromCloud(
  raw: any
): [[number, number], [number, number]] | undefined {
  if (!Array.isArray(raw) || raw.length < 2) return undefined;
  const sw = normalizeCoordinatePair(raw[0]);
  const ne = normalizeCoordinatePair(raw[1]);
  if (sw && ne) return [sw, ne];
  return undefined;
}

export function sanitizeFact(fact: any, lang: AppLanguage = 'ckb'): FactItem {
  const reconciled = reconcileFactCenturyFields(fact || {}, lang).fact;
  const latNum = Number(reconciled?.lat);
  const lngNum = Number(reconciled?.lng);
  const dateInfo = inferCenturyAndYearForFact(reconciled, lang);
  const isPhotoOnly = isPhotoOnlyFact(reconciled);
  const cat = getCategoryInfo(reconciled, lang);

  return {
    ...reconciled,
    lat: Number.isFinite(latNum) && latNum >= -90 && latNum <= 90 ? latNum : 36.8,
    lng: Number.isFinite(lngNum) && lngNum >= -180 && lngNum <= 180 ? lngNum : 44.5,
    isPhotoOnly: isPhotoOnly ? true : undefined,
    category: cat.id,
    tag: isPhotoOnly
      ? reconciled?.tag === 'Historical Photo' || reconciled?.tag === 'وێنەی مێژوویی'
        ? reconciled.tag
        : lang === 'en'
          ? 'Historical Photo'
          : 'وێنەی مێژوویی'
      : cat.id,
    collectionId: cat.id,
    year: reconciled?.year || dateInfo.year,
    century: reconciled?.century || dateInfo.century,
    centuryNumber:
      typeof reconciled?.centuryNumber === 'number'
        ? reconciled.centuryNumber
        : dateInfo.centuryNumber,
    territoryPolygon: normalizePolygonFromCloud(reconciled?.territoryPolygon),
    overlayBounds: normalizeOverlayBoundsFromCloud(reconciled?.overlayBounds),
    imageUrl: (() => {
      if (typeof fact?.imageUrl !== 'string' || !fact.imageUrl.trim()) return undefined;
      const trimmed = fact.imageUrl.trim();
      if (trimmed.startsWith('data:')) return undefined;
      const resolved = resolveImageUrl(trimmed);
      return resolved || undefined;
    })(),
    imageCaption: typeof fact?.imageCaption === 'string' && fact.imageCaption.trim() ? fact.imageCaption.trim() : undefined,
    images: (() => {
      if (!Array.isArray(fact?.images)) return undefined;
      const validImages: Array<{ url: string; caption?: string }> = [];
      fact.images.forEach((img: any) => {
        if (!img) return;
        const rawUrl = typeof img === 'string' ? img : img.url;
        const caption = typeof img === 'object' && typeof img.caption === 'string' ? img.caption.trim() : undefined;
        if (typeof rawUrl === 'string' && rawUrl.trim() && !rawUrl.trim().startsWith('data:')) {
          const resolved = resolveImageUrl(rawUrl.trim());
          if (resolved) {
            validImages.push({
              url: resolved,
              caption: caption || undefined,
            });
          }
        }
      });
      return validImages.length > 0 ? validImages.slice(0, 10) : undefined;
    })(),
  };
}

export function isCityFact(fact: Partial<FactItem>): boolean {
  if (!fact) return false;
  if (fact.eraName === 'شارەکانی کوردستان') return true;
  if (typeof fact.id === 'number' && fact.id >= 1001 && fact.id <= 1050) return true;
  if (typeof fact.id === 'number' && fact.id >= 901 && fact.id <= 904) return true;
  const n = (fact.name || '').trim();
  if (
    n.includes('حەسەکە') ||
    n.includes('گرێ سپی') ||
    (n.includes('ڕۆژئاوای کوردستان') && !n.includes('هۆرییەکان')) ||
    (n.includes('ڕۆژاوای کوردستان') && !n.includes('هۆرییەکان'))
  ) {
    return true;
  }
  if (
    n.startsWith('شاری ') &&
    !n.includes('ماد') &&
    !n.includes('میتانی') &&
    !n.includes('دینەوەر') &&
    !n.includes('ئاراپخا') &&
    !n.includes('توشپا') &&
    !n.includes('واشۆکانی') &&
    !n.includes('نوزی')
  ) {
    return true;
  }
  return false;
}

export function loadStoredFacts(lang: AppLanguage = 'ckb'): FactItem[] {
  const key = getFactsStorageKey(lang);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      return lang === 'en' ? [] : ALL_FACTS;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      if (lang === 'en') {
        return parsed
          .filter((f) => f && typeof f.id === 'number')
          .map((f) => sanitizeFact(f, 'en'));
      }

      if (parsed.length > 0) {
        const cleaned = parsed
          .filter((f) => f && typeof f.id === 'number' && !isCityFact(f))
          .map((f) => sanitizeFact(f, 'ckb'));

        const map = new Map<number, FactItem>();
        ALL_FACTS.forEach((fact) => map.set(fact.id, fact));
        cleaned.forEach((f) => map.set(f.id, f));
        return Array.from(map.values());
      }
    }
  } catch (e) {
    console.warn('Failed to load facts from storage:', e);
  }

  return lang === 'en' ? [] : ALL_FACTS;
}

function sanitizeFactForLocalStorage(fact: FactItem): FactItem {
  return fact;
}

const deferredSaveTimers = new Map<string, number>();

function getOtherLanguage(lang: AppLanguage): AppLanguage {
  return lang === 'en' ? 'ckb' : 'en';
}

function getOtherSyncStateKey(lang: AppLanguage): string {
  return lang === 'en'
    ? 'kurdish_history_sync_state_v1_factsCkb'
    : 'kurdish_history_sync_state_v1_factsEn';
}

function writeStoredFactsNow(facts: FactItem[], lang: AppLanguage): boolean {
  const key = getFactsStorageKey(lang);
  if (facts.length === 0) {
    return false;
  }

  let serialized: string;
  try {
    serialized = JSON.stringify(facts.map(sanitizeFactForLocalStorage));
  } catch {
    return false;
  }

  try {
    localStorage.setItem(key, serialized);
    return true;
  } catch {
    // Combined ckb (~2.4MB) + en (~2.4MB) can exceed the 5MB localStorage quota.
    // Evict the inactive language's localStorage copy (it stays cached in Firestore IndexedDB)
    // and retry saving the active language with full fidelity.
    try {
      const otherLang = getOtherLanguage(lang);
      localStorage.removeItem(getFactsStorageKey(otherLang));
      localStorage.removeItem(getOtherSyncStateKey(lang));
      localStorage.setItem(key, serialized);
      return true;
    } catch {
      try {
        localStorage.removeItem(key);
      } catch {
        // ignore
      }
      return false;
    }
  }
}

export function saveStoredFacts(
  facts: FactItem[],
  lang: AppLanguage = 'ckb',
  options?: { defer?: boolean }
): boolean {
  const key = getFactsStorageKey(lang);
  if (!options?.defer || typeof window === 'undefined') {
    const pendingId = deferredSaveTimers.get(key);
    if (pendingId !== undefined) {
      window.clearTimeout(pendingId);
      deferredSaveTimers.delete(key);
    }
    return writeStoredFactsNow(facts, lang);
  }

  const prevTimer = deferredSaveTimers.get(key);
  if (prevTimer !== undefined) {
    window.clearTimeout(prevTimer);
  }

  const scheduleWrite = () => {
    deferredSaveTimers.delete(key);
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
      .requestIdleCallback;
    if (typeof ric === 'function') {
      ric(() => {
        writeStoredFactsNow(facts, lang);
      }, { timeout: 1200 });
    } else {
      writeStoredFactsNow(facts, lang);
    }
  };

  const timerId = window.setTimeout(scheduleWrite, 120);
  deferredSaveTimers.set(key, timerId);
  return facts.length > 0;
}

export function saveSingleFact(fact: FactItem, lang: AppLanguage = 'ckb'): FactItem[] {
  const local = loadStoredFacts(lang);
  const sanitized = sanitizeFact(fact, lang);
  const exists = local.some((f) => f.id === sanitized.id);
  const updated = exists
    ? local.map((f) => (f.id === sanitized.id ? sanitized : f))
    : [sanitized, ...local];
  saveStoredFacts(updated, lang);
  return updated;
}

export function deleteSingleFact(factId: number, lang: AppLanguage = 'ckb'): FactItem[] {
  const local = loadStoredFacts(lang);
  const updated = local.filter((f) => f.id !== factId);
  saveStoredFacts(updated, lang);
  return updated;
}

export function saveFactNotesLocally(factId: number, notes: string, lang: AppLanguage = 'ckb'): FactItem[] {
  const local = loadStoredFacts(lang);
  const updated = local.map((f) => (f.id === factId ? { ...f, additionalNotes: notes } : f));
  saveStoredFacts(updated, lang);
  return updated;
}

export function updateFactRelationsLocally(
  factId: number,
  relatedFactIds: number[],
  parentFactId?: number,
  lang: AppLanguage = 'ckb'
): FactItem[] {
  const local = loadStoredFacts(lang);
  const updated = local.map((f) => {
    if (f.id === factId) {
      return {
        ...f,
        relatedFactIds,
        ...(typeof parentFactId === 'number' ? { parentFactId } : {}),
      };
    }
    return f;
  });
  saveStoredFacts(updated, lang);
  return updated;
}

export function saveSingleCollection(col: CollectionItem, lang: AppLanguage = 'ckb'): CollectionItem[] {
  const cols = loadStoredCollections(lang);
  const exists = cols.some((c) => c.id === col.id);
  const updated = exists
    ? cols.map((c) => (c.id === col.id ? col : c))
    : [...cols, col];
  saveStoredCollections(updated, lang);
  return updated;
}

export function deleteSingleCollection(colId: string, lang: AppLanguage = 'ckb'): CollectionItem[] {
  const cols = loadStoredCollections(lang);
  const updated = cols.filter((c) => c.id !== colId);
  saveStoredCollections(updated, lang);
  return updated;
}

export function clearLegacyAdminStorage(): void {
  try {
    sessionStorage.removeItem('kurdish_history_admin_active_v1');
  } catch {
    // ignore storage errors
  }
}

export function loadStoredSubmissions(): PhotoSubmission[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PHOTO_SUBMISSIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredSubmissions(submissions: PhotoSubmission[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PHOTO_SUBMISSIONS, JSON.stringify(submissions));
  } catch (err) {
    console.warn('Failed to save photo submissions to localStorage:', err);
  }
}
