import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  FilePlus2,
  Layers,
  Link2,
  Loader2,
  MapPin,
  Search,
  Send,
  Trash2,
  Type,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  TopicSubmission,
  getAccessibleCategoryColor,
  getCategoryInfo,
} from '../types/history';
import {
  deleteTopicSubmission,
  updateTopicSubmissionStatus,
} from '../services/firestoreTopicSubmissionsService';
import { resolveSafeHttpUrl } from '../services/firestoreSourcesService';
import { kurdishSearchMatch } from '../utils/kurdishSearch';
import { formatDigits } from '../utils/yearUtils';
import { getOptimizedImageUrl } from '../utils/imageUtils';

interface SubmittedTopicsModalProps {
  isOpen: boolean;
  onClose: () => void;
  submissions: TopicSubmission[];
  onImportToEditor: (submission: TopicSubmission) => void;
  embedded?: boolean;
}

export const SubmittedTopicsModal: React.FC<SubmittedTopicsModalProps> = ({
  isOpen,
  onClose,
  submissions,
  onImportToEditor,
  embedded = false,
}) => {
  const { language, isEn, dir } = useLanguage();
  const { colorMode } = useTheme();
  const isDark = colorMode === 'dark';

  const [filter, setFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setConfirmDeleteId(null);
      setPreviewImage(null);
      setErrorMsg(null);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  if (!isOpen) return null;

  const filteredList = submissions.filter((item) => {
    if (filter !== 'all' && item.status !== filter) return false;
    const q = searchQuery.trim();
    if (!q) return true;
    return (
      kurdishSearchMatch(item.title, q) ||
      (item.topicText && kurdishSearchMatch(item.topicText, q)) ||
      (item.additionalNotes && kurdishSearchMatch(item.additionalNotes, q)) ||
      (item.categoryName && kurdishSearchMatch(item.categoryName, q)) ||
      (item.region && kurdishSearchMatch(item.region, q)) ||
      (item.district && kurdishSearchMatch(item.district, q)) ||
      (item.locationDesc && kurdishSearchMatch(item.locationDesc, q)) ||
      (item.senderName && kurdishSearchMatch(item.senderName, q)) ||
      (item.topicUrl && item.topicUrl.toLowerCase().includes(q.toLowerCase()))
    );
  });

  const pendingCount = submissions.filter((s) => s.status === 'pending').length;

  const handleCopy = async (item: TopicSubmission) => {
    const lines = [item.title];
    const catLabel = item.categoryId
      ? getCategoryInfo({ category: item.categoryId }, language).name
      : item.categoryName;
    if (catLabel) lines.push(`${isEn ? 'Category' : 'پۆلێن'}: ${catLabel}`);
    if (item.yearLabel) lines.push(`${isEn ? 'Date' : 'کات/سەردەم'}: ${item.yearLabel}`);
    const locParts = [item.district, item.region, item.locationDesc].filter(Boolean);
    if (locParts.length > 0) lines.push(`${isEn ? 'Location' : 'شوێن'}: ${locParts.join(' · ')}`);
    if (item.topicUrl) lines.push(item.topicUrl);
    if (item.topicText) lines.push(item.topicText);
    if (item.additionalNotes) lines.push(`${isEn ? 'Notes' : 'تێبینی و سەرچاوە'}: ${item.additionalNotes}`);
    if (item.imageUrl) lines.push(item.imageUrl);
    if (item.imageCaption) lines.push(`${isEn ? 'Photo caption' : 'ژێرنووسی وێنە'}: ${item.imageCaption}`);
    if (item.senderName) lines.push(`— ${item.senderName}`);
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(lines.join('\n\n'));
        setCopiedId(item.id);
        if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = setTimeout(() => setCopiedId(null), 1800);
      }
    } catch {
      // ignore clipboard errors
    }
  };

  const handleStatusChange = async (
    id: string,
    nextStatus: 'approved' | 'rejected'
  ) => {
    setProcessingId(id);
    setErrorMsg(null);
    try {
      await updateTopicSubmissionStatus(id, nextStatus);
    } catch (err) {
      console.error('Failed to update topic submission status:', err);
      setErrorMsg(
        isEn
          ? 'Could not update topic status. Check your admin sign-in and try again.'
          : 'نوێکردنەوەی دۆخی بابەتەکە سەرکەوتوو نەبوو.'
      );
    } finally {
      setProcessingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setProcessingId(id);
    setErrorMsg(null);
    try {
      await deleteTopicSubmission(id);
      setConfirmDeleteId(null);
    } catch (err) {
      console.error('Failed to delete topic submission:', err);
      setErrorMsg(
        isEn
          ? 'Could not delete submission. Please try again.'
          : 'سڕینەوەی بابەتەکە سەرکەوتوو نەبوو.'
      );
    } finally {
      setProcessingId(null);
    }
  };

  const formatDate = (ts?: number) => {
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

  const innerContent = (
    <>
      {!embedded && (
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0 ${
            isDark ? 'border-white/10' : 'border-stone-200'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-md border flex items-center justify-center shrink-0 ${
                isDark
                  ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                  : 'bg-amber-50 border-amber-300 text-amber-800'
              }`}
            >
              <Send className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="submitted-topics-modal-title"
                  className={`text-base sm:text-lg font-bold ${isDark ? 'text-white' : 'text-slate-950'}`}
                >
                  {isEn ? 'Submitted Topics (Send Topic)' : 'بابەتە نێردراوەکان (ناردنی بابەت)'}
                </h2>
                {pendingCount > 0 && (
                  <span className={`text-xs font-bold tabular-nums ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                    · {formatDigits(pendingCount, language)} {isEn ? 'pending' : 'چاوەڕوانکراو'}
                  </span>
                )}
              </div>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {isEn
                  ? 'Review topics sent by visitors and import them into the map archive.'
                  : 'پێداچوونەوەی ئەو بابەتانەی خەڵک ناردوویانە و زیادکردنیان بۆ سەر نەخشە.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'داخستن'}
            className={`w-9 h-9 rounded-md flex items-center justify-center border transition-colors cursor-pointer ${
              isDark
                ? 'text-slate-300 hover:text-white bg-white/5 hover:bg-white/15 border-white/10'
                : 'text-slate-600 hover:text-slate-950 bg-stone-100 hover:bg-stone-200 border-stone-300'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
          <div
            role="alert"
            className={`mx-5 mt-3 p-3 rounded-md border text-xs flex items-center justify-between gap-2 ${
              isDark
                ? 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                : 'bg-rose-50 border-rose-300 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Filter Tabs & Search */}
        <div
          className={`px-5 py-3 border-b flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0 ${
            isDark ? 'border-white/10' : 'border-stone-200'
          }`}
        >
          <div
            className={`flex items-center gap-1 p-1 rounded-md border overflow-x-auto scrollbar-none ${
              isDark ? 'bg-white/[0.04] border-white/10' : 'bg-stone-100 border-stone-300'
            }`}
          >
            {(
              [
                { id: 'pending', labelEn: 'Pending', labelKu: 'چاوەڕوانکراو', icon: Clock },
                { id: 'approved', labelEn: 'Approved', labelKu: 'پەسەندکراو', icon: CheckCircle2 },
                { id: 'rejected', labelEn: 'Rejected', labelKu: 'ڕەتکراوە', icon: XCircle },
                { id: 'all', labelEn: 'All', labelKu: 'هەمووی', icon: null },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const count =
                tab.id === 'all'
                  ? submissions.length
                  : submissions.filter((s) => s.status === tab.id).length;
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-sm text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    active
                      ? isDark
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-amber-700 text-white preserve-contrast'
                      : isDark
                      ? 'text-slate-300 hover:text-white hover:bg-white/5'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-white'
                  }`}
                >
                  {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
                  <span className="tabular-nums">
                    {isEn ? tab.labelEn : tab.labelKu} ({formatDigits(count, language)})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative sm:w-64">
            <Search
              className={`w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isEn ? 'Search title, sender, text...' : 'گەڕان بەپێی سەرە بابەت، نێرەر...'}
              className={`w-full h-9 ps-9 pe-3 rounded-md border text-xs outline-hidden transition-colors ${
                isDark
                  ? 'bg-black/50 border-white/15 focus:border-amber-400 text-white placeholder-slate-500'
                  : 'bg-white border-stone-300 focus:border-amber-700 text-slate-900 placeholder-slate-400'
              }`}
            />
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 custom-scrollbar">
          {filteredList.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <div
                className={`w-12 h-12 rounded-md border flex items-center justify-center mx-auto ${
                  isDark ? 'bg-white/5 border-white/10 text-slate-400' : 'bg-stone-100 border-stone-200 text-slate-500'
                }`}
              >
                <Send className="w-6 h-6" />
              </div>
              <h3 className={`text-sm font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                {isEn ? 'No topic submissions in this view' : 'هیچ بابەتێکی نێردراو لەم بەشەدا نییە'}
              </h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {isEn
                  ? 'Visitor topic contributions sent via "Send Topic" appear here.'
                  : 'ئەو بابەتانەی خەڵک لە ڕێگەی «ناردنی بابەت» دەینێرن لێرە دەردەکەون.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredList.map((item) => {
                const safeTopicUrl = resolveSafeHttpUrl(item.topicUrl);
                const safeImageUrl = resolveSafeHttpUrl(item.imageUrl);
                const isProcessing = processingId === item.id;
                const isCopied = copiedId === item.id;
                const categoryMeta = item.categoryId
                  ? getCategoryInfo({ category: item.categoryId }, language)
                  : null;
                const categoryDisplay = categoryMeta?.name || item.categoryName;
                const categoryDotColor = categoryMeta
                  ? getAccessibleCategoryColor(categoryMeta.color, isDark)
                  : undefined;
                const locationParts = [item.district, item.region, item.locationDesc].filter(Boolean);

                return (
                  <article
                    key={item.id}
                    className={`rounded-md border p-4 space-y-3 transition-colors ${
                      isDark
                        ? 'bg-white/[0.03] border-white/12 hover:border-amber-400/35'
                        : 'bg-white border-stone-200 hover:border-amber-600/50'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className={`flex flex-wrap items-center gap-2 text-[11px] tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                          <span
                            className={`font-bold ${
                              item.status === 'approved'
                                ? isDark
                                  ? 'text-emerald-300'
                                  : 'text-emerald-700'
                                : item.status === 'rejected'
                                ? isDark
                                  ? 'text-rose-300'
                                  : 'text-rose-700'
                                : isDark
                                ? 'text-amber-300'
                                : 'text-amber-800'
                            }`}
                          >
                            {item.status === 'approved'
                              ? isEn
                                ? 'Approved'
                                : 'پەسەندکراو'
                              : item.status === 'rejected'
                              ? isEn
                                ? 'Rejected'
                                : 'ڕەتکراوە'
                              : isEn
                              ? 'Pending'
                              : 'چاوەڕوانکراو'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            {item.submissionType === 'link' ? (
                              <Link2 className="w-3 h-3" />
                            ) : (
                              <Type className="w-3 h-3" />
                            )}
                            <span>
                              {item.submissionType === 'link'
                                ? isEn
                                  ? 'Submitted by Link'
                                  : 'بە لینک'
                                : isEn
                                ? 'Submitted by Text'
                                : 'بە تێکست'}
                            </span>
                          </span>
                          {item.senderName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <User className="w-3 h-3" />
                                <span>{item.senderName}</span>
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{formatDate(item.submittedAt)}</span>
                          {typeof item.editCount === 'number' && item.editCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className={`inline-flex items-center gap-1 font-semibold ${isDark ? 'text-sky-300' : 'text-sky-800'}`}>
                                <Edit3 className="w-3 h-3" />
                                <span>
                                  {isEn
                                    ? `Edited by sender (${item.editCount}×)`
                                    : `دەستکاریکراوە لەلایەن نێرەر (${formatDigits(item.editCount, language)})`}
                                </span>
                              </span>
                            </>
                          )}
                        </div>

                        <h3 className={`text-sm sm:text-base font-bold ${isDark ? 'text-white' : 'text-slate-950'}`}>
                          {item.title}
                        </h3>

                        {(categoryDisplay || item.yearLabel || locationParts.length > 0) && (
                          <div className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                            {categoryDisplay && (
                              <span className="inline-flex items-center gap-1.5 font-semibold">
                                {categoryDotColor ? (
                                  <span
                                    className="preserve-circle w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: categoryDotColor }}
                                  />
                                ) : (
                                  <Layers className="w-3 h-3 shrink-0" />
                                )}
                                <span>{categoryDisplay}</span>
                              </span>
                            )}
                            {item.yearLabel && (
                              <>
                                {categoryDisplay && <span aria-hidden="true" className="opacity-45">·</span>}
                                <span className={`inline-flex items-center gap-1 font-semibold tabular-nums ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                                  <Calendar className="w-3 h-3 shrink-0" />
                                  <span>{item.yearLabel}</span>
                                </span>
                              </>
                            )}
                            {locationParts.length > 0 && (
                              <>
                                {(categoryDisplay || item.yearLabel) && (
                                  <span aria-hidden="true" className="opacity-45">·</span>
                                )}
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="w-3 h-3 shrink-0" />
                                  <span>{locationParts.join(' — ')}</span>
                                </span>
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      {safeImageUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewImage(safeImageUrl)}
                          className="preserve-contrast relative w-24 h-20 rounded-sm overflow-hidden bg-black/90 border border-white/15 shrink-0 cursor-pointer group"
                          title={isEn ? 'View submitted image' : 'بینینی وێنە'}
                        >
                          <img
                            src={getOptimizedImageUrl(safeImageUrl, 'thumb')}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            loading="lazy"
                          />
                        </button>
                      )}
                    </div>

                    {safeTopicUrl && (
                      <div
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-sm border text-xs ${
                          isDark
                            ? 'bg-black/45 border-white/10 text-sky-300'
                            : 'bg-stone-50 border-stone-200 text-sky-800'
                        }`}
                        dir="ltr"
                      >
                        <a
                          href={safeTopicUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate hover:underline flex items-center gap-1.5 min-w-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{safeTopicUrl}</span>
                        </a>
                      </div>
                    )}

                    {item.topicText && (
                      <p
                        className={`text-xs sm:text-sm leading-relaxed whitespace-pre-wrap p-3 rounded-sm border max-h-48 overflow-y-auto ${
                          isDark
                            ? 'bg-black/35 border-white/10 text-slate-200'
                            : 'bg-stone-50 border-stone-200 text-slate-800'
                        }`}
                      >
                        {item.topicText}
                      </p>
                    )}

                    {(item.additionalNotes || item.imageCaption) && (
                      <div className={`text-xs space-y-1 pt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        {item.additionalNotes && (
                          <p className="flex items-start gap-1.5">
                            <BookOpen className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-75" />
                            <span className="whitespace-pre-wrap">{item.additionalNotes}</span>
                          </p>
                        )}
                        {item.imageCaption && (
                          <p className={`text-[11px] italic ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                            {isEn ? 'Photo caption:' : 'ژێرنووسی وێنە:'} {item.imageCaption}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Action Bar */}
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 pt-2 border-t ${
                        isDark ? 'border-white/10' : 'border-stone-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleCopy(item)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                          isCopied
                            ? isDark
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : isDark
                            ? 'bg-white/5 hover:bg-white/10 text-amber-300 border-white/10'
                            : 'bg-stone-50 hover:bg-stone-100 text-amber-900 border-stone-300'
                        }`}
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{isCopied ? (isEn ? 'Copied' : 'کۆپیکرا') : isEn ? 'Copy All' : 'کۆپی'}</span>
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onImportToEditor(item)}
                          disabled={isProcessing}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                            isDark
                              ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                              : 'bg-amber-700 hover:bg-amber-600 text-white preserve-contrast'
                          }`}
                        >
                          <FilePlus2 className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Create Entry on Map' : 'زیادکردن بۆ نەخشە'}</span>
                        </button>

                        {item.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(item.id, 'approved')}
                            disabled={isProcessing}
                            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-sm text-xs font-bold border transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                              isDark
                                ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/40'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                            }`}
                          >
                            {isProcessing ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            <span>{isEn ? 'Mark Done' : 'پەسەندکردن'}</span>
                          </button>
                        )}

                        {item.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(item.id, 'rejected')}
                            disabled={isProcessing}
                            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-sm text-xs font-bold border transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                              isDark
                                ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border-rose-500/40'
                                : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-300'
                            }`}
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Reject' : 'ڕەتکردنەوە'}</span>
                          </button>
                        )}

                        {confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              disabled={isProcessing}
                              className="px-2.5 py-1.5 rounded-sm bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                            >
                              {isEn ? 'Confirm' : 'سڕینەوە'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={isProcessing}
                              className={`px-2.5 py-1.5 rounded-sm text-xs font-bold border cursor-pointer ${
                                isDark
                                  ? 'bg-white/5 text-slate-300 border-white/15'
                                  : 'bg-stone-100 text-slate-700 border-stone-300'
                              }`}
                            >
                              {isEn ? 'Cancel' : 'نا'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            disabled={isProcessing}
                            aria-label={isEn ? 'Delete submission' : 'سڕینەوە'}
                            className={`w-8 h-8 rounded-sm flex items-center justify-center transition-colors cursor-pointer ${
                              isDark
                                ? 'text-slate-400 hover:text-rose-400 hover:bg-rose-500/10'
                                : 'text-slate-500 hover:text-rose-700 hover:bg-rose-50'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
    </>
  );

  const lightboxNode = previewImage ? (
    <div
      onClick={() => setPreviewImage(null)}
      className="preserve-contrast fixed inset-0 z-[1400] flex items-center justify-center p-4 bg-black/95 cursor-zoom-out animate-fade-in"
    >
      <div className="relative max-w-4xl max-h-[90vh]">
        <img
          src={getOptimizedImageUrl(previewImage, 'full')}
          alt={isEn ? 'Submitted topic photo' : 'وێنەی بابەتی نێردراو'}
          referrerPolicy="no-referrer"
          className="max-h-[85vh] max-w-full rounded-md object-contain border border-white/20 shadow-2xl"
        />
        <button
          type="button"
          onClick={() => setPreviewImage(null)}
          aria-label={isEn ? 'Close' : 'داخستن'}
          className="absolute top-3 end-3 w-9 h-9 rounded-md bg-black/75 text-white flex items-center justify-center border border-white/25 hover:bg-white/20 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  ) : null;

  if (embedded) {
    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {innerContent}
        {lightboxNode}
      </div>
    );
  }

  return (
    <div
      onClick={onClose}
      className={`fixed inset-0 z-[1350] flex items-center justify-center p-3 sm:p-4 animate-fade-in text-start ${
        isDark ? 'bg-black/85 backdrop-blur-xs' : 'bg-slate-900/55 backdrop-blur-xs'
      }`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="submitted-topics-modal-title"
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-4xl max-h-[90vh] flex flex-col rounded-lg border overflow-hidden animate-scale-up ${
          isDark
            ? 'bg-[#0b0f1c] border-amber-500/30 border-t-amber-400/55 text-white shadow-[0_24px_70px_rgba(0,0,0,0.9)]'
            : 'bg-[#fcfbf8] border-stone-300 border-t-amber-700 text-slate-900 shadow-[0_24px_60px_rgba(15,23,42,0.18)]'
        }`}
        dir={dir}
      >
        {innerContent}
      </div>

      {lightboxNode}
    </div>
  );
};

export default SubmittedTopicsModal;
