import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clipboard,
  Clock,
  Edit3,
  ExternalLink,
  FileText,
  ImagePlus,
  Layers,
  Link2,
  Loader2,
  Lock,
  MapPin,
  RotateCcw,
  Send,
  Type,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  CategoryId,
  TopicSubmission,
  TopicSubmissionTimeSpanType,
  TopicSubmissionType,
  getAccessibleCategoryColor,
  getUnifiedCategories,
} from '../types/history';
import {
  MyTopicSubmissionEntry,
  TopicSubmissionDraftInput,
  loadMyTopicSubmissions,
  submitTopicSuggestion,
  subscribeToTopicSubmissionStatus,
  syncMyTopicSubmissionsStatuses,
  updateTopicSubmissionByOwner,
} from '../services/firestoreTopicSubmissionsService';
import { resolveSafeHttpUrl } from '../services/firestoreSourcesService';
import { KURDISTAN_PROVINCES, getPartDisplayName } from '../data/kurdishProvincesData';
import {
  formatDistrictLabel,
  getDistrictById,
  getDistrictsForProvince,
} from '../data/kurdishDistrictsData';
import {
  MAX_HISTORICAL_YEAR,
  MIN_HISTORICAL_YEAR,
  centuryRangeToYearSpan,
  centuryToYearSpan,
  formatDigits,
  formatKurdishCentury,
  formatKurdishCenturyRange,
  formatKurdishYear,
  formatKurdishYearRange,
  normalizeYearString,
} from '../utils/yearUtils';
import { getOptimizedImageUrl, resolveImageUrl } from '../utils/imageUtils';

interface SubmitTopicModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  variant?: 'modal' | 'page';
}

type ModalViewMode = 'form' | 'my_submissions';

const PROVINCE_GROUP_ORDER = ['south', 'north', 'east', 'west', 'outside'] as const;

