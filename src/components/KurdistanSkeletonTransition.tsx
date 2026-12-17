import React, { useId, useLayoutEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { AppWorkspaceView } from './Navbar';

type Pt = [number, number];
type Strand = Pt[];

const POINTS_PER_STRAND = 25;
const SEGMENT_COUNT = 10;
const REVEAL_DURATION_MS = 880;

// Authentic Greater Kurdistan polygon loop (clockwise from North-West)
const KURDISTAN_CLOCKWISE_LOOP: Pt[] = [
  [20.4, 16.9],
  [24.6, 19.9],
  [31.3, 20.1],
  [34.4, 16.3],
  [39.4, 15.8],
  [44.4, 15.9],
  [49.9, 13.8],
  [50.3, 19.6],
  [56.8, 23.2],
  [58.7, 29.4],
  [59.9, 36.2],
  [65.2, 39.7],
  [69.9, 43.2],
  [73.6, 47.6],
  [79.2, 49.6],
  [80.6, 54.3],
  [79.1, 60.2],
  [82.8, 63.1],
  [83.2, 68.5],
  [89.3, 69.3],
  [91.5, 75.7],
  [87.7, 77.4],
  [85.1, 83.6],
  [80.1, 85.5],
  [75.8, 81.2],
  [73.3, 73.6],
  [68.1, 69.7],
  [62.7, 68.8],
  [59.0, 63.1],
  [55.7, 56.3],
  [49.3, 52.6],
  [48.1, 47.0],
  [41.6, 46.3],
  [37.3, 46.2],
  [33.9, 49.0],
  [28.8, 46.3],
  [21.8, 45.9],
  [18.6, 41.8],
  [12.9, 41.1],
  [11.8, 43.8],
  [8.0, 44.7],
  [11.9, 39.7],
  [10.2, 34.8],
  [14.3, 29.8],
  [13.3, 26.2],
  [8.3, 25.2],
  [9.6, 21.0],
  [15.4, 18.8],
  [20.4, 16.9],
];

function buildKurdistanBaseSegments(): Strand[] {
  const cum: number[] = [0];
  for (let i = 1; i < KURDISTAN_CLOCKWISE_LOOP.length; i++) {
    const dx = KURDISTAN_CLOCKWISE_LOOP[i][0] - KURDISTAN_CLOCKWISE_LOOP[i - 1][0];
    const dy = KURDISTAN_CLOCKWISE_LOOP[i][1] - KURDISTAN_CLOCKWISE_LOOP[i - 1][1];
    cum.push(cum[i - 1] + Math.hypot(dx, dy));
  }
  const totalLen = cum[cum.length - 1] || 1;

  const sampleAt = (dist: number): Pt => {
    const d = Math.max(0, Math.min(totalLen, dist));
    let idx = 0;
    while (idx < cum.length - 2 && cum[idx + 1] < d) idx++;
    const segLen = cum[idx + 1] - cum[idx] || 1;
    const t = (d - cum[idx]) / segLen;
    return [
      KURDISTAN_CLOCKWISE_LOOP[idx][0] +
        (KURDISTAN_CLOCKWISE_LOOP[idx + 1][0] - KURDISTAN_CLOCKWISE_LOOP[idx][0]) * t,
      KURDISTAN_CLOCKWISE_LOOP[idx][1] +
        (KURDISTAN_CLOCKWISE_LOOP[idx + 1][1] - KURDISTAN_CLOCKWISE_LOOP[idx][1]) * t,
    ];
  };

  const segments: Strand[] = [];
  for (let s = 0; s < SEGMENT_COUNT; s++) {
    const startDist = (s / SEGMENT_COUNT) * totalLen;
    const endDist = ((s + 1) / SEGMENT_COUNT) * totalLen;
    const strand: Strand = [];
    for (let j = 0; j < POINTS_PER_STRAND; j++) {
      const dist = startDist + ((endDist - startDist) * j) / (POINTS_PER_STRAND - 1);
      strand.push(sampleAt(dist));
    }
    segments.push(strand);
  }
  return segments;
}

const KURDISTAN_BASE_SEGMENTS = buildKurdistanBaseSegments();

function resamplePolyline(vertices: Pt[], count = POINTS_PER_STRAND): Strand {
  if (vertices.length === 0) return Array.from({ length: count }, () => [0, 0] as Pt);
  if (vertices.length === 1) return Array.from({ length: count }, () => vertices[0]);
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

// Smooth rounded rectangle polyline starting top-left clockwise, matching Tailwind rounded-xl UI
function roundedRectBox(x: number, y: number, w: number, h: number, radius = 10): Strand {
  const r = Math.max(2, Math.min(radius, w * 0.4, h * 0.4));
  const pts: Pt[] = [];
  const arcPts = (cx: number, cy: number, startAngle: number, endAngle: number) => {
    for (let i = 0; i <= 3; i++) {
      const a = startAngle + ((endAngle - startAngle) * i) / 3;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };

  pts.push([x + r, y]);
  pts.push([x + w - r, y]);
  arcPts(x + w - r, y + r, -Math.PI / 2, 0);
  pts.push([x + w, y + h - r]);
  arcPts(x + w - r, y + h - r, 0, Math.PI / 2);
  pts.push([x + r, y + h]);
  arcPts(x + r, y + h - r, Math.PI / 2, Math.PI);
  pts.push([x, y + r]);
  arcPts(x + r, y + r, Math.PI, Math.PI * 1.5);
  pts.push([x + r, y]);

  return resamplePolyline(pts);
}

interface BoxDef {
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number;
}

function buildTargetWireframePixelStrands(
  mode: 'map' | 'menu',
  W: number,
  H: number,
  isRtl: boolean
): {
  strands: Strand[];
  boxes: BoxDef[];
  cards: BoxDef[];
  mapCanvas?: BoxDef;
} {
  const padX = W < 640 ? 12 : W < 1024 ? 20 : 24;
  const padY = W < 640 ? 12 : 16;
  const maxW = Math.min(W - padX * 2, 1240);
  const left = (W - maxW) * 0.5;
  const right = left + maxW;

  if (mode === 'map') {
    const topY = padY;
    const barH = 38;
    const searchW = Math.min(maxW * 0.32, 240);
    const chipW = Math.min(maxW * 0.36, 300);
    const ctrlW = W < 640 ? 74 : 112;

    const searchX = isRtl ? right - searchW : left;
    const ctrlX = isRtl ? left : right - ctrlW;
    const chipX = isRtl
      ? Math.max(ctrlX + ctrlW + 10, searchX - chipW - 10)
      : Math.min(ctrlX - chipW - 10, searchX + searchW + 10);

    const canvasTop = topY + barH + 12;
    const timelineH = 44;
    const timelineY = Math.max(canvasTop + 96, H - padY - timelineH);
    const canvasBottom = timelineY - 12;
    const canvasLeft = left + (isRtl ? (W < 640 ? 48 : 56) : 6);
    const canvasRight = right - (isRtl ? 6 : W < 640 ? 48 : 56);

    const toolX = isRtl ? left : right - 36;
    const toolMidY = canvasTop + Math.max(16, (canvasBottom - canvasTop) * 0.28);

    const timelineW = Math.min(maxW * 0.58, 620);
    const timelineX = (W - timelineW) * 0.5;
    const sideBadgeW = Math.min(96, Math.max(64, (maxW - timelineW) * 0.38));

    const searchBox: BoxDef = { x: searchX, y: topY, w: searchW, h: barH, r: 10 };
    const chipBox: BoxDef = { x: chipX, y: topY, w: Math.max(70, chipW), h: barH, r: 10 };
    const ctrlBox: BoxDef = { x: ctrlX, y: topY, w: ctrlW, h: barH, r: 10 };
    const tool1: BoxDef = { x: toolX, y: toolMidY, w: 36, h: 36, r: 9 };
    const tool2: BoxDef = { x: toolX, y: toolMidY + 44, w: 36, h: 36, r: 9 };
    const tlRight: BoxDef = { x: right - sideBadgeW, y: timelineY, w: sideBadgeW, h: timelineH, r: 10 };
    const tlMain: BoxDef = { x: timelineX, y: timelineY, w: timelineW, h: timelineH, r: 12 };
    const tlLeft: BoxDef = { x: left, y: timelineY, w: sideBadgeW, h: timelineH, r: 10 };

    // Order segments clockwise around screen starting top-left
    const boxes: BoxDef[] = isRtl
      ? [ctrlBox, chipBox, searchBox, tool1, tool2, tlRight, tlMain, tlLeft]
      : [searchBox, chipBox, ctrlBox, tool1, tool2, tlRight, tlMain, tlLeft];

    // Map viewport left & right brackets form a rounded frame cleanly
    const mapCanvas: BoxDef = {
      x: canvasLeft,
      y: canvasTop,
      w: Math.max(120, canvasRight - canvasLeft),
      h: Math.max(100, canvasBottom - canvasTop),
      r: 14,
    };
    const midX = mapCanvas.x + mapCanvas.w * 0.5;
    const r = 14;

    const strands: Strand[] = [
      ...boxes.map((b) => roundedRectBox(b.x, b.y, b.w, b.h, b.r ?? 10)),
      // 8: Left half of map viewport frame
      resamplePolyline([
        [midX, mapCanvas.y + mapCanvas.h],
        [mapCanvas.x + r, mapCanvas.y + mapCanvas.h],
        [mapCanvas.x, mapCanvas.y + mapCanvas.h - r],
        [mapCanvas.x, mapCanvas.y + r],
        [mapCanvas.x + r, mapCanvas.y],
        [midX, mapCanvas.y],
      ]),
      // 9: Right half of map viewport frame
      resamplePolyline([
        [midX, mapCanvas.y],
        [mapCanvas.x + mapCanvas.w - r, mapCanvas.y],
        [mapCanvas.x + mapCanvas.w, mapCanvas.y + r],
        [mapCanvas.x + mapCanvas.w, mapCanvas.y + mapCanvas.h - r],
        [mapCanvas.x + mapCanvas.w - r, mapCanvas.y + mapCanvas.h],
        [midX, mapCanvas.y + mapCanvas.h],
      ]),
    ];

    if (isRtl) {
      // Mirror side toolbar onto left edge in RTL cleanly
      strands[3] = roundedRectBox(tool1.x, tool1.y, tool1.w, tool1.h, 9);
      strands[4] = roundedRectBox(tool2.x, tool2.y, tool2.w, tool2.h, 9);
    }

    return { strands, boxes, cards: [], mapCanvas };
  }

  // Archive ('menu') real FactsList layout (RTL or LTR aligned!)
  const topY = padY;
  const headerH = 38;
  const titleW = W < 640 ? maxW * 0.4 : Math.min(maxW * 0.28, 260);
  const searchW = W < 640 ? maxW * 0.42 : Math.min(maxW * 0.3, 270);
  const toggleW = W < 640 ? 42 : 84;

  const titleBox: BoxDef = {
    x: isRtl ? right - titleW : left,
    y: topY,
    w: titleW,
    h: headerH,
    r: 10,
  };
  const searchBox: BoxDef = {
    x: isRtl ? left + toggleW + 8 : right - toggleW - 8 - searchW,
    y: topY,
    w: searchW,
    h: headerH,
    r: 10,
  };
  const toggleBox: BoxDef = {
    x: isRtl ? left : right - toggleW,
    y: topY,
    w: toggleW,
    h: headerH,
    r: 10,
  };

  const chipY = topY + headerH + 10;
  const chipH = 30;
  const chipStartW = Math.min(maxW * 0.56, 460);
  const chipStrip: BoxDef = {
    x: isRtl ? right - chipStartW : left,
    y: chipY,
    w: chipStartW,
    h: chipH,
    r: 9,
  };

  const gridTop = chipY + chipH + 16;
  const cols = W < 640 ? 1 : W < 960 ? 2 : 3;
  const gap = 14;
  const cardW = (maxW - gap * (cols - 1)) / cols;
  const availGridH = Math.max(180, H - gridTop - padY);
  const rows = cols === 1 ? 3 : 2;
  const cardH = Math.min(205, Math.max(100, (availGridH - gap * (rows - 1)) / rows));

  const cardAt = (r: number, c: number): BoxDef => ({
    x: left + c * (cardW + gap),
    y: gridTop + r * (cardH + gap),
    w: cardW,
    h: cardH,
    r: 12,
  });

  const cTopLeft = cardAt(0, 0);
  const cTopMid = cols >= 2 ? cardAt(0, 1) : { x: left, y: chipY, w: Math.min(92, maxW * 0.28), h: chipH, r: 9 };
  const cTopRight = cols === 3 ? cardAt(0, 2) : cardAt(0, cols === 2 ? 1 : 0);
  const cBotLeft = cols === 1 ? cardAt(2, 0) : cardAt(1, 0);
  const cBotMid =
    cols === 3
      ? cardAt(1, 1)
      : { x: left + 106, y: chipY, w: Math.min(110, Math.max(60, maxW - 110)), h: chipH, r: 9 };
  const cBotRight =
    cols === 3 ? cardAt(1, 2) : cols === 2 ? cardAt(1, 1) : cardAt(1, 0);

  // Ordered clockwise around screen so Kurdistan segments flow naturally with zero crossings
  const headerLeft = isRtl ? toggleBox : titleBox;
  const headerMid = searchBox;
  const headerRight = isRtl ? titleBox : toggleBox;

  const chipLeft: BoxDef =
    cols === 1
      ? { x: right - Math.min(110, maxW * 0.35), y: chipY, w: Math.min(110, maxW * 0.35), h: chipH, r: 9 }
      : cols === 2
      ? { x: right - 120, y: chipY, w: 120, h: chipH, r: 9 }
      : chipStrip;

  const boxes: BoxDef[] =
    cols === 3
      ? [
          headerLeft, // 0: Top-Left
          headerMid, // 1: Top-Center
          headerRight, // 2: Top-Right
          cTopRight, // 3: Upper-Right card
          cBotRight, // 4: Lower-Right card
          cBotMid, // 5: Lower-Center card
          cBotLeft, // 6: Lower-Left card
          chipLeft, // 7: Filter chip strip
          cTopLeft, // 8: Upper-Left card
          cTopMid, // 9: Upper-Center card
        ]
      : cols === 2
      ? [
          headerLeft, // 0
          headerMid, // 1
          headerRight, // 2
          cTopRight, // 3: Upper-Right card
          cBotRight, // 4: Lower-Right card
          cBotMid, // 5: Filter chip 2
          cBotLeft, // 6: Lower-Left card
          chipLeft, // 7: Filter chip 3
          cTopLeft, // 8: Upper-Left card
          { x: left, y: chipY, w: 96, h: chipH, r: 9 }, // 9: Filter chip 1
        ]
      : [
          headerLeft, // 0
          headerMid, // 1
          headerRight, // 2
          cardAt(0, 0), // 3: Card 1
          cardAt(1, 0), // 4: Card 2
          cardAt(2, 0), // 5: Card 3
          { x: left + 100, y: chipY, w: Math.max(60, maxW * 0.28), h: chipH, r: 9 }, // 6: Chip 2
          chipLeft, // 7: Chip 3
          { x: left, y: chipY, w: 90, h: chipH, r: 9 }, // 8: Chip 1
          { x: left, y: gridTop + rows * (cardH + gap), w: maxW, h: 1, r: 1 }, // 9: Subtle bottom divider line
        ];

  const cards =
    cols === 1
      ? [cardAt(0, 0), cardAt(1, 0), cardAt(2, 0)]
      : cols === 2
      ? [cardAt(0, 0), cardAt(0, 1), cardAt(1, 0), cardAt(1, 1)]
      : [cardAt(0, 0), cardAt(0, 1), cardAt(0, 2), cardAt(1, 0), cardAt(1, 1), cardAt(1, 2)];

  return {
    strands: boxes.map((b) => roundedRectBox(b.x, b.y, b.w, b.h, b.r ?? 10)),
    boxes,
    cards,
  };
}

function buildKurdistanPixelStrands(W: number, H: number): {
  strands: Strand[];
  closedPath: string;
} {
  const size = Math.max(150, Math.min(W, H) * 0.44);
  const ox = (W - size) * 0.5;
  const oy = (H - size) * 0.5;
  const toPx = ([x, y]: Pt): Pt => [ox + (x / 100) * size, oy + (y / 100) * size];

  const strands = KURDISTAN_BASE_SEGMENTS.map((seg) => seg.map(toPx));
  const closedPts = KURDISTAN_CLOCKWISE_LOOP.map(toPx);
  const closedPath =
    'M ' + closedPts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L ') + ' Z';

  return { strands, closedPath };
}

function strandToSmoothSvgPath(pts: Strand): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i][0] + pts[i + 1][0]) * 0.5;
    const midY = (pts[i][1] + pts[i + 1][1]) * 0.5;
    d += ` Q ${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
  return d;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeInOutQuart(t: number): number {
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function morphPixelStrands(
  from: Strand[],
  to: Strand[],
  rawT: number,
  cx: number,
  cy: number
): string[] {
  const paths: string[] = [];

  for (let s = 0; s < from.length; s++) {
    // Gentle clockwise cascade stagger so frames unfurl gracefully
    const stagger = (s / from.length) * 0.14;
    const localProgress = clamp01((rawT - stagger) / (1 - 0.14));
    const t = easeInOutQuart(localProgress);
    const silkArc = Math.sin(localProgress * Math.PI) * 10;

    const a = from[s];
    const b = to[s];
    const pts: Pt[] = [];

    for (let j = 0; j < POINTS_PER_STRAND; j++) {
      const bx = a[j][0] + (b[j][0] - a[j][0]) * t;
      const by = a[j][1] + (b[j][1] - a[j][1]) * t;

      const dx = bx - cx;
      const dy = by - cy;
      const len = Math.hypot(dx, dy) || 1;
      const edgeWeight = Math.sin((j / (POINTS_PER_STRAND - 1)) * Math.PI);
      const offset = silkArc * (0.35 + 0.65 * edgeWeight);

      pts.push([bx + (dx / len) * offset, by + (dy / len) * offset]);
    }

    paths.push(strandToSmoothSvgPath(pts));
  }

  return paths;
}

interface SkeletonProps {
  mode: 'map' | 'menu';
  animateOnly?: boolean;
  onAnimationComplete?: () => void;
}

export const KurdistanWorkspaceSkeleton: React.FC<SkeletonProps> = ({
  mode,
  animateOnly = false,
  onAnimationComplete,
}) => {
  const { colorMode } = useTheme();
  const { dir } = useLanguage();
  const isDark = colorMode === 'dark';
  const isRtl = dir === 'rtl';
  const rawGradId = useId();
  const auraGradId = `kurd-aura-${rawGradId.replace(/:/g, '')}`;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const backdropRectRef = useRef<SVGRectElement | null>(null);
  const auraCircleRef = useRef<SVGCircleElement | null>(null);
  const rootGroupRef = useRef<SVGGElement | null>(null);
  const fillPathRef = useRef<SVGPathElement | null>(null);
  const glassCardsGroupRef = useRef<SVGGElement | null>(null);
  const innerDetailsGroupRef = useRef<SVGGElement | null>(null);
  const glowPathRefs = useRef<(SVGPathElement | null)[]>([]);
  const strandPathRefs = useRef<(SVGPathElement | null)[]>([]);
  const glassCardRectRefs = useRef<(SVGRectElement | null)[]>([]);
  const detailRectRefs = useRef<(SVGRectElement | null)[]>([]);

  const onCompleteRef = useRef(onAnimationComplete);
  onCompleteRef.current = onAnimationComplete;

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const W = Math.max(300, rect.width || window.innerWidth);
    const H = Math.max(240, rect.height || window.innerHeight - 64);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion && animateOnly) {
      onCompleteRef.current?.();
      return;
    }

    const { strands: kurdStrands, closedPath } = buildKurdistanPixelStrands(W, H);
    const { strands: targetStrands, cards, mapCanvas } = buildTargetWireframePixelStrands(
      mode,
      W,
      H,
      isRtl
    );
    const cx = W * 0.5;
    const cy = H * 0.5;

    if (fillPathRef.current) {
      fillPathRef.current.setAttribute('d', closedPath);
    }

    if (auraCircleRef.current) {
      auraCircleRef.current.setAttribute('cx', cx.toFixed(1));
      auraCircleRef.current.setAttribute('cy', cy.toFixed(1));
      auraCircleRef.current.setAttribute('r', (Math.min(W, H) * 0.36).toFixed(1));
    }

    // Configure subtle frosted interior card placeholders
    if (mode === 'menu') {
      for (let i = 0; i < 6; i++) {
        const cardRect = glassCardRectRefs.current[i];
        const c = cards[i];
        if (cardRect) {
          if (c) {
            cardRect.setAttribute('x', c.x.toFixed(1));
            cardRect.setAttribute('y', c.y.toFixed(1));
            cardRect.setAttribute('width', c.w.toFixed(1));
            cardRect.setAttribute('height', c.h.toFixed(1));
            cardRect.setAttribute('rx', '12');
            cardRect.setAttribute('opacity', '1');
          } else {
            cardRect.setAttribute('opacity', '0');
          }
        }

        // Card media block + title bar inside each card (2 rects per card -> 12 detail rects max)
        const mediaEl = detailRectRefs.current[i * 2];
        const titleEl = detailRectRefs.current[i * 2 + 1];
        if (mediaEl && titleEl) {
          if (c) {
            const pad = 12;
            const mediaH = Math.max(28, c.h * 0.48);
            mediaEl.setAttribute('x', (c.x + pad).toFixed(1));
            mediaEl.setAttribute('y', (c.y + pad).toFixed(1));
            mediaEl.setAttribute('width', Math.max(20, c.w - pad * 2).toFixed(1));
            mediaEl.setAttribute('height', mediaH.toFixed(1));
            mediaEl.setAttribute('rx', '8');
            mediaEl.setAttribute('opacity', '0.55');

            const titleW = Math.max(30, (c.w - pad * 2) * 0.64);
            titleEl.setAttribute('x', (isRtl ? c.x + c.w - pad - titleW : c.x + pad).toFixed(1));
            titleEl.setAttribute('y', (c.y + pad + mediaH + 12).toFixed(1));
            titleEl.setAttribute('width', titleW.toFixed(1));
            titleEl.setAttribute('height', '7');
            titleEl.setAttribute('rx', '3.5');
            titleEl.setAttribute('opacity', '0.85');
          } else {
            mediaEl.setAttribute('opacity', '0');
            titleEl.setAttribute('opacity', '0');
          }
        }
      }
    } else if (mapCanvas) {
      // Map viewport frosted frame + subtle grid bars
      const cardRect = glassCardRectRefs.current[0];
      if (cardRect) {
        cardRect.setAttribute('x', mapCanvas.x.toFixed(1));
        cardRect.setAttribute('y', mapCanvas.y.toFixed(1));
        cardRect.setAttribute('width', mapCanvas.w.toFixed(1));
        cardRect.setAttribute('height', mapCanvas.h.toFixed(1));
        cardRect.setAttribute('rx', '14');
        cardRect.setAttribute('opacity', '1');
      }
      for (let i = 1; i < 6; i++) {
        glassCardRectRefs.current[i]?.setAttribute('opacity', '0');
      }

      // Subtle timeline track bar + landmark nodes inside map canvas
      const trackW = Math.min(mapCanvas.w * 0.65, 520);
      const trackEl = detailRectRefs.current[0];
      if (trackEl) {
        trackEl.setAttribute('x', ((W - trackW) * 0.5).toFixed(1));
        trackEl.setAttribute('y', (mapCanvas.y + mapCanvas.h + 31).toFixed(1));
        trackEl.setAttribute('width', trackW.toFixed(1));
        trackEl.setAttribute('height', '4');
        trackEl.setAttribute('rx', '2');
        trackEl.setAttribute('opacity', '0.75');
      }
      const nodeCoords: [number, number][] = [
        [0.42, 0.45],
        [0.54, 0.52],
        [0.48, 0.34],
        [0.62, 0.47],
      ];
      for (let k = 0; k < 4; k++) {
        const dotEl = detailRectRefs.current[k + 1];
        if (dotEl) {
          dotEl.setAttribute('x', (mapCanvas.x + mapCanvas.w * nodeCoords[k][0] - 4).toFixed(1));
          dotEl.setAttribute('y', (mapCanvas.y + mapCanvas.h * nodeCoords[k][1] - 4).toFixed(1));
          dotEl.setAttribute('width', '8');
          dotEl.setAttribute('height', '8');
          dotEl.setAttribute('rx', '4');
          dotEl.setAttribute('opacity', '0.8');
        }
      }
      for (let k = 5; k < 12; k++) {
        detailRectRefs.current[k]?.setAttribute('opacity', '0');
      }
    }

    let rafId = 0;
    const startTs = performance.now();

    const applyProgress = (u: number) => {
      // Phase 1 (0..0.12): Kurdistan map fades/crystallizes smoothly in center
      // Phase 2 (0.12..0.68): Kurdistan border lines detach and morph smoothly into rounded website UI frames
      // Phase 3 (0.68..0.82): Formed rounded frames illuminate with frosted interior blocks
      // Phase 4 (0.82..1.00): Unified backdrop + wireframe smoothly cross-dissolve onto the live view
      let morphT = 0;
      if (u <= 0.12) {
        morphT = 0;
      } else if (u < 0.68) {
        morphT = (u - 0.12) / 0.56;
      } else {
        morphT = 1;
      }

      const paths =
        morphT === 0
          ? kurdStrands.map(strandToSmoothSvgPath)
          : morphT === 1
          ? targetStrands.map(strandToSmoothSvgPath)
          : morphPixelStrands(kurdStrands, targetStrands, morphT, cx, cy);

      for (let i = 0; i < SEGMENT_COUNT; i++) {
        const d = paths[i] || '';
        strandPathRefs.current[i]?.setAttribute('d', d);
        glowPathRefs.current[i]?.setAttribute('d', d);
      }

      if (fillPathRef.current) {
        const introFade = u < 0.08 ? u / 0.08 : 1;
        const fillOpacity =
          u < 0.14
            ? 0.22 * introFade
            : u < 0.44
            ? (1 - (u - 0.14) / 0.3) * 0.22
            : 0;
        fillPathRef.current.setAttribute('opacity', fillOpacity.toFixed(3));
      }

      if (auraCircleRef.current) {
        const auraOpacity =
          u < 0.1 ? (u / 0.1) * 0.4 : u < 0.55 ? (1 - (u - 0.1) / 0.45) * 0.4 : 0;
        auraCircleRef.current.setAttribute('opacity', auraOpacity.toFixed(3));
      }

      if (glassCardsGroupRef.current) {
        const glassOpacity =
          u < 0.56 ? 0 : u < 0.74 ? ((u - 0.56) / 0.18) * 1 : 1;
        glassCardsGroupRef.current.setAttribute('opacity', glassOpacity.toFixed(3));
      }

      if (innerDetailsGroupRef.current) {
        const innerOpacity =
          u < 0.6 ? 0 : u < 0.76 ? ((u - 0.6) / 0.16) * 0.42 : 0.42;
        innerDetailsGroupRef.current.setAttribute('opacity', innerOpacity.toFixed(3));
      }

      const dissolve =
        animateOnly && u > 0.8 ? 1 - easeOutCubic(clamp01((u - 0.8) / 0.2)) : 1;
      const enterAlpha = animateOnly && u < 0.06 ? u / 0.06 : 1;

      if (rootGroupRef.current) {
        rootGroupRef.current.setAttribute('opacity', (enterAlpha * dissolve).toFixed(3));
      }

      if (backdropRectRef.current) {
        const baseBgAlpha = animateOnly ? 0.94 : 0.98;
        backdropRectRef.current.setAttribute('opacity', (baseBgAlpha * dissolve).toFixed(3));
      }
    };

    const tick = (now: number) => {
      const elapsed = now - startTs;
      const u = animateOnly
        ? clamp01(elapsed / REVEAL_DURATION_MS)
        : Math.min(0.76, elapsed / REVEAL_DURATION_MS);

      applyProgress(u);

      if (animateOnly) {
        if (u < 1) {
          rafId = requestAnimationFrame(tick);
        } else {
          onCompleteRef.current?.();
        }
      } else if (u < 0.76) {
        rafId = requestAnimationFrame(tick);
      }
    };

    applyProgress(0);
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [mode, animateOnly, isRtl]);

  const backdropColor = isDark ? '#05070e' : '#f7f6f2';
  const strokeColor = isDark ? 'var(--theme-accent-light, #fbbf24)' : '#b45309';
  const fillAccent = 'var(--theme-accent, #f59e0b)';
  const detailFill = isDark ? '#94a3b8' : '#64748b';
  const glassFill = isDark ? 'rgba(255, 255, 255, 0.035)' : 'rgba(255, 255, 255, 0.65)';

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="relative w-full h-full overflow-hidden select-none"
    >
      <svg className="pointer-events-none absolute inset-0 w-full h-full" fill="none">
        <defs>
          <radialGradient id={auraGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={fillAccent} stopOpacity="0.28" />
            <stop offset="100%" stopColor={fillAccent} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Frame-synced backdrop inside SVG for seamless dissolve */}
        <rect
          ref={backdropRectRef}
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill={backdropColor}
          opacity="0.95"
        />

        <g ref={rootGroupRef}>
          <circle ref={auraCircleRef} fill={`url(#${auraGradId})`} opacity="0" className="preserve-circle" />
          <path ref={fillPathRef} fill={fillAccent} opacity="0" />

          <g ref={glassCardsGroupRef} opacity="0">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <rect
                key={idx}
                ref={(el) => {
                  glassCardRectRefs.current[idx] = el;
                }}
                fill={glassFill}
              />
            ))}
          </g>

          <g ref={innerDetailsGroupRef} opacity="0">
            {Array.from({ length: 12 }, (_, idx) => (
              <rect
                key={idx}
                ref={(el) => {
                  detailRectRefs.current[idx] = el;
                }}
                fill={detailFill}
              />
            ))}
          </g>

          {Array.from({ length: SEGMENT_COUNT }, (_, idx) => (
            <React.Fragment key={idx}>
              <path
                ref={(el) => {
                  glowPathRefs.current[idx] = el;
                }}
                stroke={fillAccent}
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.16"
              />
              <path
                ref={(el) => {
                  strandPathRefs.current[idx] = el;
                }}
                stroke={strokeColor}
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.92"
              />
            </React.Fragment>
          ))}
        </g>
      </svg>
    </div>
  );
};

interface RevealProps {
  revealKey: number;
  targetView: AppWorkspaceView;
  onComplete: (key: number) => void;
}

export const KurdistanTabReveal: React.FC<RevealProps> = ({
  revealKey,
  targetView,
  onComplete,
}) => {
  if (targetView === 'hero') return null;
  const skeletonMode: 'map' | 'menu' = targetView === 'map' ? 'map' : 'menu';

  return (
    <div
      key={revealKey}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[35]"
    >
      <KurdistanWorkspaceSkeleton
        mode={skeletonMode}
        animateOnly
        onAnimationComplete={() => onComplete(revealKey)}
      />
    </div>
  );
};
