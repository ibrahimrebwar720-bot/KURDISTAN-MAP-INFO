import React, { useLayoutEffect, useRef } from 'react';
import { AppWorkspaceView } from './Navbar';
import { useTheme } from '../context/ThemeContext';

export interface TabMorphTransition {
  id: number;
  from: AppWorkspaceView;
  to: AppWorkspaceView;
}

interface Props {
  transition: TabMorphTransition | null;
  navRef: React.RefObject<HTMLElement | null>;
  iconSlotRefs: React.MutableRefObject<Partial<Record<AppWorkspaceView, HTMLSpanElement | null>>>;
  onComplete: (id: number) => void;
  forceDark?: boolean;
}

type Pt = [number, number];
type Strand = Pt[]; // 13 points for silky Bezier smoothing

const POINTS_PER_STRAND = 13;
const DURATION_MS = 740;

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

// 1. Home Icon (سەرەکی) decomposed into 6 clean strands
const HERO_STRANDS: Strand[] = [
  resamplePolyline([[50, 15], [15, 46]]),
  resamplePolyline([[50, 15], [85, 46]]),
  resamplePolyline([[23, 41], [23, 82]]),
  resamplePolyline([[77, 41], [77, 82]]),
  resamplePolyline([[23, 82], [77, 82]]),
  resamplePolyline([[40, 82], [40, 56], [60, 56], [60, 82]]),
];

// 2. Map Icon (نەخشە) decomposed into 6 clean folded-panel strands
const MAP_STRANDS: Strand[] = [
  resamplePolyline([[14, 24], [14, 80]]),
  resamplePolyline([[14, 24], [38, 16], [62, 26], [86, 18]]),
  resamplePolyline([[14, 80], [38, 72], [62, 82], [86, 74]]),
  resamplePolyline([[38, 16], [38, 72]]),
  resamplePolyline([[62, 26], [62, 82]]),
  resamplePolyline([[86, 18], [86, 74]]),
];

// 3. Archive / Book Icon (ئەرشیف) decomposed into 6 clean strands
const MENU_STRANDS: Strand[] = [
  resamplePolyline([[13, 22], [13, 76], [49, 82]]),
  resamplePolyline([[13, 22], [32, 19], [50, 27]]),
  resamplePolyline([[50, 27], [50, 83]]),
  resamplePolyline([[50, 27], [68, 19], [87, 22]]),
  resamplePolyline([[87, 22], [87, 76], [51, 82]]),
  resamplePolyline([[24, 44], [38, 46], [50, 52], [62, 46], [76, 44]]),
];

// 4. Sources / Library Icon (سەرچاوە) decomposed into 6 clean strands
const SOURCES_STRANDS: Strand[] = [
  resamplePolyline([[18, 22], [18, 82]]),
  resamplePolyline([[34, 20], [34, 82]]),
  resamplePolyline([[50, 18], [50, 82]]),
  resamplePolyline([[66, 22], [82, 82]]),
  resamplePolyline([[14, 82], [86, 82]]),
  resamplePolyline([[18, 36], [50, 36]]),
];

// 5. Send Topic / Paper Plane Icon (ناردنی بابەت) decomposed into 6 clean strands
const SUBMIT_STRANDS: Strand[] = [
  resamplePolyline([[86, 14], [14, 46]]),
  resamplePolyline([[86, 14], [54, 86]]),
  resamplePolyline([[14, 46], [44, 56]]),
  resamplePolyline([[54, 86], [44, 56]]),
  resamplePolyline([[86, 14], [44, 56]]),
  resamplePolyline([[28, 49], [66, 34]]),
];

// 4. Greater Kurdistan Boundary Silhouette (6 continuous segments resampled smoothly)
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

function getStrandsForView(view: AppWorkspaceView): Strand[] {
  if (view === 'hero') return HERO_STRANDS;
  if (view === 'map') return MAP_STRANDS;
  if (view === 'sources') return SOURCES_STRANDS;
  if (view === 'submit') return SUBMIT_STRANDS;
  return MENU_STRANDS;
}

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

