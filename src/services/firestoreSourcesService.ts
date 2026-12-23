import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import {
  bumpMetaVersion,
  getCloudMetaVersion,
  getLocalDatasetSyncState,
  getMetaFieldsForDataset,
  INCREMENTAL_SYNC_OVERLAP_MS,
  resolveDatasetSyncStrategy,
  setLocalDatasetSyncState,
} from './firestoreMetaService';
import type { HistoricalSource, SourceType } from '../types/history';

const SOURCES_COLLECTION = 'sources';
const SOURCES_CACHE_KEY = 'kurdish_history_sources_v1';
const VALID_SOURCE_TYPES: ReadonlySet<SourceType> = new Set([
  'book',
  'archive',
  'article',
  'website',
  'manuscript',
]);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const user = auth.currentUser;
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid || null,
      email: user?.email || null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId || null,
      providerInfo: (user?.providerData || []).map((provider) => ({
        providerId: provider.providerId,
        email: provider.email,
      })),
    },
    operationType,
    path,
  };
}

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function resolveSafeHttpUrl(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return undefined;
    }
    return parsed.toString().slice(0, 1500);
  } catch {
    return undefined;
  }
}

function normalizeSourceType(raw: unknown): SourceType {
  if (typeof raw === 'string' && VALID_SOURCE_TYPES.has(raw as SourceType)) {
    return raw as SourceType;
  }
  return 'book';
}

function trimBounded(raw: unknown, maxLength: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLength);
}

export function normalizeSourceRecord(raw: any): HistoricalSource | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = trimBounded(raw.id, 100);
  const title = trimBounded(raw.title, 300);
  if (!id || !title) return null;

  const titleEn = trimBounded(raw.titleEn, 300);
  const author = trimBounded(raw.author, 200);
  const authorEn = trimBounded(raw.authorEn, 200);
  const publisherOrJournal = trimBounded(raw.publisherOrJournal, 250);
  const publisherOrJournalEn = trimBounded(raw.publisherOrJournalEn, 250);
  const year = trimBounded(raw.year, 60);
  const url = resolveSafeHttpUrl(raw.url);
  const note = trimBounded(raw.note, 800);
  const noteEn = trimBounded(raw.noteEn, 800);

  const now = Date.now();
  const orderIndex =
    typeof raw.orderIndex === 'number' && Number.isFinite(raw.orderIndex) ? raw.orderIndex : 0;
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now;
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : now;

  const normalized: HistoricalSource = {
    id,
    title,
    type: normalizeSourceType(raw.type),
    orderIndex,
    createdAt,
    updatedAt,
    ...(titleEn ? { titleEn } : {}),
    ...(author ? { author } : {}),
    ...(authorEn ? { authorEn } : {}),
    ...(publisherOrJournal ? { publisherOrJournal } : {}),
    ...(publisherOrJournalEn ? { publisherOrJournalEn } : {}),
    ...(year ? { year } : {}),
    ...(url ? { url } : {}),
    ...(note ? { note } : {}),
    ...(noteEn ? { noteEn } : {}),
  };

  return normalized;
}

function sortSources(list: HistoricalSource[]): HistoricalSource[] {
  return [...list].sort((a, b) => {
    if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
    return a.createdAt - b.createdAt;
  });
}

