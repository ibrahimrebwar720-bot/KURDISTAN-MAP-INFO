import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  X,
  Calendar,
  Languages,
  Loader2,
  Check,
  AlertCircle,
  Square,
  Trash2,
  Download,
  Shuffle,
  Sparkles,
  Image as ImageIcon,
  MapPin,
  Edit3,
} from 'lucide-react';
import { FactItem } from '../data/kurdishHistoryData';
import { formatDigits, getFactChronologicalYear, formatKurdishCentury, formatKurdishCenturyRange } from '../utils/yearUtils';
import { kurdishSearchMatch } from '../utils/kurdishSearch';
import { getFactDisplayImage } from '../utils/historicalImages';
import { getOptimizedImageUrl } from '../utils/imageUtils';
import {
  loadKurdishFactsFromCloud,
  loadEnglishFactsFromCloud,
  loadRawCloudFactsForAudit,
  saveFactToCloud,
  saveNotesToCloud,
  updateFactLocationInCloud,
} from '../services/firestoreHistoryService';
import {
  translateFactToEnglishDetailed,
  translateFactsBatchToEnglish,
  BatchTranslateProgress,
  formatTranslationError,
} from '../services/aiTranslationService';
import { findMismatchedDuplicateNotesFacts } from '../utils/factConsistency';
import {
  analyzeOverlappingFactLocations,
  LocationFixPlanItem,
} from '../utils/locationDispersion';
import {
  analyzeCorruptedCenturyFacts,
  DateRepairPlanItem,
  reconcileFactCenturyFields,
} from '../utils/centuryRepair';
import type { AppLanguage } from '../context/LanguageContext';

export type AdminToolsModalKind = 'ai' | 'locations' | 'dates' | null;

interface Props {
  activeModal: AdminToolsModalKind;
  onClose: () => void;
  facts: FactItem[];
  isDark: boolean;
  isEn: boolean;
  dir: 'rtl' | 'ltr';
  language: AppLanguage;
  englishExistingIds: Set<number>;
  onEnglishIdsAdded: (ids: number[]) => void;
  onFactsLocationsFixed?: (updatedFacts: FactItem[]) => void;
  onFactsDatesFixed?: (updatedFacts: FactItem[]) => void;
  onOpenEditFact?: (fact: FactItem) => void;
}

