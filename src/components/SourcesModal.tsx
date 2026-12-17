import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  BookText,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileText,
  Globe,
  Landmark,
  Library,
  Loader2,
  Plus,
  ScrollText,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { HistoricalSource, SourceType } from '../types/history';
import {
  deleteSourceFromCloud,
  resolveSafeHttpUrl,
  saveSourceToCloud,
} from '../services/firestoreSourcesService';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { kurdishSearchMatch } from '../utils/kurdishSearch';
import { formatDigits } from '../utils/yearUtils';

interface SourcesModalProps {
  isOpen: boolean;
  onClose: () => void;
  sources: HistoricalSource[];
  isAdmin: boolean;
  initialOpenForm?: boolean;
  loading?: boolean;
  error?: string | null;
  onSourcesChanged?: (nextSources: HistoricalSource[]) => void;
  variant?: 'modal' | 'page';
}

const SOURCE_TYPES: Array<{
  id: SourceType;
  labelKu: string;
  labelEn: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'book', labelKu: 'کتێب', labelEn: 'Book', Icon: BookText },
  { id: 'archive', labelKu: 'ئەرشیف و بەڵگەنامە', labelEn: 'Archive', Icon: Landmark },
  { id: 'article', labelKu: 'توێژینەوە و وتار', labelEn: 'Article', Icon: FileText },
  { id: 'manuscript', labelKu: 'دەستنووس', labelEn: 'Manuscript', Icon: ScrollText },
  { id: 'website', labelKu: 'ماڵپەڕ و داتابەیس', labelEn: 'Website', Icon: Globe },
];

interface SourceFormState {
  id?: string;
  title: string;
  titleEn: string;
  author: string;
  authorEn: string;
  publisherOrJournal: string;
  publisherOrJournalEn: string;
  year: string;
  type: SourceType;
  url: string;
  note: string;
  noteEn: string;
  orderIndex: string;
  createdAt?: number;
}

function buildEmptyForm(nextOrderIndex: number): SourceFormState {
  return {
    title: '',
    titleEn: '',
    author: '',
    authorEn: '',
    publisherOrJournal: '',
    publisherOrJournalEn: '',
    year: '',
    type: 'book',
    url: '',
    note: '',
    noteEn: '',
    orderIndex: String(nextOrderIndex),
  };
}

function buildFormFromSource(source: HistoricalSource): SourceFormState {
  return {
    id: source.id,
    title: source.title || '',
    titleEn: source.titleEn || '',
    author: source.author || '',
    authorEn: source.authorEn || '',
    publisherOrJournal: source.publisherOrJournal || '',
    publisherOrJournalEn: source.publisherOrJournalEn || '',
    year: source.year || '',
    type: source.type || 'book',
    url: source.url || '',
    note: source.note || '',
    noteEn: source.noteEn || '',
    orderIndex: String(source.orderIndex ?? 1),
    createdAt: source.createdAt,
  };
}