export const SubmitTopicModal: React.FC<SubmitTopicModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  variant = 'modal',
}) => {
  const { language, isEn, dir } = useLanguage();
  const { colorMode } = useTheme();
  const isDark = colorMode === 'dark';
  const isPage = variant === 'page';

  const editableCategories = useMemo(
    () => getUnifiedCategories(language).filter((c) => c.id !== 'all'),
    [language]
  );

  // View & Ownership State
  const [viewMode, setViewMode] = useState<ModalViewMode>('form');
  const [mySubmissions, setMySubmissions] = useState<MyTopicSubmissionEntry[]>(() =>
    loadMyTopicSubmissions()
  );
  const [editingSubmissionId, setEditingSubmissionId] = useState<string | null>(null);
  const [lastSubmittedEntry, setLastSubmittedEntry] = useState<MyTopicSubmissionEntry | null>(null);

  // Form Fields (Streamlined Fact-like structure)
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<CategoryId | ''>('');
  const [timeMode, setTimeMode] = useState<TopicSubmissionTimeSpanType>('single_year');
  const [startYearInput, setStartYearInput] = useState('');
  const [endYearInput, setEndYearInput] = useState('');
  const [startEra, setStartEra] = useState<'AD' | 'BC'>('AD');
  const [endEra, setEndEra] = useState<'AD' | 'BC'>('AD');
  const [startCenturyInput, setStartCenturyInput] = useState('');
  const [endCenturyInput, setEndCenturyInput] = useState('');
  const [startCenturyEra, setStartCenturyEra] = useState<'AD' | 'BC'>('AD');
  const [endCenturyEra, setEndCenturyEra] = useState<'AD' | 'BC'>('AD');

  const [provinceId, setProvinceId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [locationDesc, setLocationDesc] = useState('');

  const [submissionType, setSubmissionType] = useState<TopicSubmissionType>('text');
  const [topicUrl, setTopicUrl] = useState('');
  const [topicText, setTopicText] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageCaption, setImageCaption] = useState('');
  const [senderName, setSenderName] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [didEditSubmit, setDidEditSubmit] = useState(false);
  const [isSyncingStatuses, setIsSyncingStatuses] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const [pastedField, setPastedField] = useState<'topicUrl' | 'imageUrl' | null>(null);

  const pasteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const provinceDistricts = useMemo(
    () => (provinceId ? getDistrictsForProvince(provinceId) : []),
    [provinceId]
  );

  const selectedProvince = useMemo(
    () => (provinceId ? KURDISTAN_PROVINCES.find((p) => p.id === provinceId) : undefined),
    [provinceId]
  );

  const selectedDistrict = useMemo(
    () => (districtId ? getDistrictById(districtId) : undefined),
    [districtId]
  );

  const groupedProvinces = useMemo(() => {
    return PROVINCE_GROUP_ORDER.map((part) => ({
      part,
      label: getPartDisplayName(part, language),
      items: KURDISTAN_PROVINCES.filter((p) => p.part === part),
    })).filter((g) => g.items.length > 0);
  }, [language]);

  const resetFormFields = () => {
    setEditingSubmissionId(null);
    setTitle('');
    setCategoryId('');
    setTimeMode('single_year');
    setStartYearInput('');
    setEndYearInput('');
    setStartEra('AD');
    setEndEra('AD');
    setStartCenturyInput('');
    setEndCenturyInput('');
    setStartCenturyEra('AD');
    setEndCenturyEra('AD');
    setProvinceId('');
    setDistrictId('');
    setLocationDesc('');
    setSubmissionType('text');
    setTopicUrl('');
    setTopicText('');
    setAdditionalNotes('');
    setImageUrl('');
    setImageCaption('');
    setSenderName('');
    setError(null);
    setPreviewLoaded(false);
    setPreviewError(false);
    setPastedField(null);
  };

  const populateFormFromSubmission = (sub: TopicSubmission) => {
    setEditingSubmissionId(sub.id);
    setTitle(sub.title || '');
    setCategoryId(sub.categoryId || '');

    const mode = sub.timeSpanType || 'single_year';
    setTimeMode(mode);
    if (mode === 'single_century' || mode === 'century_range') {
      setStartCenturyInput(
        typeof sub.startCentury === 'number' ? String(Math.abs(sub.startCentury)) : ''
      );
      setStartCenturyEra(sub.startCenturyBC ? 'BC' : 'AD');
      setEndCenturyInput(
        typeof sub.endCentury === 'number' ? String(Math.abs(sub.endCentury)) : ''
      );
      setEndCenturyEra(sub.endCenturyBC ? 'BC' : 'AD');
      setStartYearInput('');
      setEndYearInput('');
      setStartEra('AD');
      setEndEra('AD');
    } else {
      setStartYearInput(typeof sub.startYear === 'number' ? String(Math.abs(sub.startYear)) : '');
      setStartEra(
        typeof sub.startYear === 'number' ? (sub.startYear < 0 ? 'BC' : 'AD') : sub.isBC ? 'BC' : 'AD'
      );
      setEndYearInput(typeof sub.endYear === 'number' ? String(Math.abs(sub.endYear)) : '');
      setEndEra(
        typeof sub.endYear === 'number' ? (sub.endYear < 0 ? 'BC' : 'AD') : sub.isBC ? 'BC' : 'AD'
      );
      setStartCenturyInput('');
      setEndCenturyInput('');
      setStartCenturyEra('AD');
      setEndCenturyEra('AD');
    }

    setProvinceId(sub.provinceId || '');
    setDistrictId(sub.districtId || '');
    setLocationDesc(sub.locationDesc || '');

    setSubmissionType(sub.submissionType === 'link' ? 'link' : 'text');
    setTopicUrl(sub.topicUrl || '');
    setTopicText(sub.topicText || '');
    setAdditionalNotes(sub.additionalNotes || '');
    setImageUrl(sub.imageUrl || '');
    setImageCaption(sub.imageCaption || '');
    setSenderName(sub.senderName || '');
    setError(null);
    setPreviewLoaded(false);
    setPreviewError(false);
    setIsSubmitted(false);
    setViewMode('form');
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Sync local submissions and statuses when modal/page opens
  useEffect(() => {
    if (!isOpen) {
      resetFormFields();
      setIsSubmitting(false);
      setIsSubmitted(false);
      setDidEditSubmit(false);
      setLastSubmittedEntry(null);
      setViewMode('form');
      return;
    }

    setError(null);
    setIsSubmitted(false);
    setMySubmissions(loadMyTopicSubmissions());
    let active = true;
    setIsSyncingStatuses(true);
    void syncMyTopicSubmissionsStatuses()
      .then((synced) => {
        if (active) setMySubmissions(synced);
      })
      .finally(() => {
        if (active) setIsSyncingStatuses(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  // Real-time status listener for any pending entry visible on Thank-You screen or Edit mode
  const watchedSubmissionId = editingSubmissionId || lastSubmittedEntry?.submission.id || '';
  useEffect(() => {
    if (!isOpen || !watchedSubmissionId) return;
    const unsubscribe = subscribeToTopicSubmissionStatus(watchedSubmissionId, (statusRecord) => {
      setMySubmissions(loadMyTopicSubmissions());
      setLastSubmittedEntry((prev) => {
        if (!prev || prev.submission.id !== watchedSubmissionId) return prev;
        if (statusRecord.status === 'approved' || statusRecord.status === 'rejected') {
          return {
            submission: {
              ...prev.submission,
              status: statusRecord.status,
              reviewedAt: statusRecord.reviewedAt ?? statusRecord.updatedAt,
            },
            ownerKey: null,
          };
        }
        return prev;
      });

      if (
        editingSubmissionId === watchedSubmissionId &&
        (statusRecord.status === 'approved' || statusRecord.status === 'rejected')
      ) {
        setEditingSubmissionId(null);
        setViewMode('my_submissions');
        setError(
          isEn
            ? 'The administrator has just reviewed this topic. You are no longer its owner and editing is closed.'
            : 'ئەدمین هەر ئێستا بڕیاری لەسەر ئەم بابەتە دا؛ چیتر خاوەنی بابەتەکە نیت و دەستکاریکردن داخرا.'
        );
      }
    });
    return unsubscribe;
  }, [isOpen, watchedSubmissionId, editingSubmissionId, isEn]);

  useEffect(() => {
    return () => {
      if (pasteTimerRef.current) clearTimeout(pasteTimerRef.current);
    };
  }, []);

  // Live time span calculation & preview (optional: returns null when empty, error string if invalid)
  const parsedTimeInfo = useMemo<{
    empty: boolean;
    error: string | null;
    timeSpanType?: TopicSubmissionTimeSpanType;
    yearLabel?: string;
    startYear?: number;
    endYear?: number;
    isBC?: boolean;
    startCentury?: number;
    endCentury?: number;
    startCenturyBC?: boolean;
    endCenturyBC?: boolean;
  }>(() => {
    if (timeMode === 'single_year') {
      const raw = normalizeYearString(startYearInput).trim();
      if (!raw) return { empty: true, error: null };
      const num = parseInt(raw, 10);
      if (Number.isNaN(num) || num <= 0) {
        return {
          empty: false,
          error: isEn ? 'Please enter a valid positive year number.' : 'تکایە ژمارەی ساڵێکی دروست بنووسە.',
        };
      }
      const signed = startEra === 'BC' ? -num : num;
      if (signed < MIN_HISTORICAL_YEAR || signed > MAX_HISTORICAL_YEAR) {
        return {
          empty: false,
          error: isEn
            ? `Year must be between ${Math.abs(MIN_HISTORICAL_YEAR)} BCE and ${MAX_HISTORICAL_YEAR} CE.`
            : `ساڵ دەبێت لە نێوان ${formatDigits(Math.abs(MIN_HISTORICAL_YEAR), language)} پ.ز تا ${formatDigits(MAX_HISTORICAL_YEAR, language)} ز بێت.`,
        };
      }
      return {
        empty: false,
        error: null,
        timeSpanType: 'single_year',
        yearLabel: formatKurdishYear(signed, language),
        startYear: signed,
        endYear: signed,
        isBC: startEra === 'BC',
      };
    }

    if (timeMode === 'year_range') {
      const rawS = normalizeYearString(startYearInput).trim();
      const rawE = normalizeYearString(endYearInput).trim();
      if (!rawS && !rawE) return { empty: true, error: null };
      if (!rawS || !rawE) {
        return {
          empty: false,
          error: isEn
            ? 'Enter both start and end years, or switch to Single Year.'
            : 'تکایە هەردوو ساڵی دەستپێک و کۆتایی بنووسە.',
        };
      }
      const n1 = parseInt(rawS, 10);
      const n2 = parseInt(rawE, 10);
      if (Number.isNaN(n1) || Number.isNaN(n2) || n1 <= 0 || n2 <= 0) {
        return {
          empty: false,
          error: isEn ? 'Please enter valid year numbers.' : 'تکایە ژمارەی ساڵی دروست بنووسە.',
        };
      }
      const s = startEra === 'BC' ? -n1 : n1;
      const e = endEra === 'BC' ? -n2 : n2;
      if (s > e) {
        return {
          empty: false,
          error: isEn ? 'Start year cannot be later than end year.' : 'ساڵی دەستپێک نابێت لە ساڵی کۆتایی زیاتر بێت.',
        };
      }
      return {
        empty: false,
        error: null,
        timeSpanType: 'year_range',
        yearLabel: formatKurdishYearRange(s, e, language),
        startYear: s,
        endYear: e,
        isBC: s < 0 && e < 0,
      };
    }

    if (timeMode === 'single_century') {
      const rawC = normalizeYearString(startCenturyInput).trim();
      if (!rawC) return { empty: true, error: null };
      const c = parseInt(rawC, 10);
      if (Number.isNaN(c) || c < 1 || c > 40) {
        return {
          empty: false,
          error: isEn ? 'Century must be between 1 and 40.' : 'سەدە دەبێت لە نێوان ١ تا ٤٠ بێت.',
        };
      }
      const span = centuryToYearSpan(c, startCenturyEra === 'BC');
      return {
        empty: false,
        error: null,
        timeSpanType: 'single_century',
        yearLabel: formatKurdishCentury(c, startCenturyEra === 'BC', false, language),
        startYear: span.startYear,
        endYear: span.endYear,
        isBC: startCenturyEra === 'BC',
        startCentury: c,
        startCenturyBC: startCenturyEra === 'BC',
      };
    }

    // century_range
    const rawC1 = normalizeYearString(startCenturyInput).trim();
    const rawC2 = normalizeYearString(endCenturyInput).trim();
    if (!rawC1 && !rawC2) return { empty: true, error: null };
    if (!rawC1 || !rawC2) {
      return {
        empty: false,
        error: isEn
          ? 'Enter both start and end centuries.'
          : 'تکایە هەردوو سەدەی دەستپێک و کۆتایی بنووسە.',
      };
    }
    const c1 = parseInt(rawC1, 10);
    const c2 = parseInt(rawC2, 10);
    if (Number.isNaN(c1) || Number.isNaN(c2) || c1 < 1 || c2 < 1 || c1 > 40 || c2 > 40) {
      return {
        empty: false,
        error: isEn ? 'Centuries must be between 1 and 40.' : 'سەدەکان دەبێت لە نێوان ١ تا ٤٠ بن.',
      };
    }
    const span = centuryRangeToYearSpan(
      c1,
      startCenturyEra === 'BC',
      c2,
      endCenturyEra === 'BC'
    );
    return {
      empty: false,
      error: null,
      timeSpanType: 'century_range',
      yearLabel: formatKurdishCenturyRange(
        c1,
        startCenturyEra === 'BC',
        c2,
        endCenturyEra === 'BC',
        false,
        language
      ),
      startYear: span.startYear,
      endYear: span.endYear,
      isBC: startCenturyEra === 'BC' && endCenturyEra === 'BC',
      startCentury: c1,
      endCentury: c2,
      startCenturyBC: startCenturyEra === 'BC',
      endCenturyBC: endCenturyEra === 'BC',
    };
  }, [
    timeMode,
    startYearInput,
    endYearInput,
    startEra,
    endEra,
    startCenturyInput,
    endCenturyInput,
    startCenturyEra,
    endCenturyEra,
    isEn,
    language,
  ]);

  if (!isOpen) return null;

  const isValidWebUrl = (raw: string): boolean => {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('data:')) return false;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  };

  const handlePaste = async (target: 'topicUrl' | 'imageUrl') => {
    try {
      if (navigator?.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        const trimmed = (text || '').trim();
        if (trimmed) {
          if (target === 'topicUrl') {
            setTopicUrl(trimmed);
          } else {
            setImageUrl(trimmed);
            setPreviewLoaded(false);
            setPreviewError(false);
          }
          setError(null);
          setPastedField(target);
          if (pasteTimerRef.current) clearTimeout(pasteTimerRef.current);
          pasteTimerRef.current = setTimeout(() => setPastedField(null), 1800);
        }
      }
    } catch {
      // ignore clipboard permission errors
    }
  };

  const handleOpenMySubmissions = () => {
    setViewMode('my_submissions');
    setIsSubmitted(false);
    setError(null);
    setMySubmissions(loadMyTopicSubmissions());
    setIsSyncingStatuses(true);
    void syncMyTopicSubmissionsStatuses()
      .then((synced) => setMySubmissions(synced))
      .finally(() => setIsSyncingStatuses(false));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanTopicUrl = topicUrl.trim();
    const cleanTopicText = topicText.trim();
    const cleanAdditionalNotes = additionalNotes.trim();
    const cleanImageUrl = imageUrl.trim();
    const cleanImageCaption = imageCaption.trim();
    const cleanSenderName = senderName.trim();
    const cleanLocationDesc = locationDesc.trim();

    if (!cleanTitle) {
      setError(isEn ? 'Please enter the topic title.' : 'تکایە سەرە بابەت بنووسە.');
      return;
    }

    if (!parsedTimeInfo.empty && parsedTimeInfo.error) {
      setError(parsedTimeInfo.error);
      return;
    }

    if (submissionType === 'link') {
      if (!cleanTopicUrl) {
        setError(
          isEn ? 'Please enter or paste the topic link.' : 'تکایە بەستەری (لینکی) بابەتەکە دابنێ.'
        );
        return;
      }
      if (!isValidWebUrl(cleanTopicUrl)) {
        setError(
          isEn
            ? 'Topic link must be a valid URL starting with http:// or https://.'
            : 'دەبێت لینکی بابەت بە http:// یان https:// دەستپێبکات.'
        );
        return;
      }
    } else {
      if (!cleanTopicText) {
        setError(
          isEn
            ? 'Please write or paste the topic text.'
            : 'تکایە تێکستی بابەتەکە بنووسە یان پێستی بکە.'
        );
        return;
      }
      if (cleanTopicUrl && !isValidWebUrl(cleanTopicUrl)) {
        setError(
          isEn
            ? 'Optional reference link must start with http:// or https://.'
            : 'ئەگەر لینکت داناوە دەبێت بە http:// یان https:// دەستپێبکات.'
        );
        return;
      }
    }

    let resolvedCleanImage = '';
    if (cleanImageUrl) {
      if (cleanImageUrl.startsWith('data:')) {
        setError(
          isEn
            ? 'Please provide a web image link (http:// or https://), not an embedded file.'
            : 'تکایە تەنها لینکی وێنە لەسەر وێب دابنێ (http یان https) نەک فایلی کۆدکراو.'
        );
        return;
      }
      const resolved = resolveImageUrl(cleanImageUrl) || cleanImageUrl;
      if (!isValidWebUrl(resolved)) {
        setError(
          isEn
            ? 'Image link must be a valid URL starting with http:// or https://.'
            : 'دەبێت لینکی وێنە بە http:// یان https:// دەستپێبکات.'
        );
        return;
      }
      resolvedCleanImage = resolved;
    }

    const chosenCategory = categoryId
      ? editableCategories.find((c) => c.id === categoryId)
      : undefined;

    const resolvedRegionName = selectedProvince
      ? isEn
        ? selectedProvince.nameEn || selectedProvince.name
        : selectedProvince.name
      : undefined;

    const resolvedDistrictName = selectedDistrict
      ? formatDistrictLabel(selectedDistrict, language, true)
      : undefined;

    const resolvedLat = selectedDistrict
      ? selectedDistrict.lat
      : selectedProvince
      ? selectedProvince.center[0]
      : undefined;

    const resolvedLng = selectedDistrict
      ? selectedDistrict.lng
      : selectedProvince
      ? selectedProvince.center[1]
      : undefined;

    const draftInput: TopicSubmissionDraftInput = {
      title: cleanTitle,
      submissionType,
      categoryId: categoryId || undefined,
      categoryName: chosenCategory?.name,
      ...(parsedTimeInfo.empty
        ? {}
        : {
            timeSpanType: parsedTimeInfo.timeSpanType,
            yearLabel: parsedTimeInfo.yearLabel,
            startYear: parsedTimeInfo.startYear,
            endYear: parsedTimeInfo.endYear,
            isBC: parsedTimeInfo.isBC,
            startCentury: parsedTimeInfo.startCentury,
            endCentury: parsedTimeInfo.endCentury,
            startCenturyBC: parsedTimeInfo.startCenturyBC,
            endCenturyBC: parsedTimeInfo.endCenturyBC,
          }),
      provinceId: provinceId || undefined,
      region: resolvedRegionName,
      districtId: districtId || undefined,
      district: resolvedDistrictName,
      locationDesc: cleanLocationDesc || undefined,
      lat: resolvedLat,
      lng: resolvedLng,
      topicUrl: cleanTopicUrl || undefined,
      topicText: cleanTopicText || undefined,
      additionalNotes: cleanAdditionalNotes || undefined,
      imageUrl: resolvedCleanImage || undefined,
      imageCaption: cleanImageCaption || undefined,
      senderName: cleanSenderName || undefined,
    };

    setIsSubmitting(true);
    setError(null);

    try {
      if (editingSubmissionId) {
        const updatedEntry = await updateTopicSubmissionByOwner(editingSubmissionId, draftInput);
        setMySubmissions(loadMyTopicSubmissions());
        setLastSubmittedEntry(updatedEntry);
        setDidEditSubmit(true);
        setEditingSubmissionId(null);
        setIsSubmitted(true);
        onSuccess?.();
      } else {
        const createdEntry = await submitTopicSuggestion(draftInput);
        setMySubmissions(loadMyTopicSubmissions());
        setLastSubmittedEntry(createdEntry);
        setDidEditSubmit(false);
        setIsSubmitted(true);
        onSuccess?.();
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'OWNERSHIP_REVOKED') {
        setMySubmissions(loadMyTopicSubmissions());
        setEditingSubmissionId(null);
        setViewMode('my_submissions');
        setError(
          isEn
            ? 'This topic was already reviewed by the administrator. Ownership has ended and it can no longer be edited.'
            : 'ئەم بابەتە پێشتر لەلایەن ئەدمینەوە پەسەند کراوە یان ڕەت کراوەتەوە، بۆیە چیتر خاوەنی نیت و ناتوانرێت دەستکاری بکرێت.'
        );
      } else {
        console.error('Failed to submit or update topic contribution:', err);
        setError(
          isEn
            ? 'Could not save your contribution. Check your connection and try again.'
            : 'نەتوانرا بابەتەکە بنێردرێت، تکایە دڵنیابە لە هێڵی ئینتەرنێت و دووبارە هەوڵ بدەرەوە.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetForAnother = () => {
    resetFormFields();
    setDidEditSubmit(false);
    setLastSubmittedEntry(null);
    setIsSubmitted(false);
    setViewMode('form');
  };

  const canSubmit =
    Boolean(title.trim()) &&
    (submissionType === 'link' ? Boolean(topicUrl.trim()) : Boolean(topicText.trim()));

  const isEditing = Boolean(editingSubmissionId);
  const lastSubmittedCanEdit =
    Boolean(lastSubmittedEntry?.ownerKey) && lastSubmittedEntry?.submission.status === 'pending';

  const formatTimestamp = (ts?: number) => {
    if (!ts) return '';
    try {
      return new Date(ts).toLocaleDateString(isEn ? 'en-US' : 'ckb', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const inputBaseClass = `w-full h-10 px-3.5 rounded-md border text-xs sm:text-sm outline-hidden transition-colors ${
    isDark
      ? 'bg-black/55 border-white/20 focus:border-amber-400 text-white placeholder-slate-500'
      : 'bg-white border-stone-300 focus:border-amber-700 text-slate-900 placeholder-slate-400'
  }`;

  const selectBaseClass = `w-full h-10 px-3 rounded-md border text-xs sm:text-sm outline-hidden transition-colors cursor-pointer ${
    isDark
      ? 'bg-[#090d18] border-white/20 focus:border-amber-400 text-white'
      : 'bg-white border-stone-300 focus:border-amber-700 text-slate-900'
  }`;

  const pendingMyCount = mySubmissions.filter((e) => e.submission.status === 'pending').length;

  return (
    <div
      dir={dir}
      onClick={
        isPage
          ? undefined
          : () => {
              if (!isSubmitting) onClose();
            }
      }
      className={
        isPage
          ? `flex flex-col h-full w-full text-start font-sans overflow-hidden transition-colors ${
              isDark ? 'bg-[#030611] text-slate-100' : 'bg-[#f4f3ef] text-slate-900'
            }`
          : `fixed inset-0 z-[1360] flex items-center justify-center p-3 sm:p-4 animate-fade-in text-start ${
              isDark ? 'bg-black/85 backdrop-blur-xs' : 'bg-slate-900/55 backdrop-blur-xs'
            }`
      }
    >
      <div
        role={isPage ? undefined : 'dialog'}
        aria-modal={isPage ? undefined : true}
        aria-labelledby="submit-topic-modal-title"
        onClick={isPage ? undefined : (e) => e.stopPropagation()}
        className={
          isPage
            ? 'relative w-full h-full flex flex-col overflow-hidden'
            : `relative w-full max-w-2xl max-h-[92vh] flex flex-col rounded-lg border overflow-hidden animate-scale-up ${
                isDark
                  ? 'bg-[#0b0f1c] border-amber-500/30 border-t-amber-400/55 text-white shadow-[0_24px_70px_rgba(0,0,0,0.9)]'
                  : 'bg-[#fcfbf8] border-stone-300 border-t-amber-700 text-slate-900 shadow-[0_24px_60px_rgba(15,23,42,0.2)]'
              }`
        }
      >
        {/* Header */}
        <div
          className={`${
            isPage ? 'pt-11 sm:pt-12 border-b shadow-sm shrink-0 z-20' : 'relative z-10 border-b shrink-0'
          } ${
            isDark
              ? isPage
                ? 'border-white/[0.08] bg-[#070b16]/95'
                : 'border-white/10'
              : isPage
              ? 'border-slate-200 bg-white'
              : 'border-stone-200'
          }`}
        >
          <div
            className={`${
              isPage ? 'max-w-3xl mx-auto px-3 sm:px-6 py-3 sm:py-3.5' : 'px-5 py-4'
            } flex items-center justify-between gap-3`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                  isDark
                    ? 'bg-amber-500/15 border-amber-500/35 text-amber-400'
                    : 'bg-amber-50 border-amber-300 text-amber-800'
                }`}
              >
                {isEditing ? <Edit3 className="w-4 h-4" /> : <Send className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <h2
                  id="submit-topic-modal-title"
                  className={`text-sm sm:text-base font-extrabold truncate ${
                    isDark ? 'text-white' : 'text-slate-950'
                  }`}
                >
                  {isEditing
                    ? isEn
                      ? 'Edit Pending Topic'
                      : 'دەستکاریکردنی بابەتی نێردراو'
                    : isEn
                    ? 'Send a Historical Topic'
                    : 'ناردنی بابەت'}
                </h2>
                <p className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {isEditing
                    ? isEn
                      ? 'Changes sync directly for admin review until approved or rejected.'
                      : 'هەر گۆڕانکارییەک بیکەیت ڕاستەوخۆ لای ئەدمینیش نوێ دەبێتەوە تا بڕیاری لەسەر دەدرێت.'
                    : isEn
                    ? 'Choose category, date, location, and send text or link for admin review.'
                    : 'پۆلێن، سەردەم، شوێن و ناوەڕۆکی بابەتەکەت بنێرە؛ تا بڕیاری ئەدمین خۆت دەتوانیت دەستکاری بکەیت.'}
                </p>
              </div>
            </div>

            {!isPage && (
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                aria-label={isEn ? 'Close' : 'داخستن'}
                title={isEn ? 'Close' : 'داخستن'}
                className={`w-9 h-9 rounded-md flex items-center justify-center transition-colors cursor-pointer border shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  isDark
                    ? 'text-slate-300 hover:text-white bg-white/5 hover:bg-white/15 border-white/10'
                    : 'text-slate-600 hover:text-slate-950 bg-stone-100 hover:bg-stone-200 border-stone-300'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Sub-navigation when user has submitted topics */}
          {mySubmissions.length > 0 && (
            <div
              className={`${
                isPage ? 'max-w-3xl mx-auto px-3 sm:px-6 pb-3' : 'px-5 pb-3'
              } flex flex-wrap items-center justify-between gap-2`}
            >
              <div
                className={`inline-flex items-center gap-1 p-1 rounded-md border ${
                  isDark ? 'bg-black/45 border-white/12' : 'bg-stone-100 border-stone-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('form');
                    setError(null);
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-sm text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === 'form'
                      ? isDark
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-amber-700 text-white preserve-contrast'
                      : isDark
                      ? 'text-slate-300 hover:text-white hover:bg-white/5'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-white'
                  }`}
                >
                  {isEditing ? <Edit3 className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                  <span>
                    {isEditing
                      ? isEn
                        ? 'Editing Topic'
                        : 'دەستکاریکردن'
                      : isEn
                      ? 'Topic Form'
                      : 'فۆڕمی ناردنی بابەت'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenMySubmissions}
                  className={`min-h-[34px] px-3 py-1 rounded-sm text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                    viewMode === 'my_submissions'
                      ? isDark
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-amber-700 text-white preserve-contrast'
                      : isDark
                      ? 'text-slate-300 hover:text-white hover:bg-white/5'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-white'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    {isEn ? 'My Submissions' : 'بابەتە نێردراوەکانم'} (
                    {formatDigits(mySubmissions.length, language)})
                  </span>
                  {pendingMyCount > 0 && viewMode !== 'my_submissions' && (
                    <span
                      className={`text-[10px] font-extrabold ${
                        isDark ? 'text-amber-300' : 'text-amber-800'
                      }`}
                    >
                      · {formatDigits(pendingMyCount, language)}
                    </span>
                  )}
                </button>
              </div>

              {isEditing && viewMode === 'form' && (
                <button
                  type="button"
                  onClick={() => {
                    resetFormFields();
                    setError(null);
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-bold border flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    isDark
                      ? 'text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border-white/15'
                      : 'text-slate-700 hover:text-slate-950 bg-stone-100 hover:bg-stone-200 border-stone-300'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Cancel Edit' : 'دەستپێکردنی بابەتێکی نوێ'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Body */}
        <div
          ref={scrollContainerRef}
          className={`relative z-10 flex-1 overflow-y-auto custom-scrollbar ${
            isPage ? 'px-3 sm:px-6 pt-4 sm:pt-6 pb-24 sm:pb-24' : 'p-5'
          }`}
        >
          <div
            className={
              isPage
                ? `max-w-3xl mx-auto w-full rounded-xl border p-4 sm:p-6 ${
                    isDark
                      ? 'bg-[#0b0f1c]/90 border-white/10 shadow-xl'
                      : 'bg-white border-stone-200 shadow-xs'
                  }`
                : ''
            }
          >
            {viewMode === 'my_submissions' ? (
              /* My Submitted Topics Management Tab */
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-200 dark:border-white/10">
                  <div>
                    <h3 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-950'}`}>
                      {isEn ? 'Your Sent Topics & Edit Access' : 'بابەتە نێردراوەکانت و مافی دەستکاری'}
                    </h3>
                    <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {isEn
                        ? 'You can edit any pending topic. Once approved or rejected by Admin, ownership closes.'
                        : 'هەر بابەتێک هێشتا لە چاوەڕوانیدا بێت دەتوانیت دەستکاری بکەیت؛ دوای پەسەندکردن یان ڕەتکردنەوە خاوەندارێتی دادەخرێت.'}
                    </p>
                  </div>
                  {isSyncingStatuses && (
                    <span className={`text-[11px] flex items-center gap-1 ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{isEn ? 'Syncing...' : 'هاوکاتکردن...'}</span>
                    </span>
                  )}
                </div>

                {error && (
                  <div
                    role="alert"
                    className={`p-3 rounded-md border text-xs flex items-center gap-2 ${
                      isDark
                        ? 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                        : 'bg-rose-50 border-rose-300 text-rose-800'
                    }`}
                  >
                    <AlertCircle className={`w-4 h-4 shrink-0 ${isDark ? 'text-rose-400' : 'text-rose-700'}`} />
                    <span>{error}</span>
                  </div>
                )}

                {mySubmissions.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {isEn ? 'You have not sent any topics from this browser yet.' : 'هێشتا هیچ بابەتێکت لەم براوزەرەوە نەناردووە.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {mySubmissions.map((entry) => {
                      const sub = entry.submission;
                      const isPending = sub.status === 'pending';
                      const canEditThis = isPending && Boolean(entry.ownerKey);
                      const safeTopicUrl = resolveSafeHttpUrl(sub.topicUrl);
                      const safeImageUrl = resolveSafeHttpUrl(sub.imageUrl);
                      const locParts = [sub.district, sub.region, sub.locationDesc].filter(Boolean);

                      return (
                        <article
                          key={sub.id}
                          className={`rounded-md border p-3.5 sm:p-4 space-y-2.5 ${
                            isDark
                              ? 'bg-white/[0.03] border-white/12'
                              : 'bg-[#fcfbf8] border-stone-200'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div
                                className={`flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums ${
                                  isDark ? 'text-slate-400' : 'text-slate-600'
                                }`}
                              >
                                <span
                                  className={`font-bold inline-flex items-center gap-1 ${
                                    sub.status === 'approved'
                                      ? isDark
                                        ? 'text-emerald-300'
                                        : 'text-emerald-700'
                                      : sub.status === 'rejected'
                                      ? isDark
                                        ? 'text-rose-300'
                                        : 'text-rose-700'
                                      : isDark
                                      ? 'text-amber-300'
                                      : 'text-amber-800'
                                  }`}
                                >
                                  {sub.status === 'approved' ? (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  ) : sub.status === 'rejected' ? (
                                    <XCircle className="w-3.5 h-3.5" />
                                  ) : (
                                    <Clock className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {sub.status === 'approved'
                                      ? isEn
                                        ? 'Approved by Admin'
                                        : 'پەسەندکراو'
                                      : sub.status === 'rejected'
                                      ? isEn
                                        ? 'Rejected by Admin'
                                        : 'ڕەتکراوە'
                                      : isEn
                                      ? 'Pending Admin Review'
                                      : 'چاوەڕوانی پێداچوونەوەی ئەدمین'}
                                  </span>
                                </span>

                                {sub.categoryName && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{sub.categoryName}</span>
                                  </>
                                )}

                                {sub.yearLabel && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{sub.yearLabel}</span>
                                  </>
                                )}

                                {locParts.length > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{locParts.join(' / ')}</span>
                                  </>
                                )}

                                <span aria-hidden="true">·</span>
                                <span>{formatTimestamp(sub.submittedAt)}</span>

                                {typeof sub.editCount === 'number' && sub.editCount > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {isEn
                                        ? `Edited ${sub.editCount}×`
                                        : `دەستکاریکراو (${formatDigits(sub.editCount, language)})`}
                                    </span>
                                  </>
                                )}
                              </div>

                              <h4 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-950'}`}>
                                {sub.title}
                              </h4>
                            </div>

                            {safeImageUrl && (
                              <div className="preserve-contrast w-20 h-16 rounded-sm overflow-hidden bg-black/90 border border-white/15 shrink-0">
                                <img
                                  src={getOptimizedImageUrl(safeImageUrl, 'thumb')}
                                  alt={sub.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                  loading="lazy"
                                />
                              </div>
                            )}
                          </div>

                          {sub.topicText && (
                            <p
                              className={`text-xs leading-relaxed line-clamp-3 ${
                                isDark ? 'text-slate-300' : 'text-slate-700'
                              }`}
                            >
                              {sub.topicText}
                            </p>
                          )}

                          {safeTopicUrl && (
                            <a
                              href={safeTopicUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              dir="ltr"
                              className={`inline-flex items-center gap-1 text-xs truncate max-w-full hover:underline ${
                                isDark ? 'text-sky-300' : 'text-sky-800'
                              }`}
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span className="truncate">{safeTopicUrl}</span>
                            </a>
                          )}

                          <div
                            className={`pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 ${
                              isDark ? 'border-white/10' : 'border-stone-200'
                            }`}
                          >
                            {canEditThis ? (
                              <>
                                <span className={`text-[11px] ${isDark ? 'text-emerald-300' : 'text-emerald-800'}`}>
                                  {isEn
                                    ? 'You currently own this pending submission and can edit it.'
                                    : 'تا ئەدمین بڕیار نەدات، تۆ خاوەنی ئەم بابەتەیت و دەتوانیت دەستکاری بکەیت.'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => populateFormFromSubmission(sub)}
                                  className={`min-h-[36px] px-3.5 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                                    isDark
                                      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                                      : 'bg-amber-700 hover:bg-amber-600 text-white preserve-contrast'
                                  }`}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>{isEn ? 'Edit Topic' : 'دەستکاریکردن'}</span>
                                </button>
                              </>
                            ) : (
                              <span
                                className={`text-[11px] flex items-center gap-1.5 ${
                                  isDark ? 'text-slate-400' : 'text-slate-600'
                                }`}
                              >
                                <Lock className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {isEn
                                    ? 'Reviewed by admin — you are no longer the owner and editing is locked.'
                                    : 'لەلایەن ئەدمینەوە بڕیاری لەسەر دراوە — چیتر خاوەنی بابەتەکە نیت و دەستکاریکردن داخراوە.'}
                                </span>
                              </span>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : isSubmitted ? (
              <>
                <div className="py-10 flex flex-col items-center justify-center text-center space-y-4 animate-fade-in">
                  <div
                    className={`w-14 h-14 rounded-md border flex items-center justify-center ${
                      isDark
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : 'bg-emerald-50 border-emerald-500 text-emerald-700'
                    }`}
                  >
                    <Check className="w-7 h-7 stroke-[2.5]" />
                  </div>
                  <h3 className={`text-base font-bold ${isDark ? 'text-emerald-300' : 'text-emerald-800'}`}>
                    {didEditSubmit
                      ? isEn
                        ? 'Your topic changes were updated for admin review'
                        : 'دەستکارییەکانت بە سەرکەوتوویی لای ئەدمین نوێ کرانەوە'
                      : isEn
                      ? 'Your topic was sent for admin review'
                      : 'بابەتەکەت بە سەرکەوتوویی نێردرا بۆ ئەدمین'}
                  </h3>

                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    {lastSubmittedCanEdit && lastSubmittedEntry && (
                      <button
                        type="button"
                        onClick={() => populateFormFromSubmission(lastSubmittedEntry.submission)}
                        className={`min-h-[40px] px-4 py-2 rounded-md text-xs font-bold border flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                          isDark
                            ? 'text-amber-300 hover:text-amber-200 bg-amber-400/10 hover:bg-amber-400/20 border-amber-400/35'
                            : 'text-amber-900 hover:text-amber-950 bg-amber-50 hover:bg-amber-100 border-amber-300'
                        }`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Edit Submission' : 'دەستکاریکردنی بابەتەکە'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleResetForAnother}
                      className={`min-h-[40px] px-4 py-2 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        isDark
                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                          : 'bg-amber-700 hover:bg-amber-600 text-white preserve-contrast'
                      }`}
                    >
                      {isEn ? 'Send Another Topic' : 'ناردنی بابەتێکی تر'}
                    </button>

                    <button
                      type="button"
                      onClick={onClose}
                      className={`min-h-[40px] px-4 py-2 rounded-md text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                        isDark
                          ? 'text-slate-200 hover:text-white bg-white/5 hover:bg-white/10 border-white/15'
                          : 'text-slate-800 hover:text-slate-950 bg-stone-100 hover:bg-stone-200 border-stone-300'
                      }`}
                    >
                      {isPage
                        ? isEn
                          ? 'Back to Map'
                          : 'گەڕانەوە بۆ نەخشە'
                        : isEn
                        ? 'Close'
                        : 'داخستن'}
                    </button>
                  </div>
                </div>

                {/* Animated Kurdish Thank-You Celebration Screen (سوپاسنامەی ئەنیمەیشنی جوڵاوی کوردانە) */}
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="kurd-thankyou-heading"
                  onClick={() => (isPage ? handleResetForAnother() : onClose())}
                  className="preserve-contrast fixed inset-0 z-[1380] flex items-center justify-center p-4 bg-black/80 animate-fade-in overflow-hidden"
                >
                  {/* Floating Kurdish heritage sparkles */}
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                    {[
                      { left: '12%', bottom: '18%', color: '#fbbf24', size: 8, dur: '4.1s', delay: '0s', dx: '18px' },
                      { left: '22%', bottom: '12%', color: '#dc2626', size: 7, dur: '4.7s', delay: '0.4s', dx: '-14px' },
                      { left: '34%', bottom: '20%', color: '#16a34a', size: 9, dur: '3.9s', delay: '0.8s', dx: '22px' },
                      { left: '48%', bottom: '14%', color: '#ffffff', size: 6, dur: '4.4s', delay: '0.2s', dx: '-10px' },
                      { left: '62%', bottom: '16%', color: '#f59e0b', size: 9, dur: '4.2s', delay: '0.6s', dx: '-20px' },
                      { left: '74%', bottom: '22%', color: '#16a34a', size: 7, dur: '4.9s', delay: '1.1s', dx: '14px' },
                      { left: '84%', bottom: '14%', color: '#dc2626', size: 8, dur: '4.3s', delay: '0.3s', dx: '-18px' },
                      { left: '28%', bottom: '32%', color: '#fde047', size: 6, dur: '3.7s', delay: '1.4s', dx: '12px' },
                      { left: '54%', bottom: '28%', color: '#fbbf24', size: 8, dur: '4.5s', delay: '0.9s', dx: '16px' },
                      { left: '70%', bottom: '34%', color: '#ffffff', size: 6, dur: '4.0s', delay: '1.6s', dx: '-14px' },
                    ].map((mote, idx) => (
                      <span
                        key={idx}
                        className="preserve-circle kurd-float-mote absolute block rounded-full"
                        style={
                          {
                            left: mote.left,
                            bottom: mote.bottom,
                            width: `${mote.size}px`,
                            height: `${mote.size}px`,
                            backgroundColor: mote.color,
                            boxShadow: `0 0 12px ${mote.color}`,
                            '--mote-dur': mote.dur,
                            '--mote-delay': mote.delay,
                            '--mote-dx': mote.dx,
                          } as React.CSSProperties
                        }
                      />
                    ))}
                  </div>

                  {/* Thank-You Card */}
                  <div
                    dir={dir}
                    onClick={(e) => e.stopPropagation()}
                    className="kurd-thankyou-card relative w-full max-w-md rounded-xl border border-amber-400/50 bg-[#0c1120] text-white shadow-[0_28px_90px_rgba(0,0,0,0.92)] overflow-hidden"
                  >
                    {/* Kurdish Flag Heritage Ribbon (سوور · سپی · خۆر · سەوز) */}
                    <div className="relative h-2 w-full grid grid-cols-3">
                      <div className="bg-[#dc2626]" />
                      <div className="bg-white relative flex items-center justify-center">
                        <span className="preserve-circle w-3 h-3 rounded-full bg-[#f59e0b] ring-2 ring-white shadow-sm" />
                      </div>
                      <div className="bg-[#16a34a]" />
                    </div>

                    {/* Close Button */}
                    <button
                      type="button"
                      onClick={() => (isPage ? handleResetForAnother() : onClose())}
                      aria-label={isEn ? 'Close' : 'داخستن'}
                      className="absolute top-4 end-4 z-10 w-8 h-8 rounded-md flex items-center justify-center bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 hover:text-white cursor-pointer transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>

                    <div className="px-6 pt-7 pb-6 flex flex-col items-center text-center space-y-4">
                      {/* Animated 21-Ray Kurdish Sun Emblem + Animated Checkmark */}
                      <div className="relative w-28 h-28 flex items-center justify-center">
                        <div className="preserve-circle kurd-halo-pulse absolute inset-2 rounded-full bg-amber-400/20 blur-md" />
                        <svg
                          viewBox="0 0 120 120"
                          className="kurd-sun-spin w-28 h-28 text-amber-400 drop-shadow-[0_0_16px_rgba(251,191,36,0.55)]"
                          aria-hidden="true"
                        >
                          {Array.from({ length: 21 }).map((_, idx) => {
                            const angle = (idx * 360) / 21;
                            return (
                              <polygon
                                key={idx}
                                points="60,4 63.4,24 56.6,24"
                                fill="currentColor"
                                transform={`rotate(${angle} 60 60)`}
                              />
                            );
                          })}
                          <circle cx="60" cy="60" r="33" fill="#f59e0b" opacity="0.24" />
                        </svg>
                        <div className="preserve-circle absolute w-14 h-14 rounded-full bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 border-2 border-white/80 shadow-lg flex items-center justify-center">
                          <svg viewBox="0 0 36 36" className="w-8 h-8 text-slate-950" fill="none">
                            <path
                              d="M9 18.5L15.2 24.5L27 12"
                              stroke="currentColor"
                              strokeWidth="3.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="kurd-check-path"
                            />
                          </svg>
                        </div>
                      </div>

                      {/* Appreciation Label */}
                      <div className="kurd-text-rise-1 space-y-1.5">
                        <span className="inline-block px-3 py-1 rounded-sm bg-amber-400/15 border border-amber-400/35 text-[11px] font-bold text-amber-300">
                          {didEditSubmit
                            ? isEn
                              ? 'Contribution Updated'
                              : 'دەستکارییەکەت پاشەکەوت کرا'
                            : isEn
                            ? 'Kurdistan Archive Appreciation'
                            : 'سوپاسنامەی ئەرشیفی مێژوویی کوردستان'}
                        </span>
                        <h3
                          id="kurd-thankyou-heading"
                          className="text-xl sm:text-2xl font-extrabold text-white leading-snug pt-1"
                        >
                          {senderName.trim()
                            ? isEn
                              ? `Thank you, ${senderName.trim()}!`
                              : `سوپاس و دەستخۆشی بۆ «${senderName.trim()}»!`
                            : isEn
                            ? 'Thank you for your contribution!'
                            : 'دەستەکانت خۆش بێت و زۆر سوپاس!'}
                        </h3>
                      </div>

                      {/* Review & Ownership Info */}
                      <p className="kurd-text-rise-2 text-xs sm:text-sm text-slate-200 leading-relaxed max-w-sm">
                        {lastSubmittedCanEdit ? (
                          isEn ? (
                            <>
                              Your topic <strong className="text-amber-300">&ldquo;{title}&rdquo;</strong> is awaiting admin review. You can edit it until it is approved or rejected.
                            </>
                          ) : (
                            <>
                              بابەتی <strong className="text-amber-300">«{title}»</strong> گەیشتە دەست ئەدمین. تا پێش قبوڵکردن یان ڕەتکردنەوە دەتوانیت دەستکاری بکەیت و لای ئەدمینیش نوێ دەبێتەوە.
                            </>
                          )
                        ) : isEn ? (
                          <>
                            This topic has been reviewed by the administrator and editing ownership is now closed.
                          </>
                        ) : (
                          <>
                            ئەدمین بڕیاری لەسەر ئەم بابەتە دا و چیتر دەستکاریکردن بەردەست نییە.
                          </>
                        )}
                      </p>

                      <p className="kurd-text-rise-3 text-xs font-bold text-emerald-300">
                        {isEn
                          ? 'Your contribution enriches Kurdish heritage & history ☀'
                          : 'بەشداریی تۆ مێژوو و کولتووری کوردستان دەوڵەمەندتر دەکات ☀'}
                      </p>

                      {/* Action Buttons */}
                      <div className="kurd-text-rise-3 w-full flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-white/10">
                        {lastSubmittedCanEdit && lastSubmittedEntry && (
                          <button
                            type="button"
                            onClick={() => populateFormFromSubmission(lastSubmittedEntry.submission)}
                            className="min-h-[40px] px-3.5 py-2 rounded-md bg-white/10 hover:bg-white/20 border border-amber-400/45 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Edit Topic' : 'دەستکاریکردن'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleResetForAnother}
                          className="min-h-[40px] px-4 py-2 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer transition-colors whitespace-nowrap"
                        >
                          {isEn ? 'Send Another Topic' : 'ناردنی بابەتێکی تر'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleResetForAnother();
                            onClose();
                          }}
                          className="min-h-[40px] px-3.5 py-2 rounded-md bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
                        >
                          {isPage
                            ? isEn
                              ? 'Back to Map'
                              : 'گەڕانەوە بۆ نەخشە'
                            : isEn
                            ? 'Done'
                            : 'داخستن'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              /* Simplified Contributor Fact-Style Form */
              <form onSubmit={handleSubmit} className="space-y-5">
                {error && (
                  <div
                    role="alert"
                    className={`p-3 rounded-md border text-xs flex items-center gap-2 ${
                      isDark
                        ? 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                        : 'bg-rose-50 border-rose-300 text-rose-800'
                    }`}
                  >
                    <AlertCircle className={`w-4 h-4 shrink-0 ${isDark ? 'text-rose-400' : 'text-rose-700'}`} />
                    <span>{error}</span>
                  </div>
                )}

                {/* SECTION 1: Title & Category (ناو و پۆلێن) */}
                <section className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="topic-submission-title"
                      className={`text-xs font-bold flex items-center gap-1.5 ${
                        isDark ? 'text-amber-300' : 'text-amber-900'
                      }`}
                    >
                      <FileText className={`w-3.5 h-3.5 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
                      <span>{isEn ? 'Topic Title *' : 'ناوی بابەت / سەرە بابەت *'}</span>
                    </label>
                    <input
                      id="topic-submission-title"
                      type="text"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        setError(null);
                      }}
                      maxLength={300}
                      required
                      placeholder={
                        isEn
                          ? 'e.g., Principality of Baban or Citadel of Amedi'
                          : 'بۆ نموونە: میرنشینی بادینان یان قەڵای ئامێدی'
                      }
                      className={inputBaseClass}
                    />
                  </div>

                  {/* Category Grid (پۆلێن) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold flex items-center gap-1.5 ${
                          isDark ? 'text-slate-200' : 'text-slate-800'
                        }`}
                      >
                        <Layers className={`w-3.5 h-3.5 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
                        <span>{isEn ? 'Category (Optional)' : 'پۆلێنی بابەت (ئارەزوومەندانە)'}</span>
                      </span>
                      {categoryId && (
                        <button
                          type="button"
                          onClick={() => setCategoryId('')}
                          className={`text-[11px] font-bold cursor-pointer ${
                            isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          {isEn ? 'Clear selection' : 'لابردنی پۆلێن'}
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {editableCategories.map((cat) => {
                        const isSelected = categoryId === cat.id;
                        const catColor = getAccessibleCategoryColor(cat.color, isDark);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setCategoryId(isSelected ? '' : (cat.id as CategoryId))}
                            className={`min-h-[38px] px-2.5 py-1.5 rounded-md border text-[11px] sm:text-xs font-semibold flex items-center gap-2 text-start transition-colors cursor-pointer ${
                              isSelected
                                ? isDark
                                  ? 'bg-amber-400/15 border-amber-400 text-white'
                                  : 'bg-amber-50 border-amber-700 text-slate-950'
                                : isDark
                                ? 'bg-black/35 border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                                : 'bg-stone-50 border-stone-200 text-slate-700 hover:border-stone-400 hover:text-slate-950'
                            }`}
                          >
                            <span
                              className="preserve-circle w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: catColor }}
                            />
                            <span className="truncate leading-snug">{cat.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* SECTION 2: Date & Era (کات و سەردەم - ئارەزوومەندانە) */}
                <section
                  className={`pt-4 border-t space-y-3 ${
                    isDark ? 'border-white/10' : 'border-stone-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-xs font-bold flex items-center gap-1.5 ${
                        isDark ? 'text-slate-200' : 'text-slate-800'
                      }`}
                    >
                      <Calendar className={`w-3.5 h-3.5 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
                      <span>{isEn ? 'Date or Era (Optional)' : 'کات و سەردەم (ئارەزوومەندانە)'}</span>
                    </span>
                    {!parsedTimeInfo.empty && !parsedTimeInfo.error && parsedTimeInfo.yearLabel && (
                      <span
                        className={`text-[11px] font-bold tabular-nums ${
                          isDark ? 'text-amber-300' : 'text-amber-800'
                        }`}
                      >
                        {parsedTimeInfo.yearLabel}
                      </span>
                    )}
                  </div>

                  {/* Time Mode Switcher */}
                  <div
                    className={`grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-md border ${
                      isDark ? 'bg-black/45 border-white/12' : 'bg-stone-100 border-stone-300'
                    }`}
                  >
                    {(
                      [
                        { id: 'single_year', labelEn: 'Year', labelKu: 'ساڵ' },
                        { id: 'year_range', labelEn: 'Year Range', labelKu: 'ماوەی ساڵ' },
                        { id: 'single_century', labelEn: 'Century', labelKu: 'سەدە' },
                        { id: 'century_range', labelEn: 'Century Range', labelKu: 'ماوەی سەدە' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setTimeMode(m.id);
                          setError(null);
                        }}
                        className={`min-h-[34px] px-2 py-1 rounded-sm text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          timeMode === m.id
                            ? isDark
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-amber-700 text-white preserve-contrast'
                            : isDark
                            ? 'text-slate-300 hover:text-white hover:bg-white/5'
                            : 'text-slate-700 hover:text-slate-950 hover:bg-white'
                        }`}
                      >
                        {isEn ? m.labelEn : m.labelKu}
                      </button>
                    ))}
                  </div>

                  {/* Time Inputs */}
                  {timeMode === 'single_year' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={startYearInput}
                        onChange={(e) => {
                          setStartYearInput(e.target.value);
                          setError(null);
                        }}
                        placeholder={isEn ? 'Year (e.g. 1880)' : 'ساڵ (بۆ نموونە: ١٨٨٠)'}
                        className={inputBaseClass}
                      />
                      <div
                        className={`grid grid-cols-2 gap-1 p-1 rounded-md border ${
                          isDark ? 'bg-black/45 border-white/12' : 'bg-stone-100 border-stone-300'
                        }`}
                      >
                        {(['AD', 'BC'] as const).map((era) => (
                          <button
                            key={era}
                            type="button"
                            onClick={() => setStartEra(era)}
                            className={`h-8 rounded-sm text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                              startEra === era
                                ? isDark
                                  ? 'bg-white/15 text-amber-300'
                                  : 'bg-white text-amber-900 shadow-xs'
                                : isDark
                                ? 'text-slate-400 hover:text-white'
                                : 'text-slate-600 hover:text-slate-950'
                            }`}
                          >
                            {era === 'AD' ? (isEn ? 'CE (AD)' : 'زایینی') : isEn ? 'BCE (BC)' : 'پێش زایین'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {timeMode === 'year_range' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={startYearInput}
                          onChange={(e) => {
                            setStartYearInput(e.target.value);
                            setError(null);
                          }}
                          placeholder={isEn ? 'From year' : 'لە ساڵی'}
                          className={inputBaseClass}
                        />
                        <button
                          type="button"
                          onClick={() => setStartEra((p) => (p === 'AD' ? 'BC' : 'AD'))}
                          className={`px-2.5 rounded-md border text-xs font-bold shrink-0 cursor-pointer whitespace-nowrap ${
                            isDark
                              ? 'bg-white/5 border-white/20 text-amber-300'
                              : 'bg-stone-100 border-stone-300 text-amber-900'
                          }`}
                        >
                          {startEra === 'AD' ? (isEn ? 'CE' : 'ز') : isEn ? 'BCE' : 'پ.ز'}
                        </button>
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={endYearInput}
                          onChange={(e) => {
                            setEndYearInput(e.target.value);
                            setError(null);
                          }}
                          placeholder={isEn ? 'To year' : 'تا ساڵی'}
                          className={inputBaseClass}
                        />
                        <button
                          type="button"
                          onClick={() => setEndEra((p) => (p === 'AD' ? 'BC' : 'AD'))}
                          className={`px-2.5 rounded-md border text-xs font-bold shrink-0 cursor-pointer whitespace-nowrap ${
                            isDark
                              ? 'bg-white/5 border-white/20 text-amber-300'
                              : 'bg-stone-100 border-stone-300 text-amber-900'
                          }`}
                        >
                          {endEra === 'AD' ? (isEn ? 'CE' : 'ز') : isEn ? 'BCE' : 'پ.ز'}
                        </button>
                      </div>
                    </div>
                  )}

                  {timeMode === 'single_century' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={startCenturyInput}
                        onChange={(e) => {
                          setStartCenturyInput(e.target.value);
                          setError(null);
                        }}
                        placeholder={isEn ? 'Century (e.g. 16)' : 'ژمارەی سەدە (بۆ نموونە: ١٦)'}
                        className={inputBaseClass}
                      />
                      <div
                        className={`grid grid-cols-2 gap-1 p-1 rounded-md border ${
                          isDark ? 'bg-black/45 border-white/12' : 'bg-stone-100 border-stone-300'
                        }`}
                      >
                        {(['AD', 'BC'] as const).map((era) => (
                          <button
                            key={era}
                            type="button"
                            onClick={() => setStartCenturyEra(era)}
                            className={`h-8 rounded-sm text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                              startCenturyEra === era
                                ? isDark
                                  ? 'bg-white/15 text-amber-300'
                                  : 'bg-white text-amber-900 shadow-xs'
                                : isDark
                                ? 'text-slate-400 hover:text-white'
                                : 'text-slate-600 hover:text-slate-950'
                            }`}
                          >
                            {era === 'AD' ? (isEn ? 'CE (AD)' : 'زایینی') : isEn ? 'BCE (BC)' : 'پێش زایین'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {timeMode === 'century_range' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={startCenturyInput}
                          onChange={(e) => {
                            setStartCenturyInput(e.target.value);
                            setError(null);
                          }}
                          placeholder={isEn ? 'From century' : 'لە سەدەی'}
                          className={inputBaseClass}
                        />
                        <button
                          type="button"
                          onClick={() => setStartCenturyEra((p) => (p === 'AD' ? 'BC' : 'AD'))}
                          className={`px-2.5 rounded-md border text-xs font-bold shrink-0 cursor-pointer whitespace-nowrap ${
                            isDark
                              ? 'bg-white/5 border-white/20 text-amber-300'
                              : 'bg-stone-100 border-stone-300 text-amber-900'
                          }`}
                        >
                          {startCenturyEra === 'AD' ? (isEn ? 'CE' : 'ز') : isEn ? 'BCE' : 'پ.ز'}
                        </button>
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={endCenturyInput}
                          onChange={(e) => {
                            setEndCenturyInput(e.target.value);
                            setError(null);
                          }}
                          placeholder={isEn ? 'To century' : 'تا سەدەی'}
                          className={inputBaseClass}
                        />
                        <button
                          type="button"
                          onClick={() => setEndCenturyEra((p) => (p === 'AD' ? 'BC' : 'AD'))}
                          className={`px-2.5 rounded-md border text-xs font-bold shrink-0 cursor-pointer whitespace-nowrap ${
                            isDark
                              ? 'bg-white/5 border-white/20 text-amber-300'
                              : 'bg-stone-100 border-stone-300 text-amber-900'
                          }`}
                        >
                          {endCenturyEra === 'AD' ? (isEn ? 'CE' : 'ز') : isEn ? 'BCE' : 'پ.ز'}
                        </button>
                      </div>
                    </div>
                  )}

                  {parsedTimeInfo.error && (
                    <p className={`text-[11px] font-medium ${isDark ? 'text-rose-300' : 'text-rose-700'}`}>
                      {parsedTimeInfo.error}
                    </p>
                  )}
                </section>

                {/* SECTION 3: Location (شوێن و ناوچە) */}
                <section
                  className={`pt-4 border-t space-y-3 ${
                    isDark ? 'border-white/10' : 'border-stone-200'
                  }`}
                >
                  <span
                    className={`text-xs font-bold flex items-center gap-1.5 ${
                      isDark ? 'text-slate-200' : 'text-slate-800'
                    }`}
                  >
                    <MapPin className={`w-3.5 h-3.5 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
                    <span>{isEn ? 'Location on Map (Optional)' : 'شوێن و ناوچە (ئارەزوومەندانە)'}</span>
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label
                        htmlFor="topic-submission-province"
                        className={`block text-[11px] font-semibold ${
                          isDark ? 'text-slate-400' : 'text-slate-600'
                        }`}
                      >
                        {isEn ? 'Province / Region' : 'پارێزگا یان ناوچە'}
                      </label>
                      <select
                        id="topic-submission-province"
                        value={provinceId}
                        onChange={(e) => {
                          setProvinceId(e.target.value);
                          setDistrictId('');
                        }}
                        className={selectBaseClass}
                      >
                        <option value="">
                          {isEn ? '— Select Province (Optional) —' : '— پارێزگا هەڵبژێرە —'}
                        </option>
                        {groupedProvinces.map((group) => (
                          <optgroup key={group.part} label={group.label}>
                            {group.items.map((prov) => (
                              <option key={prov.id} value={prov.id}>
                                {isEn ? prov.nameEn || prov.name : prov.name}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="topic-submission-district"
                        className={`block text-[11px] font-semibold ${
                          isDark ? 'text-slate-400' : 'text-slate-600'
                        }`}
                      >
                        {isEn ? 'District / Sub-district' : 'قەزا یان ناحیە'}
                      </label>
                      <select
                        id="topic-submission-district"
                        value={districtId}
                        onChange={(e) => setDistrictId(e.target.value)}
                        disabled={provinceDistricts.length === 0}
                        className={`${selectBaseClass} disabled:opacity-50 disabled:cursor-not-allowed`}
                      >
                        <option value="">
                          {provinceDistricts.length === 0
                            ? isEn
                              ? 'Select a province first'
                              : 'سەرەتا پارێزگا هەڵبژێرە'
                            : isEn
                            ? '— Whole Province / Optional —'
                            : '— دیارینەکراو / سەنتەری پارێزگا —'}
                        </option>
                        {provinceDistricts.some((d) => d.kind === 'district') && (
                          <optgroup label={isEn ? 'Districts (Qaza)' : 'قەزاکان'}>
                            {provinceDistricts
                              .filter((d) => d.kind === 'district')
                              .map((dist) => (
                                <option key={dist.id} value={dist.id}>
                                  {formatDistrictLabel(dist, language, true)}
                                </option>
                              ))}
                          </optgroup>
                        )}
                        {provinceDistricts.some((d) => d.kind === 'subdistrict') && (
                          <optgroup label={isEn ? 'Sub-districts (Nahiya)' : 'ناحیەکان'}>
                            {provinceDistricts
                              .filter((d) => d.kind === 'subdistrict')
                              .map((dist) => {
                                const parentDist = dist.parentDistrictId
                                  ? getDistrictById(dist.parentDistrictId)
                                  : undefined;
                                const label = formatDistrictLabel(dist, language, true);
                                return (
                                  <option key={dist.id} value={dist.id}>
                                    {parentDist
                                      ? `${label} (${isEn ? parentDist.nameEn : parentDist.name})`
                                      : label}
                                  </option>
                                );
                              })}
                          </optgroup>
                        )}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="topic-submission-location-desc"
                      className={`block text-[11px] font-semibold ${
                        isDark ? 'text-slate-400' : 'text-slate-600'
                      }`}
                    >
                      {isEn
                        ? 'Specific Place / Village / Quarter (Optional)'
                        : 'ناوی شوێنی ورد، گوند یان گەڕەک (ئارەزوومەندانە)'}
                    </label>
                    <input
                      id="topic-submission-location-desc"
                      type="text"
                      value={locationDesc}
                      onChange={(e) => setLocationDesc(e.target.value)}
                      maxLength={300}
                      placeholder={
                        isEn
                          ? 'e.g., Sersink Valley, Old Bazaar...'
                          : 'بۆ نموونە: گەڕەکی سابونکەران، دۆڵی ئامێدی...'
                      }
                      className={inputBaseClass}
                    />
                  </div>
                </section>

                {/* SECTION 4: Content, Link, Notes, Photo, Sender */}
                <section
                  className={`pt-4 border-t space-y-4 ${
                    isDark ? 'border-white/10' : 'border-stone-200'
                  }`}
                >
                  {/* Submission Mode Segmented Toggle */}
                  <div className="space-y-1.5">
                    <span className={`block text-xs font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                      {isEn ? 'Topic Content Format' : 'شێوازی ناردنی ناوەڕۆک'}
                    </span>
                    <div
                      className={`grid grid-cols-2 gap-1.5 p-1 rounded-md border ${
                        isDark ? 'bg-black/45 border-white/15' : 'bg-stone-100 border-stone-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSubmissionType('text');
                          setError(null);
                        }}
                        className={`min-h-[38px] px-3 py-1.5 rounded-sm text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                          submissionType === 'text'
                            ? isDark
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-amber-700 text-white preserve-contrast'
                            : isDark
                            ? 'text-slate-300 hover:text-white hover:bg-white/10'
                            : 'text-slate-700 hover:text-slate-950 hover:bg-white'
                        }`}
                      >
                        <Type className="w-3.5 h-3.5 shrink-0" />
                        <span>{isEn ? 'By Text' : 'ناردن بە تێکست'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSubmissionType('link');
                          setError(null);
                        }}
                        className={`min-h-[38px] px-3 py-1.5 rounded-sm text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                          submissionType === 'link'
                            ? isDark
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-amber-700 text-white preserve-contrast'
                            : isDark
                            ? 'text-slate-300 hover:text-white hover:bg-white/10'
                            : 'text-slate-700 hover:text-slate-950 hover:bg-white'
                        }`}
                      >
                        <Link2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{isEn ? 'By Link' : 'ناردن بە لینک'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Topic Link when Link mode */}
                  {submissionType === 'link' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="topic-submission-url"
                          className={`text-xs font-bold flex items-center gap-1.5 ${
                            isDark ? 'text-amber-300' : 'text-amber-900'
                          }`}
                        >
                          <Link2 className={`w-3.5 h-3.5 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
                          <span>{isEn ? 'Topic Link (URL) *' : 'لینکی بابەت (URL) *'}</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => handlePaste('topicUrl')}
                          className={`flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-sm border transition-colors cursor-pointer whitespace-nowrap ${
                            isDark
                              ? 'text-amber-300 hover:text-amber-200 bg-amber-400/10 hover:bg-amber-400/20 border-amber-400/25'
                              : 'text-amber-900 hover:text-amber-950 bg-amber-50 hover:bg-amber-100 border-amber-300'
                          }`}
                        >
                          {pastedField === 'topicUrl' ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>{isEn ? 'Pasted' : 'دانرا'}</span>
                            </>
                          ) : (
                            <>
                              <Clipboard className="w-3 h-3" />
                              <span>{isEn ? 'Paste' : 'پێست'}</span>
                            </>
                          )}
                        </button>
                      </div>
                      <input
                        id="topic-submission-url"
                        type="url"
                        dir="ltr"
                        value={topicUrl}
                        onChange={(e) => {
                          setTopicUrl(e.target.value);
                          setError(null);
                        }}
                        maxLength={2000}
                        required
                        placeholder="https://example.com/article"
                        className={`${inputBaseClass} text-left`}
                      />
                    </div>
                  )}

                  {/* Topic Text */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="topic-submission-text"
                      className={`text-xs font-bold flex items-center gap-1.5 ${
                        submissionType === 'text'
                          ? isDark
                            ? 'text-amber-300'
                            : 'text-amber-900'
                          : isDark
                          ? 'text-slate-300'
                          : 'text-slate-700'
                      }`}
                    >
                      <Type className="w-3.5 h-3.5" />
                      <span>
                        {submissionType === 'text'
                          ? isEn
                            ? 'Topic Text *'
                            : 'تێکستی بابەت *'
                          : isEn
                          ? 'Summary / Description (Optional)'
                          : 'پوختە یان ڕوونکردنەوە (ئارەزوومەندانە)'}
                      </span>
                    </label>
                    <textarea
                      id="topic-submission-text"
                      rows={submissionType === 'text' ? 5 : 3}
                      value={topicText}
                      onChange={(e) => {
                        setTopicText(e.target.value);
                        setError(null);
                      }}
                      maxLength={15000}
                      required={submissionType === 'text'}
                      placeholder={
                        submissionType === 'text'
                          ? isEn
                            ? 'Write or paste the historical story, details, and context here...'
                            : 'دەقی مێژوویی و وردەکاری بابەتەکە لێرە بنووسە یان دایبنێ...'
                          : isEn
                          ? 'Optional short summary or context for this link...'
                          : 'ئەگەر دەتەوێت پوختەیەک لەسەر لینکەکە بنووسیت...'
                      }
                      className={`w-full p-3 rounded-md border text-xs sm:text-sm leading-relaxed outline-hidden resize-y transition-colors ${
                        isDark
                          ? 'bg-black/55 border-white/20 focus:border-amber-400 text-white placeholder-slate-500'
                          : 'bg-white border-stone-300 focus:border-amber-700 text-slate-900 placeholder-slate-400'
                      }`}
                    />
                  </div>

                  {/* Optional Reference Link when in Text mode */}
                  {submissionType === 'text' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="topic-submission-optional-url"
                          className={`text-xs font-semibold flex items-center gap-1.5 ${
                            isDark ? 'text-slate-300' : 'text-slate-700'
                          }`}
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>
                            {isEn
                              ? 'Reference Link (Optional)'
                              : 'لینکی سەرچاوە یان بابەت (ئارەزوومەندانە)'}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => handlePaste('topicUrl')}
                          className={`flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-sm border transition-colors cursor-pointer whitespace-nowrap ${
                            isDark
                              ? 'text-amber-300 hover:text-amber-200 bg-amber-400/10 hover:bg-amber-400/20 border-amber-400/25'
                              : 'text-amber-900 hover:text-amber-950 bg-amber-50 hover:bg-amber-100 border-amber-300'
                          }`}
                        >
                          {pastedField === 'topicUrl' ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>{isEn ? 'Pasted' : 'دانرا'}</span>
                            </>
                          ) : (
                            <>
                              <Clipboard className="w-3 h-3" />
                              <span>{isEn ? 'Paste' : 'پێست'}</span>
                            </>
                          )}
                        </button>
                      </div>
                      <input
                        id="topic-submission-optional-url"
                        type="url"
                        dir="ltr"
                        value={topicUrl}
                        onChange={(e) => {
                          setTopicUrl(e.target.value);
                          setError(null);
                        }}
                        maxLength={2000}
                        placeholder="https://example.com/reference"
                        className={`${inputBaseClass} text-left`}
                      />
                    </div>
                  )}

                  {/* Additional Notes & Sources */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="topic-submission-notes"
                      className={`text-xs font-semibold flex items-center gap-1.5 ${
                        isDark ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>
                        {isEn
                          ? 'Additional Notes / Sources (Optional)'
                          : 'تێبینی و سەرچاوەی کتێب (ئارەزوومەندانە)'}
                      </span>
                    </label>
                    <textarea
                      id="topic-submission-notes"
                      rows={2}
                      value={additionalNotes}
                      onChange={(e) => setAdditionalNotes(e.target.value)}
                      maxLength={5000}
                      placeholder={
                        isEn
                          ? 'Book title, author, archive reference, or short note for the admin...'
                          : 'ناوی کتێب، نووسەر، یان تێبینییەک بۆ ئەدمین...'
                      }
                      className={`w-full p-3 rounded-md border text-xs leading-relaxed outline-hidden resize-y transition-colors ${
                        isDark
                          ? 'bg-black/50 border-white/15 focus:border-amber-400 text-white placeholder-slate-500'
                          : 'bg-white border-stone-300 focus:border-amber-700 text-slate-900 placeholder-slate-400'
                      }`}
                    />
                  </div>

                  {/* Image URL & Caption */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="topic-submission-image-url"
                        className={`text-xs font-semibold flex items-center gap-1.5 ${
                          isDark ? 'text-slate-200' : 'text-slate-800'
                        }`}
                      >
                        <ImagePlus className={`w-3.5 h-3.5 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
                        <span>{isEn ? 'Image Link (Optional)' : 'لینکی وێنە (ئارەزوومەندانە)'}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handlePaste('imageUrl')}
                        className={`flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-sm border transition-colors cursor-pointer whitespace-nowrap ${
                          isDark
                            ? 'text-amber-300 hover:text-amber-200 bg-amber-400/10 hover:bg-amber-400/20 border-amber-400/25'
                            : 'text-amber-900 hover:text-amber-950 bg-amber-50 hover:bg-amber-100 border-amber-300'
                        }`}
                      >
                        {pastedField === 'imageUrl' ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>{isEn ? 'Pasted' : 'دانرا'}</span>
                          </>
                        ) : (
                          <>
                            <Clipboard className="w-3 h-3" />
                            <span>{isEn ? 'Paste' : 'پێست'}</span>
                          </>
                        )}
                      </button>
                    </div>

                    <input
                      id="topic-submission-image-url"
                      type="url"
                      dir="ltr"
                      value={imageUrl}
                      onChange={(e) => {
                        setImageUrl(e.target.value);
                        setPreviewLoaded(false);
                        setPreviewError(false);
                        setError(null);
                      }}
                      maxLength={2000}
                      placeholder="https://example.com/photo.jpg"
                      className={`${inputBaseClass} text-left`}
                    />

                    {imageUrl.trim().length > 10 &&
                      isValidWebUrl(resolveImageUrl(imageUrl.trim()) || imageUrl.trim()) && (
                        <div className="space-y-2">
                          <div
                            className={`p-2 rounded-md border space-y-1.5 ${
                              isDark ? 'bg-black/60 border-white/10' : 'bg-stone-50 border-stone-200'
                            }`}
                          >
                            <div
                              className={`flex items-center justify-between text-[11px] font-bold ${
                                isDark ? 'text-slate-300' : 'text-slate-700'
                              }`}
                            >
                              <span>{isEn ? 'Image Preview' : 'پێشبینینی وێنە'}</span>
                              {previewLoaded && !previewError && (
                                <span
                                  className={`flex items-center gap-1 text-[10px] ${
                                    isDark ? 'text-emerald-400' : 'text-emerald-700'
                                  }`}
                                >
                                  <Check className="w-3 h-3" />{' '}
                                  {isEn ? 'Loaded' : 'وێنەکە کراوەتەوە'}
                                </span>
                              )}
                            </div>
                            <div className="preserve-contrast relative w-full h-32 rounded-sm overflow-hidden bg-black/90 flex items-center justify-center border border-white/10">
                              <img
                                src={getOptimizedImageUrl(imageUrl.trim(), 'full')}
                                alt={
                                  title.trim() || (isEn ? 'Submitted photo preview' : 'پێشبینینی وێنە')
                                }
                                referrerPolicy="no-referrer"
                                onLoad={() => {
                                  setPreviewLoaded(true);
                                  setPreviewError(false);
                                }}
                                onError={() => {
                                  setPreviewError(true);
                                  setPreviewLoaded(false);
                                }}
                                className={`max-h-full max-w-full object-contain transition-opacity duration-200 ${
                                  previewLoaded ? 'opacity-100' : 'opacity-0'
                                }`}
                              />
                              {!previewLoaded && !previewError && (
                                <div className="absolute inset-0 flex items-center justify-center text-slate-300 text-xs gap-1.5">
                                  <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                                  <span>{isEn ? 'Checking image...' : 'پشکنینی وێنە...'}</span>
                                </div>
                              )}
                              {previewError && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center text-rose-300 text-xs p-2 text-center gap-1">
                                  <AlertCircle className="w-4 h-4 text-rose-400" />
                                  <span>
                                    {isEn
                                      ? 'Preview unavailable for this link (you can still send it).'
                                      : 'پێشبینین نەکرایەوە (بەڵام دەتوانیت لینکەکە بنێریت).'}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          <input
                            type="text"
                            value={imageCaption}
                            onChange={(e) => setImageCaption(e.target.value)}
                            maxLength={500}
                            placeholder={
                              isEn
                                ? 'Optional photo caption or year...'
                                : 'ژێرنووس یان سەرچاوەی وێنە (ئارەزوومەندانە)...'
                            }
                            className={inputBaseClass}
                          />
                        </div>
                      )}
                  </div>

                  {/* Sender Name */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="topic-submission-sender"
                      className={`text-xs font-semibold flex items-center gap-1.5 ${
                        isDark ? 'text-slate-200' : 'text-slate-800'
                      }`}
                    >
                      <User className={`w-3.5 h-3.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
                      <span>{isEn ? 'Your Name (Optional)' : 'ناوی کەسی (ئارەزوومەندانە)'}</span>
                    </label>
                    <input
                      id="topic-submission-sender"
                      type="text"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      maxLength={150}
                      placeholder={isEn ? 'e.g., Aram Mohammed' : 'بۆ نموونە: ئارام محەمەد'}
                      className={inputBaseClass}
                    />
                  </div>
                </section>

                {/* Actions */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t ${
                    isDark ? 'border-white/10' : 'border-stone-200'
                  }`}
                >
                  <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isEditing
                      ? isEn
                        ? 'Editable until admin approves or rejects.'
                        : 'دەتوانرێت دەستکاری بکرێت تا ئەدمین بڕیاری لەسەر دەدات.'
                      : isEn
                      ? 'You can edit your topic while it is pending review.'
                      : 'دوای ناردنیش تا بڕیاری ئەدمین خۆت دەتوانیت دەستکاری بکەیت.'}
                  </p>

                  <div className="flex items-center gap-2 ms-auto">
                    {(!isPage || isEditing) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            resetFormFields();
                            setViewMode('my_submissions');
                          } else {
                            onClose();
                          }
                        }}
                        disabled={isSubmitting}
                        className={`min-h-[40px] px-4 py-2 rounded-md text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                          isDark
                            ? 'text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border-white/10'
                            : 'text-slate-700 hover:text-slate-950 bg-stone-100 hover:bg-stone-200 border-stone-300'
                        }`}
                      >
                        {isEn ? 'Cancel' : 'پاشگەزبوونەوە'}
                      </button>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmitting || !canSubmit}
                      className={`min-h-[40px] flex items-center gap-2 px-5 py-2 rounded-md text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap ${
                        isDark
                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                          : 'bg-amber-700 hover:bg-amber-600 text-white preserve-contrast'
                      }`}
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>
                            {isEditing
                              ? isEn
                                ? 'Saving...'
                                : 'پاشەکەوتکردن...'
                              : isEn
                              ? 'Sending...'
                              : 'ناردن...'}
                          </span>
                        </>
                      ) : isEditing ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Save Changes' : 'پاشەکەوتکردنی دەستکاری'}</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Send Topic' : 'ناردنی بابەت'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SubmitTopicModal;