export function loadCachedSources(): HistoricalSource[] {
  try {
    const raw = localStorage.getItem(SOURCES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const clean = parsed
      .map(normalizeSourceRecord)
      .filter((item): item is HistoricalSource => item !== null);
    return sortSources(clean);
  } catch {
    return [];
  }
}

export function saveCachedSources(sources: HistoricalSource[]): void {
  try {
    localStorage.setItem(SOURCES_CACHE_KEY, JSON.stringify(sources));
  } catch {
    // ignore storage quota errors
  }
}

function hasStoredSourcesCache(): boolean {
  try {
    return localStorage.getItem(SOURCES_CACHE_KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * Low-read smart sync for bibliography sources (called lazily when Sources view opens).
 */
export async function syncCloudSourcesWithCache(): Promise<HistoricalSource[]> {
  const cached = loadCachedSources();
  const hasCache = hasStoredSourcesCache();

  try {
    const meta = await getCloudMetaVersion();
    const strategy = resolveDatasetSyncStrategy('sources', meta, hasCache);
    if (strategy === 'skip') {
      return cached;
    }

    const localState = getLocalDatasetSyncState('sources');
    const remoteMeta = getMetaFieldsForDataset(meta, 'sources');
    const syncTimestamp = Date.now();

    if (strategy === 'incremental') {
      const since = Math.max(0, localState.lastSyncAt - INCREMENTAL_SYNC_OVERLAP_MS);
      const q = query(
        collection(db, SOURCES_COLLECTION),
        where('updatedAt', '>', since),
        limit(250)
      );
      const snap = await getDocs(q);
      const map = new Map<string, HistoricalSource>();
      cached.forEach((s) => map.set(s.id, s));
      snap.forEach((docSnap) => {
        const normalized = normalizeSourceRecord({ ...docSnap.data(), id: docSnap.id });
        if (normalized) map.set(normalized.id, normalized);
      });
      const sorted = sortSources(Array.from(map.values()));
      saveCachedSources(sorted);
      setLocalDatasetSyncState('sources', {
        version: Math.max(remoteMeta.version, localState.version),
        lastSyncAt: syncTimestamp,
        hasFullCache: true,
      });
      return sorted;
    }

    const sorted = await fetchCloudSources();
    setLocalDatasetSyncState('sources', {
      version: remoteMeta.version,
      lastSyncAt: syncTimestamp,
      hasFullCache: true,
    });
    return sorted;
  } catch (error) {
    console.warn('Smart sources sync error, using cached sources:', error);
    return cached;
  }
}

export async function fetchCloudSources(): Promise<HistoricalSource[]> {
  try {
    const q = query(
      collection(db, SOURCES_COLLECTION),
      orderBy('orderIndex', 'asc'),
      limit(250)
    );
    const snap = await getDocs(q);
    const list: HistoricalSource[] = [];
    snap.forEach((docSnap) => {
      const normalized = normalizeSourceRecord({ ...docSnap.data(), id: docSnap.id });
      if (normalized) list.push(normalized);
    });
    const sorted = sortSources(list);
    saveCachedSources(sorted);
    return sorted;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, SOURCES_COLLECTION);
  }
}

export function subscribeToCloudSources(
  onUpdate: (sources: HistoricalSource[]) => void,
  onError?: (errInfo: FirestoreErrorInfo) => void
): () => void {
  try {
    const q = query(
      collection(db, SOURCES_COLLECTION),
      orderBy('orderIndex', 'asc'),
      limit(250)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: HistoricalSource[] = [];
        snapshot.forEach((docSnap) => {
          const normalized = normalizeSourceRecord({ ...docSnap.data(), id: docSnap.id });
          if (normalized) list.push(normalized);
        });
        const sorted = sortSources(list);
        saveCachedSources(sorted);
        setLocalDatasetSyncState('sources', {
          version: getLocalDatasetSyncState('sources').version,
          lastSyncAt: Date.now(),
          hasFullCache: true,
        });
        onUpdate(sorted);
      },
      (error) => {
        const errInfo = buildFirestoreErrorInfo(error, OperationType.LIST, SOURCES_COLLECTION);
        console.error('Firestore Error: ', JSON.stringify(errInfo));
        onError?.(errInfo);
        onUpdate(loadCachedSources());
      }
    );
    return unsubscribe;
  } catch (error) {
    const errInfo = buildFirestoreErrorInfo(error, OperationType.LIST, SOURCES_COLLECTION);
    console.error('Firestore Error: ', JSON.stringify(errInfo));
    onError?.(errInfo);
    onUpdate(loadCachedSources());
    return () => {};
  }
}

export interface SaveSourceInput {
  id?: string;
  title: string;
  titleEn?: string;
  author?: string;
  authorEn?: string;
  publisherOrJournal?: string;
  publisherOrJournalEn?: string;
  year?: string;
  type: SourceType;
  url?: string;
  note?: string;
  noteEn?: string;
  orderIndex?: number;
  createdAt?: number;
}

export async function saveSourceToCloud(input: SaveSourceInput): Promise<HistoricalSource> {
  const title = trimBounded(input.title, 300);
  if (!title) {
    throw new Error('Source title is required.');
  }

  const rawUrl = typeof input.url === 'string' ? input.url.trim() : '';
  const safeUrl = rawUrl ? resolveSafeHttpUrl(rawUrl) : undefined;
  if (rawUrl && !safeUrl) {
    throw new Error('Source URL must start with http:// or https://');
  }

  const now = Date.now();
  const id =
    trimBounded(input.id, 100) ||
    `src_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const isUpdate = Boolean(input.id);

  const payload = normalizeSourceRecord({
    id,
    title,
    titleEn: input.titleEn,
    author: input.author,
    authorEn: input.authorEn,
    publisherOrJournal: input.publisherOrJournal,
    publisherOrJournalEn: input.publisherOrJournalEn,
    year: input.year,
    type: input.type,
    url: safeUrl,
    note: input.note,
    noteEn: input.noteEn,
    orderIndex: typeof input.orderIndex === 'number' ? input.orderIndex : now,
    createdAt: typeof input.createdAt === 'number' ? input.createdAt : now,
    updatedAt: now,
  });

  if (!payload) {
    throw new Error('Invalid source payload.');
  }

  const docPath = `${SOURCES_COLLECTION}/${payload.id}`;
  try {
    await setDoc(doc(db, SOURCES_COLLECTION, payload.id), payload);
  } catch (error) {
    handleFirestoreError(
      error,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      docPath
    );
  }

  const cached = loadCachedSources();
  const exists = cached.some((s) => s.id === payload.id);
  const next = sortSources(
    exists ? cached.map((s) => (s.id === payload.id ? payload : s)) : [...cached, payload]
  );
  saveCachedSources(next);
  void bumpMetaVersion('sources', 'upsert');

  return payload;
}

export async function deleteSourceFromCloud(sourceId: string): Promise<void> {
  const cleanId = trimBounded(sourceId, 100);
  if (!cleanId) return;
  const docPath = `${SOURCES_COLLECTION}/${cleanId}`;
  try {
    await deleteDoc(doc(db, SOURCES_COLLECTION, cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }

  const next = loadCachedSources().filter((s) => s.id !== cleanId);
  saveCachedSources(next);
  void bumpMetaVersion('sources', 'delete');
}