export const SourcesModal: React.FC<SourcesModalProps> = ({
  isOpen,
  onClose,
  sources,
  isAdmin,
  initialOpenForm = false,
  loading = false,
  error = null,
  onSourcesChanged,
  variant = 'modal',
}) => {
  const { language, isEn, dir } = useLanguage();
  const { colorMode } = useTheme();
  const isDark = colorMode === 'dark';
  const isPage = variant === 'page';

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | SourceType>('all');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formState, setFormState] = useState<SourceFormState>(() =>
    buildEmptyForm(sources.length + 1)
  );
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setIsFormOpen(false);
      setConfirmDeleteId(null);
      setFeedback(null);
      return;
    }
    if (isAdmin && initialOpenForm) {
      setFormState(buildEmptyForm(sources.length + 1));
      setIsFormOpen(true);
    } else {
      setIsFormOpen(false);
    }
  }, [isOpen, isAdmin, initialOpenForm]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isFormOpen) {
          setIsFormOpen(false);
        } else if (!isPage) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isFormOpen, isPage, onClose]);

  const sortedSources = useMemo(() => {
    return [...sources].sort((a, b) => {
      if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
      return a.createdAt - b.createdAt;
    });
  }, [sources]);

  const availableTypes = useMemo(() => {
    const present = new Set<SourceType>();
    sortedSources.forEach((s) => present.add(s.type));
    return SOURCE_TYPES.filter((t) => present.has(t.id));
  }, [sortedSources]);

  const filteredSources = useMemo(() => {
    return sortedSources.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      const q = searchQuery.trim();
      if (!q) return true;
      return (
        kurdishSearchMatch(item.title, q) ||
        (item.titleEn && kurdishSearchMatch(item.titleEn, q)) ||
        (item.author && kurdishSearchMatch(item.author, q)) ||
        (item.authorEn && kurdishSearchMatch(item.authorEn, q)) ||
        (item.publisherOrJournal && kurdishSearchMatch(item.publisherOrJournal, q)) ||
        (item.publisherOrJournalEn && kurdishSearchMatch(item.publisherOrJournalEn, q)) ||
        (item.year && kurdishSearchMatch(item.year, q)) ||
        (item.note && kurdishSearchMatch(item.note, q))
      );
    });
  }, [sortedSources, typeFilter, searchQuery]);

  if (!isOpen) return null;

  const getTypeMeta = (type: SourceType) =>
    SOURCE_TYPES.find((t) => t.id === type) || SOURCE_TYPES[0];

  const handleOpenCreate = () => {
    const maxOrder = sortedSources.reduce((acc, s) => Math.max(acc, s.orderIndex || 0), 0);
    setFormState(buildEmptyForm(maxOrder + 1));
    setFeedback(null);
    setConfirmDeleteId(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (source: HistoricalSource) => {
    setFormState(buildFormFromSource(source));
    setFeedback(null);
    setConfirmDeleteId(null);
    setIsFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = formState.title.trim();
    if (!cleanTitle) {
      setFeedback({
        type: 'err',
        text: isEn
          ? 'Please enter the source title.'
          : 'تکایە ناونیشانی سەرچاوەکە بنووسە.',
      });
      return;
    }

    const rawUrl = formState.url.trim();
    if (rawUrl && !resolveSafeHttpUrl(rawUrl)) {
      setFeedback({
        type: 'err',
        text: isEn
          ? 'External link must start with https:// or http://'
          : 'بەستەرەکە دەبێت بە https:// یان http:// دەست پێبکات.',
      });
      return;
    }

    const parsedOrder = Number(formState.orderIndex);
    const orderIndex =
      Number.isFinite(parsedOrder) && parsedOrder >= 0
        ? Math.round(parsedOrder)
        : sortedSources.length + 1;

    setIsSaving(true);
    setFeedback(null);
    try {
      const saved = await saveSourceToCloud({
        id: formState.id,
        title: cleanTitle,
        titleEn: formState.titleEn.trim() || undefined,
        author: formState.author.trim() || undefined,
        authorEn: formState.authorEn.trim() || undefined,
        publisherOrJournal: formState.publisherOrJournal.trim() || undefined,
        publisherOrJournalEn: formState.publisherOrJournalEn.trim() || undefined,
        year: formState.year.trim() || undefined,
        type: formState.type,
        url: rawUrl || undefined,
        note: formState.note.trim() || undefined,
        noteEn: formState.noteEn.trim() || undefined,
        orderIndex,
        createdAt: formState.createdAt,
      });

      const exists = sources.some((s) => s.id === saved.id);
      const nextList = exists
        ? sources.map((s) => (s.id === saved.id ? saved : s))
        : [...sources, saved];
      onSourcesChanged?.(nextList);

      setIsFormOpen(false);
      setFeedback({
        type: 'ok',
        text: exists
          ? isEn
            ? 'Source updated successfully.'
            : 'سەرچاوەکە بە سەرکەوتوویی نوێکرایەوە.'
          : isEn
          ? 'Source added to bibliography.'
          : 'سەرچاوەی نوێ بۆ لیستەکە زیاد کرا.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : isEn
            ? 'Could not save source.'
            : 'پاشەکەوتکردنی سەرچاوە سەرکەوتوو نەبوو.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (sourceId: string) => {
    setDeletingId(sourceId);
    setFeedback(null);
    try {
      await deleteSourceFromCloud(sourceId);
      onSourcesChanged?.(sources.filter((s) => s.id !== sourceId));
      setConfirmDeleteId(null);
      setFeedback({
        type: 'ok',
        text: isEn ? 'Source removed.' : 'سەرچاوەکە سڕایەوە.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : isEn
            ? 'Could not delete source.'
            : 'سڕینەوەی سەرچاوەکە سەرکەوتوو نەبوو.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      dir={dir}
      onClick={isPage ? undefined : onClose}
      className={
        isPage
          ? `flex flex-col h-full w-full text-start font-sans overflow-hidden transition-colors ${
              isDark ? 'bg-[#030611] text-slate-100' : 'bg-[#f4f3ef] text-slate-900'
            }`
          : `fixed inset-0 z-[1320] flex items-center justify-center p-3 sm:p-5 animate-fade-in text-start ${
              isDark ? 'bg-black/80 backdrop-blur-xs' : 'bg-slate-900/55 backdrop-blur-xs'
            }`
      }
    >
      <div
        onClick={isPage ? undefined : (e) => e.stopPropagation()}
        className={
          isPage
            ? 'relative w-full h-full flex flex-col overflow-hidden'
            : `relative w-full max-w-3xl max-h-[90dvh] rounded-xl border shadow-2xl flex flex-col overflow-hidden ${
                isDark
                  ? 'bg-[#0b1020] border-slate-800 text-slate-100'
                  : 'bg-[#fcfbf8] border-slate-300 text-slate-900'
              }`
        }
      >
        {/* Header */}
        <div
          className={`${isPage ? 'pt-11 sm:pt-12 border-b shadow-sm shrink-0 z-20' : 'border-b shrink-0'} ${
            isDark
              ? isPage
                ? 'border-white/[0.08] bg-[#070b16]/95'
                : 'border-slate-800 bg-[#0d1326]'
              : isPage
              ? 'border-slate-200 bg-white'
              : 'border-slate-200 bg-[#f6f3ec]'
          }`}
        >
          <div
            className={`${
              isPage ? 'max-w-5xl mx-auto px-3 sm:px-6 py-3 sm:py-3.5' : 'px-5 py-4'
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
                <Library className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm sm:text-base font-extrabold truncate">
                    {isEn ? 'Sources & Bibliography' : 'سەرچاوە بەکارهاتووەکان'}
                  </h2>
                  <span
                    className={`text-xs font-bold tabular-nums ${
                      isDark ? 'text-amber-400' : 'text-amber-800'
                    }`}
                  >
                    ({formatDigits(sortedSources.length, language)})
                  </span>
                </div>
                <p className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {isEn
                    ? 'Historical references, books, manuscripts, and archives cited across this atlas'
                    : 'لیستی سەرچاوە مێژووییەکان، کتێبەکان و ئەرشیفە بەکارهاتووەکان'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isAdmin && !isFormOpen && (
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className={`h-9 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                    isDark
                      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                      : 'preserve-contrast bg-amber-700 hover:bg-amber-600 text-white'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Add Source' : 'زیادکردنی سەرچاوە'}</span>
                </button>
              )}
              {!isPage && (
                <button
                  type="button"
                  onClick={onClose}
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                    isDark
                      ? 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white'
                      : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-950'
                  }`}
                  aria-label={isEn ? 'Close' : 'داخستن'}
                  title={isEn ? 'Close' : 'داخستن'}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Feedback / Error Banners */}
        {(feedback || error) && (
          <div className="px-5 pt-3 shrink-0 space-y-2">
            {error && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                  isDark
                    ? 'bg-rose-950/70 border-rose-500/40 text-rose-200'
                    : 'bg-rose-50 border-rose-300 text-rose-900'
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {feedback && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                  feedback.type === 'ok'
                    ? isDark
                      ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : isDark
                    ? 'bg-rose-950/70 border-rose-500/40 text-rose-200'
                    : 'bg-rose-50 border-rose-300 text-rose-900'
                }`}
              >
                <div className="flex items-center gap-2">
                  {feedback.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span className="font-semibold">{feedback.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  className="p-0.5 cursor-pointer opacity-75 hover:opacity-100"
                  aria-label="Dismiss"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Admin Form View (Add / Edit Source) */}
        {isAdmin && isFormOpen ? (
          <form
            onSubmit={handleSave}
            className={`flex-1 overflow-y-auto custom-scrollbar ${
              isPage ? 'w-full max-w-4xl mx-auto px-3 sm:px-6 pt-5 pb-24 space-y-4' : 'p-5 space-y-4'
            }`}
          >
            <div className="flex items-center justify-between border-b pb-2.5 border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-extrabold">
                {formState.id
                  ? isEn
                    ? 'Edit Reference Source'
                    : 'دەستکاریکردنی سەرچاوە'
                  : isEn
                  ? 'Add New Reference Source'
                  : 'زیادکردنی سەرچاوەی نوێ'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className={`text-xs font-semibold px-2.5 py-1 rounded-md border cursor-pointer ${
                  isDark
                    ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {isEn ? 'Back to List' : 'گەڕانەوە بۆ لیست'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Primary Title */}
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isEn ? 'Source Title (Kurdish / Primary) *' : 'ناونیشانی سەرچاوە (کوردی / سەرەکی) *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={300}
                  value={formState.title}
                  onChange={(e) => setFormState((p) => ({ ...p, title: e.target.value }))}
                  placeholder={isEn ? 'e.g. Sharafnama' : 'بۆ نموونە: شەرەفنامە'}
                  className={`w-full h-10 px-3 rounded-lg border text-xs focus:outline-none ${
                    isDark
                      ? 'bg-[#070b14] border-slate-700 text-white focus:border-amber-400'
                      : 'bg-white border-slate-300 text-slate-900 focus:border-amber-700'
                  }`}
                />
              </div>

              {/* English Title */}
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isEn ? 'English Title (Optional)' : 'ناونیشان بە ئینگلیزی (ئارەزوومەندانە)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={300}
                  value={formState.titleEn}
                  onChange={(e) => setFormState((p) => ({ ...p, titleEn: e.target.value }))}
                  placeholder="e.g. Sharafnama: History of the Kurdish Nation"
                  className={`w-full h-10 px-3 rounded-lg border text-xs focus:outline-none ${
                    isDark
                      ? 'bg-[#070b14] border-slate-700 text-white focus:border-amber-400'
                      : 'bg-white border-slate-300 text-slate-900 focus:border-amber-700'
                  }`}
                />
              </div>

              {/* Author */}
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isEn ? 'Author / Historian' : 'نووسەر / مێژوونووس'}
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={formState.author}
                  onChange={(e) => setFormState((p) => ({ ...p, author: e.target.value }))}
                  placeholder={isEn ? 'e.g. Sharafkhan Bidlisi' : 'بۆ نموونە: شەرەفخانی بدلیسی'}
                  className={`w-full h-10 px-3 rounded-lg border text-xs focus:outline-none ${
                    isDark
                      ? 'bg-[#070b14] border-slate-700 text-white focus:border-amber-400'
                      : 'bg-white border-slate-300 text-slate-900 focus:border-amber-700'
                  }`}
                />
              </div>

              {/* English Author */}
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isEn ? 'Author in English (Optional)' : 'ناوی نووسەر بە ئینگلیزی (ئارەزوومەندانە)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={200}
                  value={formState.authorEn}
                  onChange={(e) => setFormState((p) => ({ ...p, authorEn: e.target.value }))}
                  placeholder="e.g. Sharafkhan Bidlisi"
                  className={`w-full h-10 px-3 rounded-lg border text-xs focus:outline-none ${
                    isDark
                      ? 'bg-[#070b14] border-slate-700 text-white focus:border-amber-400'
                      : 'bg-white border-slate-300 text-slate-900 focus:border-amber-700'
                  }`}
                />
              </div>

              {/* Publisher / Journal */}
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isEn ? 'Publisher / Archive / Journal' : 'دەزگا / ئەرشیف / گۆڤار'}
                </label>
                <input
                  type="text"
                  maxLength={250}
                  value={formState.publisherOrJournal}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, publisherOrJournal: e.target.value }))
                  }
                  placeholder={isEn ? 'e.g. Aras Publishing' : 'بۆ نموونە: دەزگای ئاراس'}
                  className={`w-full h-10 px-3 rounded-lg border text-xs focus:outline-none ${
                    isDark
                      ? 'bg-[#070b14] border-slate-700 text-white focus:border-amber-400'
                      : 'bg-white border-slate-300 text-slate-900 focus:border-amber-700'
                  }`}
                />
              </div>

              {/* English Publisher */}
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isEn ? 'Publisher in English (Optional)' : 'دەزگا بە ئینگلیزی (ئارەزوومەندانە)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={250}
                  value={formState.publisherOrJournalEn}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, publisherOrJournalEn: e.target.value }))
                  }
                  placeholder="e.g. Cambridge University Press"
                  className={`w-full h-10 px-3 rounded-lg border text-xs focus:outline-none ${
                    isDark
                      ? 'bg-[#070b14] border-slate-700 text-white focus:border-amber-400'
                      : 'bg-white border-slate-300 text-slate-900 focus:border-amber-700'
                  }`}
                />
              </div>

              {/* Type + Year + Order */}
              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold mb-1">
                    {isEn ? 'Source Type' : 'جۆری سەرچاوە'}
                  </label>
                  <select
                    value={formState.type}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, type: e.target.value as SourceType }))
                    }
                    className={`w-full h-10 px-3 rounded-lg border text-xs focus:outline-none cursor-pointer ${
                      isDark
                        ? 'bg-[#070b14] border-slate-700 text-white focus:border-amber-400'
                        : 'bg-white border-slate-300 text-slate-900 focus:border-amber-700'
                    }`}
                  >
                    {SOURCE_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {isEn ? t.labelEn : t.labelKu}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold mb-1">
                    {isEn ? 'Year / Edition' : 'ساڵ یان چاپی'}
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={formState.year}
                    onChange={(e) => setFormState((p) => ({ ...p, year: e.target.value }))}
                    placeholder={isEn ? 'e.g. 1597 / 2006' : 'بۆ نموونە: ١٥٩٧ / ٢٠٠٦'}
                    className={`w-full h-10 px-3 rounded-lg border text-xs focus:outline-none ${
                      isDark
                        ? 'bg-[#070b14] border-slate-700 text-white focus:border-amber-400'
                        : 'bg-white border-slate-300 text-slate-900 focus:border-amber-700'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold mb-1">
                    {isEn ? 'List Order' : 'ڕیزبەندی (ژمارە)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={99999}
                    value={formState.orderIndex}
                    onChange={(e) => setFormState((p) => ({ ...p, orderIndex: e.target.value }))}
                    className={`w-full h-10 px-3 rounded-lg border text-xs tabular-nums focus:outline-none ${
                      isDark
                        ? 'bg-[#070b14] border-slate-700 text-white focus:border-amber-400'
                        : 'bg-white border-slate-300 text-slate-900 focus:border-amber-700'
                    }`}
                  />
                </div>
              </div>

              {/* URL */}
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold mb-1">
                  {isEn ? 'External Reference Link (Optional)' : 'بەستەری سەرچاوە (ئارەزوومەندانە)'}
                </label>
                <input
                  type="url"
                  dir="ltr"
                  maxLength={1500}
                  value={formState.url}
                  onChange={(e) => setFormState((p) => ({ ...p, url: e.target.value }))}
                  placeholder="https://..."
                  className={`w-full h-10 px-3 rounded-lg border text-xs focus:outline-none ${
                    isDark
                      ? 'bg-[#070b14] border-slate-700 text-white focus:border-amber-400'
                      : 'bg-white border-slate-300 text-slate-900 focus:border-amber-700'
                  }`}
                />
              </div>

              {/* Kurdish Note */}
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isEn ? 'Annotation / Details (Kurdish)' : 'تێبینی یان پوختە (کوردی)'}
                </label>
                <textarea
                  rows={2}
                  maxLength={800}
                  value={formState.note}
                  onChange={(e) => setFormState((p) => ({ ...p, note: e.target.value }))}
                  placeholder={
                    isEn ? 'Edition, volume, or usage notes...' : 'بۆ نموونە: بەرگی یەکەم، وەرگێڕانی هەژار...'
                  }
                  className={`w-full p-2.5 rounded-lg border text-xs focus:outline-none resize-none ${
                    isDark
                      ? 'bg-[#070b14] border-slate-700 text-white focus:border-amber-400'
                      : 'bg-white border-slate-300 text-slate-900 focus:border-amber-700'
                  }`}
                />
              </div>

              {/* English Note */}
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isEn ? 'Annotation / Details (English)' : 'تێبینی بە ئینگلیزی (ئارەزوومەندانە)'}
                </label>
                <textarea
                  rows={2}
                  dir="ltr"
                  maxLength={800}
                  value={formState.noteEn}
                  onChange={(e) => setFormState((p) => ({ ...p, noteEn: e.target.value }))}
                  placeholder="Volume, edition, or archival collection note..."
                  className={`w-full p-2.5 rounded-lg border text-xs focus:outline-none resize-none ${
                    isDark
                      ? 'bg-[#070b14] border-slate-700 text-white focus:border-amber-400'
                      : 'bg-white border-slate-300 text-slate-900 focus:border-amber-700'
                  }`}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                disabled={isSaving}
                className={`px-4 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                  isDark
                    ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {isEn ? 'Cancel' : 'پاشگەزبوونەوە'}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className={`px-4 py-2 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                  isDark
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    : 'preserve-contrast bg-amber-700 hover:bg-amber-600 text-white'
                }`}
              >
                {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {formState.id
                    ? isEn
                      ? 'Save Changes'
                      : 'پاشەکەوتکردنی گۆڕانکاری'
                    : isEn
                    ? 'Publish Source'
                    : 'تۆمارکردنی سەرچاوە'}
                </span>
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* Search & Type Filter Bar (shown when sources exist) */}
            {sortedSources.length > 0 && (
              <div
                className={`border-b shrink-0 ${
                  isDark ? 'border-slate-800 bg-[#0a0f1d]' : 'border-slate-200 bg-[#f6f3ec]/60'
                }`}
              >
                <div
                  className={`${
                    isPage ? 'max-w-5xl mx-auto px-3 sm:px-6 py-3' : 'px-5 py-3'
                  } flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5`}
                >
                {availableTypes.length > 1 ? (
                  <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                    <button
                      type="button"
                      onClick={() => setTypeFilter('all')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold border whitespace-nowrap cursor-pointer transition-colors ${
                        typeFilter === 'all'
                          ? isDark
                            ? 'bg-amber-400 text-slate-950 border-amber-400'
                            : 'preserve-contrast bg-amber-700 text-white border-amber-700'
                          : isDark
                          ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {isEn ? 'All' : 'هەمووی'}
                    </button>
                    {availableTypes.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTypeFilter(t.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold border whitespace-nowrap cursor-pointer transition-colors ${
                          typeFilter === t.id
                            ? isDark
                              ? 'bg-amber-400 text-slate-950 border-amber-400'
                              : 'preserve-contrast bg-amber-700 text-white border-amber-700'
                            : isDark
                            ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {isEn ? t.labelEn : t.labelKu}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className={`text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isEn ? 'Archival Catalog' : 'پێڕستی سەرچاوەکان'}
                  </div>
                )}

                <div className="relative sm:w-64">
                  <Search
                    className={`w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={isEn ? 'Search title or author...' : 'گەڕان لە ناونیشان یان نووسەر...'}
                    className={`w-full h-9 ps-8 pe-8 rounded-lg border text-xs focus:outline-none ${
                      isDark
                        ? 'bg-[#070b14] border-slate-700 text-white placeholder:text-slate-500 focus:border-amber-400'
                        : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-500 focus:border-amber-700'
                    }`}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className={`absolute end-2.5 top-1/2 -translate-y-1/2 cursor-pointer ${
                        isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              </div>
            )}

            {/* Catalog List */}
            <div
              className={`flex-1 overflow-y-auto custom-scrollbar ${
                isPage ? 'px-3 sm:px-6 pt-4 pb-24' : 'px-5 py-4'
              }`}
            >
              <div className={isPage ? 'max-w-5xl mx-auto' : undefined}>
              {loading && sortedSources.length === 0 ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-xs">
                  <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
                  <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                    {isEn ? 'Loading bibliography...' : 'بارکردنی لیستی سەرچاوەکان...'}
                  </span>
                </div>
              ) : sortedSources.length === 0 ? (
                <div className="py-14 text-center space-y-3">
                  <div
                    className={`w-11 h-11 rounded-lg border flex items-center justify-center mx-auto ${
                      isDark
                        ? 'bg-slate-900 border-slate-800 text-slate-400'
                        : 'bg-slate-100 border-slate-200 text-slate-500'
                    }`}
                  >
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold">
                      {isEn ? 'No sources added yet' : 'هێشتا هیچ سەرچاوەیەک زیاد نەکراوە'}
                    </h3>
                    <p
                      className={`text-xs max-w-sm mx-auto leading-relaxed ${
                        isDark ? 'text-slate-400' : 'text-slate-600'
                      }`}
                    >
                      {isAdmin
                        ? isEn
                          ? 'Add the historical books, archives, and research papers you used so visitors can browse your bibliography.'
                          : 'دەتوانیت ناوی کتێب، ئەرشیف و توێژینەوە بەکارهاتووەکان لێرەوە بنووسیت تا سەردانیکەران بیبینن.'
                        : isEn
                        ? 'Historical references and bibliography entries will appear here once published.'
                        : 'سەرچاوە مێژووییەکان و کتێبە بەکارهاتووەکان دوای تۆمارکردنیان لەلایەن بەڕێوەبەرەوە لێرە دەردەکەون.'}
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={handleOpenCreate}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold cursor-pointer ${
                        isDark
                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                          : 'preserve-contrast bg-amber-700 hover:bg-amber-600 text-white'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Add First Source' : 'زیادکردنی یەکەم سەرچاوە'}</span>
                    </button>
                  )}
                </div>
              ) : filteredSources.length === 0 ? (
                <div className={`py-12 text-center text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {isEn
                    ? 'No sources match your current filter.'
                    : 'هیچ سەرچاوەیەک لەگەڵ گەڕانەکەت نەدۆزرایەوە.'}
                </div>
              ) : (
                <ol
                  className={`divide-y ${
                    isDark ? 'divide-slate-800/90' : 'divide-slate-200'
                  }`}
                >
                  {filteredSources.map((src, idx) => {
                    const typeMeta = getTypeMeta(src.type);
                    const TypeIcon = typeMeta.Icon;
                    const displayTitle = isEn ? src.titleEn || src.title : src.title;
                    const secondaryTitle = isEn
                      ? src.titleEn && src.titleEn !== src.title
                        ? src.title
                        : undefined
                      : src.titleEn && src.titleEn !== src.title
                      ? src.titleEn
                      : undefined;
                    const displayAuthor = isEn ? src.authorEn || src.author : src.author;
                    const displayPublisher = isEn
                      ? src.publisherOrJournalEn || src.publisherOrJournal
                      : src.publisherOrJournal;
                    const displayNote = isEn ? src.noteEn || src.note : src.note;
                    const safeUrl = resolveSafeHttpUrl(src.url);
                    const indexNumber = formatDigits(String(idx + 1).padStart(2, '0'), language);

                    const metaParts = [
                      displayAuthor,
                      displayPublisher,
                      src.year ? formatDigits(src.year, language) : undefined,
                      isEn ? typeMeta.labelEn : typeMeta.labelKu,
                    ].filter(Boolean);

                    return (
                      <li key={src.id} className="py-4 first:pt-1 last:pb-1 flex items-start gap-3 sm:gap-4">
                        <span
                          className={`text-xs font-mono font-bold tabular-nums pt-0.5 shrink-0 ${
                            isDark ? 'text-amber-400/90' : 'text-amber-800'
                          }`}
                        >
                          {indexNumber}.
                        </span>

                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-sm font-bold leading-snug">
                                {displayTitle}
                              </h3>
                              {secondaryTitle && (
                                <p
                                  dir={isEn ? 'rtl' : 'ltr'}
                                  className={`text-[11px] mt-0.5 ${
                                    isDark ? 'text-slate-400' : 'text-slate-600'
                                  }`}
                                >
                                  {secondaryTitle}
                                </p>
                              )}
                            </div>

                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`inline-flex items-center gap-1 text-[11px] font-bold shrink-0 hover:underline ${
                                  isDark ? 'text-sky-400' : 'text-sky-700'
                                }`}
                              >
                                <span>{isEn ? 'Reference' : 'بەستەر'}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>

                          {/* Unboxed editorial metadata line */}
                          <div
                            className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] ${
                              isDark ? 'text-slate-300' : 'text-slate-700'
                            }`}
                          >
                            <TypeIcon
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isDark ? 'text-slate-400' : 'text-slate-500'
                              }`}
                            />
                            <span>{metaParts.join(' · ')}</span>
                          </div>

                          {displayNote && (
                            <p
                              className={`text-xs leading-relaxed ${
                                isDark ? 'text-slate-400' : 'text-slate-600'
                              }`}
                            >
                              {displayNote}
                            </p>
                          )}

                          {/* Admin inline actions */}
                          {isAdmin && (
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(src)}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors ${
                                  isDark
                                    ? 'border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                                    : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>{isEn ? 'Edit' : 'دەستکاری'}</span>
                              </button>

                              {confirmDeleteId === src.id ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={deletingId === src.id}
                                    onClick={() => handleDelete(src.id)}
                                    className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {deletingId === src.id
                                      ? isEn
                                        ? 'Deleting...'
                                        : 'دەسڕدرێتەوە...'
                                      : isEn
                                      ? 'Confirm Delete'
                                      : 'دڵنیام لە سڕینەوە'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className={`px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                                      isDark
                                        ? 'border-slate-700 text-slate-300'
                                        : 'border-slate-300 text-slate-700'
                                    }`}
                                  >
                                    {isEn ? 'Cancel' : 'نەخێر'}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(src.id)}
                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors ${
                                    isDark
                                      ? 'border-slate-800 text-rose-400 hover:bg-rose-950/50 hover:border-rose-500/40'
                                      : 'border-slate-200 text-rose-700 hover:bg-rose-50 hover:border-rose-300'
                                  }`}
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>{isEn ? 'Delete' : 'سڕینەوە'}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
