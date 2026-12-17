import {
  collection,
  deleteField,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  writeBatch,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import type {
  CategoryId,
  TopicSubmission,
  TopicSubmissionStatusRecord,
  TopicSubmissionTimeSpanType,
  TopicSubmissionType,
} from '../types/history';
import { resolveImageUrl } from '../utils/imageUtils';
import { OperationType, type FirestoreErrorInfo } from './firestoreSourcesService';

const TOPIC_SUBMISSIONS_COLLECTION = 'topic_submissions';
const TOPIC_SUBMISSION_STATUSES_COLLECTION = 'topic_submission_statuses';
const TOPIC_SUBMISSIONS_CACHE_KEY = 'kurdish_history_topic_submissions_v1';
const MY_TOPIC_SUBMISSIONS_KEY = 'kurdish_history_my_topic_submissions_v1';

export interface TopicSubmissionDraftInput {
  title: string;
  submissionType: TopicSubmissionType;
  categoryId?: CategoryId;
  categoryName?: string;
  timeSpanType?: TopicSubmissionTimeSpanType;
  yearLabel?: string;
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
  district?: string;
  locationDesc?: string;
  lat?: number;
  lng?: number;
  topicUrl?: string;
  topicText?: string;
  additionalNotes?: string;
  imageUrl?: string;
  imageCaption?: string;
  senderName?: string;
}

export interface MyTopicSubmissionEntry {
  submission: TopicSubmission;
  ownerKey: string | null;
}

function buildTopicFirestoreErrorInfo(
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

function handleTopicFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildTopicFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function generateCryptoToken(length = 32): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const chars: string[] = [];
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(length);
    crypto.getRandomValues(buf);
    for (let i = 0; i < length; i++) {
      chars.push(alphabet[buf[i] % alphabet.length]);
    }
    return chars.join('');
  }
  for (let i = 0; i < length; i++) {
    chars.push(alphabet[Math.floor(Math.random() * alphabet.length)]);
  }
  return chars.join('');
}

export function loadCachedTopicSubmissions(): TopicSubmission[] {
  try {
    const raw = localStorage.getItem(TOPIC_SUBMISSIONS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TopicSubmission[]) : [];
  } catch {
    return [];
  }
}

function saveCachedTopicSubmissions(submissions: TopicSubmission[]): void {
  try {
    localStorage.setItem(TOPIC_SUBMISSIONS_CACHE_KEY, JSON.stringify(submissions.slice(0, 120)));
  } catch {
    // ignore storage quota failures
  }
}

export function loadMyTopicSubmissions(): MyTopicSubmissionEntry[] {
  try {
    const raw = localStorage.getItem(MY_TOPIC_SUBMISSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && item.submission && typeof item.submission.id === 'string')
      .map((item) => {
        const sub = item.submission as TopicSubmission;
        const isPending = sub.status === 'pending';
        return {
          submission: sub,
          ownerKey: isPending && typeof item.ownerKey === 'string' && item.ownerKey.length >= 24 ? item.ownerKey : null,
        };
      });
  } catch {
    return [];
  }
}

function saveMyTopicSubmissions(entries: MyTopicSubmissionEntry[]): void {
  try {
    localStorage.setItem(MY_TOPIC_SUBMISSIONS_KEY, JSON.stringify(entries.slice(0, 40)));
  } catch {
    // ignore storage quota failures
  }
}

function upsertMyTopicSubmission(entry: MyTopicSubmissionEntry): void {
  const existing = loadMyTopicSubmissions();
  const next = [entry, ...existing.filter((e) => e.submission.id !== entry.submission.id)];
  saveMyTopicSubmissions(next);
}

function revokeLocalOwnership(
  submissionId: string,
  status: 'approved' | 'rejected',
  reviewedAt?: number
): MyTopicSubmissionEntry[] {
  const existing = loadMyTopicSubmissions();
  const next = existing.map((entry) => {
    if (entry.submission.id !== submissionId) return entry;
    const { ownerKey: _removedKey, prevOwnerKey: _removedPrev, ...restSub } = entry.submission;
    return {
      submission: {
        ...restSub,
        status,
        reviewedAt: reviewedAt ?? entry.submission.reviewedAt ?? Date.now(),
      },
      ownerKey: null,
    };
  });
  saveMyTopicSubmissions(next);
  return next;
}

function normalizeHttpWebUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:')) {
    throw new Error('INVALID_DATA_URL');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('INVALID_URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('INVALID_PROTOCOL');
  }
  return parsed.toString().slice(0, 2000);
}

const VALID_CATEGORY_IDS = new Set<CategoryId>([
  'principality',
  'civilization',
  'empire',
  'leader',
  'scholar',
  'official',
  'other_figure',
  'castle',
  'battle',
  'monument',
]);

function sanitizeTopicDraftFields(input: TopicSubmissionDraftInput) {
  const cleanTitle = input.title.trim().slice(0, 300);
  if (!cleanTitle) {
    throw new Error('Topic title is required.');
  }

  const submissionType: TopicSubmissionType = input.submissionType === 'link' ? 'link' : 'text';
  const rawTopicUrl = (input.topicUrl || '').trim();
  const cleanTopicUrl = rawTopicUrl ? normalizeHttpWebUrl(rawTopicUrl) : '';
  const cleanTopicText = (input.topicText || '').trim().slice(0, 15000);

  if (submissionType === 'link' && !cleanTopicUrl) {
    throw new Error('Topic link is required when submitting by link.');
  }
  if (submissionType === 'text' && !cleanTopicText) {
    throw new Error('Topic text is required when submitting written content.');
  }

  const rawImageUrl = (input.imageUrl || '').trim();
  let cleanImageUrl = '';
  if (rawImageUrl) {
    if (rawImageUrl.startsWith('data:')) {
      throw new Error('INVALID_DATA_URL');
    }
    const resolved = resolveImageUrl(rawImageUrl) || rawImageUrl;
    cleanImageUrl = normalizeHttpWebUrl(resolved);
  }

  const cleanSenderName = (input.senderName || '').trim().slice(0, 150);
  const cleanAdditionalNotes = (input.additionalNotes || '').trim().slice(0, 5000);
  const cleanImageCaption = (input.imageCaption || '').trim().slice(0, 500);

  const cleanCategoryId =
    input.categoryId && VALID_CATEGORY_IDS.has(input.categoryId) ? input.categoryId : undefined;
  const cleanCategoryName = (input.categoryName || '').trim().slice(0, 150);

  const cleanProvinceId = (input.provinceId || '').trim().slice(0, 100);
  const cleanRegion = (input.region || '').trim().slice(0, 200);
  const cleanDistrictId = (input.districtId || '').trim().slice(0, 100);
  const cleanDistrict = (input.district || '').trim().slice(0, 200);
  const cleanLocationDesc = (input.locationDesc || '').trim().slice(0, 300);

  const cleanLat =
    typeof input.lat === 'number' && Number.isFinite(input.lat) && input.lat >= -90 && input.lat <= 90
      ? Number(input.lat.toFixed(6))
      : undefined;
  const cleanLng =
    typeof input.lng === 'number' && Number.isFinite(input.lng) && input.lng >= -180 && input.lng <= 180
      ? Number(input.lng.toFixed(6))
      : undefined;

  const validTimeModes = new Set<TopicSubmissionTimeSpanType>([
    'single_year',
    'year_range',
    'single_century',
    'century_range',
  ]);
  const cleanTimeSpanType =
    input.timeSpanType && validTimeModes.has(input.timeSpanType) ? input.timeSpanType : undefined;
  const cleanYearLabel = (input.yearLabel || '').trim().slice(0, 120);

  const cleanStartYear =
    typeof input.startYear === 'number' && Number.isFinite(input.startYear)
      ? Math.trunc(input.startYear)
      : undefined;
  const cleanEndYear =
    typeof input.endYear === 'number' && Number.isFinite(input.endYear)
      ? Math.trunc(input.endYear)
      : undefined;
  const cleanIsBC = typeof input.isBC === 'boolean' ? input.isBC : undefined;

  const cleanStartCentury =
    typeof input.startCentury === 'number' && Number.isFinite(input.startCentury)
      ? Math.trunc(input.startCentury)
      : undefined;
  const cleanEndCentury =
    typeof input.endCentury === 'number' && Number.isFinite(input.endCentury)
      ? Math.trunc(input.endCentury)
      : undefined;
  const cleanStartCenturyBC =
    typeof input.startCenturyBC === 'boolean' ? input.startCenturyBC : undefined;
  const cleanEndCenturyBC =
    typeof input.endCenturyBC === 'boolean' ? input.endCenturyBC : undefined;

  return {
    title: cleanTitle,
    submissionType,
    categoryId: cleanCategoryId,
    categoryName: cleanCategoryName || undefined,
    timeSpanType: cleanTimeSpanType,
    yearLabel: cleanYearLabel || undefined,
    startYear: cleanStartYear,
    endYear: cleanEndYear,
    isBC: cleanIsBC,
    startCentury: cleanStartCentury,
    endCentury: cleanEndCentury,
    startCenturyBC: cleanStartCenturyBC,
    endCenturyBC: cleanEndCenturyBC,
    provinceId: cleanProvinceId || undefined,
    region: cleanRegion || undefined,
    districtId: cleanDistrictId || undefined,
    district: cleanDistrict || undefined,
    locationDesc: cleanLocationDesc || undefined,
    lat: cleanLat,
    lng: cleanLng,
    topicUrl: cleanTopicUrl || undefined,
    topicText: cleanTopicText || undefined,
    additionalNotes: cleanAdditionalNotes || undefined,
    imageUrl: cleanImageUrl || undefined,
    imageCaption: cleanImageCaption || undefined,
    senderName: cleanSenderName || undefined,
  };
}

