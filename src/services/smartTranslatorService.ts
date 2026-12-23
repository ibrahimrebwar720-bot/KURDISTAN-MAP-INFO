import { resolveAdminBearerToken } from './telegramBroadcastService';
import { TranslationApiError, formatTranslationError } from './aiTranslationService';
import type { CategoryId } from '../types/history';
import type { AppLanguage } from '../context/LanguageContext';

export const MAX_SMART_IMAGES = 20;

export interface CompressedUploadImage {
  id: string;
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  data: string; // raw base64 without data: prefix
  previewUrl: string; // data URL for thumbnail display
  sizeKb: number;
}

export interface SmartExtractResult {
  name: string;
  desc: string;
  fullText: string;
  additionalNotes: string;
  category: CategoryId;
  categoryReason: string;
  eraId: number;
  yearFound: boolean;
  yearWarning: string;
  yearEvidence: string;
  timeSpanType: 'single_year' | 'year_range' | 'single_century' | 'century_range' | 'none';
  startYear: number | null;
  endYear: number | null;
  isBC: boolean;
  startCentury: number | null;
  endCentury: number | null;
  startCenturyBC: boolean;
  endCenturyBC: boolean;
  yearDisplay: string;
  centuryDisplay: string;
  provinceId: string;
  districtName: string;
  region: string;
  lat: number | null;
  lng: number | null;
  coordsAreApproximate: boolean;
  imageUrl?: string;
  imageCaption: string;
  extractedSources: string[];
  warnings: string[];
  confidence: 'high' | 'medium' | 'low';
  detectedSourceLanguage: string;
  wasTranslated: boolean;
  processedImageCount: number;
  processedUrlCount: number;
}

function loadImageElement(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read image file.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Compresses a browser image File/Blob down to crisp OCR-friendly JPEG
 * (max 1280px longest edge, quality 0.78) so up to 20 images stay fast and compact.
 */
export async function compressImageForSmartTranslator(
  file: File | Blob,
  fallbackName = 'image.jpg'
): Promise<CompressedUploadImage> {
  const img = await loadImageElement(file);
  const MAX_EDGE = 1280;
  let { width, height } = img;
  if (width > MAX_EDGE || height > MAX_EDGE) {
    const ratio = Math.min(MAX_EDGE / width, MAX_EDGE / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }
  // White backdrop ensures transparent PNG text stays crisp for OCR
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  // Extra step-down if a dense page still exceeds ~700 KB encoded
  if (dataUrl.length > 950_000) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.65);
  }
  const commaIdx = dataUrl.indexOf(',');
  const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const sizeKb = Math.max(1, Math.round((base64Data.length * 0.75) / 1024));

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    fileName: file instanceof File && file.name ? file.name : fallbackName,
    mimeType: 'image/jpeg',
    data: base64Data,
    previewUrl: dataUrl,
    sizeKb,
  };
}

export function parseUrlsInput(raw: string): string[] {
  return raw
    .split(/[\n,\s]+/)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s))
    .slice(0, 10);
}

export async function extractFactWithSmartTranslator(params: {
  text: string;
  urls: string[];
  images: CompressedUploadImage[];
  targetLanguage: AppLanguage;
  extraInstructions?: string;
}): Promise<SmartExtractResult> {
  const adminToken = await resolveAdminBearerToken();
  if (!adminToken) {
    throw new TranslationApiError(
      'Administrator authentication required.',
      401,
      'UNAUTHORIZED'
    );
  }

  const response = await fetch('/api/smart-extract-fact', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      text: params.text,
      urls: params.urls,
      images: params.images.map((img) => ({
        mimeType: img.mimeType,
        data: img.data,
        fileName: img.fileName,
      })),
      targetLanguage: params.targetLanguage,
      extraInstructions: params.extraInstructions,
    }),
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new TranslationApiError(
      'The Smart Translator server endpoint returned an unexpected response.',
      response.status || 500,
      'HOST_API_UNAVAILABLE'
    );
  }

  const data = (await response.json()) as {
    result?: SmartExtractResult;
    error?: string;
    code?: string;
    retryAfterSeconds?: number;
  };

  if (!response.ok || !data.result) {
    throw new TranslationApiError(
      data.error || `HTTP ${response.status}`,
      response.status,
      data.code,
      data.retryAfterSeconds
    );
  }

  return data.result;
}

export { formatTranslationError };
