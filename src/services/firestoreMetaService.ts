import { doc, getDocFromServer, setDoc } from 'firebase/firestore';
import { auth, db, isVerifiedAdminUser } from './firebase';

export type SyncDatasetKey =
  | 'factsCkb'
  | 'factsEn'
  | 'collectionsCkb'
  | 'collectionsEn'
  | 'sources';

export interface CloudMetaVersion {
  updatedAt: number;
  factsCkbVersion?: number;
  factsCkbFullSyncAt?: number;
  factsEnVersion?: number;
  factsEnFullSyncAt?: number;
  collectionsCkbVersion?: number;
  collectionsCkbFullSyncAt?: number;
  collectionsEnVersion?: number;
  collectionsEnFullSyncAt?: number;
  sourcesVersion?: number;
  sourcesFullSyncAt?: number;
}

export interface LocalDatasetSyncState {
  version: number;
  lastSyncAt: number;
  hasFullCache: boolean;
}

interface StoredMetaCache {
  checkedAt: number;
  meta: CloudMetaVersion | null;
}

const META_COLLECTION = 'meta';
const META_DOC_ID = 'version';
const META_CACHE_KEY = 'kurdish_history_meta_version_cache_v1';
const SYNC_STATE_PREFIX = 'kurdish_history_sync_state_v1_';

/** Throttle checking /meta/version across refreshes to 10 minutes (1 read max per 10 min per visitor). */
export const META_CHECK_TTL_MS = 10 * 60 * 1000;

/** If /meta/version does not exist yet in Firestore, only perform a full collection read once per 24 hours. */
export const LEGACY_FULL_SYNC_TTL_MS = 24 * 60 * 60 * 1000;

/** Clock-skew overlap window (ms) for incremental updatedAt queries. */
export const INCREMENTAL_SYNC_OVERLAP_MS = 10_000;

let inFlightMetaPromise: Promise<CloudMetaVersion | null> | null = null;
let inMemoryMetaCache: StoredMetaCache | null = null;

