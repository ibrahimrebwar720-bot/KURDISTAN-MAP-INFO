import { kurdishWordMatch } from './kurdishProvincesData';
import { normalizeKurdishSearchText } from '../utils/kurdishSearch';
import { SOUTH_KURDISTAN_DISTRICTS } from './districts/southKurdistan';
import { EAST_KURDISTAN_DISTRICTS } from './districts/eastKurdistan';
import { NORTH_KURDISTAN_DISTRICTS } from './districts/northKurdistan';
import { WEST_KURDISTAN_DISTRICTS } from './districts/westKurdistan';

export type DistrictKind = 'district' | 'subdistrict';

export interface KurdishDistrictItem {
  id: string;
  provinceId: string;
  kind: DistrictKind;
  parentDistrictId?: string;
  name: string;
  nameEn: string;
  lat: number;
  lng: number;
  /** Local dispersion radius in degrees (~0.032° ≈ 3.5km for Nahiya, ~0.055° ≈ 6km for Qaza) */
  radiusDeg: number;
  aliases: string[];
}

export const KURDISTAN_DISTRICTS: KurdishDistrictItem[] = [
  ...SOUTH_KURDISTAN_DISTRICTS,
  ...NORTH_KURDISTAN_DISTRICTS,
  ...EAST_KURDISTAN_DISTRICTS,
  ...WEST_KURDISTAN_DISTRICTS,
];

const DISTRICT_BY_ID = new Map<string, KurdishDistrictItem>();
KURDISTAN_DISTRICTS.forEach((d) => DISTRICT_BY_ID.set(d.id, d));

export function getDistrictById(id: string | null | undefined): KurdishDistrictItem | undefined {
  if (!id) return undefined;
  return DISTRICT_BY_ID.get(id.trim());
}

export function getDistrictsForProvince(provinceId: string | null | undefined): KurdishDistrictItem[] {
  if (!provinceId) return [];
  return KURDISTAN_DISTRICTS.filter((d) => d.provinceId === provinceId);
}

export function formatDistrictLabel(
  district: KurdishDistrictItem,
  lang: 'ckb' | 'en' = 'ckb',
  includeKindPrefix = true
): string {
  const baseName = lang === 'en' ? district.nameEn : district.name;
  if (!includeKindPrefix) return baseName;
  if (lang === 'en') {
    return district.kind === 'district' ? `${baseName} (District)` : `${baseName} (Sub-district)`;
  }
  return district.kind === 'district' ? `قەزای ${baseName}` : `ناحیەی ${baseName}`;
}

/**
 * Matches a district or sub-district from text fields (place name, adminLevel2, locality, desc, title).
 */
export function findDistrictByText(
  text: string | null | undefined,
  provinceId?: string
): KurdishDistrictItem | undefined {
  if (!text || !text.trim()) return undefined;
  const pool = provinceId
    ? KURDISTAN_DISTRICTS.filter((d) => d.provinceId === provinceId)
    : KURDISTAN_DISTRICTS;

  // Prefer subdistricts or exact/longer aliases first so "Deraluk" beats "Amedi" if both appear
  const sortedPool = [...pool].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'subdistrict' ? -1 : 1;
    return b.name.length - a.name.length;
  });

  const normText = normalizeKurdishSearchText(text);
  for (const dist of sortedPool) {
    const terms = [dist.name, dist.nameEn, ...dist.aliases];
    for (const term of terms) {
      if (!term) continue;
      if (kurdishWordMatch(text, term)) {
        return dist;
      }
      const normTerm = normalizeKurdishSearchText(term);
      if (normTerm.length >= 4 && normText.includes(normTerm)) {
        return dist;
      }
    }
  }
  return undefined;
}

const LNG_SCALE = Math.cos((37 * Math.PI) / 180);

/**
 * Finds the closest district/sub-district within `maxDistDeg` of (lat, lng).
 */
export function findNearestDistrictByCoords(
  lat: number,
  lng: number,
  provinceId?: string,
  maxDistDeg = 0.16
): KurdishDistrictItem | undefined {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  const pool = provinceId
    ? KURDISTAN_DISTRICTS.filter((d) => d.provinceId === provinceId)
    : KURDISTAN_DISTRICTS;

  let best: KurdishDistrictItem | undefined;
  let bestDist = Infinity;
  for (const dist of pool) {
    const d = Math.hypot(lat - dist.lat, (lng - dist.lng) * LNG_SCALE);
    if (d <= maxDistDeg && d < bestDist) {
      bestDist = d;
      best = dist;
    }
  }
  return best;
}

/**
 * Resolves the best matching district from explicit districtId, text clues, or coordinates.
 */
export function resolveDistrictForLocation(params: {
  districtId?: string;
  provinceId?: string;
  lat?: number;
  lng?: number;
  textFields?: Array<string | undefined | null>;
}): KurdishDistrictItem | undefined {
  if (params.districtId) {
    const exact = getDistrictById(params.districtId);
    if (exact) return exact;
  }

  for (const field of params.textFields || []) {
    if (!field || !field.trim()) continue;
    const matched = findDistrictByText(field, params.provinceId);
    if (matched) return matched;
  }

  if (
    typeof params.lat === 'number' &&
    typeof params.lng === 'number' &&
    Number.isFinite(params.lat) &&
    Number.isFinite(params.lng) &&
    !(Math.abs(params.lat) < 0.0001 && Math.abs(params.lng) < 0.0001)
  ) {
    return findNearestDistrictByCoords(params.lat, params.lng, params.provinceId, 0.14);
  }

  return undefined;
}