function stripUndefinedFields<T extends Record<string, unknown>>(obj: T): T {
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) {
      clean[key] = val;
    }
  }
  return clean as T;
}

export async function submitTopicSuggestion(
  input: TopicSubmissionDraftInput
): Promise<MyTopicSubmissionEntry> {
  const cleanFields = sanitizeTopicDraftFields(input);
  const now = Date.now();
  const id = `top_${now}_${generateCryptoToken(12)}`;
  const ownerKey = generateCryptoToken(32);

  const submission: TopicSubmission = stripUndefinedFields({
    id,
    ...cleanFields,
    status: 'pending' as const,
    submittedAt: now,
    updatedAt: now,
    editCount: 0,
    ownerKey,
  });

  const statusRecord: TopicSubmissionStatusRecord = {
    id,
    status: 'pending',
    updatedAt: now,
  };

  const path = `${TOPIC_SUBMISSIONS_COLLECTION}/${id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, TOPIC_SUBMISSIONS_COLLECTION, id), submission);
    batch.set(doc(db, TOPIC_SUBMISSION_STATUSES_COLLECTION, id), statusRecord);
    await batch.commit();
  } catch (error) {
    handleTopicFirestoreError(error, OperationType.CREATE, path);
  }

  const entry: MyTopicSubmissionEntry = {
    submission: { ...submission, ownerKey: undefined },
    ownerKey,
  };
  upsertMyTopicSubmission(entry);

  const cached = loadCachedTopicSubmissions();
  saveCachedTopicSubmissions([submission, ...cached.filter((s) => s.id !== id)]);
  return entry;
}

export async function updateTopicSubmissionByOwner(
  submissionId: string,
  input: TopicSubmissionDraftInput
): Promise<MyTopicSubmissionEntry> {
  const myList = loadMyTopicSubmissions();
  const localEntry = myList.find((e) => e.submission.id === submissionId);
  if (!localEntry || !localEntry.ownerKey || localEntry.submission.status !== 'pending') {
    throw new Error('OWNERSHIP_REVOKED');
  }

  // Pre-check server status mirror so if Admin already approved/rejected, local ownership is revoked immediately
  try {
    const statusSnap = await getDoc(doc(db, TOPIC_SUBMISSION_STATUSES_COLLECTION, submissionId));
    if (statusSnap.exists()) {
      const serverStatus = statusSnap.data() as TopicSubmissionStatusRecord;
      if (serverStatus.status === 'approved' || serverStatus.status === 'rejected') {
        revokeLocalOwnership(submissionId, serverStatus.status, serverStatus.reviewedAt);
        throw new Error('OWNERSHIP_REVOKED');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message === 'OWNERSHIP_REVOKED') {
      throw err;
    }
    // ignore transient status read errors; Firestore Rules on topic_submissions enforce status == 'pending'
  }

  const cleanFields = sanitizeTopicDraftFields(input);
  const now = Date.now();
  const nextOwnerKey = generateCryptoToken(32);
  const nextEditCount = (localEntry.submission.editCount ?? 0) + 1;

  const optionalKeys: Array<keyof TopicSubmissionDraftInput> = [
    'categoryId',
    'categoryName',
    'timeSpanType',
    'yearLabel',
    'startYear',
    'endYear',
    'isBC',
    'startCentury',
    'endCentury',
    'startCenturyBC',
    'endCenturyBC',
    'provinceId',
    'region',
    'districtId',
    'district',
    'locationDesc',
    'lat',
    'lng',
    'topicUrl',
    'topicText',
    'additionalNotes',
    'imageUrl',
    'imageCaption',
    'senderName',
  ];

  const updatePayload: Record<string, unknown> = {
    title: cleanFields.title,
    submissionType: cleanFields.submissionType,
    updatedAt: now,
    editCount: nextEditCount,
    prevOwnerKey: localEntry.ownerKey,
    ownerKey: nextOwnerKey,
  };

  for (const key of optionalKeys) {
    const val = cleanFields[key];
    updatePayload[key] = val !== undefined ? val : deleteField();
  }

  const path = `${TOPIC_SUBMISSIONS_COLLECTION}/${submissionId}`;
  try {
    await updateDoc(doc(db, TOPIC_SUBMISSIONS_COLLECTION, submissionId), updatePayload);
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (msg.includes('permission-denied') || msg.includes('insufficient permissions')) {
      try {
        const statusSnap = await getDoc(doc(db, TOPIC_SUBMISSION_STATUSES_COLLECTION, submissionId));
        if (statusSnap.exists()) {
          const serverStatus = statusSnap.data() as TopicSubmissionStatusRecord;
          if (serverStatus.status === 'approved' || serverStatus.status === 'rejected') {
            revokeLocalOwnership(submissionId, serverStatus.status, serverStatus.reviewedAt);
          }
        }
      } catch {
        // ignore secondary check failure
      }
      throw new Error('OWNERSHIP_REVOKED');
    }
    handleTopicFirestoreError(error, OperationType.UPDATE, path);
  }

  const updatedSubmission: TopicSubmission = stripUndefinedFields({
    id: submissionId,
    ...cleanFields,
    status: 'pending' as const,
    submittedAt: localEntry.submission.submittedAt,
    updatedAt: now,
    editCount: nextEditCount,
  });

  const updatedEntry: MyTopicSubmissionEntry = {
    submission: updatedSubmission,
    ownerKey: nextOwnerKey,
  };
  upsertMyTopicSubmission(updatedEntry);

  const cached = loadCachedTopicSubmissions();
  saveCachedTopicSubmissions(
    cached.map((s) => (s.id === submissionId ? updatedSubmission : s))
  );

  return updatedEntry;
}

export async function syncMyTopicSubmissionsStatuses(): Promise<MyTopicSubmissionEntry[]> {
  const entries = loadMyTopicSubmissions();
  if (entries.length === 0) return [];

  const updatedEntries = await Promise.all(
    entries.slice(0, 25).map(async (entry) => {
      if (entry.submission.status !== 'pending') {
        return { ...entry, ownerKey: null };
      }
      try {
        const snap = await getDoc(doc(db, TOPIC_SUBMISSION_STATUSES_COLLECTION, entry.submission.id));
        if (!snap.exists()) return entry;
        const data = snap.data() as TopicSubmissionStatusRecord;
        if (data.status === 'approved' || data.status === 'rejected') {
          const { ownerKey: _k, prevOwnerKey: _pk, ...cleanSub } = entry.submission;
          return {
            submission: {
              ...cleanSub,
              status: data.status,
              reviewedAt: data.reviewedAt ?? data.updatedAt,
            },
            ownerKey: null,
          };
        }
        return entry;
      } catch {
        return entry;
      }
    })
  );

  const merged = [...updatedEntries, ...entries.slice(25)];
  saveMyTopicSubmissions(merged);
  return merged;
}

export function subscribeToTopicSubmissionStatus(
  submissionId: string,
  onStatusChange: (record: TopicSubmissionStatusRecord) => void
): () => void {
  if (!submissionId) return () => {};
  const statusRef = doc(db, TOPIC_SUBMISSION_STATUSES_COLLECTION, submissionId);
  return onSnapshot(
    statusRef,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as TopicSubmissionStatusRecord;
      if (data.status === 'approved' || data.status === 'rejected') {
        revokeLocalOwnership(submissionId, data.status, data.reviewedAt);
      }
      onStatusChange(data);
    },
    () => {
      // ignore read errors on non-critical status subscription
    }
  );
}

export function subscribeToTopicSubmissions(
  onUpdate: (submissions: TopicSubmission[]) => void,
  onError?: (errInfo: FirestoreErrorInfo) => void
): () => void {
  try {
    const q = query(
      collection(db, TOPIC_SUBMISSIONS_COLLECTION),
      orderBy('submittedAt', 'desc'),
      limit(200)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const list: TopicSubmission[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (data && typeof data.id === 'string' && typeof data.title === 'string') {
            list.push(data as TopicSubmission);
          }
        });
        list.sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
        saveCachedTopicSubmissions(list);
        onUpdate(list);
      },
      (error) => {
        const info = buildTopicFirestoreErrorInfo(
          error,
          OperationType.LIST,
          TOPIC_SUBMISSIONS_COLLECTION
        );
        console.error('Firestore Error: ', JSON.stringify(info));
        onError?.(info);
        onUpdate(loadCachedTopicSubmissions());
      }
    );
  } catch (err) {
    const info = buildTopicFirestoreErrorInfo(
      err,
      OperationType.LIST,
      TOPIC_SUBMISSIONS_COLLECTION
    );
    onError?.(info);
    onUpdate(loadCachedTopicSubmissions());
    return () => {};
  }
}

export async function updateTopicSubmissionStatus(
  submissionId: string,
  status: 'approved' | 'rejected' | 'pending'
): Promise<void> {
  const path = `${TOPIC_SUBMISSIONS_COLLECTION}/${submissionId}`;
  const now = Date.now();
  const isFinalDecision = status === 'approved' || status === 'rejected';

  try {
    const batch = writeBatch(db);
    const topicRef = doc(db, TOPIC_SUBMISSIONS_COLLECTION, submissionId);
    const statusRef = doc(db, TOPIC_SUBMISSION_STATUSES_COLLECTION, submissionId);

    batch.update(topicRef, {
      status,
      reviewedAt: now,
      updatedAt: now,
      ...(isFinalDecision ? { ownerKey: '', prevOwnerKey: '' } : {}),
    });

    batch.set(statusRef, {
      id: submissionId,
      status,
      updatedAt: now,
      reviewedAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleTopicFirestoreError(error, OperationType.UPDATE, path);
  }

  if (isFinalDecision) {
    revokeLocalOwnership(submissionId, status, now);
  }

  const cached = loadCachedTopicSubmissions();
  saveCachedTopicSubmissions(
    cached.map((item) =>
      item.id === submissionId
        ? {
            ...item,
            status,
            reviewedAt: now,
            updatedAt: now,
            ...(isFinalDecision ? { ownerKey: '', prevOwnerKey: '' } : {}),
          }
        : item
    )
  );
}

export async function deleteTopicSubmission(submissionId: string): Promise<void> {
  const path = `${TOPIC_SUBMISSIONS_COLLECTION}/${submissionId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, TOPIC_SUBMISSIONS_COLLECTION, submissionId));
    batch.delete(doc(db, TOPIC_SUBMISSION_STATUSES_COLLECTION, submissionId));
    await batch.commit();
  } catch (error) {
    handleTopicFirestoreError(error, OperationType.DELETE, path);
  }

  const cached = loadCachedTopicSubmissions();
  saveCachedTopicSubmissions(cached.filter((item) => item.id !== submissionId));
}
