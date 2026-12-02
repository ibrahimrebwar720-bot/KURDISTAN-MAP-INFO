import { FactItem } from '../data/kurdishHistoryData';
import type { AppLanguage } from '../context/LanguageContext';
import {
  centuryRangeToYearSpan,
  centuryToYearSpan,
  extractCenturiesFromText,
  formatKurdishCentury,
  formatKurdishCenturyRange,
  normalizeYearString,
} from './yearUtils';

function yearToCenturyNumber(year: number): { century: number; isBC: boolean } {
  if (year < 0) {
    return { century: Math.max(1, Math.ceil(Math.abs(year) / 100)), isBC: true };
  }
  return { century: Math.max(1, Math.ceil(Math.max(1, year) / 100)), isBC: false };
}

function spanToCenturyBounds(
  startYear: number,
  endYear: number
): { startCentury: number; startBC: boolean; endCentury: number; endBC: boolean } {
  const s = Math.min(startYear, endYear);
  const e = Math.max(startYear, endYear);

  // Legacy data sometimes stored 1100..1200 for 12th century (where s % 100 === 0 and e === s + 100)
  const adjStart = s >= 0 && s % 100 === 0 && e >= s + 100 ? s + 1 : s;
  const adjEnd = e < 0 && e % 100 === 0 && s <= e - 100 ? e - 1 : e;

  const startInfo = yearToCenturyNumber(adjStart);
  const endInfo = yearToCenturyNumber(adjEnd);
  return {
    startCentury: startInfo.century,
    startBC: startInfo.isBC,
    endCentury: endInfo.century,
    endBC: endInfo.isBC,
  };
}

/**
 * Deterministically reconciles corrupted century metadata on a FactItem without guessing.
 * Protects against:
 * 1) "Time-bomb" entries where `startCentury` or `endCentury` was saved as `1` (e.g. from Kurdish digits),
 *    while `startYear`/`endYear`, `year`, `century`, or `centuryNumber` holds the real century.
 * 2) Entries where `startYear: 1, endYear: 100` conflicts with an explicit century label such as "16th Century CE".
 */