export const FactsListAdminModals: React.FC<Props> = ({
  activeModal,
  onClose,
  facts,
  isDark,
  isEn,
  dir,
  language,
  englishExistingIds,
  onEnglishIdsAdded,
  onFactsLocationsFixed,
  onFactsDatesFixed,
  onOpenEditFact,
}) => {
  // ---------------- AI TRANSLATION STUDIO STATE ----------------
  const [kurdishSourceFacts, setKurdishSourceFacts] = useState<FactItem[]>([]);
  const [englishArchiveFacts, setEnglishArchiveFacts] = useState<FactItem[]>([]);
  const [studioLoading, setStudioLoading] = useState(false);
  const [studioSearch, setStudioSearch] = useState('');
  const [studioSortMode, setStudioSortMode] = useState<'priority' | 'chronological'>('priority');
  const [translatingIds, setTranslatingIds] = useState<Record<number, boolean>>({});
  const [batchProgress, setBatchProgress] = useState<BatchTranslateProgress | null>(null);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const stopBatchRef = useRef(false);
  const [studioNotice, setStudioNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isCleaningMismatches, setIsCleaningMismatches] = useState(false);

  // ---------------- LOCATION OVERLAP FIX STATE ----------------
  const [locationFixPlan, setLocationFixPlan] = useState<LocationFixPlanItem[]>([]);
  const [isFixingLocations, setIsFixingLocations] = useState(false);
  const [locationFixProgress, setLocationFixProgress] = useState<{ completed: number; total: number }>({
    completed: 0,
    total: 0,
  });
  const [locationFixNotice, setLocationFixNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // ---------------- DATE & CENTURY REPAIR STATE ----------------
  const [isLoadingDateAudit, setIsLoadingDateAudit] = useState(false);
  const [dateFixPlan, setDateFixPlan] = useState<DateRepairPlanItem[]>([]);
  const [dateFixEnCounterparts, setDateFixEnCounterparts] = useState<Map<number, FactItem>>(() => new Map());
  const [dateFixEnOnlyItems, setDateFixEnOnlyItems] = useState<DateRepairPlanItem[]>([]);
  const [isFixingDates, setIsFixingDates] = useState(false);
  const [dateFixProgress, setDateFixProgress] = useState<{ completed: number; total: number }>({
    completed: 0,
    total: 0,
  });
  const [dateFixNotice, setDateFixNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Initialize modal data cleanly whenever activeModal opens
  useEffect(() => {
    if (activeModal === 'ai') {
      let cancelled = false;
      setStudioLoading(true);
      setStudioNotice(null);
      Promise.all([loadKurdishFactsFromCloud(), loadEnglishFactsFromCloud()])
        .then(([ckbList, enList]) => {
          if (cancelled) return;
          const sortedCkb = [...ckbList].sort(
            (a, b) => getFactChronologicalYear(a) - getFactChronologicalYear(b)
          );
          setKurdishSourceFacts(sortedCkb);
          setEnglishArchiveFacts(enList);
          onEnglishIdsAdded(enList.map((f) => f.id));
        })
        .catch((err) => {
          if (cancelled) return;
          setStudioNotice({
            type: 'err',
            text: err instanceof Error ? err.message : 'Failed to load cloud datasets.',
          });
        })
        .finally(() => {
          if (!cancelled) setStudioLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }

    if (activeModal === 'locations') {
      const plan = analyzeOverlappingFactLocations(facts);
      setLocationFixPlan(plan);
      setLocationFixProgress({ completed: 0, total: plan.length });
      setLocationFixNotice(null);
    }

    if (activeModal === 'dates') {
      let cancelled = false;
      setIsLoadingDateAudit(true);
      setDateFixNotice(null);
      setDateFixProgress({ completed: 0, total: 0 });
      Promise.all([loadRawCloudFactsForAudit('ckb'), loadRawCloudFactsForAudit('en')])
        .then(([rawCkb, rawEn]) => {
          if (cancelled) return;
          const enMap = new Map<number, FactItem>();
          rawEn.forEach((f) => enMap.set(f.id, f));
          setDateFixEnCounterparts(enMap);

          const ckbPlan = analyzeCorruptedCenturyFacts(rawCkb, rawEn, 'ckb');
          const ckbPlanIds = new Set(ckbPlan.map((p) => p.fact.id));
          const enExtraPlan = analyzeCorruptedCenturyFacts(rawEn, rawCkb, 'en').filter(
            (p) => !ckbPlanIds.has(p.fact.id) && Boolean(p.proposedPatch)
          );

          setDateFixPlan(ckbPlan);
          setDateFixEnOnlyItems(enExtraPlan);
        })
        .catch((err) => {
          if (cancelled) return;
          setDateFixNotice({
            type: 'err',
            text: err instanceof Error ? err.message : 'Failed to load cloud archives for date audit.',
          });
        })
        .finally(() => {
          if (!cancelled) setIsLoadingDateAudit(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [activeModal]);

  const linkedByEnFactIds = useMemo(() => {
    const ids = new Set<number>();
    englishArchiveFacts.forEach((f) => {
      if (typeof f.parentFactId === 'number' && !englishExistingIds.has(f.parentFactId)) {
        ids.add(f.parentFactId);
      }
      f.relatedFactIds?.forEach((rid) => {
        if (!englishExistingIds.has(rid)) ids.add(rid);
      });
      f.allyFactIds?.forEach((aid) => {
        if (!englishExistingIds.has(aid)) ids.add(aid);
      });
    });
    return ids;
  }, [englishArchiveFacts, englishExistingIds]);

  const mismatchedNotesList = useMemo(
    () => (activeModal === 'ai' ? findMismatchedDuplicateNotesFacts(kurdishSourceFacts) : []),
    [kurdishSourceFacts, activeModal]
  );

  const mismatchOwnerById = useMemo(() => {
    const map = new Map<number, FactItem>();
    for (const m of mismatchedNotesList) {
      map.set(m.fact.id, m.likelySourceFact);
    }
    return map;
  }, [mismatchedNotesList]);

  const studioFilteredList = useMemo(() => {
    let list = kurdishSourceFacts.filter((f) => !englishExistingIds.has(f.id));
    if (studioSearch.trim()) {
      const q = studioSearch.trim();
      list = list.filter(
        (f) =>
          kurdishSearchMatch(f.name, q) ||
          kurdishSearchMatch(f.desc, q) ||
          kurdishSearchMatch(f.year || '', q)
      );
    }
    if (studioSortMode === 'priority') {
      const score = (f: FactItem) => {
        let s = 0;
        if (linkedByEnFactIds.has(f.id)) s += 100;
        if (getFactDisplayImage(f)) s += 10;
        return s;
      };
      list = [...list].sort((a, b) => {
        const diff = score(b) - score(a);
        if (diff !== 0) return diff;
        return getFactChronologicalYear(a) - getFactChronologicalYear(b);
      });
    }
    return list;
  }, [kurdishSourceFacts, englishExistingIds, studioSearch, studioSortMode, linkedByEnFactIds]);

  const untranslatedCount = useMemo(
    () => kurdishSourceFacts.filter((f) => !englishExistingIds.has(f.id)).length,
    [kurdishSourceFacts, englishExistingIds]
  );

  const translatedCount = useMemo(
    () => kurdishSourceFacts.filter((f) => englishExistingIds.has(f.id)).length,
    [kurdishSourceFacts, englishExistingIds]
  );

  const autoFixableDateItems = useMemo(
    () => dateFixPlan.filter((item) => Boolean(item.proposedPatch)),
    [dateFixPlan]
  );

  const handleExportEnglishSnapshot = async () => {
    try {
      const enList =
        englishArchiveFacts.length > 0 ? englishArchiveFacts : await loadEnglishFactsFromCloud();
      const blob = new Blob([JSON.stringify(enList, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kurdistan-history-en-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStudioNotice({
        type: 'ok',
        text: isEn
          ? `Exported ${enList.length} English entries as JSON snapshot.`
          : `${formatDigits(enList.length, language)} بابەتی ئینگلیزی وەک فایلی JSON دابەزێنرا.`,
      });
    } catch (err) {
      setStudioNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to export English snapshot.',
      });
    }
  };

  const handleStudioTranslateOne = async (fact: FactItem) => {
    setStudioNotice(null);
    setTranslatingIds((prev) => ({ ...prev, [fact.id]: true }));
    try {
      const outcome = await translateFactToEnglishDetailed(fact);
      onEnglishIdsAdded([fact.id]);
      setStudioNotice({
        type: 'ok',
        text: outcome.notesExcluded
          ? isEn
            ? `Translated "${fact.name}" → "${outcome.fact.name}". Unrelated pasted additional notes${
                outcome.notesMismatchSubject ? ` (${outcome.notesMismatchSubject})` : ''
              } were automatically omitted.`
            : `بابەتی «${fact.name}» وەرگێڕدرا بۆ ئینگلیزی («${outcome.fact.name}»). تێبینییە زیادە تێکەڵبووەکان${
                outcome.notesMismatchSubject ? ` (${outcome.notesMismatchSubject})` : ''
              } بە خۆکاری لابران.`
          : isEn
          ? `Translated "${fact.name}" → "${outcome.fact.name}" and saved to English archive.`
          : `بابەتی «${fact.name}» وەرگێڕدرا بۆ ئینگلیزی («${outcome.fact.name}») بە هەمان وێنە و پۆینتی نەخشە.`,
      });
    } catch (err) {
      setStudioNotice({
        type: 'err',
        text: formatTranslationError(err, language),
      });
    } finally {
      setTranslatingIds((prev) => {
        const copy = { ...prev };
        delete copy[fact.id];
        return copy;
      });
    }
  };

  const handleBatchTranslateUntranslated = async () => {
    const targets =
      studioFilteredList.length > 0 && studioSearch.trim() === ''
        ? studioFilteredList
        : kurdishSourceFacts.filter((f) => !englishExistingIds.has(f.id));
    if (targets.length === 0 || isBatchRunning) return;
    stopBatchRef.current = false;
    setIsBatchRunning(true);
    setStudioNotice(null);
    setBatchProgress({
      completed: 0,
      total: targets.length,
      currentName: targets[0].name,
      succeeded: [],
      failed: [],
      notesExcludedCount: 0,
    });

    const summary = await translateFactsBatchToEnglish(
      targets,
      (prog) => {
        setBatchProgress(prog);
        if (prog.succeeded.length > 0) {
          onEnglishIdsAdded(prog.succeeded.map((s) => s.id));
        }
      },
      () => stopBatchRef.current
    );

    setIsBatchRunning(false);
    if (summary.quotaExceeded) {
      setStudioNotice({
        type: 'err',
        text: isEn
          ? `Batch paused after ${summary.succeeded.length} translations: Free Tier daily AI quota was reached. Select a billing-enabled Gemini API key in Settings > Secrets to continue, or try again tomorrow.`
          : `وەرگێڕانی بەکۆمەڵ دوای ${formatDigits(summary.succeeded.length, language)} بابەت وەستێنرا چونکە سنووری ڕۆژانەی پلانی خۆڕایی (Free Tier) پڕبووەوە. بۆ بەردەوامبوون کلیلی Gemini API ی خاوەن Billing لە Settings > Secrets هەڵبژێرە یان سبەینێ هەوڵ بدەرەوە.`,
      });
      return;
    }
    setStudioNotice({
      type: summary.failed.length === 0 ? 'ok' : 'err',
      text: isEn
        ? `Batch finished: ${summary.succeeded.length} translated, ${summary.failed.length} failed.${
            summary.notesExcludedCount > 0
              ? ` (${summary.notesExcludedCount} unrelated pasted notes excluded automatically)`
              : ''
          }`
        : `وەرگێڕانی بەکۆمەڵ تەواو بوو: ${formatDigits(summary.succeeded.length, language)} سەرکەوتوو، ${formatDigits(summary.failed.length, language)} سەرنەکەوت.${
            summary.notesExcludedCount > 0
              ? ` (${formatDigits(summary.notesExcludedCount, language)} تێبینیی تێکەڵبوو بە خۆکاری لابران)`
              : ''
          }`,
    });
  };

  const handleCleanMismatchedNotes = async () => {
    if (isCleaningMismatches || mismatchedNotesList.length === 0) return;
    setIsCleaningMismatches(true);
    setStudioNotice(null);
    try {
      const cleanedIds = new Set<number>();
      for (const item of mismatchedNotesList) {
        await saveNotesToCloud(item.fact.id, '', item.fact, 'ckb');
        cleanedIds.add(item.fact.id);
      }
      setKurdishSourceFacts((prev) =>
        prev.map((f) => (cleanedIds.has(f.id) ? { ...f, additionalNotes: '' } : f))
      );
      setStudioNotice({
        type: 'ok',
        text: isEn
          ? `Cleaned ${cleanedIds.size} entries with mismatched duplicate additional notes in the Kurdish archive.`
          : `${formatDigits(cleanedIds.size, language)} بابەت کە تێبینیی زیادەی بابەتێکی تری پێوە لکابوو لە ئەرشیفی کوردیدا پاککرانەوە.`,
      });
    } catch (err) {
      setStudioNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to clean mismatched notes',
      });
    } finally {
      setIsCleaningMismatches(false);
    }
  };

  const handleApplyLocationFixes = async () => {
    if (isFixingLocations || locationFixPlan.length === 0) return;
    setIsFixingLocations(true);
    setLocationFixNotice(null);
    const total = locationFixPlan.length;
    setLocationFixProgress({ completed: 0, total });

    const updatedFacts: FactItem[] = [];
    let failedCount = 0;
    let firstErrorMsg = '';
    const BATCH_SIZE = 6;

    try {
      for (let i = 0; i < locationFixPlan.length; i += BATCH_SIZE) {
        const chunk = locationFixPlan.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(
          chunk.map((item) =>
            updateFactLocationInCloud(
              item.fact,
              item.newLat,
              item.newLng,
              item.provinceId,
              language
            )
          )
        );
        results.forEach((res) => {
          if (res.status === 'fulfilled') {
            updatedFacts.push(res.value);
          } else {
            failedCount += 1;
            if (!firstErrorMsg) {
              firstErrorMsg = res.reason instanceof Error ? res.reason.message : String(res.reason || '');
            }
          }
        });
        setLocationFixProgress({
          completed: Math.min(i + chunk.length, total),
          total,
        });
      }

      if (updatedFacts.length > 0) {
        onFactsLocationsFixed?.(updatedFacts);
      }

      if (failedCount === 0) {
        setLocationFixPlan([]);
        setLocationFixNotice({
          type: 'ok',
          text: isEn
            ? `Successfully dispersed and saved ${updatedFacts.length} overlapping map pins across province boundaries (synced to both languages).`
            : `${formatDigits(updatedFacts.length, language)} خاڵی تێکەڵبوو بە سەرکەوتوویی پەرت کرانە ناو سنووری پارێزگاکانیان و لە هەردوو زمانەکەدا پاشەکەوت کران ✓`,
        });
      } else {
        setLocationFixPlan((prev) =>
          prev.filter((item) => !updatedFacts.some((u) => u.id === item.fact.id))
        );
        setLocationFixNotice({
          type: 'err',
          text: isEn
            ? `Updated ${updatedFacts.length} locations, ${failedCount} failed${firstErrorMsg ? `: ${firstErrorMsg}` : '.'}`
            : `${formatDigits(updatedFacts.length, language)} شوێن چاک کران، بەڵام ${formatDigits(failedCount, language)} سەرنەکەوت${firstErrorMsg ? `: ${firstErrorMsg}` : '.'}`,
        });
      }
    } finally {
      setIsFixingLocations(false);
    }
  };

  const handleApplyDateFixes = async () => {
    const ckbTargets = dateFixPlan.filter((item) => Boolean(item.proposedPatch));
    const total = ckbTargets.length + dateFixEnOnlyItems.length;
    if (isFixingDates || total === 0) return;

    setIsFixingDates(true);
    setDateFixNotice(null);
    setDateFixProgress({ completed: 0, total });

    const savedCkb: FactItem[] = [];
    const savedEn: FactItem[] = [];
    const succeededCkbIds = new Set<number>();
    const succeededEnOnlyIds = new Set<number>();
    let failedCount = 0;
    let firstErrorMsg = '';
    const BATCH_SIZE = 5;

    try {
      for (let i = 0; i < ckbTargets.length; i += BATCH_SIZE) {
        const chunk = ckbTargets.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(
          chunk.map(async (item) => {
            const patch = item.proposedPatch!;
            const updatedCkb: FactItem = {
              ...item.fact,
              ...patch,
              year: item.proposedLabelCkb || patch.year || item.fact.year,
              century:
                patch.timeSpanType === 'century_range' && patch.startCentury
                  ? formatKurdishCenturyRange(
                      patch.startCentury,
                      Boolean(patch.startCenturyBC ?? patch.isBC),
                      patch.endCentury || patch.startCentury,
                      Boolean(patch.endCenturyBC ?? patch.startCenturyBC ?? patch.isBC),
                      true,
                      'ckb'
                    )
                  : patch.startCentury
                  ? formatKurdishCentury(
                      patch.startCentury,
                      Boolean(patch.startCenturyBC ?? patch.isBC),
                      true,
                      'ckb'
                    )
                  : patch.century || item.fact.century,
            };
            await saveFactToCloud(updatedCkb, 'ckb');
            savedCkb.push(updatedCkb);
            succeededCkbIds.add(updatedCkb.id);

            const enMatch = dateFixEnCounterparts.get(item.fact.id);
            if (enMatch) {
              const enUpdated: FactItem = {
                ...enMatch,
                timeSpanType: updatedCkb.timeSpanType,
                startYear: updatedCkb.startYear,
                endYear: updatedCkb.endYear,
                isBC: updatedCkb.isBC,
                startCentury: updatedCkb.startCentury,
                startCenturyBC: updatedCkb.startCenturyBC,
                endCentury: updatedCkb.endCentury,
                endCenturyBC: updatedCkb.endCenturyBC,
                centuryNumber: updatedCkb.centuryNumber,
                year: item.proposedLabelEn || enMatch.year,
                century:
                  updatedCkb.timeSpanType === 'century_range' && updatedCkb.startCentury
                    ? formatKurdishCenturyRange(
                        updatedCkb.startCentury,
                        Boolean(updatedCkb.startCenturyBC ?? updatedCkb.isBC),
                        updatedCkb.endCentury || updatedCkb.startCentury,
                        Boolean(updatedCkb.endCenturyBC ?? updatedCkb.startCenturyBC ?? updatedCkb.isBC),
                        true,
                        'en'
                      )
                    : updatedCkb.startCentury
                    ? formatKurdishCentury(
                        updatedCkb.startCentury,
                        Boolean(updatedCkb.startCenturyBC ?? updatedCkb.isBC),
                        true,
                        'en'
                      )
                    : enMatch.century,
              };
              await saveFactToCloud(enUpdated, 'en');
              savedEn.push(enUpdated);
            }
          })
        );
        results.forEach((res) => {
          if (res.status === 'rejected') {
            failedCount += 1;
            if (!firstErrorMsg) {
              firstErrorMsg = res.reason instanceof Error ? res.reason.message : String(res.reason || '');
            }
          }
        });
        setDateFixProgress({
          completed: Math.min(i + chunk.length, total),
          total,
        });
      }

      for (let i = 0; i < dateFixEnOnlyItems.length; i += BATCH_SIZE) {
        const chunk = dateFixEnOnlyItems.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(
          chunk.map(async (item) => {
            const reconciled = reconcileFactCenturyFields(
              { ...item.fact, ...item.proposedPatch },
              'en'
            ).fact;
            await saveFactToCloud(reconciled, 'en');
            savedEn.push(reconciled);
            succeededEnOnlyIds.add(reconciled.id);
          })
        );
        results.forEach((res) => {
          if (res.status === 'rejected') {
            failedCount += 1;
            if (!firstErrorMsg) {
              firstErrorMsg = res.reason instanceof Error ? res.reason.message : String(res.reason || '');
            }
          }
        });
        setDateFixProgress({
          completed: Math.min(ckbTargets.length + i + chunk.length, total),
          total,
        });
      }

      const activeLangSaved = language === 'en' ? savedEn : savedCkb;
      if (activeLangSaved.length > 0) {
        onFactsDatesFixed?.(activeLangSaved);
      }

      setDateFixPlan((prev) => prev.filter((p) => !succeededCkbIds.has(p.fact.id)));
      setDateFixEnOnlyItems((prev) => prev.filter((p) => !succeededEnOnlyIds.has(p.fact.id)));

      if (failedCount === 0) {
        setDateFixNotice({
          type: 'ok',
          text: isEn
            ? `Successfully repaired ${savedCkb.length} Kurdish and ${savedEn.length} English date records in Firestore ✓`
            : `${formatDigits(savedCkb.length, language)} بابەتی کوردی و ${formatDigits(savedEn.length, language)} بابەتی ئینگلیزی بە سەرکەوتوویی چاک کرانەوە و پاشەکەوت کران ✓`,
        });
      } else {
        setDateFixNotice({
          type: 'err',
          text: isEn
            ? `Repaired ${savedCkb.length} entries, ${failedCount} failed${firstErrorMsg ? `: ${firstErrorMsg}` : '.'}`
            : `${formatDigits(savedCkb.length, language)} بابەت چاک کران، بەڵام ${formatDigits(failedCount, language)} سەرنەکەوت${firstErrorMsg ? `: ${firstErrorMsg}` : '.'}`,
        });
      }
    } finally {
      setIsFixingDates(false);
    }
  };

  if (!activeModal) return null;

  return (
    <>
      {activeModal === 'ai' && (
        <div
          className="fixed inset-0 z-[2000] flex items-center justify-center p-2.5 sm:p-4 bg-black/75 animate-fade-in"
          onClick={() => !isBatchRunning && onClose()}
        >
          <div
            dir={dir}
            className={`relative w-full max-w-4xl max-h-[90dvh] flex flex-col rounded-3xl border overflow-hidden text-start ${
              isDark
                ? 'bg-[#070b16] border-indigo-500/40 text-slate-100 shadow-[0_25px_80px_rgba(0,0,0,0.95)]'
                : 'bg-white border-indigo-300 text-slate-900 shadow-2xl'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`p-4 sm:p-5 border-b flex items-center justify-between gap-3 ${
                isDark
                  ? 'border-white/10 bg-gradient-to-r from-indigo-950/60 via-[#0b1022] to-[#070b16]'
                  : 'border-slate-200 bg-gradient-to-r from-indigo-50 via-white to-slate-50'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${
                    isDark
                      ? 'bg-indigo-500/20 border-indigo-400/40 text-indigo-300'
                      : 'bg-indigo-100 border-indigo-300 text-indigo-700'
                  }`}
                >
                  <Languages className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className={`text-sm sm:text-base font-black font-heading truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {isEn
                      ? 'AI Kurdish → English Translator Studio'
                      : 'ستۆدیۆی وەرگێڕانی زیرەکی (کوردی → ئینگلیزی)'}
                  </h3>
                  <p className={`text-[11px] leading-snug ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {isEn
                      ? 'Translates Kurdish historical topics into the independent English dataset (`facts_en`) while keeping exact map coordinates, boundaries, and image URLs.'
                      : 'هەموو دەقەکانی بابەتە کوردییەکان بە زیرەکی دەستکرد دەکاتە ئینگلیزی و بە هەمان وێنە و پۆینتی نەخشە لە داتابەیسی سەربەخۆی ئینگلیزی تۆماری دەکات.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isBatchRunning}
                onClick={onClose}
                className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer disabled:opacity-40 transition-colors ${
                  isDark
                    ? 'bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white border-white/10'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border-slate-300'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`p-3 sm:p-4 border-b space-y-3 ${
                isDark ? 'border-white/10 bg-[#0a0f1d]' : 'border-slate-200 bg-slate-50'
              }`}
            >
              {kurdishSourceFacts.length > 0 && (
                <div
                  className={`p-2.5 rounded-2xl border space-y-1.5 ${
                    isDark ? 'bg-white/[0.03] border-white/10' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className={`font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                      {isEn
                        ? 'Knowledge Base Coverage (ckb → en)'
                        : 'ڕێژەی وەرگێڕان لە بنکەی کوردییەوە (ckb → en)'}
                    </span>
                    <span className={`font-mono font-bold ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                      {formatDigits(translatedCount, language)} / {formatDigits(kurdishSourceFacts.length, language)} (
                      {formatDigits(Math.round((translatedCount / kurdishSourceFacts.length) * 100), language)}%)
                    </span>
                  </div>
                  <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-slate-200'}`}>
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-sky-500 transition-[width] duration-300"
                      style={{ width: `${Math.round((translatedCount / kurdishSourceFacts.length) * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                      isDark
                        ? 'bg-amber-500/20 text-amber-300 border-amber-400/35'
                        : 'bg-amber-100 text-amber-900 border-amber-300'
                    }`}
                  >
                    {isEn ? 'Untranslated Topics' : 'بابەتە وەرگێڕان نەکراوەکان'} ({formatDigits(untranslatedCount, language)})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setStudioSortMode((prev) => (prev === 'priority' ? 'chronological' : 'priority'))
                    }
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                      studioSortMode === 'priority'
                        ? isDark
                          ? 'bg-sky-500/20 text-sky-300 border-sky-400/40'
                          : 'bg-sky-100 text-sky-800 border-sky-300'
                        : isDark
                        ? 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {studioSortMode === 'priority'
                      ? isEn ? 'Sort: Priority First' : 'ڕیزکردن: ئەولەوییەت'
                      : isEn ? 'Sort: Chronological' : 'ڕیزکردن: مێژوویی'}
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    disabled={studioLoading || translatedCount === 0}
                    onClick={handleExportEnglishSnapshot}
                    className={`px-3 py-2 rounded-xl border font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40 transition-colors ${
                      isDark
                        ? 'bg-white/5 hover:bg-white/10 text-slate-200 border-white/15'
                        : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
                    }`}
                    title={isEn ? 'Download translated English entries as JSON snapshot' : 'داگرتنی داتای ئینگلیزی وەک فایلی JSON'}
                  >
                    <Download className={`w-3.5 h-3.5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} />
                    <span>{isEn ? 'Export EN JSON' : 'داگرتنی EN JSON'}</span>
                  </button>

                  {isBatchRunning ? (
                    <button
                      type="button"
                      onClick={() => {
                        stopBatchRef.current = true;
                      }}
                      className="preserve-contrast px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>{isEn ? 'Stop Batch' : 'وەستاندنی پرۆسە'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={studioLoading || untranslatedCount === 0}
                      onClick={handleBatchTranslateUntranslated}
                      className="preserve-contrast px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-40 text-white font-extrabold text-xs flex items-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {isEn
                          ? `Translate All Untranslated (${untranslatedCount})`
                          : `وەرگێڕانی هەموو نەکراوەکان (${formatDigits(untranslatedCount, language)})`}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="relative">
                <Search className={`w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
                <input
                  type="text"
                  value={studioSearch}
                  onChange={(e) => setStudioSearch(e.target.value)}
                  placeholder={isEn ? 'Filter Kurdish topics by title or place...' : 'گەڕان لە ناوی بابەتە کوردییەکاندا...'}
                  className={`w-full ps-9 pe-8 py-2 rounded-xl border text-xs focus:outline-none focus:border-indigo-500 ${
                    isDark
                      ? 'bg-white/5 border-white/10 text-white placeholder:text-slate-500'
                      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-500'
                  }`}
                />
                {studioSearch && (
                  <button
                    type="button"
                    onClick={() => setStudioSearch('')}
                    className={`absolute end-2.5 top-1/2 -translate-y-1/2 cursor-pointer ${
                      isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {batchProgress && (
                <div
                  className={`p-3 rounded-2xl border space-y-2 ${
                    isDark ? 'bg-indigo-950/50 border-indigo-400/30' : 'bg-indigo-50 border-indigo-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-bold truncate ${isDark ? 'text-indigo-200' : 'text-indigo-900'}`}>
                      {isBatchRunning
                        ? `${isEn ? 'Translating:' : 'خەریکی وەرگێڕان:'} ${batchProgress.currentName}`
                        : (isEn ? 'Batch translation finished' : 'پرۆسەی وەرگێڕانی بەکۆمەڵ تەواوبوو')}
                    </span>
                    <span className={`font-mono font-bold shrink-0 ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                      {formatDigits(batchProgress.completed, language)} / {formatDigits(batchProgress.total, language)}
                    </span>
                  </div>
                  <div className={`w-full h-2 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-indigo-200/70'}`}>
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 via-violet-500 to-amber-500 transition-[width] duration-300"
                      style={{
                        width: `${batchProgress.total > 0 ? Math.round((batchProgress.completed / batchProgress.total) * 100) : 0}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center gap-4 text-[11px] font-mono font-bold">
                    <span className={isDark ? 'text-emerald-400' : 'text-emerald-700'}>
                      ✓ {formatDigits(batchProgress.succeeded.length, language)} {isEn ? 'succeeded' : 'سەرکەوتوو'}
                    </span>
                    {batchProgress.failed.length > 0 && (
                      <span className={isDark ? 'text-rose-400' : 'text-rose-700'}>
                        ✕ {formatDigits(batchProgress.failed.length, language)} {isEn ? 'failed' : 'هەڵە'}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {mismatchedNotesList.length > 0 && (
                <div
                  className={`p-3 rounded-2xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
                    isDark
                      ? 'bg-amber-500/15 border-amber-400/45 text-amber-100'
                      : 'bg-amber-50 border-amber-300 text-amber-950'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <AlertCircle className={`w-4 h-4 shrink-0 mt-0.5 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
                    <div className="space-y-0.5 min-w-0">
                      <p className={`font-bold ${isDark ? 'text-amber-200' : 'text-amber-900'}`}>
                        {isEn
                          ? `${mismatchedNotesList.length} Kurdish entries have mismatched duplicate additional notes from other topics`
                          : `${formatDigits(mismatchedNotesList.length, language)} بابەتی کوردی تێبینیی زیادەی بابەتێکی تریان پێوە لکاوە (لەوانە: ${mismatchedNotesList
                              .slice(0, 3)
                              .map((m) => `«${m.fact.name}»`)
                              .join('، ')})`}
                      </p>
                      <p className={`text-[11px] ${isDark ? 'text-amber-200/80' : 'text-amber-800'}`}>
                        {isEn
                          ? 'AI translation now excludes them automatically, or click to clean them from the Kurdish entries.'
                          : 'وەرگێڕانی AI بە خۆکاری لایاندەبات، یان دەتوانیت لێرەوە لە ئەرشیفە کوردییەکەشدا پاکیان بکەیتەوە.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isCleaningMismatches || isBatchRunning}
                    onClick={handleCleanMismatchedNotes}
                    className="preserve-contrast px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                  >
                    {isCleaningMismatches ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isCleaningMismatches
                        ? isEn ? 'Cleaning...' : 'خەریکی پاککردنەوە...'
                        : isEn ? 'Clean Mismatched Notes' : 'پاککردنەوەی تێبینییە تێکەڵبووەکان'}
                    </span>
                  </button>
                </div>
              )}

              {studioNotice && (
                <div
                  className={`p-2.5 px-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
                    studioNotice.type === 'ok'
                      ? isDark
                        ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : isDark
                      ? 'bg-rose-500/15 border-rose-400/30 text-rose-200'
                      : 'bg-rose-50 border-rose-300 text-rose-900'
                  }`}
                >
                  {studioNotice.type === 'ok' ? (
                    <Check className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} />
                  ) : (
                    <AlertCircle className={`w-4 h-4 shrink-0 ${isDark ? 'text-rose-400' : 'text-rose-700'}`} />
                  )}
                  <span>{studioNotice.text}</span>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 custom-scrollbar">
              {studioLoading ? (
                <div className={`py-16 flex flex-col items-center justify-center gap-3 text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  <Loader2 className={`w-7 h-7 animate-spin ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                  <span>{isEn ? 'Loading Kurdish & English archives...' : 'بارکردنی بابەتە کوردی و ئینگلیزییەکان...'}</span>
                </div>
              ) : studioFilteredList.length === 0 ? (
                <div className={`py-16 text-center text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {untranslatedCount === 0
                    ? (isEn ? 'All historical topics have already been translated.' : 'هەموو بابەتەکان پێشتر وەرگێڕانیان بۆ کراوە.')
                    : (isEn ? 'No matching untranslated topics.' : 'هیچ بابەتێکی وەرگێڕان نەکراو لەم گەڕانەدا نییە.')}
                </div>
              ) : (
                studioFilteredList.map((src) => {
                  const isBusy = !!translatingIds[src.id];
                  const thumb = getFactDisplayImage(src);

                  return (
                    <div
                      key={src.id}
                      className={`p-2.5 sm:p-3 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${
                        isDark
                          ? 'bg-white/[0.03] hover:bg-white/[0.06] border-white/10'
                          : 'bg-slate-50 hover:bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div
                          className={`w-11 h-11 rounded-xl overflow-hidden border shrink-0 flex items-center justify-center ${
                            isDark ? 'bg-slate-900 border-white/10' : 'bg-slate-200 border-slate-300'
                          }`}
                        >
                          {thumb ? (
                            <img
                              src={getOptimizedImageUrl(thumb, 'thumb')}
                              alt={src.name}
                              className="w-full h-full object-cover"
                              loading="lazy"
                              decoding="async"
                            />
                          ) : (
                            <MapPin className={`w-4 h-4 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-xs sm:text-sm font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`} dir="rtl">
                              {src.name}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                                isDark
                                  ? 'bg-amber-500/20 text-amber-300 border-amber-400/30'
                                  : 'bg-amber-100 text-amber-900 border-amber-300'
                              }`}
                            >
                              {isEn ? 'Pending' : 'وەرگێڕان نەکراوە'}
                            </span>
                            {linkedByEnFactIds.has(src.id) && (
                              <span
                                className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                                  isDark
                                    ? 'bg-sky-500/20 text-sky-300 border-sky-400/40'
                                    : 'bg-sky-100 text-sky-800 border-sky-300'
                                }`}
                              >
                                {isEn ? 'Linked in EN' : 'لینکراوە لە ئینگلیزیدا'}
                              </span>
                            )}
                            {mismatchOwnerById.get(src.id) && (
                              <span
                                className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                                  isDark
                                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                                    : 'bg-amber-100 text-amber-900 border-amber-300'
                                }`}
                              >
                                {isEn
                                  ? `Mismatched notes (${mismatchOwnerById.get(src.id)?.name})`
                                  : `تێبینیی «${mismatchOwnerById.get(src.id)?.name}» تێکەڵبووە`}
                              </span>
                            )}
                          </div>
                          <div className={`flex items-center gap-2 text-[10px] mt-0.5 truncate ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                            {src.year && <span className={`font-mono font-bold ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>{src.year}</span>}
                            <span className="font-mono" dir="ltr">
                              ({src.lat.toFixed(2)}, {src.lng.toFixed(2)})
                            </span>
                            {thumb && (
                              <span className={`flex items-center gap-0.5 font-medium ${isDark ? 'text-emerald-400/90' : 'text-emerald-700'}`}>
                                <ImageIcon className="w-2.5 h-2.5" />
                                <span>{isEn ? 'Image kept' : 'وێنە پارێزراو'}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isBusy || isBatchRunning}
                        onClick={() => handleStudioTranslateOne(src)}
                        className="preserve-contrast px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors disabled:opacity-50 bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm"
                      >
                        {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Languages className="w-3.5 h-3.5" />}
                        <span>
                          {isBusy
                            ? (isEn ? 'Translating...' : 'وەرگێڕان...')
                            : (isEn ? 'Translate to English (AI)' : 'وەرگێڕان بۆ ئینگلیزی')}
                        </span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {activeModal === 'locations' && (
        <div
          className="fixed inset-0 z-[2000] flex items-center justify-center p-2.5 sm:p-4 bg-black/75 animate-fade-in"
          onClick={() => !isFixingLocations && onClose()}
        >
          <div
            dir={dir}
            className={`relative w-full max-w-3xl max-h-[88dvh] flex flex-col rounded-3xl border overflow-hidden text-start ${
              isDark
                ? 'bg-[#070b16] border-emerald-500/40 text-slate-100 shadow-[0_25px_80px_rgba(0,0,0,0.95)]'
                : 'bg-white border-emerald-300 text-slate-900 shadow-2xl'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`p-4 sm:p-5 border-b flex items-center justify-between gap-3 ${
                isDark
                  ? 'border-white/10 bg-gradient-to-r from-emerald-950/60 via-[#0b1022] to-[#070b16]'
                  : 'border-slate-200 bg-gradient-to-r from-emerald-50 via-white to-slate-50'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${
                    isDark
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                      : 'bg-emerald-100 border-emerald-300 text-emerald-700'
                  }`}
                >
                  <Shuffle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className={`text-sm sm:text-base font-black font-heading truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {isEn ? 'Fix Overlapping Map Locations' : 'چاکسازی لۆکەیشن و پەرتکردنی خاڵەکان'}
                  </h3>
                  <p className={`text-[11px] leading-snug ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {isEn
                      ? 'Detects pins stacked on the same spot and scatters them evenly inside their province boundaries across both languages.'
                      : 'ئەو خاڵانەی لەسەر هەمان پۆوتان کەوتوونەتە سەر یەک دەدۆزێتەوە و بەسەر پانتایی نێو سنووری پارێزگاکانیاندا پەرتیان دەکات.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isFixingLocations}
                onClick={onClose}
                className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer disabled:opacity-40 transition-colors ${
                  isDark
                    ? 'bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white border-white/10'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border-slate-300'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`p-3 sm:p-4 border-b space-y-3 ${
                isDark ? 'border-white/10 bg-[#0a0f1d]' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <span
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    locationFixPlan.length > 0
                      ? isDark
                        ? 'bg-amber-500/20 text-amber-300 border-amber-400/35'
                        : 'bg-amber-100 text-amber-900 border-amber-300'
                      : isDark
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35'
                      : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                  }`}
                >
                  {locationFixPlan.length > 0
                    ? isEn
                      ? `${locationFixPlan.length} overlapping entries found`
                      : `${formatDigits(locationFixPlan.length, language)} خاڵی تێکەڵبوو دۆزرایەوە`
                    : isEn
                    ? '0 overlapping pins'
                    : 'هیچ خاڵێکی تێکەڵبوو نەماوە'}
                </span>

                {locationFixPlan.length > 0 && (
                  <button
                    type="button"
                    disabled={isFixingLocations}
                    onClick={handleApplyLocationFixes}
                    className="preserve-contrast px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white font-extrabold text-xs flex items-center gap-1.5 cursor-pointer shadow-md transition-colors"
                  >
                    {isFixingLocations ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    <span>
                      {isFixingLocations
                        ? isEn ? 'Dispersing & Saving...' : 'خەریکی چاکسازی و پاشەکەوت...'
                        : isEn
                        ? `Disperse & Save All (${locationFixPlan.length})`
                        : `چاکسازیکردن و پاشەکەوت (${formatDigits(locationFixPlan.length, language)})`}
                    </span>
                  </button>
                )}
              </div>

              {isFixingLocations && locationFixProgress.total > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono font-bold">
                    <span className={isDark ? 'text-emerald-300' : 'text-emerald-800'}>
                      {isEn ? 'Updating Firestore coordinates...' : 'نوێکردنەوەی پۆوتانەکان لە بنکەی داتادا...'}
                    </span>
                    <span className={isDark ? 'text-amber-300' : 'text-amber-800'}>
                      {formatDigits(locationFixProgress.completed, language)} / {formatDigits(locationFixProgress.total, language)}
                    </span>
                  </div>
                  <div className={`w-full h-2 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-slate-200'}`}>
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-[width] duration-200"
                      style={{
                        width: `${Math.round((locationFixProgress.completed / locationFixProgress.total) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {locationFixNotice && (
                <div
                  className={`p-2.5 px-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
                    locationFixNotice.type === 'ok'
                      ? isDark
                        ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : isDark
                      ? 'bg-rose-500/15 border-rose-400/30 text-rose-200'
                      : 'bg-rose-50 border-rose-300 text-rose-900'
                  }`}
                >
                  {locationFixNotice.type === 'ok' ? (
                    <Check className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} />
                  ) : (
                    <AlertCircle className={`w-4 h-4 shrink-0 ${isDark ? 'text-rose-400' : 'text-rose-700'}`} />
                  )}
                  <span>{locationFixNotice.text}</span>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 custom-scrollbar">
              {locationFixPlan.length === 0 ? (
                <div className={`py-14 flex flex-col items-center justify-center text-center gap-2.5 text-xs ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center ${
                    isDark ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-400' : 'bg-emerald-100 border-emerald-300 text-emerald-700'
                  }`}>
                    <Check className="w-6 h-6" />
                  </div>
                  <p className="font-bold text-sm">
                    {isEn ? 'All points are cleanly separated!' : 'هەموو خاڵەکان لەسەر نەخشە جیاکراونەتەوە و ڕێکن!'}
                  </p>
                  <p className={`max-w-md text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {isEn ? 'No two entries share overlapping coordinates within the same area.' : 'هیچ دوو بابەتێک لەسەر هەمان شوێن بەسەر یەکدا نەکەوتوون.'}
                  </p>
                </div>
              ) : (
                locationFixPlan.map((item) => (
                  <div
                    key={item.fact.id}
                    className={`p-2.5 sm:p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2.5 ${
                      isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs sm:text-sm font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {item.fact.name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                            isDark
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                              : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          }`}
                        >
                          {isEn ? item.provinceNameEn : item.provinceNameCkb}
                        </span>
                      </div>
                      <div className={`text-[10px] font-mono flex items-center gap-2 flex-wrap ${isDark ? 'text-slate-400' : 'text-slate-600'}`} dir="ltr">
                        <span className={isDark ? 'text-rose-300/90' : 'text-rose-700'}>
                          {item.oldLat.toFixed(4)}, {item.oldLng.toFixed(4)}
                        </span>
                        <span>→</span>
                        <span className={isDark ? 'text-emerald-300 font-bold' : 'text-emerald-700 font-bold'}>
                          {item.newLat.toFixed(4)}, {item.newLng.toFixed(4)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeModal === 'dates' && (
        <div
          className="fixed inset-0 z-[2000] flex items-center justify-center p-2.5 sm:p-4 bg-black/75 animate-fade-in"
          onClick={() => !isFixingDates && onClose()}
        >
          <div
            dir={dir}
            className={`relative w-full max-w-3xl max-h-[88dvh] flex flex-col rounded-3xl border overflow-hidden text-start ${
              isDark
                ? 'bg-[#070b16] border-amber-500/40 text-slate-100 shadow-[0_25px_80px_rgba(0,0,0,0.95)]'
                : 'bg-white border-amber-300 text-slate-900 shadow-2xl'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`p-4 sm:p-5 border-b flex items-center justify-between gap-3 ${
                isDark
                  ? 'border-white/10 bg-gradient-to-r from-amber-950/60 via-[#0b1022] to-[#070b16]'
                  : 'border-slate-200 bg-gradient-to-r from-amber-50 via-white to-slate-50'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${
                    isDark
                      ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                      : 'bg-amber-100 border-amber-300 text-amber-800'
                  }`}
                >
                  <Calendar className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className={`text-sm sm:text-base font-black font-heading truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {isEn ? 'Repair Corrupted Centuries & 1 CE Dates' : 'چاکسازیکردنی سەدە و مێژووە تێکچووەکان'}
                  </h3>
                  <p className={`text-[11px] leading-snug ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {isEn
                      ? 'Finds entries corrupted to 1 CE or holding hidden startCentury=1 fields and restores them from real centuries, counterpart translations, and text cues.'
                      : 'ئەو بابەتانە دەدۆزێتەوە کە بوونەتە ١ی زایینی یان زانیاریی سەدەیان تێکچووە و لە دەق و ئەرشیفی هاوتاوە چاکیان دەکاتەوە.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isFixingDates}
                onClick={onClose}
                className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer disabled:opacity-40 transition-colors ${
                  isDark
                    ? 'bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white border-white/10'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border-slate-300'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`p-3 sm:p-4 border-b space-y-3 ${
                isDark ? 'border-white/10 bg-[#0a0f1d]' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <span
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    autoFixableDateItems.length + dateFixEnOnlyItems.length > 0
                      ? isDark
                        ? 'bg-amber-500/20 text-amber-300 border-amber-400/35'
                        : 'bg-amber-100 text-amber-900 border-amber-300'
                      : isDark
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35'
                      : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                  }`}
                >
                  {isEn
                    ? `${autoFixableDateItems.length + dateFixEnOnlyItems.length} auto-fixable · ${dateFixPlan.length - autoFixableDateItems.length} manual`
                    : `${formatDigits(autoFixableDateItems.length + dateFixEnOnlyItems.length, language)} ئامادە بۆ چاکسازی خۆکار · ${formatDigits(dateFixPlan.length - autoFixableDateItems.length, language)} دەستی`}
                </span>

                {autoFixableDateItems.length + dateFixEnOnlyItems.length > 0 && (
                  <button
                    type="button"
                    disabled={isFixingDates || isLoadingDateAudit}
                    onClick={handleApplyDateFixes}
                    className="preserve-contrast px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer shadow-md transition-colors"
                  >
                    {isFixingDates ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    <span>
                      {isFixingDates
                        ? isEn ? 'Repairing & Saving...' : 'خەریکی چاکسازی و پاشەکەوت...'
                        : isEn
                        ? `Repair & Save All (${autoFixableDateItems.length + dateFixEnOnlyItems.length})`
                        : `چاکسازیکردنی هەمووی (${formatDigits(autoFixableDateItems.length + dateFixEnOnlyItems.length, language)})`}
                    </span>
                  </button>
                )}
              </div>

              {isFixingDates && dateFixProgress.total > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono font-bold">
                    <span className={isDark ? 'text-amber-300' : 'text-amber-800'}>
                      {isEn ? 'Saving repaired dates to Firestore...' : 'پاشەکەوتکردنی سەدە چاککراوەکان لە بنکەی داتادا...'}
                    </span>
                    <span className={isDark ? 'text-emerald-300' : 'text-emerald-800'}>
                      {formatDigits(dateFixProgress.completed, language)} / {formatDigits(dateFixProgress.total, language)}
                    </span>
                  </div>
                  <div className={`w-full h-2 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-slate-200'}`}>
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-[width] duration-200"
                      style={{
                        width: `${Math.round((dateFixProgress.completed / dateFixProgress.total) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {dateFixNotice && (
                <div
                  className={`p-2.5 px-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
                    dateFixNotice.type === 'ok'
                      ? isDark
                        ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : isDark
                      ? 'bg-rose-500/15 border-rose-400/30 text-rose-200'
                      : 'bg-rose-50 border-rose-300 text-rose-900'
                  }`}
                >
                  {dateFixNotice.type === 'ok' ? (
                    <Check className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} />
                  ) : (
                    <AlertCircle className={`w-4 h-4 shrink-0 ${isDark ? 'text-rose-400' : 'text-rose-700'}`} />
                  )}
                  <span>{dateFixNotice.text}</span>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 custom-scrollbar">
              {isLoadingDateAudit ? (
                <div className={`py-14 flex flex-col items-center justify-center gap-3 text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  <Loader2 className={`w-7 h-7 animate-spin ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
                  <span>{isEn ? 'Auditing Kurdish & English archives...' : 'پشکنینی هەردوو ئەرشیفی کوردی و ئینگلیزی...'}</span>
                </div>
              ) : dateFixPlan.length === 0 && dateFixEnOnlyItems.length === 0 ? (
                <div className={`py-14 flex flex-col items-center justify-center text-center gap-2.5 text-xs ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center ${
                    isDark ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-400' : 'bg-emerald-100 border-emerald-300 text-emerald-700'
                  }`}>
                    <Check className="w-6 h-6" />
                  </div>
                  <p className="font-bold text-sm">
                    {isEn ? 'All dates & centuries are clean!' : 'هەموو سەدە و مێژووەکان ڕێکن و بێ کێشەن!'}
                  </p>
                </div>
              ) : (
                <>
                  {dateFixPlan.map((item) => (
                    <div
                      key={item.fact.id}
                      className={`p-2.5 sm:p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2.5 ${
                        item.confidence === 'manual'
                          ? isDark
                            ? 'bg-rose-500/10 border-rose-400/35'
                            : 'bg-rose-50 border-rose-300'
                          : isDark
                          ? 'bg-white/[0.03] border-white/10'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-xs sm:text-sm font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {item.fact.name}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                              item.confidence === 'exact'
                                ? isDark
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                                  : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : item.confidence === 'suggested'
                                ? isDark
                                  ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                                  : 'bg-amber-100 text-amber-800 border-amber-300'
                                : isDark
                                ? 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                                : 'bg-rose-100 text-rose-800 border-rose-300'
                            }`}
                          >
                            {item.confidence === 'exact'
                              ? isEn ? 'Exact' : 'دڵنیا'
                              : item.confidence === 'suggested'
                              ? isEn ? 'Suggested' : 'پێشنیارکراو'
                              : isEn ? 'Needs Edit' : 'پێویستی بە دەستکارییە'}
                          </span>
                        </div>
                        <div className={`text-[11px] flex items-center gap-2 flex-wrap ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                          <span className={isDark ? 'text-rose-300 font-mono' : 'text-rose-700 font-mono'}>
                            {item.currentLabel}
                          </span>
                          {item.proposedLabelCkb && (
                            <>
                              <span>→</span>
                              <span className={isDark ? 'text-emerald-300 font-bold font-mono' : 'text-emerald-700 font-bold font-mono'}>
                                {isEn ? item.proposedLabelEn : item.proposedLabelCkb}
                              </span>
                            </>
                          )}
                        </div>
                        <p className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                          {isEn ? item.sourceNoteEn : item.sourceNoteCkb}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.proposedPatch && (
                          <button
                            type="button"
                            disabled={isFixingDates}
                            onClick={() =>
                              setDateFixPlan((prev) => prev.filter((p) => p.fact.id !== item.fact.id))
                            }
                            className={`p-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                              isDark
                                ? 'bg-white/5 hover:bg-white/10 text-slate-400 border-white/10'
                                : 'bg-white hover:bg-slate-100 text-slate-600 border-slate-300'
                            }`}
                            title={isEn ? 'Skip from batch' : 'لابردن لە لیستی چاکسازیی بەکۆمەڵ'}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onOpenEditFact && (
                          <button
                            type="button"
                            disabled={isFixingDates}
                            onClick={() => {
                              onClose();
                              onOpenEditFact(item.fact);
                            }}
                            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                              isDark
                                ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-400/40'
                                : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300'
                            }`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Edit' : 'دەستکاری'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {dateFixEnOnlyItems.map((item) => (
                    <div
                      key={`en-${item.fact.id}`}
                      className={`p-2.5 sm:p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2.5 ${
                        isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-xs sm:text-sm font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {item.fact.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-md border text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border-indigo-400/30">
                            EN Archive
                          </span>
                        </div>
                        <div className={`text-[11px] flex items-center gap-2 flex-wrap ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                          <span>{item.currentLabel}</span>
                          {item.proposedLabelEn && (
                            <>
                              <span>→</span>
                              <span className={isDark ? 'text-emerald-300 font-bold' : 'text-emerald-700 font-bold'}>
                                {item.proposedLabelEn}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
