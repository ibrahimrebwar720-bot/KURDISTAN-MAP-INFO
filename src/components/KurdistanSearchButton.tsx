import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

type Pt = [number, number];
type Strand = Pt[];

const POINTS_PER_STRAND = 13;
const MORPH_DURATION_MS = 720;

function resamplePolyline(vertices: Pt[], count = POINTS_PER_STRAND): Strand {
  if (vertices.length === 0) {
    return Array.from({ length: count }, () => [50, 50] as Pt);
  }
  if (vertices.length === 1) {
    return Array.from({ length: count }, () => vertices[0]);
  }
  const cum: number[] = [0];
  for (let i = 1; i < vertices.length; i++) {
    const dx = vertices[i][0] - vertices[i - 1][0];
    const dy = vertices[i][1] - vertices[i - 1][1];
    cum.push(cum[i - 1] + Math.hypot(dx, dy));
  }
  const totalLen = cum[cum.length - 1] || 1;
  const out: Pt[] = [];
  for (let k = 0; k < count; k++) {
    const target = (k / (count - 1)) * totalLen;
    let idx = 0;
    while (idx < cum.length - 2 && cum[idx + 1] < target) idx++;
    const segLen = cum[idx + 1] - cum[idx] || 1;
    const localT = (target - cum[idx]) / segLen;
    out.push([
      vertices[idx][0] + (vertices[idx + 1][0] - vertices[idx][0]) * localT,
      vertices[idx][1] + (vertices[idx + 1][1] - vertices[idx][1]) * localT,
    ]);
  }
  return out;
}

function buildArcStrand(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
  steps = 8
): Strand {
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const rad = ((startDeg + ((endDeg - startDeg) * i) / steps) * Math.PI) / 180;
    pts.push([cx + Math.cos(rad) * r, cy + Math.sin(rad) * r]);
  }
  return resamplePolyline(pts);
}

// 6-strand Greater Kurdistan silhouette matching TabBarThreadMorph (0..100 space)
const KURDISTAN_STRANDS: Strand[] = [
  resamplePolyline([
    [8, 44.7], [11.8, 43.8], [12.9, 41.1], [18.6, 41.8], [21.8, 45.9],
    [28.8, 46.3], [33.9, 49], [37.3, 46.2], [41.6, 46.3],
  ]),
  resamplePolyline([
    [41.6, 46.3], [48.1, 47], [49.3, 52.6], [55.7, 56.3], [59, 63.1],
    [62.7, 68.8], [68.1, 69.7], [73.3, 73.6], [75.8, 81.2],
  ]),
  resamplePolyline([
    [75.8, 81.2], [80.1, 85.5], [85.1, 83.6], [87.7, 77.4], [91.5, 75.7],
    [89.3, 69.3], [83.2, 68.5], [82.8, 63.1], [79.1, 60.2],
  ]),
  resamplePolyline([
    [79.1, 60.2], [80.6, 54.3], [79.2, 49.6], [73.6, 47.6], [69.9, 43.2],
    [65.2, 39.7], [59.9, 36.2], [58.7, 29.4], [56.8, 23.2],
  ]),
  resamplePolyline([
    [56.8, 23.2], [50.3, 19.6], [49.9, 13.8], [44.4, 15.9], [39.4, 15.8],
    [34.4, 16.3], [31.3, 20.1], [24.6, 19.9], [20.4, 16.9],
  ]),
  resamplePolyline([
    [20.4, 16.9], [15.4, 18.8], [9.6, 21], [8.3, 25.2], [13.3, 26.2],
    [14.3, 29.8], [10.2, 34.8], [11.9, 39.7], [8, 44.7],
  ]),
];

const KURDISTAN_CLOSED_PATH =
  'M ' +
  KURDISTAN_STRANDS.flatMap((s, idx) => (idx === 0 ? s : s.slice(1)))
    .map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(' L ') +
  ' Z';