export const TabBarThreadMorph: React.FC<Props> = ({
  transition,
  navRef,
  iconSlotRefs,
  onComplete,
  forceDark = false,
}) => {
  const { colorMode } = useTheme();
  const isDark = forceDark || colorMode === 'dark';

  const travelGroupRef = useRef<SVGGElement | null>(null);
  const pathRefs = useRef<(SVGPathElement | null)[]>([]);
  const glowRefs = useRef<(SVGPathElement | null)[]>([]);
  const fillRef = useRef<SVGPathElement | null>(null);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useLayoutEffect(() => {
    if (!transition) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      onCompleteRef.current(transition.id);
      return;
    }

    const navEl = navRef.current;
    const fromEl = iconSlotRefs.current[transition.from];
    const toEl = iconSlotRefs.current[transition.to];
    if (!navEl || !fromEl || !toEl) return;

    const navRect = navEl.getBoundingClientRect();
    const fromRect = fromEl.getBoundingClientRect();
    const toRect = toEl.getBoundingClientRect();

    // Only animate inside the currently visible nav bar (desktop vs mobile)
    if (navRect.width <= 0 || navRect.height <= 0 || fromRect.width <= 0 || toRect.width <= 0) {
      return;
    }

    const fromCx = fromRect.left - navRect.left + fromRect.width * 0.5;
    const fromCy = fromRect.top - navRect.top + fromRect.height * 0.5;
    const toCx = toRect.left - navRect.left + toRect.width * 0.5;
    const toCy = toRect.top - navRect.top + toRect.height * 0.5;

    const directionSign = toCx >= fromCx ? 1 : -1;
    const fromStrands = getStrandsForView(transition.from);
    const toStrands = getStrandsForView(transition.to);

    let rafId = 0;
    const startTs = performance.now();

    const applyFrame = (
      paths: string[],
      kurdistanFillOpacity: number,
      cx: number,
      cy: number,
      svgScale: number,
      groupOpacity: number
    ) => {
      for (let i = 0; i < 6; i++) {
        const d = paths[i] || '';
        pathRefs.current[i]?.setAttribute('d', d);
        glowRefs.current[i]?.setAttribute('d', d);
      }
      if (fillRef.current) {
        fillRef.current.setAttribute('opacity', kurdistanFillOpacity.toFixed(3));
      }
      if (travelGroupRef.current) {
        travelGroupRef.current.setAttribute('opacity', groupOpacity.toFixed(3));
        travelGroupRef.current.setAttribute(
          'transform',
          `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) scale(${svgScale.toFixed(4)}) translate(-50 -50)`
        );
      }
    };

    const tick = (now: number) => {
      const u = clamp01((now - startTs) / DURATION_MS);

      const moveP = easeInOutQuart(u);
      const cx = fromCx + (toCx - fromCx) * moveP;
      const cy = fromCy + (toCy - fromCy) * moveP - Math.sin(u * Math.PI) * 1.5;

      // Exact Lucide icon scale (0.20) gently blooming to 0.275 for Kurdistan silhouette
      const bloom = Math.sin(u * Math.PI);
      const svgScale = 0.20 + bloom * 0.075;
      const groupOpacity = 1;

      let paths: string[];
      let kurdistanFillOpacity = 0;

      if (u < 0.36) {
        const p = u / 0.36;
        paths = interpolateStrands(fromStrands, KURDISTAN_STRANDS, p, directionSign);
        if (p > 0.62) {
          kurdistanFillOpacity = ((p - 0.62) / 0.38) * 0.22;
        }
      } else if (u < 0.62) {
        paths = KURDISTAN_STRANDS.map(pointsToSmoothSvgPath);
        kurdistanFillOpacity = 0.22;
      } else {
        const p = (u - 0.62) / 0.38;
        paths = interpolateStrands(KURDISTAN_STRANDS, toStrands, p, -directionSign);
        if (p < 0.38) {
          kurdistanFillOpacity = (1 - p / 0.38) * 0.22;
        }
      }

      applyFrame(paths, kurdistanFillOpacity, cx, cy, svgScale, groupOpacity);

      if (u < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        onCompleteRef.current(transition.id);
      }
    };

    tick(startTs);
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [transition, navRef, iconSlotRefs]);

  if (!transition) return null;

  const threadStroke = isDark ? 'var(--theme-accent-light, #fbbf24)' : '#b45309';
  const threadGlow = 'var(--theme-accent, #f59e0b)';

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full overflow-visible z-30"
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
              strokeWidth="10.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.18"
            />
            <path
              ref={(el) => {
                pathRefs.current[idx] = el;
              }}
              stroke={threadStroke}
              strokeWidth="6.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </React.Fragment>
        ))}
      </g>
    </svg>
  );
};
