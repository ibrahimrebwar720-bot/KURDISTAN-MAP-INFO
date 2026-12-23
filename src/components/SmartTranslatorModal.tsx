import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import {
  X,
  Wand2,
  Upload,
  Image as ImageIcon,
  Link2,
  FileText,
  Sparkles,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  ArrowRight,
  ArrowLeft,
  Save,
  MapPin,
  Calendar,
  ExternalLink,
  RotateCcw,
  Send,
  ShieldCheck,
  Info,
  Eye,
  Pencil,
  Languages,
  ClipboardPaste,
} from 'lucide-react';
import { ERAS, FactItem } from '../data/kurdishHistoryData';
import { CategoryId, getUnifiedCategories } from '../types/history';
import { KURDISTAN_PROVINCES, getProvinceById, matchFactToProvince } from '../data/kurdishProvincesData';
import {
  KURDISTAN_DISTRICTS,
  getDistrictsForProvince,
  formatDistrictLabel,
  resolveDistrictForLocation,
} from '../data/kurdishDistrictsData';
import { reverseGeocodeProvinceWithGoogle } from '../services/googleMapsSearchService';
import {
  formatDigits,
  formatYearRange,
  formatKurdishCentury,
  formatKurdishCenturyRange,
  centuryToYearSpan,
  centuryRangeToYearSpan,
} from '../utils/yearUtils';
import { resolveImageUrl } from '../utils/imageUtils';
import {
  MAX_SMART_IMAGES,
  CompressedUploadImage,
  SmartExtractResult,
  compressImageForSmartTranslator,
  extractFactWithSmartTranslator,
  parseUrlsInput,
  formatTranslationError,
} from '../services/smartTranslatorService';
import { useLanguage, AppLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';

export interface SmartTranslatorPrefillDraft {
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
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  totalFactsCount: number;
  onSaveFactDirect: (
    fact: FactItem,
    options?: { isEdit?: boolean; notifyTelegram?: boolean }
  ) => void;
  onOpenInFullEditor: (draft: SmartTranslatorPrefillDraft) => void;
}

type EditableTimeMode =
  | 'single_year'
  | 'year_range'
  | 'single_century'
  | 'century_range'
  | 'none';

export const SmartTranslatorModal: React.FC<Props> = ({
  isOpen,
  onClose,
  totalFactsCount,
  onSaveFactDirect,
  onOpenInFullEditor,
}) => {
  const { language, isEn, dir } = useLanguage();
  const { colorMode } = useTheme();
  const isDark = colorMode === 'dark';

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Input step state
  const [step, setStep] = useState<'input' | 'preview' | 'edit'>('input');
  const [images, setImages] = useState<CompressedUploadImage[]>([]);
  const [isCompressing, setIsCompressing] = useState(false);
  const [sourceText, setSourceText] = useState('');
  const [sourceUrlsText, setSourceUrlsText] = useState('');
  const [extraInstructions, setExtraInstructions] = useState('');
  const [targetLang, setTargetLang] = useState<AppLanguage>('ckb');
  const [isDragging, setIsDragging] = useState(false);
  const [pasteFeedback, setPasteFeedback] = useState<{
    kind: 'success' | 'info';
    message: string;
  } | null>(null);
  const imagesCountRef = useRef<number>(0);
  const pasteFeedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    imagesCountRef.current = images.length;
  }, [images.length]);

  useEffect(() => {
    return () => {
      if (pasteFeedbackTimerRef.current !== null) {
        window.clearTimeout(pasteFeedbackTimerRef.current);
      }
    };
  }, []);

  const showPasteFeedback = useCallback(
    (kind: 'success' | 'info', message: string, durationMs = 3500) => {
      setPasteFeedback({ kind, message });
      if (pasteFeedbackTimerRef.current !== null) {
        window.clearTimeout(pasteFeedbackTimerRef.current);
      }
      pasteFeedbackTimerRef.current = window.setTimeout(() => {
        setPasteFeedback(null);
      }, durationMs);
    },
    []
  );

  // Extraction state
  const [isExtracting, setIsExtracting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [extractResult, setExtractResult] = useState<SmartExtractResult | null>(null);

  // Editable review form state
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [fullText, setFullText] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [category, setCategory] = useState<CategoryId>('principality');
  const [eraId, setEraId] = useState<number>(4);
  const [timeMode, setTimeMode] = useState<EditableTimeMode>('none');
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
  const [regionName, setRegionName] = useState('');
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageCaption, setImageCaption] = useState('');
  const [previewImgError, setPreviewImgError] = useState(false);
  const [notifyTelegram, setNotifyTelegram] = useState(true);
  const [confirmSaveWithoutYear, setConfirmSaveWithoutYear] = useState(false);
  const [saveValidationError, setSaveValidationError] = useState<string | null>(null);
  const [isResolvingCoords, setIsResolvingCoords] = useState(false);

  useEffect(() => {
    setPreviewImgError(false);
  }, [imageUrl]);

  // Always default Smart Translator output to Kurdish Sorani so Arabic/English/other sources are translated to Kurdish
  useEffect(() => {
    if (isOpen) {
      setTargetLang('ckb');
    }
  }, [isOpen]);

  const editableCategories = useMemo(
    () => getUnifiedCategories(language).filter((c) => c.id !== 'all'),
    [language]
  );

  const availableDistricts = useMemo(() => {
    if (provinceId && KURDISTAN_PROVINCES.some((p) => p.id === provinceId)) {
      return getDistrictsForProvince(provinceId);
    }
    return KURDISTAN_DISTRICTS;
  }, [provinceId]);

  const totalCompressedKb = useMemo(
    () => images.reduce((sum, img) => sum + img.sizeKb, 0),
    [images]
  );

  const parsedUrls = useMemo(() => parseUrlsInput(sourceUrlsText), [sourceUrlsText]);

  const hasValidYearNow = useMemo(() => {
    if (timeMode === 'single_year') return /^\d{1,5}$/.test(startYearInput.trim());
    if (timeMode === 'year_range') {
      return /^\d{1,5}$/.test(startYearInput.trim()) || /^\d{1,5}$/.test(endYearInput.trim());
    }
    if (timeMode === 'single_century') return /^\d{1,2}$/.test(startCenturyInput.trim());
    if (timeMode === 'century_range') {
      return (
        /^\d{1,2}$/.test(startCenturyInput.trim()) && /^\d{1,2}$/.test(endCenturyInput.trim())
      );
    }
    return false;
  }, [timeMode, startYearInput, endYearInput, startCenturyInput, endCenturyInput]);

  const addImageFiles = useCallback(
    async (fileList: FileList | File[] | Blob[], fromPaste = false): Promise<number> => {
      const incoming = Array.from(fileList).filter((f) =>
        f.type ? f.type.startsWith('image/') : false
      );
      if (incoming.length === 0) return 0;
      setErrorMsg(null);

      const remainingSlots = MAX_SMART_IMAGES - imagesCountRef.current;
      if (remainingSlots <= 0) {
        setErrorMsg(
          isEn
            ? `Maximum ${MAX_SMART_IMAGES} images reached.`
            : `سنووری زۆرترین ${formatDigits(MAX_SMART_IMAGES, language)} وێنە گەیشتووە.`
        );
        return 0;
      }

      const slice = incoming.slice(0, remainingSlots);
      if (incoming.length > remainingSlots) {
        setErrorMsg(
          isEn
            ? `Only the first ${remainingSlots} image(s) were added (max ${MAX_SMART_IMAGES}).`
            : `تەنها ${formatDigits(remainingSlots, language)} وێنەی یەکەم زیاد کران (زۆرترین ${formatDigits(MAX_SMART_IMAGES, language)} وێنە).`
        );
      }

      setIsCompressing(true);
      try {
        const compressed: CompressedUploadImage[] = [];
        for (let i = 0; i < slice.length; i++) {
          const f = slice[i];
          const fallbackName =
            f instanceof File && f.name
              ? f.name
              : `pasted-image-${Date.now()}-${i + 1}.png`;
          const item = await compressImageForSmartTranslator(f, fallbackName);
          compressed.push(item);
        }
        setImages((prev) => [...prev, ...compressed].slice(0, MAX_SMART_IMAGES));
        if (fromPaste && compressed.length > 0) {
          showPasteFeedback(
            'success',
            isEn
              ? `Pasted ${compressed.length} image(s) successfully.`
              : `${formatDigits(compressed.length, language)} وێنە بە سەرکەوتوویی پەیست کرا.`
          );
        }
        return compressed.length;
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : isEn
            ? 'Failed to process selected image(s).'
            : 'هەڵە لە ئامادەکردنی وێنەکان ڕوویدا.'
        );
        return 0;
      } finally {
        setIsCompressing(false);
      }
    },
    [isEn, language, showPasteFeedback]
  );

  const extractImagesFromClipboardData = useCallback((clipboardData: DataTransfer | null): Blob[] => {
    if (!clipboardData) return [];
    const results: Blob[] = [];
    const seenSizes = new Set<string>();

    const pushUnique = (blob: Blob | null) => {
      if (!blob || !blob.type.startsWith('image/')) return;
      const key = `${blob.type}:${blob.size}:${blob instanceof File ? blob.name : ''}`;
      if (!seenSizes.has(key)) {
        seenSizes.add(key);
        results.push(blob);
      }
    };

    if (clipboardData.items) {
      for (const item of Array.from(clipboardData.items)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          pushUnique(item.getAsFile());
        }
      }
    }

    if (results.length === 0 && clipboardData.files) {
      for (const file of Array.from(clipboardData.files)) {
        if (file.type.startsWith('image/')) {
          pushUnique(file);
        }
      }
    }

    // Fallback when a rich HTML copy includes an embedded base64 data:image
    if (results.length === 0 && typeof clipboardData.getData === 'function') {
      const html = clipboardData.getData('text/html');
      if (html && html.includes('data:image/')) {
        const match = html.match(/src=["'](data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+))["']/i);
        if (match && match[2] && match[3]) {
          try {
            const mime = match[2].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[2].toLowerCase();
            const b64 = match[3].replace(/\s+/g, '');
            const binary = atob(b64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) {
              bytes[i] = binary.charCodeAt(i);
            }
            pushUnique(new Blob([bytes], { type: mime }));
          } catch {
            // Ignore malformed embedded clipboard HTML image
          }
        }
      }
    }

    return results;
  }, []);

  const handlePasteImagesEvent = useCallback(
    (e: ClipboardEvent | React.ClipboardEvent) => {
      if (!isOpen || step !== 'input' || e.defaultPrevented) return;
      const clipboardData = e.clipboardData;
      const imageBlobs = extractImagesFromClipboardData(clipboardData);
      if (imageBlobs.length > 0) {
        e.preventDefault();
        void addImageFiles(imageBlobs, true);
      }
    },
    [isOpen, step, extractImagesFromClipboardData, addImageFiles]
  );

  // Listen globally while the input step is open so Ctrl+V / Cmd+V works anywhere in the modal
  useEffect(() => {
    if (!isOpen || step !== 'input') return;
    const listener = (e: ClipboardEvent) => {
      handlePasteImagesEvent(e);
    };
    window.addEventListener('paste', listener);
    return () => {
      window.removeEventListener('paste', listener);
    };
  }, [isOpen, step, handlePasteImagesEvent]);

  const handlePasteButtonClick = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      setErrorMsg(null);
      if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
        showPasteFeedback(
          'info',
          isEn
            ? 'Direct clipboard button is not supported here — press Ctrl+V (or Cmd+V) to paste your copied image.'
            : 'ئەم وێبگەڕە دوگمەی پەیستی ڕاستەوخۆ پشتگیری ناکات — تکایە Ctrl+V (یان Cmd+V) دابگرە.'
        );
        return;
      }

      try {
        const clipboardItems = await navigator.clipboard.read();
        const foundBlobs: Blob[] = [];
        for (const item of clipboardItems) {
          const imageType = item.types.find((t) => t.startsWith('image/'));
          if (imageType) {
            const blob = await item.getType(imageType);
            foundBlobs.push(blob);
          }
        }
        if (foundBlobs.length === 0) {
          showPasteFeedback(
            'info',
            isEn
              ? 'No copied image found in your clipboard. Copy an image or take a screenshot, then try again.'
              : 'هیچ وێنەیەکی کۆپیکراو لە کلیپبۆرددا نییە. سەرەتا وێنەیەک کۆپی بکە یان سکرینشۆت بگرە، دواتر دووبارە کلیک بکە.'
          );
          return;
        }
        await addImageFiles(foundBlobs, true);
      } catch {
        showPasteFeedback(
          'info',
          isEn
            ? 'Clipboard access was blocked by the browser — simply press Ctrl+V (or Cmd+V) to paste the image.'
            : 'وێبگەڕەکە ڕێگەی بە دوگمەی پەیست نەدا — بە سادەیی Ctrl+V (یان Cmd+V) دابگرە بۆ دانانی وێنەکە.'
        );
      }
    },
    [addImageFiles, isEn, showPasteFeedback]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      if (e.dataTransfer?.files?.length) {
        void addImageFiles(e.dataTransfer.files);
      }
    },
    [addImageFiles]
  );

  const populateFormFromResult = (res: SmartExtractResult) => {
    setName(res.name || '');
    setDesc(res.desc || '');
    setFullText(res.fullText || '');
    setAdditionalNotes(res.additionalNotes || '');
    setCategory(res.category || 'principality');
    setEraId(res.eraId || 4);

    if (!res.yearFound || res.timeSpanType === 'none') {
      setTimeMode('none');
      setStartYearInput('');
      setEndYearInput('');
      setStartEra('AD');
      setEndEra('AD');
      setStartCenturyInput('');
      setEndCenturyInput('');
      setStartCenturyEra('AD');
      setEndCenturyEra('AD');
    } else if (res.timeSpanType === 'single_year') {
      setTimeMode('single_year');
      setStartYearInput(res.startYear !== null ? String(Math.abs(res.startYear)) : '');
      setStartEra(res.isBC || (res.startYear !== null && res.startYear < 0) ? 'BC' : 'AD');
      setEndYearInput('');
      setEndEra('AD');
    } else if (res.timeSpanType === 'year_range') {
      setTimeMode('year_range');
      setStartYearInput(res.startYear !== null ? String(Math.abs(res.startYear)) : '');
      setStartEra(res.startYear !== null && res.startYear < 0 ? 'BC' : res.isBC ? 'BC' : 'AD');
      setEndYearInput(res.endYear !== null ? String(Math.abs(res.endYear)) : '');
      setEndEra(res.endYear !== null && res.endYear < 0 ? 'BC' : 'AD');
    } else if (res.timeSpanType === 'single_century') {
      setTimeMode('single_century');
      setStartCenturyInput(res.startCentury !== null ? String(Math.abs(res.startCentury)) : '');
      setStartCenturyEra(res.startCenturyBC || res.isBC ? 'BC' : 'AD');
      setEndCenturyInput('');
      setEndCenturyEra('AD');
    } else if (res.timeSpanType === 'century_range') {
      setTimeMode('century_range');
      setStartCenturyInput(res.startCentury !== null ? String(Math.abs(res.startCentury)) : '');
      setStartCenturyEra(res.startCenturyBC || res.isBC ? 'BC' : 'AD');
      setEndCenturyInput(res.endCentury !== null ? String(Math.abs(res.endCentury)) : '');
      setEndCenturyEra(res.endCenturyBC || res.startCenturyBC || res.isBC ? 'BC' : 'AD');
    }

    const hasCoords =
      res.lat !== null &&
      res.lng !== null &&
      Number.isFinite(res.lat) &&
      Number.isFinite(res.lng);

    let provId = res.provinceId || '';
    if (!provId && hasCoords) {
      const geomProv = matchFactToProvince(
        {
          id: 0,
          num: 0,
          eraId: res.eraId || 4,
          eraName: '',
          eraPeriod: '',
          name: res.name || '',
          desc: '',
          fullText: '',
          lat: res.lat as number,
          lng: res.lng as number,
          tag: '',
        },
        targetLang
      );
      if (geomProv && geomProv.id !== 'outside_global') {
        provId = geomProv.id;
      }
    }

    setProvinceId(provId);
    const matchedProvObj = provId ? getProvinceById(provId) : undefined;
    const cleanFallbackCity = matchedProvObj
      ? (targetLang === 'en' ? matchedProvObj.nameEn || matchedProvObj.name : matchedProvObj.name)
          .replace(/\s*\([^)]*\)/g, '')
          .trim()
      : '';
    setRegionName(res.region || cleanFallbackCity);
    setLatInput(hasCoords ? String((res.lat as number).toFixed(4)) : '');
    setLngInput(hasCoords ? String((res.lng as number).toFixed(4)) : '');

    // Auto-match exact district inside our 635 districts registry (coordinates first when available)
    const matchedDistrict = resolveDistrictForLocation({
      provinceId: provId || undefined,
      lat: hasCoords ? (res.lat as number) : undefined,
      lng: hasCoords ? (res.lng as number) : undefined,
      textFields: [res.districtName, res.region, res.name],
    });
    setDistrictId(matchedDistrict?.id || '');
    const extractedImg = (res.imageUrl || '').trim();
    if (extractedImg && /^https?:\/\//i.test(extractedImg) && !extractedImg.startsWith('data:')) {
      setImageUrl(extractedImg);
      setPreviewImgError(false);
    } else {
      setImageUrl('');
      setPreviewImgError(false);
    }
    setImageCaption(res.imageCaption || '');
    setConfirmSaveWithoutYear(false);
    setSaveValidationError(null);
  };

  const handleResolveLocationFromCoords = async (overrideLat?: number, overrideLng?: number) => {
    const targetLat = overrideLat ?? Number(latInput.trim());
    const targetLng = overrideLng ?? Number(lngInput.trim());
    if (
      !Number.isFinite(targetLat) ||
      !Number.isFinite(targetLng) ||
      targetLat < -90 ||
      targetLat > 90 ||
      targetLng < -180 ||
      targetLng > 180
    ) {
      return;
    }

    // 1. Instant local geometric province + nearest district resolution from coordinates
    const geomProv = matchFactToProvince(
      {
        id: 0,
        num: 0,
        eraId: eraId || 4,
        eraName: '',
        eraPeriod: '',
        name: name.trim(),
        desc: '',
        fullText: '',
        lat: targetLat,
        lng: targetLng,
        tag: '',
      },
      targetLang
    );
    if (geomProv && geomProv.id !== 'outside_global') {
      setProvinceId(geomProv.id);
      const instantDist = resolveDistrictForLocation({
        provinceId: geomProv.id,
        lat: targetLat,
        lng: targetLng,
        textFields: [],
      });
      setDistrictId(instantDist?.id || '');
      const cleanCity = (
        instantDist
          ? targetLang === 'en'
            ? instantDist.nameEn || instantDist.name
            : instantDist.name
          : geomProv.name
      )
        .replace(/\s*\([^)]*\)/g, '')
        .trim();
      if (cleanCity) setRegionName(cleanCity);
    }

    // 2. Refine via geocoder when online
    setIsResolvingCoords(true);
    try {
      const geo = await reverseGeocodeProvinceWithGoogle(targetLat, targetLng);
      if (geo.provinceId) {
        setProvinceId(geo.provinceId);
      }
      const detectedDist = resolveDistrictForLocation({
        provinceId: geo.provinceId,
        lat: targetLat,
        lng: targetLng,
        textFields: [geo.locality, geo.adminLevel2],
      });
      setDistrictId(detectedDist?.id || '');
      const matchedProv = geo.provinceId ? getProvinceById(geo.provinceId) : undefined;
      const cleanCity = (
        detectedDist
          ? targetLang === 'en'
            ? detectedDist.nameEn || detectedDist.name
            : detectedDist.name
          : geo.locality ||
            geo.adminLevel2 ||
            (matchedProv
              ? targetLang === 'en'
                ? matchedProv.nameEn || matchedProv.name
                : matchedProv.name
              : geo.provinceName || '')
      )
        .replace(/\s*\([^)]*\)/g, '')
        .trim();
      if (cleanCity) setRegionName(cleanCity);
    } catch {
      // Keep local geometric match if geocoder is unavailable
    } finally {
      setIsResolvingCoords(false);
    }
  };

  const handleAnalyze = async () => {
    setErrorMsg(null);
    if (images.length === 0 && !sourceText.trim() && parsedUrls.length === 0) {
      setErrorMsg(
        isEn
          ? 'Please add at least one image, paste some text, or enter a public link.'
          : 'تکایە لایەنی کەم وێنەیەک، دەقێک یان لینکێک دابنێ.'
      );
      return;
    }

    setIsExtracting(true);
    try {
      const res = await extractFactWithSmartTranslator({
        text: sourceText.trim(),
        urls: parsedUrls,
        images,
        targetLanguage: targetLang,
        extraInstructions: extraInstructions.trim(),
      });
      setExtractResult(res);
      populateFormFromResult(res);
      setStep('preview');
    } catch (err) {
      setErrorMsg(formatTranslationError(err, language));
    } finally {
      setIsExtracting(false);
    }
  };

  const handleResetAll = () => {
    setStep('input');
    setImages([]);
    setSourceText('');
    setSourceUrlsText('');
    setExtraInstructions('');
    setExtractResult(null);
    setErrorMsg(null);
    setSaveValidationError(null);
    setConfirmSaveWithoutYear(false);
    setImageUrl('');
  };

  const buildStructuredTimeFields = () => {
    if (timeMode === 'single_year') {
      const n = parseInt(startYearInput.trim(), 10);
      if (Number.isFinite(n) && n > 0) {
        const signed = startEra === 'BC' ? -n : n;
        const cNum = Math.ceil(n / 100) * (signed < 0 ? -1 : 1);
        return {
          timeSpanType: 'single_year' as const,
          startYear: signed,
          endYear: undefined,
          isBC: signed < 0,
          centuryNumber: cNum,
          year: formatYearRange(signed, undefined, targetLang),
          century: formatKurdishCentury(Math.abs(cNum), cNum < 0, true, targetLang),
        };
      }
    } else if (timeMode === 'year_range') {
      const n1 = parseInt(startYearInput.trim(), 10);
      const n2 = parseInt(endYearInput.trim(), 10);
      const s1 = Number.isFinite(n1) && n1 > 0 ? (startEra === 'BC' ? -n1 : n1) : undefined;
      const s2 = Number.isFinite(n2) && n2 > 0 ? (endEra === 'BC' ? -n2 : n2) : undefined;
      if (s1 !== undefined) {
        const low = s2 !== undefined ? Math.min(s1, s2) : s1;
        const high = s2 !== undefined ? Math.max(s1, s2) : undefined;
        const cNum = Math.ceil(Math.abs(low) / 100) * (low < 0 ? -1 : 1);
        return {
          timeSpanType: high !== undefined && high !== low ? ('year_range' as const) : ('single_year' as const),
          startYear: low,
          endYear: high !== undefined && high !== low ? high : undefined,
          isBC: low < 0,
          centuryNumber: cNum,
          year: formatYearRange(low, high, targetLang),
          century: formatKurdishCentury(Math.abs(cNum), cNum < 0, true, targetLang),
        };
      }
    } else if (timeMode === 'single_century') {
      const c = parseInt(startCenturyInput.trim(), 10);
      if (Number.isFinite(c) && c >= 1 && c <= 30) {
        const bc = startCenturyEra === 'BC';
        const span = centuryToYearSpan(c, bc);
        return {
          timeSpanType: 'single_century' as const,
          startCentury: c,
          startCenturyBC: bc,
          endCentury: undefined,
          endCenturyBC: undefined,
          startYear: span.startYear,
          endYear: span.endYear,
          isBC: bc,
          centuryNumber: bc ? -c : c,
          year: formatKurdishCentury(c, bc, false, targetLang),
          century: formatKurdishCentury(c, bc, true, targetLang),
        };
      }
    } else if (timeMode === 'century_range') {
      const c1 = parseInt(startCenturyInput.trim(), 10);
      const c2 = parseInt(endCenturyInput.trim(), 10);
      if (Number.isFinite(c1) && c1 >= 1 && Number.isFinite(c2) && c2 >= 1) {
        const bc1 = startCenturyEra === 'BC';
        const bc2 = endCenturyEra === 'BC';
        const span = centuryRangeToYearSpan(c1, bc1, c2, bc2);
        return {
          timeSpanType: 'century_range' as const,
          startCentury: c1,
          startCenturyBC: bc1,
          endCentury: c2,
          endCenturyBC: bc2,
          startYear: span.startYear,
          endYear: span.endYear,
          isBC: bc1,
          centuryNumber: bc1 ? -c1 : c1,
          year: formatKurdishCenturyRange(c1, bc1, c2, bc2, false, targetLang),
          century: formatKurdishCenturyRange(c1, bc1, c2, bc2, true, targetLang),
        };
      }
    }

    return {
      timeSpanType: undefined,
      startYear: undefined,
      endYear: undefined,
      isBC: false,
      centuryNumber: undefined,
      year: '',
      century: '',
    };
  };

  const resolveSafeCoords = () => {
    const parsedLat = Number(latInput.trim());
    const parsedLng = Number(lngInput.trim());
    if (
      latInput.trim() &&
      lngInput.trim() &&
      Number.isFinite(parsedLat) &&
      Number.isFinite(parsedLng) &&
      parsedLat >= -90 &&
      parsedLat <= 90 &&
      parsedLng >= -180 &&
      parsedLng <= 180
    ) {
      return { lat: parsedLat, lng: parsedLng };
    }
    const prov = provinceId ? getProvinceById(provinceId) : undefined;
    if (prov) return { lat: prov.center[0], lng: prov.center[1] };
    return { lat: 36.1912, lng: 44.0091 };
  };

  const handleOpenInFullEditor = () => {
    const timeFields = buildStructuredTimeFields();
    const coords = resolveSafeCoords();
    const cleanImg = imageUrl.trim();
    const safeImg = cleanImg && !cleanImg.startsWith('data:') ? resolveImageUrl(cleanImg) : undefined;

    const draft: SmartTranslatorPrefillDraft = {
      name: name.trim(),
      desc: desc.trim(),
      fullText: fullText.trim(),
      additionalNotes: additionalNotes.trim() || undefined,
      category,
      timeSpanType: timeFields.timeSpanType,
      startYear: timeFields.startYear,
      endYear: timeFields.endYear,
      isBC: timeFields.isBC,
      startCentury: 'startCentury' in timeFields ? timeFields.startCentury : undefined,
      endCentury: 'endCentury' in timeFields ? timeFields.endCentury : undefined,
      startCenturyBC: 'startCenturyBC' in timeFields ? timeFields.startCenturyBC : undefined,
      endCenturyBC: 'endCenturyBC' in timeFields ? timeFields.endCenturyBC : undefined,
      provinceId: provinceId || undefined,
      districtId: districtId || undefined,
      region: regionName.trim() || undefined,
      lat: coords.lat,
      lng: coords.lng,
      imageUrl: safeImg,
      imageCaption: imageCaption.trim() || undefined,
    };

    onClose();
    onOpenInFullEditor(draft);
  };

  const handleSaveDirect = () => {
    setSaveValidationError(null);
    if (!name.trim()) {
      setSaveValidationError(isEn ? 'Please enter a title.' : 'تکایە ناونیشانی بابەتەکە بنووسە.');
      return;
    }
    if (!fullText.trim() && !desc.trim()) {
      setSaveValidationError(
        isEn ? 'Please enter summary or full text.' : 'تکایە پوختە یان درێژەی بابەتەکە بنووسە.'
      );
      return;
    }
    if (imageUrl.trim().startsWith('data:')) {
      setSaveValidationError(
        isEn
          ? 'Please use an external image URL instead of base64 data.'
          : 'تکایە تەنها لینکی وێنە (URL) دابنێ، نەک داتای وێنە.'
      );
      return;
    }
    if (!hasValidYearNow && !confirmSaveWithoutYear) {
      setConfirmSaveWithoutYear(true);
      return;
    }

    const timeFields = buildStructuredTimeFields();
    const coords = resolveSafeCoords();
    const matchedEra = ERAS.find((e) => e.id === eraId) || ERAS[3];
    const resolvedProv = provinceId ? getProvinceById(provinceId) : undefined;
    const selectedDist = districtId
      ? availableDistricts.find((d) => d.id === districtId)
      : undefined;
    const safeImg = imageUrl.trim() ? resolveImageUrl(imageUrl.trim()) : undefined;
    const newId = Date.now();

    const newFact: FactItem = {
      id: newId,
      num: totalFactsCount + 1,
      eraId: matchedEra.id,
      eraName: targetLang === 'en' ? matchedEra.titleEn : matchedEra.title,
      eraPeriod: targetLang === 'en' ? matchedEra.rangeEn : matchedEra.range,
      name: name.trim(),
      desc: desc.trim() || fullText.trim().slice(0, 180),
      fullText: fullText.trim() || desc.trim(),
      ...(additionalNotes.trim() ? { additionalNotes: additionalNotes.trim() } : {}),
      lat: coords.lat,
      lng: coords.lng,
      zoom: 10,
      tag: category,
      category,
      collectionId: category,
      provinceId: provinceId || undefined,
      districtId: districtId || undefined,
      district: selectedDist
        ? targetLang === 'en'
          ? selectedDist.nameEn
          : selectedDist.name
        : undefined,
      region:
        regionName.trim() ||
        (resolvedProv
          ? (targetLang === 'en' ? resolvedProv.nameEn || resolvedProv.name : resolvedProv.name)
              .replace(/\s*\([^)]*\)/g, '')
              .trim()
          : undefined),
      year: timeFields.year,
      century: timeFields.century,
      timeSpanType: timeFields.timeSpanType,
      startYear: timeFields.startYear,
      endYear: timeFields.endYear,
      isBC: timeFields.isBC,
      centuryNumber: timeFields.centuryNumber,
      startCentury: 'startCentury' in timeFields ? timeFields.startCentury : undefined,
      endCentury: 'endCentury' in timeFields ? timeFields.endCentury : undefined,
      startCenturyBC: 'startCenturyBC' in timeFields ? timeFields.startCenturyBC : undefined,
      endCenturyBC: 'endCenturyBC' in timeFields ? timeFields.endCenturyBC : undefined,
      ...(safeImg ? { imageUrl: safeImg, images: [{ url: safeImg, ...(imageCaption.trim() ? { caption: imageCaption.trim() } : {}) }] } : {}),
      ...(imageCaption.trim() ? { imageCaption: imageCaption.trim() } : {}),
      isCustom: true,
      updatedAt: Date.now(),
    };

    onSaveFactDirect(newFact, { isEdit: false, notifyTelegram });
    handleResetAll();
    onClose();
  };

  if (!isOpen) return null;

  const inputBase = `w-full px-3 py-2 rounded-xl border text-xs sm:text-sm focus:outline-none focus:ring-2 transition-colors ${
    isDark
      ? 'bg-white/[0.05] border-white/15 text-white placeholder:text-slate-500 focus:border-amber-400 focus:ring-amber-400/20'
      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:ring-amber-500/20'
  }`;

  const labelBase = `block text-[11px] font-bold mb-1 ${
    isDark ? 'text-slate-300' : 'text-slate-700'
  }`;

  return (
    <div
      className="fixed inset-0 z-[2100] flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
      onClick={() => !isExtracting && onClose()}
      onPaste={handlePasteImagesEvent}
    >
      <div
        dir={dir}
        className={`relative w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-3xl border overflow-hidden text-start ${
          isDark
            ? 'bg-[#070b16] border-amber-500/40 text-slate-100 shadow-[0_25px_80px_rgba(0,0,0,0.95)]'
            : 'bg-white border-amber-300 text-slate-900 shadow-2xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`p-4 sm:p-5 border-b flex items-center justify-between gap-3 shrink-0 ${
            isDark
              ? 'border-white/10 bg-gradient-to-r from-amber-950/50 via-[#0b1022] to-indigo-950/50'
              : 'border-slate-200 bg-gradient-to-r from-amber-50 via-white to-indigo-50'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${
                isDark
                  ? 'bg-gradient-to-br from-amber-500/30 to-indigo-500/30 border-amber-400/50 text-amber-300'
                  : 'bg-gradient-to-br from-amber-100 to-indigo-100 border-amber-400 text-amber-800'
              }`}
            >
              <Wand2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-black font-heading truncate">
                  {isEn ? 'Smart Translator' : 'بەشی وەرگێڕی زیرەک'}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                    isDark
                      ? 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200'
                      : 'bg-indigo-100 border-indigo-300 text-indigo-800'
                  }`}
                >
                  {step === 'input'
                    ? isEn
                      ? 'Step 1/3: Input'
                      : 'هەنگاوی ١/٣: سەرچاوە'
                    : step === 'preview'
                    ? isEn
                      ? 'Step 2/3: Preview'
                      : 'هەنگاوی ٢/٣: پێشبینین'
                    : isEn
                    ? 'Step 3/3: Edit Form'
                    : 'هەنگاوی ٣/٣: دەسکاریکردن'}
                </span>
              </div>
              <p className={`text-[11px] leading-snug ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {isEn
                  ? 'Upload 1–20 images, text, or links in any language — automatically translated into Kurdish Sorani with preview before editing.'
                  : 'لە ١ تا ٢٠ وێنە، دەق یان لینک بە هەر زمانێک (عەرەبی، ئینگلیزی، ...) دابنێ؛ خۆکارانە دەکرێت بە کوردی و پێش دەسکاری پێشبینینت پیشان دەدرێت.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isExtracting}
            onClick={onClose}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer disabled:opacity-40 transition-colors shrink-0 ${
              isDark
                ? 'bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white border-white/10'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border-slate-300'
            }`}
            aria-label={isEn ? 'Close' : 'داخستن'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
          {step === 'input' ? (
            <>
              {/* Output Language Bar */}
              <div
                className={`p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 ${
                  isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="space-y-0.5">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <Languages className="w-4 h-4 text-amber-500" />
                    <span>
                      {isEn
                        ? 'Auto-translate any source language into:'
                        : 'هەر زمانێک بێت خۆکارانە بیکە بە:'}
                    </span>
                  </span>
                  <p className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {isEn
                      ? 'Arabic, English, Persian, Turkish, French, Kurmanji, etc. → translated automatically'
                      : 'عەرەبی، ئینگلیزی، فارسی، تورکی، کرمانجی، فەرەنسی و هەر زمانێکی تر خۆکارانە وەردەگێڕدرێت'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTargetLang('ckb')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                      targetLang === 'ckb'
                        ? 'bg-amber-400 text-slate-950 border-amber-500 font-extrabold'
                        : isDark
                        ? 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    کوردی سۆرانی
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetLang('en')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                      targetLang === 'en'
                        ? 'bg-amber-400 text-slate-950 border-amber-500 font-extrabold'
                        : isDark
                        ? 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    English
                  </button>
                </div>
              </div>

              {/* 1–20 Images Dropzone */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-amber-500" />
                    <span>
                      {isEn ? 'Images (1 to 20 pages/photos)' : 'وێنەکان (لە ١ وێنە تا ٢٠ وێنە)'}
                    </span>
                  </label>
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    <span
                      className={`px-2 py-0.5 rounded-lg border tabular-nums ${
                        images.length >= MAX_SMART_IMAGES
                          ? 'bg-amber-500/20 text-amber-400 border-amber-400/40'
                          : isDark
                          ? 'bg-white/5 text-slate-300 border-white/10'
                          : 'bg-slate-100 text-slate-700 border-slate-300'
                      }`}
                    >
                      {formatDigits(images.length, language)} / {formatDigits(MAX_SMART_IMAGES, language)}
                      {totalCompressedKb > 0 && ` • ${formatDigits(totalCompressedKb, language)} KB`}
                    </span>
                    {images.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setImages([])}
                        className="text-rose-500 hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{isEn ? 'Clear' : 'سڕینەوەی هەمووی'}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div
                  tabIndex={0}
                  onPaste={handlePasteImagesEvent}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => images.length < MAX_SMART_IMAGES && fileInputRef.current?.click()}
                  className={`rounded-2xl border-2 border-dashed p-5 text-center transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-400/70 ${
                    isDragging
                      ? 'border-amber-400 bg-amber-500/15 scale-[1.01]'
                      : isDark
                      ? 'border-white/20 bg-white/[0.02] hover:border-amber-400/60 hover:bg-amber-500/[0.05]'
                      : 'border-slate-300 bg-slate-50 hover:border-amber-500 hover:bg-amber-50/60'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        void addImageFiles(e.target.files);
                      }
                      e.target.value = '';
                    }}
                  />
                  {isCompressing ? (
                    <div className="flex flex-col items-center gap-2 py-2">
                      <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                      <span className="text-xs font-bold">
                        {isEn ? 'Optimizing images for OCR...' : 'ئامادەکردن و بچووککردنەوەی وێنەکان...'}
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2.5">
                      <Upload className={`w-6 h-6 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
                      <div className="space-y-1">
                        <p className="text-xs sm:text-sm font-bold">
                          {isEn
                            ? 'Click to select, drag & drop, or paste (Ctrl+V) up to 20 images'
                            : 'کلیک بکە، وێنەکان ڕابکێشە، یان بە Ctrl+V پەیست بکە (تا ٢٠ وێنە)'}
                        </p>
                        <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          {isEn
                            ? 'Book pages, screenshots, documents in Kurdish, Arabic, English, Persian or Turkish'
                            : 'پەڕەی کتێب، سکرینشۆت یان بەڵگەنامە بە کوردی، عەرەبی، ئینگلیزی، فارسی یان تورکی'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (images.length < MAX_SMART_IMAGES) {
                              fileInputRef.current?.click();
                            }
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                            isDark
                              ? 'bg-white/10 hover:bg-white/15 border-white/20 text-white'
                              : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5 text-amber-500" />
                          <span>{isEn ? 'Choose Images' : 'هەڵبژاردنی وێنە'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={images.length >= MAX_SMART_IMAGES}
                          onClick={handlePasteButtonClick}
                          className="preserve-contrast px-3.5 py-1.5 rounded-xl text-xs font-extrabold border border-amber-500/80 bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors"
                        >
                          <ClipboardPaste className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Paste Copied Image' : 'پەیستکردنی وێنەی کۆپیکراو'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {pasteFeedback && (
                  <div
                    className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                      pasteFeedback.kind === 'success'
                        ? isDark
                          ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                          : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : isDark
                        ? 'bg-sky-500/15 border-sky-400/40 text-sky-200'
                        : 'bg-sky-50 border-sky-300 text-sky-900'
                    }`}
                  >
                    {pasteFeedback.kind === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
                    ) : (
                      <Info className="w-4 h-4 shrink-0 text-sky-500" />
                    )}
                    <span>{pasteFeedback.message}</span>
                  </div>
                )}

                {images.length > 0 && (
                  <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2 pt-1">
                    {images.map((img, idx) => (
                      <div
                        key={img.id}
                        className={`relative group aspect-square rounded-xl overflow-hidden border ${
                          isDark ? 'border-white/15 bg-slate-900' : 'border-slate-300 bg-slate-100'
                        }`}
                      >
                        <img
                          src={img.previewUrl}
                          alt={img.fileName}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-1 start-1 px-1.5 py-0.5 rounded-md bg-black/75 text-white text-[10px] font-bold tabular-nums">
                          #{formatDigits(idx + 1, language)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setImages((prev) => prev.filter((item) => item.id !== img.id));
                          }}
                          className="absolute top-1 end-1 w-6 h-6 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer shadow"
                          title={isEn ? 'Remove image' : 'لابردنی وێنە'}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Text Input */}
              <div>
                <label className="text-xs font-extrabold flex items-center gap-1.5 mb-1.5">
                  <FileText className="w-4 h-4 text-sky-500" />
                  <span>{isEn ? 'Source Text (Optional)' : 'دەق / تێکست (ئارەزوومەندانە)'}</span>
                </label>
                <textarea
                  rows={5}
                  value={sourceText}
                  onChange={(e) => setSourceText(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Paste an article, post, or excerpt in any language...'
                      : 'دەقی بابەت، پۆست یان پەڕەی کتێب بە هەر زمانێک بێت لێرە دابنێ...'
                  }
                  className={`${inputBase} resize-y min-h-[110px] leading-relaxed`}
                />
              </div>

              {/* URLs Input */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-extrabold flex items-center gap-1.5">
                    <Link2 className="w-4 h-4 text-emerald-500" />
                    <span>{isEn ? 'Web Link / URL (Optional)' : 'لینک / URL (ئارەزوومەندانە)'}</span>
                  </label>
                  {parsedUrls.length > 0 && (
                    <span className="text-[11px] font-bold text-emerald-500 tabular-nums">
                      {formatDigits(parsedUrls.length, language)}{' '}
                      {isEn ? 'valid URL(s)' : 'لینکی دروست'}
                    </span>
                  )}
                </div>
                <textarea
                  dir="ltr"
                  rows={2}
                  value={sourceUrlsText}
                  onChange={(e) => setSourceUrlsText(e.target.value)}
                  placeholder="https://en.wikipedia.org/wiki/... (one URL per line)"
                  className={`${inputBase} font-mono text-xs resize-y`}
                />
              </div>

              {/* Extra Instructions */}
              <div>
                <label className={labelBase}>
                  {isEn
                    ? 'Extra Note for the AI (Optional)'
                    : 'ڕێنمایی زیاتر بۆ وەرگێڕی زیرەک (ئارەزوومەندانە)'}
                </label>
                <input
                  type="text"
                  value={extraInstructions}
                  onChange={(e) => setExtraInstructions(e.target.value)}
                  placeholder={
                    isEn
                      ? 'e.g. Combine all pages into one biography focusing on Kurdish history'
                      : 'بۆ نموونە: هەموو پەڕەکان یەک بخە و جەخت بکەرەوە سەر ناو و مێژووی میرنشینەکە'
                  }
                  className={inputBase}
                />
              </div>

              {errorMsg && (
                <div
                  className={`p-3 rounded-2xl border text-xs font-medium flex items-start gap-2 ${
                    isDark
                      ? 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                      : 'bg-rose-50 border-rose-300 text-rose-900'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </>
          ) : (
            <>
              {/* Top Controls Bar: Back / Preview↔Edit Toggle / Translation & Confidence Badges / New */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setStep('input')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1 cursor-pointer transition-colors ${
                      isDark
                        ? 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-200'
                        : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                    }`}
                  >
                    {dir === 'rtl' ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
                    <span>{isEn ? 'Sources' : 'سەرچاوەکان'}</span>
                  </button>

                  {/* Preview / Edit Switcher */}
                  <div
                    className={`inline-flex items-center p-0.5 rounded-xl border ${
                      isDark ? 'bg-white/5 border-white/15' : 'bg-slate-100 border-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setStep('preview')}
                      className={`px-3 py-1 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
                        step === 'preview'
                          ? 'bg-amber-400 text-slate-950 shadow-sm'
                          : isDark
                          ? 'text-slate-300 hover:text-white'
                          : 'text-slate-700 hover:text-slate-950'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Preview' : 'پێشبینین'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep('edit')}
                      className={`px-3 py-1 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
                        step === 'edit'
                          ? 'bg-amber-400 text-slate-950 shadow-sm'
                          : isDark
                          ? 'text-slate-300 hover:text-white'
                          : 'text-slate-700 hover:text-slate-950'
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Edit' : 'دەسکاری'}</span>
                    </button>
                  </div>

                  {extractResult?.detectedSourceLanguage && (
                    <span
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border flex items-center gap-1 ${
                        isDark
                          ? 'bg-sky-500/20 text-sky-200 border-sky-400/35'
                          : 'bg-sky-100 text-sky-900 border-sky-300'
                      }`}
                    >
                      <Languages className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {extractResult.wasTranslated
                          ? isEn
                            ? `Translated: ${extractResult.detectedSourceLanguage} → ${targetLang === 'en' ? 'English' : 'کوردی سۆرانی'}`
                            : `وەرگێڕدرا: ${extractResult.detectedSourceLanguage} ← ${targetLang === 'en' ? 'ئینگلیزی' : 'کوردی سۆرانی'}`
                          : isEn
                          ? `Source: ${extractResult.detectedSourceLanguage}`
                          : `زمانی سەرچاوە: ${extractResult.detectedSourceLanguage}`}
                      </span>
                    </span>
                  )}

                  {extractResult && (
                    <span
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border flex items-center gap-1 ${
                        extractResult.confidence === 'high'
                          ? isDark
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35'
                            : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                          : extractResult.confidence === 'medium'
                          ? isDark
                            ? 'bg-amber-500/20 text-amber-300 border-amber-400/35'
                            : 'bg-amber-100 text-amber-900 border-amber-300'
                          : isDark
                          ? 'bg-rose-500/20 text-rose-300 border-rose-400/35'
                          : 'bg-rose-100 text-rose-900 border-rose-300'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>
                        {isEn ? 'Accuracy:' : 'ئاستی دڵنیایی:'}{' '}
                        {extractResult.confidence === 'high'
                          ? isEn ? 'High' : 'بەرز'
                          : extractResult.confidence === 'medium'
                          ? isEn ? 'Medium' : 'ناوەند'
                          : isEn ? 'Low' : 'نزم'}
                      </span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleResetAll}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1 cursor-pointer ${
                    isDark
                      ? 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                      : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isEn ? 'New Extraction' : 'بابەتی نوێ'}</span>
                </button>
              </div>

              {/* CRITICAL MISSING YEAR WARNING */}
              {!hasValidYearNow && (
                <div
                  className={`p-3.5 rounded-2xl border-2 flex items-start gap-3 ${
                    isDark
                      ? 'bg-amber-500/15 border-amber-400/70 text-amber-100'
                      : 'bg-amber-50 border-amber-500 text-amber-950'
                  }`}
                >
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-500" />
                  <div className="space-y-0.5">
                    <p className="text-xs sm:text-sm font-black">
                      {isEn
                        ? 'Warning: No year or century was found in the source!'
                        : 'ئاگاداری: لە دەق و وێنەکاندا هیچ ساڵ یان سەدەیەک نەدۆزرایەوە!'}
                    </p>
                    <p className="text-xs opacity-90">
                      {extractResult?.yearWarning ||
                        (isEn
                          ? 'Please click Edit and enter the exact year or century manually before saving so no inaccurate date enters the website.'
                          : 'تکایە بچۆرە بەشی دەسکاری و خۆت ساڵ یان سەدەی دروست دابنێ تاکوو هیچ زانیارییەکی هەڵە داخل نەکرێت.')}
                    </p>
                  </div>
                </div>
              )}

              {/* LIVE PREVIEW BEFORE EDITING */}
              {step === 'preview' ? (() => {
                const previewTime = buildStructuredTimeFields();
                const previewCat = editableCategories.find((c) => c.id === category);
                const previewEra = ERAS.find((e) => e.id === eraId) || ERAS[3];
                const previewProv = provinceId ? getProvinceById(provinceId) : undefined;
                const previewDist = districtId
                  ? availableDistricts.find((d) => d.id === districtId)
                  : undefined;
                const previewCoords = resolveSafeCoords();
                const previewImg =
                  imageUrl.trim() && !imageUrl.trim().startsWith('data:')
                    ? resolveImageUrl(imageUrl.trim())
                    : '';
                const paragraphs = (fullText || '')
                  .split(/\n{2,}/)
                  .map((p) => p.trim())
                  .filter(Boolean);

                return (
                  <div className="space-y-4">
                    <div
                      dir={targetLang === 'en' ? 'ltr' : 'rtl'}
                      className={`rounded-3xl border overflow-hidden ${
                        isDark
                          ? 'bg-[#0b1122] border-amber-500/30 shadow-xl'
                          : 'bg-white border-slate-300 shadow-md'
                      }`}
                    >
                      {/* Optional Preview Image */}
                      {previewImg && !previewImgError && (
                        <div className="relative bg-slate-950/60 border-b border-white/10">
                          <img
                            src={previewImg}
                            alt={name || 'Preview'}
                            onError={() => setPreviewImgError(true)}
                            className="w-full max-h-64 object-cover"
                          />
                          {imageCaption.trim() && (
                            <p className="px-4 py-1.5 text-[11px] bg-black/70 text-slate-200">
                              {imageCaption.trim()}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="p-5 sm:p-6 space-y-4">
                        {/* Metadata Badges */}
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                              isDark
                                ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                                : 'bg-amber-100 text-amber-900 border-amber-300'
                            }`}
                          >
                            {previewCat
                              ? targetLang === 'en'
                                ? previewCat.nameEn || previewCat.name
                                : previewCat.name
                              : category}
                          </span>

                          <span
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                              isDark
                                ? 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40'
                                : 'bg-indigo-100 text-indigo-900 border-indigo-300'
                            }`}
                          >
                            {targetLang === 'en' ? previewEra.titleEn : previewEra.title}
                          </span>

                          <span
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 ${
                              hasValidYearNow
                                ? isDark
                                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                                  : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                : isDark
                                ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                                : 'bg-amber-100 text-amber-950 border-amber-500'
                            }`}
                          >
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span>
                              {hasValidYearNow
                                ? previewTime.year || previewTime.century
                                : targetLang === 'en'
                                ? 'No year specified'
                                : 'ساڵ دیاری نەکراوە'}
                            </span>
                          </span>
                        </div>

                        {/* Title */}
                        <div>
                          <h3 className="text-lg sm:text-xl font-black font-heading leading-snug">
                            {name.trim() ||
                              (targetLang === 'en' ? 'Untitled Entry' : 'بێ ناونیشان')}
                          </h3>
                        </div>

                        {/* Location Row */}
                        <div
                          className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs pb-3 border-b ${
                            isDark ? 'text-slate-300 border-white/10' : 'text-slate-700 border-slate-200'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1 font-bold">
                            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span>
                              {regionName.trim() ||
                                [
                                  previewDist
                                    ? targetLang === 'en'
                                      ? previewDist.nameEn
                                      : previewDist.name
                                    : null,
                                  previewProv
                                    ? (targetLang === 'en'
                                        ? previewProv.nameEn || previewProv.name
                                        : previewProv.name
                                      )
                                        .replace(/\s*\([^)]*\)/g, '')
                                        .trim()
                                    : null,
                                ]
                                  .filter((v, i, arr) => v && arr.indexOf(v) === i)
                                  .join(targetLang === 'en' ? ', ' : '، ') ||
                                (targetLang === 'en' ? 'City not specified' : 'شار دیاری نەکراوە')}
                            </span>
                          </span>
                          <span className="font-mono text-[10px] opacity-75" dir="ltr">
                            {previewCoords.lat.toFixed(4)}, {previewCoords.lng.toFixed(4)}
                            {extractResult?.coordsAreApproximate
                              ? targetLang === 'en'
                                ? ' (approx.)'
                                : ' (نزیکەیی)'
                              : ''}
                          </span>
                        </div>

                        {/* Summary Lead */}
                        {desc.trim() && (
                          <div
                            className={`p-3.5 rounded-2xl border text-xs sm:text-sm font-semibold leading-relaxed ${
                              isDark
                                ? 'bg-amber-500/[0.07] border-amber-400/25 text-amber-50'
                                : 'bg-amber-50/80 border-amber-200 text-slate-900'
                            }`}
                          >
                            {desc.trim()}
                          </div>
                        )}

                        {/* Full Text Preview */}
                        <div className="space-y-3 text-xs sm:text-sm leading-loose">
                          {paragraphs.length > 0 ? (
                            paragraphs.map((p, idx) => (
                              <p
                                key={idx}
                                className={isDark ? 'text-slate-200' : 'text-slate-800'}
                              >
                                {p}
                              </p>
                            ))
                          ) : (
                            <p className="italic opacity-60">
                              {targetLang === 'en'
                                ? 'No article body yet.'
                                : 'هیچ دەقێکی درێژە دانەنراوە.'}
                            </p>
                          )}
                        </div>

                      </div>
                    </div>

                    {/* Preview-step quick Telegram toggle + alerts */}
                    <label
                      className={`flex items-center gap-2 p-2.5 px-3 rounded-xl border cursor-pointer text-xs font-bold ${
                        isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={notifyTelegram}
                        onChange={(e) => setNotifyTelegram(e.target.checked)}
                        className="rounded accent-amber-500"
                      />
                      <Send className="w-3.5 h-3.5 text-sky-500" />
                      <span>
                        {isEn
                          ? 'Send to Telegram Bot after saving directly'
                          : 'دوای پاشەکەوتکردنی ڕاستەوخۆ بینێرە بۆ بۆتی تێلیگرام'}
                      </span>
                    </label>

                    {saveValidationError && (
                      <div
                        className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                          isDark
                            ? 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                            : 'bg-rose-50 border-rose-300 text-rose-900'
                        }`}
                      >
                        <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                        <span>{saveValidationError}</span>
                      </div>
                    )}

                    {confirmSaveWithoutYear && !hasValidYearNow && (
                      <div
                        className={`p-3 rounded-xl border-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2 ${
                          isDark
                            ? 'bg-amber-500/15 border-amber-400/60 text-amber-100'
                            : 'bg-amber-50 border-amber-500 text-amber-950'
                        }`}
                      >
                        <span>
                          {isEn
                            ? 'This entry still has no year. Click "Confirm Save Without Year" to proceed, or click "Edit" to add a date first.'
                            : 'ئەم بابەتە هێشتا ساڵی نییە. دەتوانیت «دەسکاریکردن» دابگریت بۆ دانانی ساڵ، یان دووبارە پاشەکەوت دابگریت.'}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })() : (
              <>
              {/* Title & Category & Era */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className={labelBase}>{isEn ? 'Title *' : 'ناونیشانی بابەت *'}</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={`${inputBase} font-bold`}
                  />
                </div>

                <div>
                  <label className={labelBase}>{isEn ? 'Category' : 'پۆلێن'}</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as CategoryId)}
                    className={inputBase}
                  >
                    {editableCategories.map((c) => (
                      <option key={c.id} value={c.id} className="text-slate-900">
                        {isEn ? c.nameEn || c.name : c.name}
                      </option>
                    ))}
                  </select>
                  {extractResult?.categoryReason && (
                    <p className={`text-[10px] mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {extractResult.categoryReason}
                    </p>
                  )}
                </div>

                <div>
                  <label className={labelBase}>{isEn ? 'Historical Era' : 'سەردەمی مێژوویی'}</label>
                  <select
                    value={eraId}
                    onChange={(e) => setEraId(Number(e.target.value))}
                    className={inputBase}
                  >
                    {ERAS.map((era) => (
                      <option key={era.id} value={era.id} className="text-slate-900">
                        {formatDigits(era.id, language)}. {isEn ? era.titleEn : era.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Date / Year Block */}
              <div
                className={`p-3.5 rounded-2xl border space-y-3 ${
                  !hasValidYearNow
                    ? isDark
                      ? 'bg-amber-500/10 border-amber-400/60'
                      : 'bg-amber-50/70 border-amber-400'
                    : isDark
                    ? 'bg-white/[0.03] border-white/10'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold flex items-center gap-1.5">
                    <Calendar className={`w-4 h-4 ${!hasValidYearNow ? 'text-amber-500' : 'text-emerald-500'}`} />
                    <span>{isEn ? 'Year / Century Verification' : 'ساڵ و سەدەی مێژوویی'}</span>
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'single_year', label: isEn ? 'Single Year' : 'ساڵێک' },
                      { id: 'year_range', label: isEn ? 'Year Range' : 'نێوان دوو ساڵ' },
                      { id: 'single_century', label: isEn ? 'Single Century' : 'سەدەیەک' },
                      { id: 'century_range', label: isEn ? 'Century Range' : 'نێوان دوو سەدە' },
                      { id: 'none', label: isEn ? 'No Date Yet' : 'بێ ساڵ' },
                    ] as Array<{ id: EditableTimeMode; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setTimeMode(m.id);
                        setConfirmSaveWithoutYear(false);
                      }}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                        timeMode === m.id
                          ? 'bg-amber-400 text-slate-950 border-amber-500 font-extrabold'
                          : isDark
                          ? 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {(timeMode === 'single_year' || timeMode === 'year_range') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex items-center gap-2">
                      <input
                        dir="ltr"
                        type="text"
                        inputMode="numeric"
                        value={startYearInput}
                        onChange={(e) => {
                          setStartYearInput(e.target.value.replace(/[^\d]/g, ''));
                          setConfirmSaveWithoutYear(false);
                        }}
                        placeholder={isEn ? 'Start year (e.g. 1850)' : 'ساڵی دەستپێک (بۆ نموونە 1850)'}
                        className={inputBase}
                      />
                      <select
                        value={startEra}
                        onChange={(e) => setStartEra(e.target.value as 'AD' | 'BC')}
                        className={`px-2.5 py-2 rounded-xl border text-xs font-bold shrink-0 ${
                          isDark ? 'bg-white/10 border-white/15 text-white' : 'bg-white border-slate-300 text-slate-900'
                        }`}
                      >
                        <option value="AD" className="text-slate-900">{isEn ? 'CE' : 'ز'}</option>
                        <option value="BC" className="text-slate-900">{isEn ? 'BCE' : 'پ.ز'}</option>
                      </select>
                    </div>

                    {timeMode === 'year_range' && (
                      <div className="flex items-center gap-2">
                        <input
                          dir="ltr"
                          type="text"
                          inputMode="numeric"
                          value={endYearInput}
                          onChange={(e) => setEndYearInput(e.target.value.replace(/[^\d]/g, ''))}
                          placeholder={isEn ? 'End year (e.g. 1920)' : 'ساڵی کۆتایی (بۆ نموونە 1920)'}
                          className={inputBase}
                        />
                        <select
                          value={endEra}
                          onChange={(e) => setEndEra(e.target.value as 'AD' | 'BC')}
                          className={`px-2.5 py-2 rounded-xl border text-xs font-bold shrink-0 ${
                            isDark ? 'bg-white/10 border-white/15 text-white' : 'bg-white border-slate-300 text-slate-900'
                          }`}
                        >
                          <option value="AD" className="text-slate-900">{isEn ? 'CE' : 'ز'}</option>
                          <option value="BC" className="text-slate-900">{isEn ? 'BCE' : 'پ.ز'}</option>
                        </select>
                      </div>
                    )}
                  </div>
                )}

                {(timeMode === 'single_century' || timeMode === 'century_range') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex items-center gap-2">
                      <input
                        dir="ltr"
                        type="text"
                        inputMode="numeric"
                        value={startCenturyInput}
                        onChange={(e) => {
                          setStartCenturyInput(e.target.value.replace(/[^\d]/g, ''));
                          setConfirmSaveWithoutYear(false);
                        }}
                        placeholder={isEn ? 'Century (e.g. 16)' : 'ژمارەی سەدە (بۆ نموونە 16)'}
                        className={inputBase}
                      />
                      <select
                        value={startCenturyEra}
                        onChange={(e) => setStartCenturyEra(e.target.value as 'AD' | 'BC')}
                        className={`px-2.5 py-2 rounded-xl border text-xs font-bold shrink-0 ${
                          isDark ? 'bg-white/10 border-white/15 text-white' : 'bg-white border-slate-300 text-slate-900'
                        }`}
                      >
                        <option value="AD" className="text-slate-900">{isEn ? 'CE' : 'ز'}</option>
                        <option value="BC" className="text-slate-900">{isEn ? 'BCE' : 'پ.ز'}</option>
                      </select>
                    </div>

                    {timeMode === 'century_range' && (
                      <div className="flex items-center gap-2">
                        <input
                          dir="ltr"
                          type="text"
                          inputMode="numeric"
                          value={endCenturyInput}
                          onChange={(e) => setEndCenturyInput(e.target.value.replace(/[^\d]/g, ''))}
                          placeholder={isEn ? 'End century (e.g. 18)' : 'سەدەی کۆتایی (بۆ نموونە 18)'}
                          className={inputBase}
                        />
                        <select
                          value={endCenturyEra}
                          onChange={(e) => setEndCenturyEra(e.target.value as 'AD' | 'BC')}
                          className={`px-2.5 py-2 rounded-xl border text-xs font-bold shrink-0 ${
                            isDark ? 'bg-white/10 border-white/15 text-white' : 'bg-white border-slate-300 text-slate-900'
                          }`}
                        >
                          <option value="AD" className="text-slate-900">{isEn ? 'CE' : 'ز'}</option>
                          <option value="BC" className="text-slate-900">{isEn ? 'BCE' : 'پ.ز'}</option>
                        </select>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Location Block */}
              <div
                className={`p-3.5 rounded-2xl border space-y-3 ${
                  isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-rose-500" />
                    <span>{isEn ? 'Province, District & Coordinates' : 'پارێزگا، قەزا/ناحیە و شوێن'}</span>
                  </span>
                  {extractResult?.coordsAreApproximate && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-400/35">
                      {isEn
                        ? 'Approximate pin — refine in Full Editor'
                        : 'پۆینت نزیکەییە — لە فۆڕمی سەرەکی وردتری بکە'}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelBase}>{isEn ? 'Province' : 'پارێزگا'}</label>
                    <select
                      value={provinceId}
                      onChange={(e) => {
                        const nextProv = e.target.value;
                        setProvinceId(nextProv);
                        setDistrictId('');
                        const provObj = getProvinceById(nextProv);
                        if (provObj) {
                          if (!regionName.trim()) {
                            const cleanCity = (
                              isEn ? provObj.nameEn || provObj.name : provObj.name
                            )
                              .replace(/\s*\([^)]*\)/g, '')
                              .trim();
                            setRegionName(cleanCity);
                          }
                          setLatInput(provObj.center[0].toFixed(4));
                          setLngInput(provObj.center[1].toFixed(4));
                        }
                      }}
                      className={inputBase}
                    >
                      <option value="" className="text-slate-900">
                        {isEn ? '— Outside / Select Province —' : '— دەرەوەی کوردستان / هەڵبژاردن —'}
                      </option>
                      {KURDISTAN_PROVINCES.map((p) => (
                        <option key={p.id} value={p.id} className="text-slate-900">
                          {isEn ? p.nameEn || p.name : p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelBase}>{isEn ? 'District / Subdistrict' : 'قەزا یان ناحیە'}</label>
                    <select
                      value={districtId}
                      onChange={(e) => {
                        const nextDist = e.target.value;
                        setDistrictId(nextDist);
                        const distObj = availableDistricts.find((d) => d.id === nextDist);
                        if (distObj && typeof distObj.lat === 'number' && typeof distObj.lng === 'number') {
                          setLatInput(distObj.lat.toFixed(4));
                          setLngInput(distObj.lng.toFixed(4));
                        }
                      }}
                      className={inputBase}
                    >
                      <option value="" className="text-slate-900">
                        {isEn ? '— Optional —' : '— ئارەزوومەندانە —'}
                      </option>
                      {availableDistricts.map((d) => (
                        <option key={d.id} value={d.id} className="text-slate-900">
                          {formatDistrictLabel(d, language)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelBase}>
                      {isEn
                        ? 'Geographic Location (City / Cities lived in only)'
                        : 'پێگەی جوگرافی (تەنها ناوی شار یان شارەکان)'}
                    </label>
                    <input
                      type="text"
                      value={regionName}
                      onChange={(e) => setRegionName(e.target.value)}
                      placeholder={
                        isEn
                          ? 'e.g. Sulaymaniyah, Baghdad, Istanbul'
                          : 'بۆ نموونە: سلێمانی، بەغدا، ئەستەنبووڵ'
                      }
                      className={inputBase}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className={labelBase}>Lat</label>
                        <input
                          dir="ltr"
                          type="text"
                          value={latInput}
                          onChange={(e) => {
                            const raw = e.target.value;
                            const pair = raw.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,،\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
                            if (pair) {
                              setLatInput(pair[1]);
                              setLngInput(pair[2]);
                              void handleResolveLocationFromCoords(Number(pair[1]), Number(pair[2]));
                              return;
                            }
                            setLatInput(raw);
                          }}
                          className={`${inputBase} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelBase}>Lng</label>
                        <input
                          dir="ltr"
                          type="text"
                          value={lngInput}
                          onChange={(e) => setLngInput(e.target.value)}
                          className={`${inputBase} font-mono`}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleResolveLocationFromCoords()}
                      disabled={isResolvingCoords || !latInput.trim() || !lngInput.trim()}
                      className={`w-full h-8 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                        isDark
                          ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25'
                          : 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                      }`}
                    >
                      {isResolvingCoords ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {isEn
                          ? 'Detect location from coordinates'
                          : 'دیاریکردنی شوێن بە پۆتان'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Summary & Full Text */}
              <div>
                <label className={labelBase}>
                  {isEn ? 'Summary (1 short sentence)' : 'پوختە (١ ڕستەی کورت)'}
                </label>
                <textarea
                  rows={2}
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  className={`${inputBase} resize-y leading-relaxed`}
                />
              </div>

              <div>
                <label className={labelBase}>
                  {isEn ? 'Full Article Text (Detailed) *' : 'درێژەی بابەت (تێر و تەسەل) *'}
                </label>
                <textarea
                  rows={8}
                  value={fullText}
                  onChange={(e) => setFullText(e.target.value)}
                  className={`${inputBase} resize-y min-h-[170px] leading-relaxed`}
                />
              </div>

              {/* Notes & Optional Image URL */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className={labelBase}>
                    {isEn ? 'Additional Notes / Sources' : 'تێبینیی زیادە و سەرچاوە'}
                  </label>
                  <textarea
                    rows={2}
                    value={additionalNotes}
                    onChange={(e) => setAdditionalNotes(e.target.value)}
                    className={`${inputBase} resize-y`}
                  />
                </div>

                <div>
                  <label className={labelBase}>
                    {isEn ? 'External Image URL (Optional)' : 'لینکی وێنەی سەرەکی URL (ئارەزوومەندانە)'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      dir="ltr"
                      type="url"
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://..."
                      className={`${inputBase} font-mono text-xs flex-1`}
                    />
                    {imageUrl.trim() && (
                      <button
                        type="button"
                        onClick={() => setImageUrl('')}
                        title={isEn ? 'Clear image URL' : 'سڕینەوەی لینکی وێنە'}
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                          isDark
                            ? 'bg-white/5 hover:bg-rose-500/20 border-white/15 text-slate-300 hover:text-rose-300'
                            : 'bg-white hover:bg-rose-50 border-slate-300 text-slate-600 hover:text-rose-600'
                        }`}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {imageUrl.trim() && /^https?:\/\//i.test(imageUrl.trim()) && !previewImgError && (
                    <div
                      className={`mt-2 rounded-xl overflow-hidden border w-28 h-20 ${
                        isDark ? 'border-white/15 bg-black/30' : 'border-slate-300 bg-slate-100'
                      }`}
                    >
                      <img
                        src={resolveImageUrl(imageUrl.trim())}
                        alt={imageCaption || name || 'Preview'}
                        onError={() => setPreviewImgError(true)}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                </div>
                <div>
                  <label className={labelBase}>
                    {isEn ? 'Image Caption' : 'ژێرنووسی وێنە'}
                  </label>
                  <input
                    type="text"
                    value={imageCaption}
                    onChange={(e) => setImageCaption(e.target.value)}
                    className={inputBase}
                  />
                </div>
              </div>

              {/* Telegram broadcast toggle */}
              <label
                className={`flex items-center gap-2 p-2.5 px-3 rounded-xl border cursor-pointer text-xs font-bold ${
                  isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <input
                  type="checkbox"
                  checked={notifyTelegram}
                  onChange={(e) => setNotifyTelegram(e.target.checked)}
                  className="rounded accent-amber-500"
                />
                <Send className="w-3.5 h-3.5 text-sky-500" />
                <span>
                  {isEn
                    ? 'Send to Telegram Bot after saving directly'
                    : 'دوای پاشەکەوتکردنی ڕاستەوخۆ بینێرە بۆ بۆتی تێلیگرام'}
                </span>
              </label>

              {saveValidationError && (
                <div
                  className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                    isDark
                      ? 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                      : 'bg-rose-50 border-rose-300 text-rose-900'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                  <span>{saveValidationError}</span>
                </div>
              )}

              {confirmSaveWithoutYear && !hasValidYearNow && (
                <div
                  className={`p-3 rounded-xl border-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2 ${
                    isDark
                      ? 'bg-amber-500/15 border-amber-400/60 text-amber-100'
                      : 'bg-amber-50 border-amber-500 text-amber-950'
                  }`}
                >
                  <span>
                    {isEn
                      ? 'This entry still has no year. Click "Save Directly" again to confirm saving without a year, or enter a year above.'
                      : 'ئەم بابەتە هێشتا ساڵی نییە. گەر دڵنیایت، دووبارە «پاشەکەوتکردنی ڕاستەوخۆ» دابگرە یان سەرەتا ساڵێک بنووسە.'}
                  </span>
                </div>
              )}
              </>
              )}
            </>
          )}
        </div>

        {/* Footer Action Bar */}
        <div
          className={`p-3.5 sm:p-4 border-t flex flex-wrap items-center justify-between gap-2 shrink-0 ${
            isDark ? 'border-white/10 bg-[#0a0f1d]' : 'border-slate-200 bg-slate-50'
          }`}
        >
          {step === 'input' ? (
            <>
              <span className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {isEn
                  ? 'Images are read for OCR only and are not stored in the database.'
                  : 'وێنەکان تەنها بۆ خوێندنەوەی دەق بەکاردێن و لە داتابەیس پاشەکەوت ناکرێن.'}
              </span>
              <button
                type="button"
                disabled={
                  isExtracting ||
                  isCompressing ||
                  (images.length === 0 && !sourceText.trim() && parsedUrls.length === 0)
                }
                onClick={handleAnalyze}
                className="preserve-contrast px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 hover:brightness-105 disabled:opacity-45 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-lg transition-all"
              >
                {isExtracting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>
                      {isEn
                        ? 'Reading & structuring...'
                        : 'خەریکی خوێندنەوە و دروستکردنی فۆڕم...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>
                      {isEn ? 'Analyze & Build Form' : 'شیکردنەوە و دروستکردنی فۆڕم'}
                    </span>
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {step === 'preview' ? (
                  <button
                    type="button"
                    onClick={() => setStep('edit')}
                    className="preserve-contrast px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:brightness-105 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-md transition-all"
                  >
                    <Pencil className="w-4 h-4" />
                    <span>{isEn ? 'Edit Fields' : 'دەسکاریکردن'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setStep('preview')}
                    className={`px-4 py-2.5 rounded-xl border font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition-colors ${
                      isDark
                        ? 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-100'
                        : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-900'
                    }`}
                  >
                    <Eye className="w-4 h-4 text-amber-500" />
                    <span>{isEn ? 'View Preview' : 'پێشبینین'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleOpenInFullEditor}
                  className={`px-4 py-2.5 rounded-xl border font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition-colors ${
                    isDark
                      ? 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-100'
                      : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-900'
                  }`}
                >
                  <ExternalLink className="w-4 h-4 text-amber-500" />
                  <span>
                    {isEn
                      ? 'Full Editor (Map & Photos)'
                      : 'فۆڕمی سەرەکی (نەخشە و وێنە)'}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveDirect}
                className="preserve-contrast px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-black text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-lg transition-all"
              >
                <Save className="w-4 h-4" />
                <span>
                  {confirmSaveWithoutYear && !hasValidYearNow
                    ? isEn
                      ? 'Confirm Save Without Year'
                      : 'دڵنیام، بێ ساڵ پاشەکەوت بکە'
                    : isEn
                    ? 'Save Directly to Website'
                    : 'پاشەکەوتکردنی ڕاستەوخۆ'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