// 6-strand Lucide Magnifying Glass (cx=45.8, cy=45.8, r=33.3 + handle [69.4, 69.4] -> [87.5, 87.5])
const MAGNIFIER_STRANDS: Strand[] = [
  buildArcStrand(45.83, 45.83, 33.33, 180, 252),
  buildArcStrand(45.83, 45.83, 33.33, 108, 180),
  buildArcStrand(45.83, 45.83, 33.33, 36, 108),
  resamplePolyline([[69.4, 69.4], [87.5, 87.5]]),
  buildArcStrand(45.83, 45.83, 33.33, -36, 36),
  buildArcStrand(45.83, 45.83, 33.33, 252, 324),
];

function easeInOutQuart(t: number): number {
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function pointsToSmoothSvgPath(pts: Pt[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i][0] + pts[i + 1][0]) * 0.5;
    const midY = (pts[i][1] + pts[i + 1][1]) * 0.5;
    d += ` Q ${pts[i][0].toFixed(2)} ${pts[i][1].toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last[0].toFixed(2)} ${last[1].toFixed(2)}`;
  return d;
}

function interpolateStrands(
  fromStrands: Strand[],
  toStrands: Strand[],
  rawProgress: number,
  directionSign: number
): string[] {
  const t = easeInOutQuart(clamp01(rawProgress));
  const softArc = Math.sin(clamp01(rawProgress) * Math.PI) * 2.2;
  const paths: string[] = [];

  for (let s = 0; s < fromStrands.length; s++) {
    const aStrand = fromStrands[s];
    const bStrand = toStrands[s];
    const pts: Pt[] = [];

    for (let j = 0; j < POINTS_PER_STRAND; j++) {
      const baseX = aStrand[j][0] + (bStrand[j][0] - aStrand[j][0]) * t;
      const baseY = aStrand[j][1] + (bStrand[j][1] - aStrand[j][1]) * t;
      const edgeWeight = Math.sin((j / (POINTS_PER_STRAND - 1)) * Math.PI);
      const lift = edgeWeight * softArc;
      pts.push([baseX + lift * 0.45 * directionSign, baseY - lift]);
    }

    paths.push(pointsToSmoothSvgPath(pts));
  }

  return paths;
}

interface KurdistanSearchButtonProps {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  openAriaLabel: string;
  clearOrCloseTitle: string;
  variant: 'map' | 'archive';
  onFocusInput?: () => void;
  onAfterClear?: () => void;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  children?: React.ReactNode;
}