export function reconcileFactCenturyFields<T extends Partial<FactItem>>(
  fact: T,
  lang: AppLanguage = 'ckb'
): { fact: T; changed: boolean; reason?: string } {
  if (!fact) return { fact, changed: false };

  const parsedYear = extractCenturiesFromText(fact.year);
  const parsedCentury = extractCenturiesFromText(fact.century);
  const explicitText = parsedYear || parsedCentury;

  const isFirstCenturySpan = fact.startYear === 1 && fact.endYear === 100;

  // Case 1: startYear=1 & endYear=100 (or corrupted centuryNumber=1) while explicit text clearly specifies a non-1st century
  if (
    explicitText &&
    (explicitText.startCentury !== 1 ||
      explicitText.endCentury !== 1 ||
      explicitText.startBC ||
      explicitText.endBC) &&
    (isFirstCenturySpan ||
      typeof fact.startYear !== 'number' ||
      (typeof fact.centuryNumber === 'number' && Math.abs(fact.centuryNumber) === 1))
  ) {
    const span = explicitText.isRange
      ? centuryRangeToYearSpan(
          explicitText.startCentury,
          explicitText.startBC,
          explicitText.endCentury,
          explicitText.endBC
        )
      : centuryToYearSpan(explicitText.startCentury, explicitText.startBC);

    const newTimeSpanType = explicitText.isRange ? 'century_range' : 'single_century';
    const newCenturyNum =
      span.startYear < 0 ? -explicitText.startCentury : explicitText.startCentury;
    const formattedYear = explicitText.isRange
      ? formatKurdishCenturyRange(
          explicitText.startCentury,
          explicitText.startBC,
          explicitText.endCentury,
          explicitText.endBC,
          false,
          lang
        )
      : formatKurdishCentury(explicitText.startCentury, explicitText.startBC, false, lang);
    const formattedCentury = explicitText.isRange
      ? formatKurdishCenturyRange(
          explicitText.startCentury,
          explicitText.startBC,
          explicitText.endCentury,
          explicitText.endBC,
          true,
          lang
        )
      : formatKurdishCentury(explicitText.startCentury, explicitText.startBC, true, lang);

    const patched: T = {
      ...fact,
      timeSpanType: newTimeSpanType,
      startYear: span.startYear,
      endYear: span.endYear,
      isBC: span.startYear < 0,
      startCentury: explicitText.startCentury,
      startCenturyBC: explicitText.startBC,
      endCentury: explicitText.isRange ? explicitText.endCentury : undefined,
      endCenturyBC: explicitText.isRange ? explicitText.endBC : undefined,
      centuryNumber: newCenturyNum,
      year: fact.year && parsedYear ? fact.year : formattedYear,
      century: fact.century && parsedCentury ? fact.century : formattedCentury,
    };
    return { fact: patched, changed: true, reason: 'explicit_century_text_override' };
  }

  // Case 2: Time-bomb single_century or century_range where startCentury/endCentury was saved as `1` (or missing)
  // while startYear/endYear, explicit text, or centuryNumber holds a real century.
  const isCenturyMode =
    fact.timeSpanType === 'single_century' || fact.timeSpanType === 'century_range';

  if (isCenturyMode) {
    let realC1: number | undefined;
    let realC1BC = Boolean(fact.startCenturyBC ?? fact.isBC);
    let realC2: number | undefined;
    let realC2BC = Boolean(fact.endCenturyBC ?? fact.isBC);

    if (explicitText) {
      realC1 = explicitText.startCentury;
      realC1BC = explicitText.startBC;
      realC2 = explicitText.endCentury;
      realC2BC = explicitText.endBC;
    } else if (
      typeof fact.startYear === 'number' &&
      typeof fact.endYear === 'number' &&
      !isFirstCenturySpan &&
      Math.abs(fact.startYear) >= 1
    ) {
      const bounds = spanToCenturyBounds(fact.startYear, fact.endYear);
      realC1 = bounds.startCentury;
      realC1BC = bounds.startBC;
      realC2 = bounds.endCentury;
      realC2BC = bounds.endBC;
    } else if (typeof fact.centuryNumber === 'number' && Math.abs(fact.centuryNumber) > 1) {
      realC1 = Math.abs(fact.centuryNumber);
      realC1BC = fact.centuryNumber < 0;
      realC2 = realC1;
      realC2BC = realC1BC;
    }

    if (realC1 !== undefined) {
      const needsStartCenturyFix =
        fact.startCentury !== realC1 || fact.startCenturyBC !== realC1BC;
      const needsEndCenturyFix =
        fact.timeSpanType === 'century_range' &&
        realC2 !== undefined &&
        (fact.endCentury !== realC2 || fact.endCenturyBC !== realC2BC);
      const expectedCenturyNum = realC1BC ? -realC1 : realC1;
      const needsCenturyNumFix = fact.centuryNumber !== expectedCenturyNum;

      // Only trigger if startCentury/endCentury was missing or mismatched (especially wrongly 1)
      if (needsStartCenturyFix || needsEndCenturyFix || needsCenturyNumFix) {
        const span =
          fact.timeSpanType === 'century_range' && realC2 !== undefined
            ? centuryRangeToYearSpan(realC1, realC1BC, realC2, realC2BC)
            : centuryToYearSpan(realC1, realC1BC);

        const patched: T = {
          ...fact,
          startCentury: realC1,
          startCenturyBC: realC1BC,
          ...(fact.timeSpanType === 'century_range' && realC2 !== undefined
            ? { endCentury: realC2, endCenturyBC: realC2BC }
            : {}),
          centuryNumber: expectedCenturyNum,
          ...(isFirstCenturySpan
            ? {
                startYear: span.startYear,
                endYear: span.endYear,
                isBC: span.startYear < 0,
              }
            : {}),
        };
        return { fact: patched, changed: true, reason: 'start_century_mismatch' };
      }
    }
  }

  return { fact, changed: false };
}

export type DateRepairCategory =
  | 'timebomb_metadata'
  | 'recovered_from_counterpart'
  | 'recovered_from_text'
  | 'recovered_from_parent'
  | 'ambiguous_1ce';

export interface DateRepairPlanItem {
  fact: FactItem;
  category: DateRepairCategory;
  confidence: 'exact' | 'suggested' | 'manual';
  sourceNoteCkb: string;
  sourceNoteEn: string;
  currentLabel: string;
  proposedPatch?: Partial<FactItem>;
  proposedLabelCkb?: string;
  proposedLabelEn?: string;
  counterpartFact?: FactItem;
}