function readStoredMetaCache(): StoredMetaCache | null {
  if (inMemoryMetaCache) return inMemoryMetaCache;
  try {
    const raw = localStorage.getItem(META_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredMetaCache;
    if (parsed && typeof parsed.checkedAt === 'number') {
      inMemoryMetaCache = parsed;
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeStoredMetaCache(cache: StoredMetaCache): void {
  inMemoryMetaCache = cache;
  try {
    localStorage.setItem(META_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage errors
  }
}

export function getLocalDatasetSyncState(key: SyncDatasetKey): LocalDatasetSyncState {
  try {
    const raw = localStorage.getItem(`${SYNC_STATE_PREFIX}${key}`);
    if (!raw) {
      return { version: 0, lastSyncAt: 0, hasFullCache: false };
    }
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return {
        version: typeof parsed.version === 'number' && Number.isFinite(parsed.version) ? parsed.version : 0,
        lastSyncAt:
          typeof parsed.lastSyncAt === 'number' && Number.isFinite(parsed.lastSyncAt) ? parsed.lastSyncAt : 0,
        hasFullCache: Boolean(parsed.hasFullCache),
      };
    }
  } catch {
    // ignore storage errors
  }
  return { version: 0, lastSyncAt: 0, hasFullCache: false };
}

export function setLocalDatasetSyncState(key: SyncDatasetKey, state: LocalDatasetSyncState): void {
  try {
    localStorage.setItem(`${SYNC_STATE_PREFIX}${key}`, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function getMetaFieldsForDataset(
  meta: CloudMetaVersion | null,
  key: SyncDatasetKey
): { version: number; fullSyncAt: number } {
  if (!meta) return { version: 0, fullSyncAt: 0 };
  switch (key) {
    case 'factsCkb':
      return {
        version: typeof meta.factsCkbVersion === 'number' ? meta.factsCkbVersion : 0,
        fullSyncAt: typeof meta.factsCkbFullSyncAt === 'number' ? meta.factsCkbFullSyncAt : 0,
      };
    case 'factsEn':
      return {
        version: typeof meta.factsEnVersion === 'number' ? meta.factsEnVersion : 0,
        fullSyncAt: typeof meta.factsEnFullSyncAt === 'number' ? meta.factsEnFullSyncAt : 0,
      };
    case 'collectionsCkb':
      return {
        version: typeof meta.collectionsCkbVersion === 'number' ? meta.collectionsCkbVersion : 0,
        fullSyncAt:
          typeof meta.collectionsCkbFullSyncAt === 'number' ? meta.collectionsCkbFullSyncAt : 0,
      };
    case 'collectionsEn':
      return {
        version: typeof meta.collectionsEnVersion === 'number' ? meta.collectionsEnVersion : 0,
        fullSyncAt:
          typeof meta.collectionsEnFullSyncAt === 'number' ? meta.collectionsEnFullSyncAt : 0,
      };
    case 'sources':
      return {
        version: typeof meta.sourcesVersion === 'number' ? meta.sourcesVersion : 0,
        fullSyncAt: typeof meta.sourcesFullSyncAt === 'number' ? meta.sourcesFullSyncAt : 0,
      };
  }
}

/**
 * Fetch the single lightweight /meta/version document (shared & coalesced across datasets,
 * throttled to at most 1 server read per 10 minutes per visitor).
 */
export async function getCloudMetaVersion(options?: {
  force?: boolean;
}): Promise<CloudMetaVersion | null> {
  const force = Boolean(options?.force);
  const now = Date.now();
  const cached = readStoredMetaCache();

  if (!force && cached && now - cached.checkedAt < META_CHECK_TTL_MS) {
    return cached.meta;
  }

  if (inFlightMetaPromise) {
    return inFlightMetaPromise;
  }

  inFlightMetaPromise = (async () => {
    try {
      const snap = await getDocFromServer(doc(db, META_COLLECTION, META_DOC_ID));
      const meta = snap.exists() ? (snap.data() as CloudMetaVersion) : null;
      writeStoredMetaCache({ checkedAt: Date.now(), meta });
      return meta;
    } catch (error) {
      if (error instanceof Error && error.message.includes('the client is offline')) {
        console.warn('Firestore offline — using cached metadata version.');
      } else {
        console.warn('Could not read meta/version, falling back to cached state:', error);
      }
      return cached ? cached.meta : null;
    } finally {
      inFlightMetaPromise = null;
    }
  })();

  return inFlightMetaPromise;
}

/**
 * Admin-only helper: bump the dataset version timestamp in /meta/version so public visitors
 * know whether to skip reads, fetch only modified docs, or perform a full refresh (on deletes).
 */
export async function bumpMetaVersion(
  key: SyncDatasetKey,
  changeType: 'upsert' | 'delete'
): Promise<void> {
  if (!isVerifiedAdminUser(auth.currentUser)) return;
  const now = Date.now();
  const versionField = `${key}Version` as keyof CloudMetaVersion;
  const fullSyncField = `${key}FullSyncAt` as keyof CloudMetaVersion;

  const payload: Record<string, number> = {
    updatedAt: now,
    [versionField]: now,
  };
  if (changeType === 'delete') {
    payload[fullSyncField] = now;
  }

  try {
    await setDoc(doc(db, META_COLLECTION, META_DOC_ID), payload, { merge: true });
    const prev = readStoredMetaCache()?.meta || { updatedAt: now };
    writeStoredMetaCache({
      checkedAt: now,
      meta: {
        ...prev,
        ...payload,
      } as CloudMetaVersion,
    });
  } catch (err) {
    console.warn(`Failed to bump meta/version (${key}, ${changeType}):`, err);
  }
}

/**
 * Decide whether a visitor needs no read, an incremental query, or a full collection fetch.
 */
export function resolveDatasetSyncStrategy(
  key: SyncDatasetKey,
  meta: CloudMetaVersion | null,
  hasLocalData: boolean
): 'skip' | 'incremental' | 'full' {
  const local = getLocalDatasetSyncState(key);
  const now = Date.now();

  if (!local.hasFullCache || !hasLocalData || local.lastSyncAt === 0) {
    return 'full';
  }

  const remote = getMetaFieldsForDataset(meta, key);

  // When /meta/version has a recorded version for this dataset, trust it precisely.
  if (remote.version > 0 || remote.fullSyncAt > 0) {
    if (remote.fullSyncAt > local.lastSyncAt) {
      return 'full';
    }
    if (remote.version <= local.version) {
      return 'skip';
    }
    return 'incremental';
  }

  // Fallback before /meta/version exists: refresh once every 24h.
  if (now - local.lastSyncAt < LEGACY_FULL_SYNC_TTL_MS) {
    return 'skip';
  }
  return 'full';
}