export const KurdistanSearchButton: React.FC<KurdistanSearchButtonProps> = ({
  value,
  onChange,
  placeholder,
  openAriaLabel,
  clearOrCloseTitle,
  variant,
  onFocusInput,
  onAfterClear,
  containerRef,
  children,
}) => {
  const { colorMode } = useTheme();
  const isDark = colorMode === 'dark';

  const [isExpanded, setIsExpanded] = useState<boolean>(() => value.trim().length > 0);
  const [morphKey, setMorphKey] = useState(0);
  const [isMorphing, setIsMorphing] = useState(false);

  const internalRef = useRef<HTMLDivElement | null>(null);
  const endSlotRef = useRef<HTMLSpanElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const originCenterXRef = useRef<number | null>(null);

  const travelGroupRef = useRef<SVGGElement | null>(null);
  const pathRefs = useRef<(SVGPathElement | null)[]>([]);
  const glowRefs = useRef<(SVGPathElement | null)[]>([]);
  const fillRef = useRef<SVGPathElement | null>(null);

  const setWrapperRef = (el: HTMLDivElement | null) => {
    internalRef.current = el;
    if (containerRef) {
      containerRef.current = el;
    }
  };

  // Auto-open if parent updates value non-empty (e.g. from Hero search handoff)
  useEffect(() => {
    if (value.trim().length > 0) {
      setIsExpanded(true);
    }
  }, [value]);

  // Collapse automatically when clicking outside and input is empty
  useEffect(() => {
    if (!isExpanded) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (internalRef.current && !internalRef.current.contains(target)) {
        if (value.trim().length === 0) {
          setIsMorphing(false);
          setIsExpanded(false);
        }
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isExpanded, value]);

  // Tab-bar-style thread morph: glides across the opening search bar
  // (right -> left in RTL, left -> right in LTR) via Magnifier -> Kurdistan -> Magnifier
  useLayoutEffect(() => {
    if (morphKey === 0 || !isExpanded) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      setIsMorphing(false);
      return;
    }

    let rafId = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      const wrapperEl = internalRef.current;
      const endEl = endSlotRef.current;
      if (!wrapperEl || !endEl) {
        setIsMorphing(false);
        return;
      }

      const wrapperRect = wrapperEl.getBoundingClientRect();
      const endRect = endEl.getBoundingClientRect();
      if (wrapperRect.width <= 0 || wrapperRect.height <= 0 || endRect.width <= 0) {
        setIsMorphing(false);
        return;
      }

      const u = clamp01((now - startTs) / MORPH_DURATION_MS);
      const moveP = easeInOutQuart(u);

      const startX =
        originCenterXRef.current !== null
          ? originCenterXRef.current - wrapperRect.left
          : wrapperRect.width * 0.5;
      const endX = endRect.left + endRect.width * 0.5 - wrapperRect.left;
      const directionSign = endX >= startX ? 1 : -1;

      const cx = startX + (endX - startX) * moveP;
      const cy = wrapperRect.height * 0.5 - Math.sin(u * Math.PI) * 1.6;

      // Matches 16px Lucide icon scale (0.16), gently blooming to 0.255 for Kurdistan mid-flight
      const bloom = Math.sin(u * Math.PI);
      const svgScale = 0.16 + bloom * 0.095;

      let paths: string[];
      let kurdistanFillOpacity = 0;

      if (u < 0.36) {
        const p = u / 0.36;
        paths = interpolateStrands(MAGNIFIER_STRANDS, KURDISTAN_STRANDS, p, directionSign);
        if (p > 0.62) {
          kurdistanFillOpacity = ((p - 0.62) / 0.38) * 0.22;
        }
      } else if (u < 0.62) {
        paths = KURDISTAN_STRANDS.map(pointsToSmoothSvgPath);
        kurdistanFillOpacity = 0.22;
      } else {
        const p = (u - 0.62) / 0.38;
        paths = interpolateStrands(KURDISTAN_STRANDS, MAGNIFIER_STRANDS, p, -directionSign);
        if (p < 0.38) {
          kurdistanFillOpacity = (1 - p / 0.38) * 0.22;
        }
      }

      for (let i = 0; i < 6; i++) {
        const d = paths[i] || '';
        pathRefs.current[i]?.setAttribute('d', d);
        glowRefs.current[i]?.setAttribute('d', d);
      }
      if (fillRef.current) {
        fillRef.current.setAttribute('opacity', kurdistanFillOpacity.toFixed(3));
      }
      if (travelGroupRef.current) {
        travelGroupRef.current.setAttribute(
          'transform',
          `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) scale(${svgScale.toFixed(4)}) translate(-50 -50)`
        );
      }

      if (u < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setIsMorphing(false);
      }
    };

    tick(startTs);
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [morphKey, isExpanded]);

  const handleOpen = () => {
    const rect = internalRef.current?.getBoundingClientRect();
    originCenterXRef.current = rect ? rect.left + rect.width * 0.5 : null;
    setIsExpanded(true);
    setIsMorphing(true);
    setMorphKey((k) => k + 1);
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const handleClearOrClose = () => {
    if (value.length > 0) {
      onChange('');
      onAfterClear?.();
      inputRef.current?.focus();
    } else {
      setIsMorphing(false);
      setIsExpanded(false);
      onAfterClear?.();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (value.length > 0) {
        onChange('');
      } else {
        setIsMorphing(false);
        setIsExpanded(false);
      }
      onAfterClear?.();
    }
  };

  const threadStroke = isDark ? 'var(--theme-accent-light, #fbbf24)' : '#b45309';
  const threadGlow = 'var(--theme-accent, #f59e0b)';

  const containerSurfaceClass =
    variant === 'map'
      ? `glass-dock-2026 rounded-xl border transition-[width,border-color,background-color] duration-300 ease-out shadow-lg ${
          isExpanded
            ? 'w-[min(216px,54vw)] sm:w-56 border-amber-400/55'
            : 'w-8.5 border-transparent hover:border-amber-400/45'
        }`
      : `rounded-xl border transition-[width,border-color,background-color] duration-300 ease-out ${
          isDark
            ? isExpanded
              ? 'w-[min(216px,54vw)] sm:w-56 md:w-60 bg-white/[0.07] border-amber-400/60'
              : 'w-8.5 bg-white/[0.06] hover:bg-white/[0.12] border-white/10'
            : isExpanded
            ? 'w-[min(216px,54vw)] sm:w-56 md:w-60 bg-white border-amber-500 shadow-xs'
            : 'w-8.5 bg-slate-100 hover:bg-slate-200 border-slate-300 shadow-xs'
        }`;

  return (
    <div ref={setWrapperRef} className="relative shrink-0">
      <div className={`relative h-8.5 flex items-center overflow-hidden ${containerSurfaceClass}`}>
        {!isExpanded ? (
          <button
            type="button"
            onClick={handleOpen}
            className={`w-full h-full flex items-center justify-center cursor-pointer active:scale-95 transition-transform ${
              isDark ? 'text-amber-400 hover:text-amber-300' : 'text-amber-800 hover:text-amber-950'
            }`}
            title={openAriaLabel}
            aria-label={openAriaLabel}
          >
            <Search className="w-4 h-4 shrink-0" />
          </button>
        ) : (
          <div className="w-full h-full flex items-center ps-3 pe-1.5 gap-1">
            <input
              ref={inputRef}
              type="text"
              value={value}
              onFocus={onFocusInput}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              className={`bare-input min-w-0 flex-1 bg-transparent text-xs font-medium text-start focus:outline-none ${
                isDark ? 'text-white placeholder:text-slate-400' : 'text-slate-900 placeholder:text-slate-500'
              }`}
            />

            <button
              type="button"
              onClick={handleClearOrClose}
              className={`p-0.5 rounded shrink-0 cursor-pointer transition-colors ${
                isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
              }`}
              title={clearOrCloseTitle}
              aria-label={clearOrCloseTitle}
            >
              <X className="w-3.5 h-3.5" />
            </button>

            {/* Destination Magnifier Slot on the end side (left side in RTL) */}
            <span
              ref={endSlotRef}
              className="relative w-6 h-6 shrink-0 inline-flex items-center justify-center"
            >
              <Search
                className={`w-4 h-4 shrink-0 transition-opacity duration-150 ${
                  isMorphing
                    ? 'opacity-0'
                    : isDark
                    ? 'text-amber-400 opacity-100'
                    : 'text-amber-700 opacity-100'
                }`}
              />
            </span>
          </div>
        )}
      </div>

      {/* Inline Thread-Morph Flight Overlay (Magnifier -> Kurdistan -> Magnifier) */}
      {isExpanded && isMorphing && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full overflow-visible z-20"
          fill="none"
        >
          <g ref={travelGroupRef}>
            <path ref={fillRef} d={KURDISTAN_CLOSED_PATH} fill={threadGlow} opacity="0" />
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <React.Fragment key={idx}>
                <path
                  ref={(el) => {
                    glowRefs.current[idx] = el;
                  }}
                  stroke={threadGlow}
                  strokeWidth="20"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.20"
                />
                <path
                  ref={(el) => {
                    pathRefs.current[idx] = el;
                  }}
                  stroke={threadStroke}
                  strokeWidth="12.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </React.Fragment>
            ))}
          </g>
        </svg>
      )}

      {isExpanded && children}
    </div>
  );
};