function buildCenturyPatch(
  startC: number,
  startBC: boolean,
  endC: number,
  endBC: boolean,
  lang: AppLanguage
): { patch: Partial<FactItem>; labelCkb: string; labelEn: string } {
  const isRange = startC !== endC || startBC !== endBC;
  const span = isRange
    ? centuryRangeToYearSpan(startC, startBC, endC, endBC)
    : centuryToYearSpan(startC, startBC);

  const labelCkb = isRange
    ? formatKurdishCenturyRange(startC, startBC, endC, endBC, false, 'ckb')
    : formatKurdishCentury(startC, startBC, false, 'ckb');
  const labelEn = isRange
    ? formatKurdishCenturyRange(startC, startBC, endC, endBC, false, 'en')
    : formatKurdishCentury(startC, startBC, false, 'en');

  const centuryCkb = isRange
    ? formatKurdishCenturyRange(startC, startBC, endC, endBC, true, 'ckb')
    : formatKurdishCentury(startC, startBC, true, 'ckb');
  const centuryEn = isRange
    ? formatKurdishCenturyRange(startC, startBC, endC, endBC, true, 'en')
    : formatKurdishCentury(startC, startBC, true, 'en');

  return {
    patch: {
      timeSpanType: isRange ? 'century_range' : 'single_century',
      startYear: span.startYear,
      endYear: span.endYear,
      isBC: span.startYear < 0,
      startCentury: startC,
      startCenturyBC: startBC,
      endCentury: isRange ? endC : undefined,
      endCenturyBC: isRange ? endBC : undefined,
      centuryNumber: span.startYear < 0 ? -startC : startC,
      year: lang === 'en' ? labelEn : labelCkb,
      century: lang === 'en' ? centuryEn : centuryCkb,
    },
    labelCkb,
    labelEn,
  };
}

function hijriToCeYear(hijri: number): number {
  return Math.round(hijri - hijri / 33 + 622);
}

function extractCueFromText(
  fact: FactItem
): { startC: number; startBC: boolean; endC: number; endBC: boolean; cueCkb: string; cueEn: string } | null {
  const combined = `${fact.name || ''} ${fact.desc || ''} ${fact.fullText || ''} ${fact.additionalNotes || ''}`;
  const norm = normalizeYearString(combined);

  // 1. Check explicit century phrase in text (> 1)
  const centRegex = /(?:سەدەی\s*(\d{1,2})|\b(\d{1,2})(?:st|nd|rd|th)\s+century\b)/gi;
  let m: RegExpExecArray | null;
  while ((m = centRegex.exec(norm)) !== null) {
    const c = parseInt(m[1] || m[2], 10);
    if (c >= 2 && c <= 21) {
      const slice = norm.slice(Math.max(0, m.index - 10), Math.min(norm.length, m.index + 35));
      const isBC = /پ\.ز|پێش\s*زایین|\bb\.?c\.?e?\b/i.test(slice);
      return {
        startC: c,
        startBC: isBC,
        endC: c,
        endBC: isBC,
        cueCkb: `دۆزرایەوە لە دەقەکەدا: سەدەی ${c}`,
        cueEn: `Found in text: ${c}th Century`,
      };
    }
  }

  // 2. Check explicit Gregorian CE years (e.g. "١٤٦٢ی ز", "1763 CE")
  const ceMatches: number[] = [];
  const ceRegex = /\b(6[5-9]\d|[7-9]\d{2}|1[0-9]{3}|20[0-2]\d)\s*(?:ی\s*)?(?:زایینی|ز|CE|AD)\b/gi;
  while ((m = ceRegex.exec(norm)) !== null) {
    const y = parseInt(m[1], 10);
    if (y >= 650 && y <= 2026) ceMatches.push(y);
  }
  if (ceMatches.length > 0) {
    const minY = Math.min(...ceMatches);
    const maxY = Math.max(...ceMatches);
    const c1 = Math.ceil(minY / 100);
    const c2 = Math.ceil(maxY / 100);
    return {
      startC: c1,
      startBC: false,
      endC: c2,
      endBC: false,
      cueCkb: `لە ساڵی دەقەکەوە (${ceMatches[0]} ز)`,
      cueEn: `From Gregorian year in text (${ceMatches[0]} CE)`,
    };
  }

  // 3. Check explicit Hijri years (e.g. "٥٧٠ی کۆچی", "٩٠٠ی کۆچی", "١٣٠٤ی کۆچی")
  const hijriMatches: number[] = [];
  const hijriRegex = /\b(\d{3,4})\s*(?:ی\s*)?(?:کۆچی|هیجری|هـ|AH)\b/gi;
  while ((m = hijriRegex.exec(norm)) !== null) {
    const h = parseInt(m[1], 10);
    if (h >= 50 && h <= 1450) hijriMatches.push(hijriToCeYear(h));
  }
  if (hijriMatches.length > 0) {
    const minY = Math.min(...hijriMatches);
    const maxY = Math.max(...hijriMatches);
    const c1 = Math.ceil(minY / 100);
    const c2 = Math.ceil(maxY / 100);
    return {
      startC: c1,
      startBC: false,
      endC: c2,
      endBC: false,
      cueCkb: `گۆڕدرا لە ساڵی کۆچیی دەقەکەوە (~${hijriMatches[0]} ز)`,
      cueEn: `Converted from Hijri year in text (~${hijriMatches[0]} CE)`,
    };
  }

  // 4. Standalone 4-digit historical years (700..1999) excluding eraId-4 modern cutoff noise
  const standaloneYears: number[] = [];
  const standRegex = /\b(1[0-9]{3})\b/g;
  while ((m = standRegex.exec(norm)) !== null) {
    const y = parseInt(m[1], 10);
    if (y >= 1000 && y <= 1985) standaloneYears.push(y);
  }
  if (standaloneYears.length > 0) {
    const minY = Math.min(...standaloneYears);
    const maxY = Math.max(...standaloneYears);
    const c1 = Math.ceil(minY / 100);
    const c2 = Math.ceil(maxY / 100);
    return {
      startC: c1,
      startBC: false,
      endC: c2,
      endBC: false,
      cueCkb: `لە ساڵی ناو دەقەکەوە (${standaloneYears[0]})`,
      cueEn: `From year mentioned in text (${standaloneYears[0]})`,
    };
  }

  return null;
}

