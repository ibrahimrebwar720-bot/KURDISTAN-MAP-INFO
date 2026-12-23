import React, { useState, useEffect, useMemo, useRef } from 'react';
import { FactItem, ERAS } from '../data/kurdishHistoryData';
import {
  X,
  MapPin,
  Copy,
  Check,
  ChevronRight,
  ChevronLeft,
  BookOpen,
  Landmark,
  Calendar,
  FileText,
  Edit3,
  Save,
  Camera,
  Images,
  Link2,
  Plus,
  ImagePlus,
  Languages,
  Loader2,
  Sparkles,
  AlertCircle,
  Trash2,
  Send,
  Maximize2,
  ArrowLeft,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { fetchWikipediaFactInfo, WikipediaResult } from '../services/wikipediaService';
import { getLinkedFacts, compareFactsChronologically } from '../utils/factRelations';
import { FactRelationsModal } from './FactRelationsModal';
import { SubmitPhotoModal } from './SubmitPhotoModal';
import { getCategoryInfo } from '../types/history';
import { getAllFactImages } from '../utils/historicalImages';
import { getOptimizedImageUrl } from '../utils/imageUtils';
import { formatDigits, formatKurdishYear, getFactYearSpan } from '../utils/yearUtils';
import { getShareableTopicUrl, copyTopicToClipboard } from '../utils/urlRouter';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { translateFactToEnglishDetailed, formatTranslationError } from '../services/aiTranslationService';
import { loadKurdishFactsFromCloud } from '../services/firestoreHistoryService';
import { findDuplicateNotesOwnerForFact } from '../utils/factConsistency';
import { getCleanLocationLabel } from '../data/kurdishProvincesData';

interface Props {
  fact: FactItem | null;
  onClose: () => void;
  onNavigate: (dir: 'next' | 'prev') => void;
  onFlyToMap: (fact: FactItem) => void;
  isAdmin?: boolean;
  translatedFactIds?: Set<number>;
  onEditFact?: (fact: FactItem) => void;
  onSendToTelegram?: (fact: FactItem) => Promise<'sent' | 'unlock_required' | 'error'>;
  onSaveNotes?: (factId: number, notes: string) => void;
  totalFactsCount?: number;
  allFacts?: FactItem[];
  onSelectFact?: (fact: FactItem) => void;
  onSaveLinks?: (
    sourceFactId: number,
    targetFactIds: number[],
    parentFactId?: number,
    allyFactIds?: number[]
  ) => void;
  onFactTranslated?: (translatedFact: FactItem) => void;
}

interface TimelineEntry {
  key: string;
  dateLabel: string;
  title: string;
  detail?: string;
  linkedFact?: FactItem;
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\n{2,}|\r\n\r\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export const FactDetailModal: React.FC<Props> = ({
  fact,
  onClose,
  onNavigate,
  onFlyToMap,
  isAdmin = false,
  translatedFactIds,
  onEditFact,
  onSendToTelegram,
  onSaveNotes,
  allFacts = [],
  onSelectFact,
  onSaveLinks,
  onFactTranslated,
  totalFactsCount = 350,
}) => {
  const { language, isEn, dir } = useLanguage();
  const { colorMode } = useTheme();
  const isDark = colorMode === 'dark';

  const [copied, setCopied] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copiedUrlTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notesSavedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [wikiData, setWikiData] = useState<WikipediaResult | null>(null);

  // Admin AI Translation state
  const [isTranslatingAi, setIsTranslatingAi] = useState(false);
  const [aiTranslateFeedback, setAiTranslateFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Admin Telegram Broadcast state
  const [isSendingTelegram, setIsSendingTelegram] = useState(false);
  const [telegramSendState, setTelegramSendState] = useState<'idle' | 'sent' | 'error'>('idle');

  // Gallery & Lightbox state
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [failedImageUrls, setFailedImageUrls] = useState<Set<string>>(() => new Set());
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isSubmitPhotoOpen, setIsSubmitPhotoOpen] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Notes inline editing state (Admin)
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [notesContent, setNotesContent] = useState('');
  const [notesSaved, setNotesSaved] = useState(false);

  // Related topics filter state
  const [relationFilter, setRelationFilter] = useState<
    | 'all'
    | 'leaders'
    | 'scholars'
    | 'officials'
    | 'castles'
    | 'battles'
    | 'monuments'
    | 'principalities'
    | 'others'
  >('all');
  const [isRelationsModalOpen, setIsRelationsModalOpen] = useState(false);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      if (copiedUrlTimerRef.current) clearTimeout(copiedUrlTimerRef.current);
      if (notesSavedTimerRef.current) clearTimeout(notesSavedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setIsSendingTelegram(false);
    setTelegramSendState('idle');
    setIsLightboxOpen(false);
    setFailedImageUrls(new Set());
  }, [fact?.id]);

  const allImages = useMemo(() => getAllFactImages(fact), [fact]);

  const linkedData = useMemo(() => getLinkedFacts(fact, allFacts), [fact, allFacts]);

  const duplicateNotesOwner = useMemo(() => {
    if (!fact || !fact.additionalNotes?.trim() || !allFacts.length) return null;
    return findDuplicateNotesOwnerForFact(fact, fact.additionalNotes, allFacts);
  }, [fact, allFacts]);

  const filteredRelatedItems = useMemo(() => {
    let items: FactItem[];
    if (relationFilter === 'all') items = linkedData.allRelated;
    else if (relationFilter === 'leaders') items = linkedData.byCategory.leaders;
    else if (relationFilter === 'scholars') items = linkedData.byCategory.scholars;
    else if (relationFilter === 'officials') items = linkedData.byCategory.officials;
    else if (relationFilter === 'castles') items = linkedData.byCategory.castles;
    else if (relationFilter === 'battles') items = linkedData.byCategory.battles;
    else if (relationFilter === 'monuments') items = linkedData.byCategory.monuments;
    else if (relationFilter === 'principalities') items = linkedData.byCategory.principalities;
    else items = linkedData.byCategory.others;

    return [...items].sort(compareFactsChronologically);
  }, [linkedData, relationFilter]);

  useEffect(() => {
    if (!fact) return;
    let isMounted = true;
    setWikiData(null);
    setActiveImageIndex(0);
    setIsEditingNotes(false);
    setNotesContent(fact.additionalNotes || '');
    setAiTranslateFeedback(null);
    setRelationFilter('all');
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }

    fetchWikipediaFactInfo(fact.id, fact.name, fact.desc, fact.fullText, language)
      .then((res) => {
        if (isMounted) setWikiData(res);
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [fact?.id, language]);

  // Keyboard shortcuts: Escape closes lightbox or modal
  useEffect(() => {
    if (!fact) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.key === 'Escape') {
        if (isLightboxOpen) {
          setIsLightboxOpen(false);
        } else if (!isSubmitPhotoOpen && !isRelationsModalOpen) {
          onClose();
        }
        return;
      }

      if (isLightboxOpen && allImages.length > 1) {
        if (e.key === 'ArrowRight') {
          setActiveImageIndex((prev) => (dir === 'rtl' ? (prev - 1 + allImages.length) % allImages.length : (prev + 1) % allImages.length));
        } else if (e.key === 'ArrowLeft') {
          setActiveImageIndex((prev) => (dir === 'rtl' ? (prev + 1) % allImages.length : (prev - 1 + allImages.length) % allImages.length));
        }
        return;
      }

      if (!isTyping && !isSubmitPhotoOpen && !isRelationsModalOpen) {
        if (e.key === 'ArrowRight') {
          onNavigate(dir === 'rtl' ? 'prev' : 'next');
        } else if (e.key === 'ArrowLeft') {
          onNavigate(dir === 'rtl' ? 'next' : 'prev');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fact, isLightboxOpen, isSubmitPhotoOpen, isRelationsModalOpen, allImages.length, dir, onClose, onNavigate]);

  // Real-data Timeline entries (only populated from genuine fields on fact / wikiData / linked records)
  const timelineEntries = useMemo<TimelineEntry[]>(() => {
    if (!fact) return [];
    const items: TimelineEntry[] = [];

    if (typeof fact.birthYear === 'number') {
      items.push({
        key: 'birth',
        dateLabel: formatKurdishYear(fact.birthYear, language),
        title: isEn ? 'Birth' : 'لەدایکبوون',
      });
    }
    if (typeof fact.startYear === 'number' && fact.startYear !== fact.birthYear) {
      items.push({
        key: 'start',
        dateLabel: formatKurdishYear(fact.startYear, language),
        title: isEn ? 'Beginning of Period / Reign' : 'سەرەتای سەردەم یان دەسەڵات',
      });
    }
    if (typeof fact.endYear === 'number' && fact.endYear !== fact.startYear && fact.endYear !== fact.deathYear) {
      items.push({
        key: 'end',
        dateLabel: formatKurdishYear(fact.endYear, language),
        title: isEn ? 'Conclusion of Period / Reign' : 'کۆتایی سەردەم یان دەسەڵات',
      });
    }
    if (typeof fact.deathYear === 'number') {
      items.push({
        key: 'death',
        dateLabel: formatKurdishYear(fact.deathYear, language),
        title: isEn ? 'Death' : 'کۆچی دوایی',
      });
    }

    // Add dated linked events (up to 4 key chronological anchors)
    const datedLinked = linkedData.allRelated
      .filter((rel) => rel.year?.trim() || rel.century?.trim() || typeof rel.startYear === 'number')
      .sort(compareFactsChronologically)
      .slice(0, 5);

    datedLinked.forEach((rel) => {
      const rawDate = rel.year?.trim() || rel.century?.trim() || getFactYearSpan(rel, language).label;
      if (rawDate) {
        items.push({
          key: `rel-${rel.id}`,
          dateLabel: formatDigits(rawDate, language),
          title: rel.name,
          detail: rel.desc?.trim() ? rel.desc.trim() : undefined,
          linkedFact: rel,
        });
      }
    });

    return items;
  }, [fact, linkedData.allRelated, language, isEn]);

  if (!fact) return null;

  const catInfo = getCategoryInfo(fact, language);
  const eraObj = ERAS.find((e) => e.id === fact.eraId);
  const eraLabel = eraObj ? (isEn ? eraObj.titleEn : eraObj.title) : fact.eraName || '';
  const eraRange = eraObj ? (isEn ? eraObj.rangeEn : eraObj.range) : fact.eraPeriod || '';
  const locationLabel = getCleanLocationLabel(fact, language);
  const dateDisplay = fact.year?.trim()
    ? formatDigits(fact.year.trim(), language)
    : fact.century?.trim()
    ? formatDigits(fact.century.trim(), language)
    : '';
  const hasValidCoords =
    typeof fact.lat === 'number' &&
    typeof fact.lng === 'number' &&
    Number.isFinite(fact.lat) &&
    Number.isFinite(fact.lng);

  const normalizedDesc = (fact.desc || '').trim();
  const normalizedFullText = (fact.fullText || '').trim();
  const showOverviewSection =
    Boolean(normalizedDesc) &&
    normalizedDesc !== normalizedFullText &&
    !normalizedFullText.startsWith(normalizedDesc);
  const backgroundParagraphs = splitParagraphs(normalizedFullText);

  const hasAdditionalNotes = Boolean(fact.additionalNotes && fact.additionalNotes.trim());
  const showNotesSection = isAdmin || hasAdditionalNotes;

  const currentImg = allImages[activeImageIndex] || allImages[0];
  const currentImgUrl = currentImg ? getOptimizedImageUrl(currentImg.url, 'full') : '';
  const currentImgFailed = currentImgUrl ? failedImageUrls.has(currentImgUrl) : true;
  const hasMultipleImages = allImages.length > 1;

  const handleCopyDirectUrl = async () => {
    const shareUrl = getShareableTopicUrl(fact.id, language);
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedUrl(true);
        if (copiedUrlTimerRef.current) clearTimeout(copiedUrlTimerRef.current);
        copiedUrlTimerRef.current = setTimeout(() => setCopiedUrl(false), 2500);
      }
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyFact = async () => {
    let ok = await copyTopicToClipboard(fact, language);
    if (!ok) {
      const shareUrl = getShareableTopicUrl(fact.id, language);
      const fallbackText = isEn
        ? `📌 "${fact.name}"\n\n${fact.fullText}\n\n📍 Location: ${fact.desc}\n🔗 Direct link: ${shareUrl}\n\nSource: kurdistan info map`
        : `📌 «${fact.name}»\n\n${fact.fullText}\n\n📍 شوێن: ${fact.desc}\n🔗 بەستەری ڕاستەوخۆ: ${shareUrl}\n\nسەرچاوە: نەخشە زانیاری کوردستان-kurdistan info map`;
      try {
        if (navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(fallbackText);
          ok = true;
        }
      } catch {
        // ignore clipboard failure
      }
    }
    if (ok) {
      setCopied(true);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSaveNotesInline = () => {
    if (onSaveNotes) {
      onSaveNotes(fact.id, notesContent);
      setNotesSaved(true);
      setIsEditingNotes(false);
      if (notesSavedTimerRef.current) clearTimeout(notesSavedTimerRef.current);
      notesSavedTimerRef.current = setTimeout(() => setNotesSaved(false), 2500);
    }
  };

  const handleAdminAiTranslate = async () => {
    if (!isAdmin || isTranslatingAi) return;
    setIsTranslatingAi(true);
    setAiTranslateFeedback(null);
    try {
      let sourceFact: FactItem = fact;
      if (isEn) {
        const kurdishFacts = await loadKurdishFactsFromCloud();
        const match = kurdishFacts.find((kf) => kf.id === fact.id);
        if (match) sourceFact = match;
      }
      const outcome = await translateFactToEnglishDetailed(sourceFact);
      onFactTranslated?.(outcome.fact);
      setAiTranslateFeedback({
        type: 'success',
        message: outcome.notesExcluded
          ? isEn
            ? `Translated to English cleanly! Unrelated additional notes${
                outcome.notesMismatchSubject ? ` (${outcome.notesMismatchSubject})` : ''
              } were excluded.`
            : `بە سەرکەوتوویی وەرگێڕدرا بۆ ئینگلیزی! تێبینییە زیادەکان هی بابەتێکی تر بوون${
                outcome.notesMismatchSubject ? ` (${outcome.notesMismatchSubject})` : ''
              } و بە خۆکاری لابران تا تێکەڵ نەبن.`
          : isEn
          ? 'Re-translated from Kurdish source and updated in English archive!'
          : 'بە سەرکەوتوویی کرایە ئینگلیزی و لە بەشی ئینگلیزیدا پاشەکەوتکرا!',
      });
    } catch (err) {
      setAiTranslateFeedback({
        type: 'error',
        message: formatTranslationError(err, language),
      });
    } finally {
      setIsTranslatingAi(false);
    }
  };

  const PrevIcon = dir === 'rtl' ? ChevronRight : ChevronLeft;
  const NextIcon = dir === 'rtl' ? ChevronLeft : ChevronRight;
  const BackArrow = isEn ? ArrowLeft : ArrowRight;
  const serifClass = isEn ? "font-['Noto_Serif',_'Playfair_Display',_Georgia,_serif]" : 'font-sans';

  const palette = isDark
    ? {
        backdrop: 'bg-black/75',
        panel: 'bg-[#191713] text-[#EFEAE0] border-[#2E2A22]',
        bar: 'bg-[#12110E]/98 border-[#2E2A22]',
        surface: 'bg-[#12110E]',
        surfaceSubtle: 'bg-[#211F19]',
        border: 'border-[#2E2A22]',
        borderStrong: 'border-[#3E392E]',
        divider: 'border-[#2E2A22]',
        heading: 'text-[#EFEAE0]',
        hoverHeading: 'hover:text-[#EFEAE0]',
        body: 'text-[#C5BEB0]',
        muted: 'text-[#938C7E]',
        accent: 'text-[#C9A05B]',
        accentBg: 'bg-[#2A2419]',
        accentButton: 'bg-[#2A2419] hover:bg-[#352E20] text-[#E0BE80] border border-[#C9A05B]/45',
        input: 'bg-[#12110E] border-[#383329] text-[#EFEAE0] placeholder:text-[#7A7365] focus:border-[#C9A05B]',
      }
    : {
        backdrop: 'bg-[#292821]/45',
        panel: 'bg-[#FCFBF8] text-[#292821] border-[#E8E2D6]',
        bar: 'bg-[#F7F5EF]/98 border-[#E8E2D6]',
        surface: 'bg-[#F7F5EF]',
        surfaceSubtle: 'bg-[#F4F1EA]',
        border: 'border-[#E8E2D6]',
        borderStrong: 'border-[#CFC5B2]',
        divider: 'border-[#E8E2D6]',
        heading: 'text-[#292821]',
        hoverHeading: 'hover:text-[#292821]',
        body: 'text-[#4D4A40]',
        muted: 'text-[#898477]',
        accent: 'text-[#A47B43]',
        accentBg: 'bg-[#F2ECE0]',
        accentButton: 'bg-[#F2ECE0] hover:bg-[#E8DFCC] text-[#7D5C2F] border border-[#A47B43]/50',
        input: 'bg-[#FCFBF8] border-[#E2DCD0] text-[#292821] placeholder:text-[#9A9488] focus:border-[#A47B43]',
      };

  const relationTabs = [
    { key: 'all' as const, label: isEn ? 'All' : 'هەموو', count: linkedData.allRelated.length },
    { key: 'leaders' as const, label: isEn ? 'Leaders' : 'میر و سەرکردە', count: linkedData.byCategory.leaders.length },
    { key: 'scholars' as const, label: isEn ? 'Scholars' : 'زانا و شاعیر', count: linkedData.byCategory.scholars.length },
    { key: 'castles' as const, label: isEn ? 'Castles & Capitals' : 'قەڵا و پایتەخت', count: linkedData.byCategory.castles.length },
    { key: 'battles' as const, label: isEn ? 'Battles' : 'جەنگ و ڕووداو', count: linkedData.byCategory.battles.length },
    { key: 'officials' as const, label: isEn ? 'Officials' : 'کاربەدەستان', count: linkedData.byCategory.officials.length },
    { key: 'monuments' as const, label: isEn ? 'Monuments' : 'شوێنەوار', count: linkedData.byCategory.monuments.length },
    { key: 'principalities' as const, label: isEn ? 'Polities' : 'میرنشین و دەسەڵات', count: linkedData.byCategory.principalities.length },
    { key: 'others' as const, label: isEn ? 'Other' : 'هیتر', count: linkedData.byCategory.others.length },
  ].filter((t) => t.key === 'all' || t.count > 0);

  return (
    <div
      dir={dir}
      className={`fixed inset-0 z-[1200] flex items-end sm:items-center justify-center sm:p-5 lg:p-8 ${palette.backdrop} animate-fade-in`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="archive-detail-title"
    >
      <div
        className={`relative w-full h-[100dvh] sm:h-auto sm:max-h-[90dvh] sm:max-w-4xl flex flex-col border rounded-[2px] overflow-hidden shadow-sm animate-modal-spring ${palette.panel}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ================= STICKY TOP BAR ================= */}
        <div className={`shrink-0 sticky top-0 z-30 border-b px-3.5 sm:px-5 h-11 flex items-center justify-between gap-2 ${palette.bar}`}>
          <button
            type="button"
            onClick={onClose}
            className={`h-8 px-1.5 inline-flex items-center gap-1.5 text-[11px] font-normal cursor-pointer transition-colors ${palette.muted} ${palette.hoverHeading}`}
            aria-label={isEn ? 'Back to Archive' : 'گەڕانەوە بۆ ئەرشیف'}
          >
            <BackArrow className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isEn ? 'Back to Archive' : 'گەڕانەوە بۆ ئەرشیف'}</span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-none">
            <button
              type="button"
              onClick={handleCopyDirectUrl}
              className={`h-9 px-2.5 sm:px-3 border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${palette.surfaceSubtle} ${palette.border} ${
                copiedUrl ? (isDark ? 'text-emerald-300 border-emerald-400/40' : 'text-emerald-700 border-emerald-700/40') : `${palette.body} ${palette.hoverHeading}`
              }`}
              title={isEn ? 'Copy direct link' : 'کۆپیکردنی بەستەر'}
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">
                {copiedUrl ? (isEn ? 'Link Copied' : 'کۆپیکرا') : isEn ? 'Share Link' : 'بەستەر'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleCopyFact}
              className={`h-9 px-2.5 sm:px-3 border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${palette.surfaceSubtle} ${palette.border} ${
                copied ? (isDark ? 'text-emerald-300 border-emerald-400/40' : 'text-emerald-700 border-emerald-700/40') : `${palette.body} ${palette.hoverHeading}`
              }`}
              title={isEn ? 'Copy historical entry text' : 'کۆپیکردنی دەق'}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">
                {copied ? (isEn ? 'Copied' : 'کۆپیکرا') : isEn ? 'Copy Text' : 'کۆپی دەق'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onFlyToMap(fact);
                onClose();
              }}
              className={`h-9 px-3 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${palette.accentButton}`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isEn ? 'Show on Map' : 'نەخشە'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className={`w-9 h-9 border inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors ${palette.surfaceSubtle} ${palette.border} ${palette.muted} ${palette.hoverHeading}`}
              aria-label={isEn ? 'Close' : 'داخستن'}
              title={isEn ? 'Close' : 'داخستن'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ================= SCROLLABLE READING CANVAS ================= */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar px-4 sm:px-8 lg:px-10 py-6 sm:py-8 space-y-8"
        >
          {/* Admin Controls Row (Only visible to Administrators) */}
          {isAdmin && (
            <div className={`pb-4 border-b flex flex-wrap items-center gap-2 ${palette.divider}`}>
              <span className={`text-[11px] uppercase tracking-[0.14em] me-1 ${palette.muted}`}>
                {isEn ? 'Admin' : 'ئەدمین'}
              </span>

              {!isEn && !translatedFactIds?.has(fact.id) && (
                <button
                  type="button"
                  onClick={handleAdminAiTranslate}
                  disabled={isTranslatingAi}
                  className={`h-8 px-3 border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${palette.surface} ${palette.borderStrong} ${palette.accent}`}
                >
                  {isTranslatingAi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Languages className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isTranslatingAi
                      ? isEn
                        ? 'Translating...'
                        : 'وەردەگێڕدرێت...'
                      : 'وەرگێڕان بۆ EN (AI)'}
                  </span>
                </button>
              )}

              {onSendToTelegram && (
                <button
                  type="button"
                  disabled={isSendingTelegram}
                  onClick={async () => {
                    if (isSendingTelegram) return;
                    setIsSendingTelegram(true);
                    setTelegramSendState('idle');
                    try {
                      const status = await onSendToTelegram(fact);
                      if (status === 'sent') setTelegramSendState('sent');
                      else if (status === 'error') setTelegramSendState('error');
                    } finally {
                      setIsSendingTelegram(false);
                    }
                  }}
                  className={`h-8 px-3 border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${palette.surface} ${palette.border} ${
                    telegramSendState === 'sent' ? (isDark ? 'text-emerald-300 border-emerald-400/40' : 'text-emerald-700 border-emerald-700/40') : palette.body
                  }`}
                >
                  {isSendingTelegram ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : telegramSendState === 'sent' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isSendingTelegram
                      ? isEn
                        ? 'Sending...'
                        : 'دەنێردرێت...'
                      : telegramSendState === 'sent'
                      ? isEn
                        ? 'Sent ✓'
                        : 'نێردرا ✓'
                      : isEn
                      ? 'Send to Bot'
                      : 'ناردن بۆ بۆت'}
                  </span>
                </button>
              )}

              {onEditFact && (
                <button
                  type="button"
                  onClick={() => onEditFact(fact)}
                  className={`h-8 px-3 border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${palette.surface} ${palette.border} ${palette.body}`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Edit Entry' : 'دەستکاری'}</span>
                </button>
              )}

              {allImages.length === 0 && (
                <button
                  type="button"
                  onClick={() => setIsSubmitPhotoOpen(true)}
                  className={`h-8 px-3 border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${palette.surface} ${palette.border} ${palette.accent}`}
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Submit Photo Link' : 'ناردنی لینکی وێنە'}</span>
                </button>
              )}
            </div>
          )}

          {/* AI Translation Feedback Notice */}
          {aiTranslateFeedback && (
            <div
              role="status"
              className={`px-4 py-3 border text-xs font-medium flex items-center gap-2 ${
                aiTranslateFeedback.type === 'success'
                  ? isDark
                    ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : isDark
                  ? 'bg-rose-500/10 border-rose-400/35 text-rose-200'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{aiTranslateFeedback.message}</span>
            </div>
          )}

          {/* ================= EDITORIAL HERO HEADER ================= */}
          <header className="space-y-2 max-w-3xl">
            <p className={`text-[10px] font-normal uppercase tracking-[0.14em] ${palette.accent}`}>
              <span>{catInfo.name}</span>
              {eraLabel && (
                <>
                  <span aria-hidden="true" className="mx-2 opacity-40">·</span>
                  <span className={palette.muted}>{eraLabel}</span>
                </>
              )}
            </p>

            <h2
              id="archive-detail-title"
              className={`text-xl sm:text-[26px] font-medium leading-[1.3] tracking-[0.005em] ${serifClass} ${palette.heading}`}
            >
              {fact.name}
            </h2>

            <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:text-xs ${palette.muted}`}>
              <span className="inline-flex items-center gap-1">
                <MapPin className={`w-3.5 h-3.5 shrink-0 ${palette.accent}`} />
                <span>{locationLabel}</span>
              </span>
              {dateDisplay && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className={`w-3.5 h-3.5 shrink-0 ${palette.accent}`} />
                  <span>{dateDisplay}</span>
                </span>
              )}
              <span className="font-mono tabular-nums text-[11px] opacity-75">
                #{formatDigits(fact.num, language)}
              </span>
            </div>
          </header>

          {/* ================= HERO IMAGE GALLERY ================= */}
          {allImages.length > 0 && currentImg && (!currentImgFailed || hasMultipleImages) ? (
            <figure className="space-y-2">
              <div className={`relative w-full border overflow-hidden bg-[#F0EDE5] ${palette.border}`}>
                <div className="relative w-full aspect-[16/10] sm:aspect-[16/9] max-h-[420px] flex items-center justify-center">
                  {!currentImgFailed ? (
                    <>
                      <img
                        key={currentImgUrl}
                        src={currentImgUrl}
                        alt={currentImg.caption || fact.name}
                        referrerPolicy="no-referrer"
                        loading="eager"
                        decoding="async"
                        onError={() =>
                          setFailedImageUrls((prev) => {
                            const next = new Set(prev);
                            next.add(currentImgUrl);
                            return next;
                          })
                        }
                        onClick={() => setIsLightboxOpen(true)}
                        className="w-full h-full object-contain cursor-zoom-in transition-opacity duration-300"
                      />

                      <button
                        type="button"
                        onClick={() => setIsLightboxOpen(true)}
                        className="absolute bottom-3 end-3 h-9 px-3 bg-black/75 hover:bg-black/90 text-[#f3efe6] border border-[#c9a24b]/35 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        aria-label={isEn ? 'Enlarge photograph' : 'گەورەکردنی وێنە'}
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{isEn ? 'View Full' : 'گەورەکردن'}</span>
                      </button>
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-2 text-center px-6 text-[#6E6659]">
                      <Camera className="w-6 h-6 text-[#8A6520]" />
                      <span className="text-xs">
                        {isEn ? 'This photograph could not be loaded.' : 'ئەم وێنەیە بار نەبوو.'}
                      </span>
                    </div>
                  )}

                  {hasMultipleImages && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveImageIndex((prev) => (prev - 1 + allImages.length) % allImages.length)
                        }
                        className="absolute start-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-black/75 hover:bg-black text-[#f3efe6] border border-white/20 flex items-center justify-center cursor-pointer transition-colors"
                        aria-label={isEn ? 'Previous photo' : 'وێنەی پێشوو'}
                      >
                        <PrevIcon className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveImageIndex((prev) => (prev + 1) % allImages.length)}
                        className="absolute end-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-black/75 hover:bg-black text-[#f3efe6] border border-white/20 flex items-center justify-center cursor-pointer transition-colors"
                        aria-label={isEn ? 'Next photo' : 'وێنەی دواتر'}
                      >
                        <NextIcon className="w-5 h-5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <figcaption className={`flex flex-wrap items-center justify-between gap-2 text-xs ${palette.muted}`}>
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Camera className={`w-3.5 h-3.5 shrink-0 ${palette.accent}`} />
                  <span className="leading-relaxed">
                    {currentImg.caption || (activeImageIndex === 0 ? fact.imageCaption : '') || fact.name}
                  </span>
                </span>
                {hasMultipleImages && (
                  <span className="font-mono tabular-nums shrink-0">
                    {formatDigits(activeImageIndex + 1, language)} / {formatDigits(allImages.length, language)}
                  </span>
                )}
              </figcaption>
            </figure>
          ) : (
            !isAdmin && (
              <div className={`border-t border-b py-3 flex flex-wrap items-center justify-between gap-3 ${palette.divider}`}>
                <span className={`text-xs ${palette.muted}`}>
                  {isEn
                    ? 'No archival photograph has been attached to this record yet.'
                    : 'هێشتا وێنەی ئەرشیفی بۆ ئەم تۆمارە دانەنراوە.'}
                </span>
                <button
                  type="button"
                  onClick={() => setIsSubmitPhotoOpen(true)}
                  className={`h-9 px-3 border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${palette.surfaceSubtle} ${palette.borderStrong} ${palette.accent}`}
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Contribute Image Link' : 'ناردنی لینکی وێنە'}</span>
                </button>
              </div>
            )
          )}

          {/* ================= 2-COLUMN ENCYCLOPEDIA LAYOUT ================= */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-8 lg:gap-12 items-start">
            {/* MAIN READING COLUMN */}
            <div className="min-w-0 space-y-9">
              {/* 1. Historical Overview (only when distinct from fullText) */}
              {showOverviewSection && (
                <section className="space-y-2.5">
                  <h3 className={`text-xs font-semibold uppercase tracking-[0.16em] ${palette.accent}`}>
                    {isEn ? 'Historical Overview' : 'پوختەی مێژوویی'}
                  </h3>
                  <p className={`text-base sm:text-[17px] leading-[1.8] max-w-[68ch] ${palette.heading}`}>
                    {normalizedDesc}
                  </p>
                </section>
              )}

              {/* 2. Historical Background */}
              {backgroundParagraphs.length > 0 && (
                <section className={`space-y-3.5 ${showOverviewSection ? `pt-7 border-t ${palette.divider}` : ''}`}>
                  <h3 className={`text-xs font-semibold uppercase tracking-[0.16em] inline-flex items-center gap-2 ${palette.accent}`}>
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Historical Background' : 'پاشخانی مێژوویی'}</span>
                  </h3>
                  <div className="space-y-4 max-w-[68ch]">
                    {backgroundParagraphs.map((para, idx) => (
                      <p
                        key={idx}
                        className={`text-[15px] leading-[1.9] whitespace-pre-line font-normal ${palette.body}`}
                      >
                        {para}
                      </p>
                    ))}
                  </div>
                </section>
              )}

              {/* 3. Historical Timeline (only rendered if real chronological entries exist) */}
              {timelineEntries.length > 0 && (
                <section className={`pt-7 border-t space-y-4 ${palette.divider}`}>
                  <h3 className={`text-xs font-semibold uppercase tracking-[0.16em] inline-flex items-center gap-2 ${palette.accent}`}>
                    <Clock className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Historical Timeline' : 'زنجیرەی مێژوویی'}</span>
                  </h3>
                  <ol className={`divide-y border-t border-b ${palette.divider}`}>
                    {timelineEntries.map((entry) => (
                      <li key={entry.key} className="py-3.5 flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-5">
                        <span className={`font-mono tabular-nums text-xs font-semibold shrink-0 sm:w-36 ${palette.accent}`}>
                          {entry.dateLabel}
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          {entry.linkedFact && onSelectFact ? (
                            <button
                              type="button"
                              onClick={() => onSelectFact(entry.linkedFact!)}
                              className={`text-sm font-semibold text-start hover:underline underline-offset-4 cursor-pointer ${palette.heading}`}
                            >
                              {entry.title}
                            </button>
                          ) : (
                            <p className={`text-sm font-semibold ${palette.heading}`}>{entry.title}</p>
                          )}
                          {entry.detail && (
                            <p className={`text-xs leading-relaxed line-clamp-2 ${palette.muted}`}>
                              {entry.detail}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {/* 4. Civilization, Culture & Related Records */}
              {(isAdmin || linkedData.allRelated.length > 0 || linkedData.parents.length > 0) && (
                <section className={`pt-7 border-t space-y-4 ${palette.divider}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className={`text-xs font-semibold uppercase tracking-[0.16em] inline-flex items-center gap-2 ${palette.accent}`}>
                      <Link2 className="w-3.5 h-3.5" />
                      <span>
                        {isEn ? 'Civilization & Related Records' : 'شارستانیەت و تۆمارە پەیوەندیدارەکان'}
                      </span>
                      {linkedData.allRelated.length > 0 && (
                        <span className={`font-mono tabular-nums ${palette.muted}`}>
                          ({formatDigits(linkedData.allRelated.length, language)})
                        </span>
                      )}
                    </h3>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setIsRelationsModalOpen(true)}
                        className={`h-8 px-2.5 border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${palette.surfaceSubtle} ${palette.borderStrong} ${palette.accent}`}
                      >
                        <Plus className="w-3 h-3" />
                        <span>
                          {linkedData.allRelated.length > 0
                            ? isEn
                              ? 'Edit Links'
                              : 'دەستکاریی بەستنەوە'
                            : isEn
                            ? 'Link Topics'
                            : 'بەستنەوەی بابەت'}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Parent Polity Row */}
                  {linkedData.parents.length > 0 && (
                    <div className={`p-3.5 border flex flex-wrap items-center justify-between gap-3 ${palette.surfaceSubtle} ${palette.border}`}>
                      <div className="flex items-center gap-2 min-w-0 text-xs">
                        <Landmark className={`w-4 h-4 shrink-0 ${palette.accent}`} />
                        <span className={palette.muted}>
                          {isEn ? 'Parent Polity:' : 'سەر بە دەسەڵاتی:'}
                        </span>
                        <span className={`font-semibold truncate ${palette.heading}`}>
                          {linkedData.parents[0].name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectFact?.(linkedData.parents[0])}
                        className={`text-xs font-semibold cursor-pointer hover:underline underline-offset-4 ${palette.accent}`}
                      >
                        {isEn ? 'Open Polity' : 'کردنەوەی دەسەڵات'}
                      </button>
                    </div>
                  )}

                  {/* Underline Relation Filter Tabs */}
                  {relationTabs.length > 2 && (
                    <div className={`flex items-center gap-4 overflow-x-auto scrollbar-none border-b ${palette.divider}`}>
                      {relationTabs.map((tab) => {
                        const isActive = relationFilter === tab.key;
                        return (
                          <button
                            key={tab.key}
                            type="button"
                            onClick={() => setRelationFilter(tab.key)}
                            className={`pb-2.5 text-xs font-medium shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
                              isActive
                                ? `${isDark ? 'border-[#c9a24b]' : 'border-[#7d5a1a]'} ${palette.accent}`
                                : `border-transparent ${palette.muted} ${palette.hoverHeading}`
                            }`}
                          >
                            {tab.label} ({formatDigits(tab.count, language)})
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Related Ledger Rows */}
                  {filteredRelatedItems.length > 0 ? (
                    <div className={`divide-y border-b ${palette.divider}`}>
                      {filteredRelatedItems.map((item) => {
                        const itemCat = getCategoryInfo(item, language);
                        const rawYear = item.year || item.century || getFactYearSpan(item, language).label;
                        const displayYear = rawYear ? formatDigits(rawYear, language) : '';
                        return (
                          <div
                            key={item.id}
                            className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className={`text-[11px] font-medium ${palette.muted}`}>
                                <span className={palette.accent}>{itemCat.name}</span>
                                {displayYear && (
                                  <>
                                    <span aria-hidden="true" className="mx-1.5 opacity-40">·</span>
                                    <span className="tabular-nums">{displayYear}</span>
                                  </>
                                )}
                              </p>
                              <h4 className={`text-sm font-semibold ${palette.heading}`}>{item.name}</h4>
                              {item.desc && (
                                <p className={`text-xs leading-relaxed line-clamp-2 ${palette.muted}`}>
                                  {item.desc}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onFlyToMap(item);
                                  onClose();
                                }}
                                className={`h-8 px-2.5 border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${palette.surfaceSubtle} ${palette.border} ${palette.muted} ${palette.hoverHeading}`}
                              >
                                <MapPin className="w-3 h-3" />
                                <span>{isEn ? 'Map' : 'نەخشە'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectFact?.(item)}
                                className={`h-8 px-3 border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${palette.surfaceSubtle} ${palette.borderStrong} ${palette.accent}`}
                              >
                                <span>{isEn ? 'Open' : 'کردنەوە'}</span>
                                <NextIcon className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    isAdmin && (
                      <p className={`text-xs ${palette.muted}`}>
                        {isEn
                          ? 'No related rulers, scholars, fortresses, or battles are linked yet.'
                          : 'هێشتا هیچ میر، زانا، قەڵا یان ڕووداوێک نەبەستراوەتەوە.'}
                      </p>
                    )
                  )}
                </section>
              )}

              {/* 5. Historical Images & Gallery Contact Strip (when > 1 image) */}
              {hasMultipleImages && (
                <section className={`pt-7 border-t space-y-4 ${palette.divider}`}>
                  <h3 className={`text-xs font-semibold uppercase tracking-[0.16em] inline-flex items-center gap-2 ${palette.accent}`}>
                    <Images className="w-3.5 h-3.5" />
                    <span>
                      {isEn ? 'Historical Images & Gallery' : 'وێنە مێژووییەکان و گالەری'}
                    </span>
                    <span className={`font-mono tabular-nums ${palette.muted}`}>
                      ({formatDigits(allImages.length, language)})
                    </span>
                  </h3>
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                    {allImages.map((imgItem, idx) => {
                      const thumbUrl = getOptimizedImageUrl(imgItem.url, 'thumb');
                      if (failedImageUrls.has(thumbUrl)) return null;
                      const isSelected = idx === activeImageIndex;
                      return (
                        <button
                          key={`${imgItem.url}-${idx}`}
                          type="button"
                          onClick={() => {
                            setActiveImageIndex(idx);
                            setIsLightboxOpen(true);
                          }}
                          className={`group relative aspect-[4/3] overflow-hidden border cursor-pointer transition-colors ${
                            isSelected ? palette.borderStrong : `${palette.border} opacity-80 hover:opacity-100`
                          }`}
                          title={imgItem.caption || fact.name}
                        >
                          <img
                            src={thumbUrl}
                            alt={imgItem.caption || `${fact.name} ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            decoding="async"
                            onError={() =>
                              setFailedImageUrls((prev) => {
                                const next = new Set(prev);
                                next.add(thumbUrl);
                                return next;
                              })
                            }
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 6. References & Sources / Archival Notes */}
              {showNotesSection && (
                <section className={`pt-7 border-t space-y-3.5 ${palette.divider}`}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className={`text-xs font-semibold uppercase tracking-[0.16em] inline-flex items-center gap-2 ${palette.accent}`}>
                      <FileText className="w-3.5 h-3.5" />
                      <span>{isEn ? 'References & Archival Notes' : 'سەرچاوە و تێبینییە ئەرشیفییەکان'}</span>
                    </h3>
                    <div className="flex items-center gap-2">
                      {notesSaved && (
                        <span className={`text-[11px] font-medium ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                          {isEn ? 'Saved ✓' : 'پاشەکەوتکرا ✓'}
                        </span>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setIsEditingNotes((v) => !v)}
                          className={`h-7 px-2.5 border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${palette.surfaceSubtle} ${palette.border} ${palette.accent}`}
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>
                            {isEditingNotes
                              ? isEn
                                ? 'Cancel'
                                : 'داخستن'
                              : isEn
                              ? 'Edit Notes'
                              : 'دەستکاری'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditingNotes ? (
                    <div className="space-y-3">
                      <textarea
                        rows={5}
                        value={notesContent}
                        onChange={(e) => setNotesContent(e.target.value)}
                        placeholder={
                          isEn
                            ? 'Enter archival sources, manuscript excerpts, historical analysis, or bibliography...'
                            : 'لێرە سەرچاوە، دەستنووس یان تێبینی مێژوویی تۆمار بکە...'
                        }
                        className={`bare-input w-full p-3.5 border text-sm leading-relaxed focus:outline-none ${palette.input}`}
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditingNotes(false);
                            setNotesContent(fact.additionalNotes || '');
                          }}
                          className={`h-9 px-4 border text-xs font-medium cursor-pointer ${palette.border} ${palette.body}`}
                        >
                          {isEn ? 'Cancel' : 'هەڵوەشاندنەوە'}
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveNotesInline}
                          className={`h-9 px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${palette.accentButton}`}
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Save Notes' : 'پاشەکەوتکردن'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {isAdmin && duplicateNotesOwner && hasAdditionalNotes && (
                        <div className={`p-3 border text-xs flex flex-wrap items-center justify-between gap-2 ${
                          isDark ? 'bg-amber-500/10 border-amber-400/35 text-amber-200' : 'bg-amber-50 border-amber-300 text-amber-950'
                        }`}>
                          <div className="flex items-start gap-2 min-w-0 flex-1">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>
                              {isEn
                                ? `Mismatch detected: these notes match "${duplicateNotesOwner.name}" and are excluded from AI translation.`
                                : `ئاگاداری: ئەم تێبینییە زیادەیە هەمان دەقی بابەتی «${duplicateNotesOwner.name}»ـە و لە وەرگێڕاندا لادەبرێت.`}
                            </span>
                          </div>
                          {onSaveNotes && (
                            <button
                              type="button"
                              onClick={() => {
                                onSaveNotes(fact.id, '');
                                setNotesContent('');
                                setNotesSaved(true);
                                if (notesSavedTimerRef.current) clearTimeout(notesSavedTimerRef.current);
                                notesSavedTimerRef.current = setTimeout(() => setNotesSaved(false), 2500);
                              }}
                              className={`h-8 px-3 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 ${palette.accentButton}`}
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>{isEn ? 'Clear' : 'پاککردنەوە'}</span>
                            </button>
                          )}
                        </div>
                      )}

                      {hasAdditionalNotes ? (
                        <p className={`text-sm leading-[1.85] whitespace-pre-line max-w-[68ch] ${palette.body}`}>
                          {fact.additionalNotes}
                        </p>
                      ) : (
                        isAdmin && (
                          <p className={`text-xs ${palette.muted}`}>
                            {isEn
                              ? 'No references or archival notes recorded yet.'
                              : 'هێشتا سەرچاوە یان تێبینی تۆمار نەکراوە.'}
                          </p>
                        )
                      )}
                    </div>
                  )}
                </section>
              )}
            </div>

            {/* ================= ACCESSION METADATA SIDEBAR ================= */}
            <aside className={`lg:sticky lg:top-6 border p-5 space-y-4 ${palette.surfaceSubtle} ${palette.border}`}>
              <h3 className={`text-[11px] font-semibold uppercase tracking-[0.16em] pb-2.5 border-b ${palette.divider} ${palette.accent}`}>
                {isEn ? 'Archival Record' : 'زانیاریی تۆمار'}
              </h3>

              <dl className={`divide-y text-xs ${palette.divider}`}>
                <div className="py-2.5 flex justify-between gap-3">
                  <dt className={palette.muted}>{isEn ? 'Catalogue No.' : 'ژمارەی تۆمار'}</dt>
                  <dd className={`font-mono tabular-nums font-semibold ${palette.heading}`}>
                    #{formatDigits(fact.num, language)}
                  </dd>
                </div>

                <div className="py-2.5 space-y-1">
                  <dt className={palette.muted}>{isEn ? 'Category' : 'پۆلێن'}</dt>
                  <dd className={`font-medium ${palette.heading}`}>{catInfo.name}</dd>
                </div>

                {eraLabel && (
                  <div className="py-2.5 space-y-1">
                    <dt className={palette.muted}>{isEn ? 'Historical Period' : 'سەردەمی مێژوویی'}</dt>
                    <dd className={`font-medium leading-snug ${palette.heading}`}>{eraLabel}</dd>
                    {eraRange && <dd className={`text-[11px] tabular-nums ${palette.muted}`}>{eraRange}</dd>}
                  </div>
                )}

                {(dateDisplay || wikiData?.historicalDates) && (
                  <div className="py-2.5 space-y-1">
                    <dt className={palette.muted}>{isEn ? 'Date / Era' : 'مێژوو'}</dt>
                    <dd className={`font-medium tabular-nums ${palette.heading}`}>
                      {dateDisplay || wikiData?.historicalDates}
                    </dd>
                  </div>
                )}

                {wikiData?.historicalDynasty && (
                  <div className="py-2.5 space-y-1">
                    <dt className={palette.muted}>{isEn ? 'Polity / Dynasty' : 'دەسەڵات'}</dt>
                    <dd className={`font-medium ${palette.heading}`}>{wikiData.historicalDynasty}</dd>
                  </div>
                )}

                {wikiData?.historicalCapital && (
                  <div className="py-2.5 space-y-1">
                    <dt className={palette.muted}>{isEn ? 'Capital' : 'پایتەخت'}</dt>
                    <dd className={`font-medium ${palette.heading}`}>{wikiData.historicalCapital}</dd>
                  </div>
                )}

                <div className="py-2.5 space-y-1">
                  <dt className={palette.muted}>{isEn ? 'Geographic Location' : 'شوێنی جوگرافی'}</dt>
                  <dd className={`font-medium leading-snug ${palette.heading}`}>{locationLabel}</dd>
                  {hasValidCoords && (
                    <dd className={`font-mono text-[11px] tabular-nums ${palette.muted}`} dir="ltr">
                      {fact.lat.toFixed(4)}° N, {fact.lng.toFixed(4)}° E
                    </dd>
                  )}
                </div>
              </dl>

              <button
                type="button"
                onClick={() => {
                  onFlyToMap(fact);
                  onClose();
                }}
                className={`w-full h-10 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${palette.accentButton}`}
              >
                <MapPin className="w-4 h-4" />
                <span>{isEn ? 'Locate on Map' : 'بینین لەسەر نەخشە'}</span>
              </button>
            </aside>
          </div>
        </div>

        {/* ================= PREV / NEXT FOOTER ================= */}
        <footer className={`shrink-0 border-t px-4 sm:px-6 h-14 flex items-center justify-between gap-3 ${palette.bar}`}>
          <button
            type="button"
            onClick={() => onNavigate('prev')}
            className={`h-9 px-3 border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${palette.surfaceSubtle} ${palette.border} ${palette.body} ${palette.hoverHeading}`}
          >
            <PrevIcon className="w-4 h-4" />
            <span>{isEn ? 'Previous Record' : 'تۆماری پێشوو'}</span>
          </button>

          <span className={`font-mono tabular-nums text-xs ${palette.muted}`}>
            <span className={`font-semibold ${palette.heading}`}>
              {formatDigits(fact.num, language)}
            </span>
            <span className="mx-1.5 opacity-45">/</span>
            <span>{formatDigits(totalFactsCount, language)}</span>
          </span>

          <button
            type="button"
            onClick={() => onNavigate('next')}
            className={`h-9 px-3 border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${palette.surfaceSubtle} ${palette.border} ${palette.body} ${palette.hoverHeading}`}
          >
            <span>{isEn ? 'Next Record' : 'تۆماری دواتر'}</span>
            <NextIcon className="w-4 h-4" />
          </button>
        </footer>
      </div>

      {/* ================= FULLSCREEN IMAGE LIGHTBOX ================= */}
      {isLightboxOpen && currentImg && !currentImgFailed && (
        <div
          className="fixed inset-0 z-[1300] bg-black/95 flex flex-col items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setIsLightboxOpen(false);
          }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsLightboxOpen(false);
            }}
            className="absolute top-4 end-4 w-11 h-11 bg-white/10 hover:bg-white/20 text-white border border-white/20 flex items-center justify-center cursor-pointer z-20"
            aria-label={isEn ? 'Close fullscreen view' : 'داخستن'}
          >
            <X className="w-5 h-5" />
          </button>

          {hasMultipleImages && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveImageIndex((prev) => (prev - 1 + allImages.length) % allImages.length);
                }}
                className="absolute start-4 top-1/2 -translate-y-1/2 w-11 h-11 bg-white/10 hover:bg-white/20 text-white border border-white/20 flex items-center justify-center cursor-pointer z-20"
                aria-label={isEn ? 'Previous photo' : 'وێنەی پێشوو'}
              >
                <PrevIcon className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveImageIndex((prev) => (prev + 1) % allImages.length);
                }}
                className="absolute end-4 top-1/2 -translate-y-1/2 w-11 h-11 bg-white/10 hover:bg-white/20 text-white border border-white/20 flex items-center justify-center cursor-pointer z-20"
                aria-label={isEn ? 'Next photo' : 'وێنەی دواتر'}
              >
                <NextIcon className="w-5 h-5" />
              </button>
            </>
          )}

          <img
            src={currentImgUrl}
            alt={currentImg.caption || fact.name}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[82vh] object-contain"
          />

          <p className="mt-4 text-xs sm:text-sm text-[#d8d1c4] text-center max-w-2xl">
            {currentImg.caption || fact.name}
            {hasMultipleImages && (
              <span className="ms-2 font-mono text-[#c9a24b]">
                ({formatDigits(activeImageIndex + 1, language)} / {formatDigits(allImages.length, language)})
              </span>
            )}
          </p>
        </div>
      )}

      {/* Fact Relations Linker Modal (Only for Admin) */}
      {isAdmin && isRelationsModalOpen && (
        <FactRelationsModal
          isOpen={isRelationsModalOpen}
          onClose={() => setIsRelationsModalOpen(false)}
          currentFact={fact}
          allFacts={allFacts}
          onSaveLinks={async (sourceId, targetIds, parentId, allyIds) => {
            if (isAdmin && onSaveLinks) {
              await onSaveLinks(sourceId, targetIds, parentId, allyIds);
            }
          }}
        />
      )}

      {/* Submit Photo Suggestion Modal */}
      {isSubmitPhotoOpen && fact && (
        <SubmitPhotoModal
          fact={fact}
          isOpen={isSubmitPhotoOpen}
          onClose={() => setIsSubmitPhotoOpen(false)}
        />
      )}
    </div>
  );
};

export default FactDetailModal;