/**
 * Analyzes facts (and optionally the counterpart language archive) to find:
 * 1) Entries with corrupted startCentury/endCentury (= 1) or startYear=1/endYear=100 contradicting their real century text
 * 2) Entries already overwritten to "سەدەی ١ی ز" (1st Century CE) during Islamic/Modern eras or via century/year confusion,
 *    with automatic recovery suggestions from counterpart archive, text dates, Hijri conversion, or linked parents.
 */
export function analyzeCorruptedCenturyFacts(
  primaryFacts: FactItem[],
  counterpartFacts: FactItem[] = [],
  lang: AppLanguage = 'ckb'
): DateRepairPlanItem[] {
  const counterpartMap = new Map<number, FactItem>();
  counterpartFacts.forEach((f) => counterpartMap.set(f.id, f));

  const primaryById = new Map<number, FactItem>();
  primaryFacts.forEach((f) => primaryById.set(f.id, f));

  const items: DateRepairPlanItem[] = [];

  for (const fact of primaryFacts) {
    const counterpart = counterpartMap.get(fact.id);

    // 1. Check deterministic metadata mismatch ("timebomb" or "16th Century CE" with startYear=1)
    const reconciled = reconcileFactCenturyFields(fact, lang);
    if (reconciled.changed) {
      const f = reconciled.fact;
      const c1 = f.startCentury || Math.abs(f.centuryNumber || 1);
      const c1BC = Boolean(f.startCenturyBC ?? f.isBC);
      const c2 = f.endCentury || c1;
      const c2BC = Boolean(f.endCenturyBC ?? c1BC);
      const isRange = f.timeSpanType === 'century_range' && (c1 !== c2 || c1BC !== c2BC);

      const labelCkb = isRange
        ? formatKurdishCenturyRange(c1, c1BC, c2, c2BC, false, 'ckb')
        : formatKurdishCentury(c1, c1BC, false, 'ckb');
      const labelEn = isRange
        ? formatKurdishCenturyRange(c1, c1BC, c2, c2BC, false, 'en')
        : formatKurdishCentury(c1, c1BC, false, 'en');

      items.push({
        fact,
        category: 'timebomb_metadata',
        confidence: 'exact',
        sourceNoteCkb:
          'زانیاریی شاراوەی سەدە ببووە ١ (مەترسی تێکچوون لە کاتی دەستکاریدا) — چاک دەکرێتەوە بۆ سەدە ڕاستەقینەکەی.',
        sourceNoteEn:
          'Corrupted hidden century field (= 1) matched real century label — safely restored.',
        currentLabel: fact.year || fact.century || '1 CE',
        proposedPatch: {
          timeSpanType: f.timeSpanType,
          startYear: f.startYear,
          endYear: f.endYear,
          isBC: f.isBC,
          startCentury: f.startCentury,
          startCenturyBC: f.startCenturyBC,
          endCentury: f.endCentury,
          endCenturyBC: f.endCenturyBC,
          centuryNumber: f.centuryNumber,
          year: f.year,
          century: f.century,
        },
        proposedLabelCkb: labelCkb,
        proposedLabelEn: labelEn,
        counterpartFact: counterpart,
      });
      continue;
    }

    // 2. Check special case like "١٨ - ١٩ ز" saved as years 18..19 instead of centuries 18..19
    if (
      typeof fact.startYear === 'number' &&
      typeof fact.endYear === 'number' &&
      fact.startYear > 1 &&
      fact.startYear <= 21 &&
      fact.endYear > 1 &&
      fact.endYear <= 21 &&
      !fact.isBC &&
      fact.eraId >= 4
    ) {
      const built = buildCenturyPatch(fact.startYear, false, fact.endYear, false, lang);
      items.push({
        fact,
        category: 'recovered_from_text',
        confidence: 'suggested',
        sourceNoteCkb: `ژمارەی سەدە (${fact.startYear} - ${fact.endYear}) وەک ساڵ تۆمار کرابوو`,
        sourceNoteEn: `Century numbers (${fact.startYear}–${fact.endYear}) were saved as literal years CE`,
        currentLabel: fact.year || `${fact.startYear} - ${fact.endYear}`,
        proposedPatch: built.patch,
        proposedLabelCkb: built.labelCkb,
        proposedLabelEn: built.labelEn,
        counterpartFact: counterpart,
      });
      continue;
    }

    // 3. Check already overwritten "1 CE" facts:
    // Any fact with startYear===1 && endYear===100 (or centuryNumber===1 & !isBC)
    // EXCEPT genuine classical/1st-century facts (eraId === 3 like Adiabene unless counterpart disagrees!)
    const isStuckAtFirstCenturyCE =
      !fact.isBC &&
      ((fact.startYear === 1 && fact.endYear === 100) ||
        (fact.centuryNumber === 1 && typeof fact.startYear !== 'number'));

    if (!isStuckAtFirstCenturyCE) continue;

    // 3a. Check counterpart archive (e.g. facts_en still has "15th Century CE", "16th Century CE", etc.)
    if (counterpart) {
      const cpParsed =
        extractCenturiesFromText(counterpart.year) ||
        extractCenturiesFromText(counterpart.century);

      if (
        cpParsed &&
        (cpParsed.startCentury !== 1 || cpParsed.endCentury !== 1 || cpParsed.startBC)
      ) {
        const built = buildCenturyPatch(
          cpParsed.startCentury,
          cpParsed.startBC,
          cpParsed.endCentury,
          cpParsed.endBC,
          lang
        );
        items.push({
          fact,
          category: 'recovered_from_counterpart',
          confidence: 'exact',
          sourceNoteCkb: `وەرگیرایەوە لە ئەرشیفی زمانەکەی ترەوە (${lang === 'ckb' ? 'ئینگلیزی' : 'کوردی'})`,
          sourceNoteEn: `Recovered from ${lang === 'ckb' ? 'English' : 'Kurdish'} archive entry`,
          currentLabel: fact.year || fact.century || 'سەدەی ١ی ز',
          proposedPatch: built.patch,
          proposedLabelCkb: built.labelCkb,
          proposedLabelEn: built.labelEn,
          counterpartFact: counterpart,
        });
        continue;
      }

      if (
        typeof counterpart.startYear === 'number' &&
        Math.abs(counterpart.startYear) > 100
      ) {
        const bounds = spanToCenturyBounds(
          counterpart.startYear,
          counterpart.endYear ?? counterpart.startYear
        );
        const built = buildCenturyPatch(
          bounds.startCentury,
          bounds.startBC,
          bounds.endCentury,
          bounds.endBC,
          lang
        );
        items.push({
          fact,
          category: 'recovered_from_counterpart',
          confidence: 'exact',
          sourceNoteCkb: `وەرگیرایەوە لە ئەرشیفی زمانەکەی ترەوە (${counterpart.year || counterpart.startYear})`,
          sourceNoteEn: `Recovered from counterpart archive (${counterpart.year || counterpart.startYear})`,
          currentLabel: fact.year || fact.century || 'سەدەی ١ی ز',
          proposedPatch: built.patch,
          proposedLabelCkb: built.labelCkb,
          proposedLabelEn: built.labelEn,
          counterpartFact: counterpart,
        });
        continue;
      }
    }

    // For eraId === 3 (Classical / 1st Century CE like Adiabene) with no disagreeing counterpart,
    // 1st Century CE can be historically valid — only flag eraId >= 4 (Islamic/Modern) or explicit century mismatch.
    if (fact.eraId < 4) continue;

    // 3b. Extract date cues from fullText / desc / additionalNotes (Gregorian or Hijri years)
    const textCue = extractCueFromText(fact);
    if (textCue) {
      const built = buildCenturyPatch(
        textCue.startC,
        textCue.startBC,
        textCue.endC,
        textCue.endBC,
        lang
      );
      items.push({
        fact,
        category: 'recovered_from_text',
        confidence: 'suggested',
        sourceNoteCkb: textCue.cueCkb,
        sourceNoteEn: textCue.cueEn,
        currentLabel: fact.year || fact.century || 'سەدەی ١ی ز',
        proposedPatch: built.patch,
        proposedLabelCkb: built.labelCkb,
        proposedLabelEn: built.labelEn,
        counterpartFact: counterpart,
      });
      continue;
    }

    // 3c. Check linked parent fact (only if parent itself has a valid non-1CE span)
    if (typeof fact.parentFactId === 'number') {
      const parent = primaryById.get(fact.parentFactId);
      if (
        parent &&
        typeof parent.startYear === 'number' &&
        Math.abs(parent.startYear) > 100
      ) {
        const bounds = spanToCenturyBounds(
          parent.startYear,
          parent.endYear ?? parent.startYear
        );
        const built = buildCenturyPatch(
          bounds.startCentury,
          bounds.startBC,
          bounds.endCentury,
          bounds.endBC,
          lang
        );
        items.push({
          fact,
          category: 'recovered_from_parent',
          confidence: 'suggested',
          sourceNoteCkb: `خەمڵێنراو لە بابەتی سەرەکییەوە («${parent.name}»)`,
          sourceNoteEn: `Suggested from parent topic ("${parent.name}")`,
          currentLabel: fact.year || fact.century || 'سەدەی ١ی ز',
          proposedPatch: built.patch,
          proposedLabelCkb: built.labelCkb,
          proposedLabelEn: built.labelEn,
          counterpartFact: counterpart,
        });
        continue;
      }
    }

    // 3d. Still stuck at 1 CE in Islamic/Modern era without text cues -> manual quick-edit entry
    items.push({
      fact,
      category: 'ambiguous_1ce',
      confidence: 'manual',
      sourceNoteCkb:
        'گۆڕدراوە بۆ سەدەی ١ی زایینی بەڵام ساڵی تەواو لە دەقەکەدا نییە — کلیک لە دەستکاری بکە بۆ دیاریکردنی سەدە.',
      sourceNoteEn:
        'Turned into 1st Century CE with no explicit year in text — click Edit to set its century.',
      currentLabel: fact.year || fact.century || 'سەدەی ١ی ز',
      counterpartFact: counterpart,
    });
  }

  // Sort: manual & counterpart/text recovered (most visibly broken 1 CE) at top, then timebombs
  const priorityOrder: Record<DateRepairCategory, number> = {
    recovered_from_counterpart: 0,
    recovered_from_text: 1,
    recovered_from_parent: 2,
    ambiguous_1ce: 3,
    timebomb_metadata: 4,
  };

  return items.sort((a, b) => priorityOrder[a.category] - priorityOrder[b.category]);
}
