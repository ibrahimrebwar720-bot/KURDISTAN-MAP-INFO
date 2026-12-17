import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import {
  AlertCircle,
  Camera,
  Crosshair,
  Eye,
  EyeOff,
  Gauge,
  Hand,
  Loader2,
  MousePointerClick,
  RefreshCw,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';

interface CameraMouseOverlayProps {
  isOpen: boolean;
  onClose: () => void;
}

type TrackingStatus =
  | 'initializing'
  | 'ready_no_hand'
  | 'tracking'
  | 'pinched'
  | 'permission_denied'
  | 'no_camera'
  | 'error';

type SpeedPreset = 'normal' | 'fast';

const WASM_BASE_URL = '/mediapipe/wasm';
const LOCAL_MODEL_URL = '/mediapipe/hand_landmarker.task';
const FALLBACK_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const PINCH_CLOSE_RATIO = 0.36;
const PINCH_OPEN_RATIO = 0.52;
const PINCH_STABILIZE_RATIO = 0.45;
const HAND_LOST_REANCHOR_MS = 450;
const CLICK_COOLDOWN_MS = 260;

export const CameraMouseOverlay: React.FC<CameraMouseOverlayProps> = ({
  isOpen,
  onClose,
}) => {
  const { isEn, dir } = useLanguage();
  const { colorMode } = useTheme();
  const isDark = colorMode === 'dark';

  const [status, setStatus] = useState<TrackingStatus>('initializing');
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [speedPreset, setSpeedPreset] = useState<SpeedPreset>('normal');
  const [showPreviewVideo, setShowPreviewVideo] = useState<boolean>(true);
  const [pinchProgress, setPinchProgress] = useState<number>(0);
  const [isPinchingVisual, setIsPinchingVisual] = useState<boolean>(false);
  const [clickPulseCount, setClickPulseCount] = useState<number>(0);
  const [retrySeq, setRetrySeq] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cursorNodeRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const speedPresetRef = useRef<SpeedPreset>(speedPreset);

  // Cursor & Anchor Refs (updated at 60fps without React re-renders)
  const cursorRef = useRef<{ x: number; y: number }>({
    x: typeof window !== 'undefined' ? window.innerWidth / 2 : 500,
    y: typeof window !== 'undefined' ? window.innerHeight / 2 : 350,
  });
  const smoothFingerRef = useRef<{ x: number; y: number } | null>(null);
  const anchorHandRef = useRef<{ x: number; y: number } | null>(null);
  const anchorCursorRef = useRef<{ x: number; y: number }>({
    x: typeof window !== 'undefined' ? window.innerWidth / 2 : 500,
    y: typeof window !== 'undefined' ? window.innerHeight / 2 : 350,
  });
  const lastHandSeenAtRef = useRef<number>(0);
  const isPinchedRef = useRef<boolean>(false);
  const lastClickAtRef = useRef<number>(0);
  const lastHoverDispatchAtRef = useRef<number>(0);
  const lastHoveredTargetRef = useRef<Element | null>(null);

  useEffect(() => {
    speedPresetRef.current = speedPreset;
  }, [speedPreset]);

  const applyCursorTransform = useCallback((x: number, y: number) => {
    if (cursorNodeRef.current) {
      cursorNodeRef.current.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  }, []);

  const recenterCursor = useCallback(() => {
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    cursorRef.current = { x: cx, y: cy };
    anchorCursorRef.current = { x: cx, y: cy };
    if (smoothFingerRef.current) {
      anchorHandRef.current = { ...smoothFingerRef.current };
    } else {
      anchorHandRef.current = null;
    }
    applyCursorTransform(cx, cy);
  }, [applyCursorTransform]);

  const dispatchHoverMove = useCallback((x: number, y: number) => {
    const now = performance.now();
    if (now - lastHoverDispatchAtRef.current < 32) return;
    lastHoverDispatchAtRef.current = now;

    const target = document.elementFromPoint(x, y);
    if (!target) return;

    if (lastHoveredTargetRef.current && lastHoveredTargetRef.current !== target) {
      lastHoveredTargetRef.current.dispatchEvent(
        new MouseEvent('mouseout', { bubbles: true, clientX: x, clientY: y })
      );
      target.dispatchEvent(
        new MouseEvent('mouseover', { bubbles: true, clientX: x, clientY: y })
      );
    }
    lastHoveredTargetRef.current = target;

    target.dispatchEvent(
      new MouseEvent('mousemove', {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: x,
        clientY: y,
      })
    );
  }, []);

  const dispatchVirtualClick = useCallback((x: number, y: number) => {
    const rawTarget = document.elementFromPoint(x, y) as HTMLElement | null;
    if (!rawTarget) return;

    const sharedMouseInit: MouseEventInit = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: x,
      clientY: y,
      screenX: x,
      screenY: y,
      button: 0,
      buttons: 1,
    };

    const sharedPointerInit: PointerEventInit = {
      ...sharedMouseInit,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
    };

    if (typeof PointerEvent !== 'undefined') {
      rawTarget.dispatchEvent(new PointerEvent('pointerover', sharedPointerInit));
      rawTarget.dispatchEvent(new PointerEvent('pointerdown', sharedPointerInit));
    }
    rawTarget.dispatchEvent(new MouseEvent('mousedown', sharedMouseInit));

    if (typeof PointerEvent !== 'undefined') {
      rawTarget.dispatchEvent(
        new PointerEvent('pointerup', { ...sharedPointerInit, buttons: 0 })
      );
    }
    rawTarget.dispatchEvent(new MouseEvent('mouseup', { ...sharedMouseInit, buttons: 0 }));
    rawTarget.dispatchEvent(new MouseEvent('click', { ...sharedMouseInit, buttons: 0 }));

    // Focus form controls cleanly if clicked
    const focusable = rawTarget.closest('input, textarea, select') as HTMLElement | null;
    if (focusable && typeof focusable.focus === 'function') {
      focusable.focus({ preventScroll: true });
    }
  }, []);

  const drawLandmarksOnMiniCanvas = useCallback(
    (landmarks: NormalizedLandmark[] | null, pinched: boolean, ratio: number) => {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = video.videoWidth || 320;
      const h = video.videoHeight || 240;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      ctx.clearRect(0, 0, w, h);
      if (!landmarks || landmarks.length < 21) return;

      const thumb = landmarks[4];
      const index = landmarks[8];
      const wrist = landmarks[0];
      const middleMcp = landmarks[9];

      // Mirror X to match mirrored preview video
      const mx = (pt: NormalizedLandmark) => (1 - pt.x) * w;
      const my = (pt: NormalizedLandmark) => pt.y * h;

      // Subtle hand skeleton guide lines
      const chains: number[][] = [
        [0, 1, 2, 3, 4],
        [0, 5, 6, 7, 8],
        [5, 9, 13, 17, 0],
      ];
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (const chain of chains) {
        ctx.beginPath();
        chain.forEach((idx, i) => {
          const p = landmarks[idx];
          if (i === 0) ctx.moveTo(mx(p), my(p));
          else ctx.lineTo(mx(p), my(p));
        });
        ctx.stroke();
      }

      // Connector line between thumb tip & index tip
      const tx = mx(thumb);
      const ty = my(thumb);
      const ix = mx(index);
      const iy = my(index);

      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(ix, iy);
      ctx.strokeStyle = pinched
        ? '#34d399'
        : ratio < PINCH_STABILIZE_RATIO
        ? '#fbbf24'
        : 'rgba(251, 191, 36, 0.7)';
      ctx.lineWidth = pinched ? 4 : 2.5;
      ctx.stroke();

      // Wrist & palm anchor reference dot
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(mx(wrist), my(wrist), 3.5, 0, Math.PI * 2);
      ctx.arc(mx(middleMcp), my(middleMcp), 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Thumb tip dot
      ctx.fillStyle = pinched ? '#34d399' : '#f8fafc';
      ctx.beginPath();
      ctx.arc(tx, ty, pinched ? 7 : 5.5, 0, Math.PI * 2);
      ctx.fill();

      // Index tip pointer dot
      ctx.fillStyle = pinched ? '#34d399' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(ix, iy, pinched ? 8 : 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    },
    []
  );

  // Initialize cursor at viewport center whenever Camera Mouse is turned ON
  useEffect(() => {
    if (!isOpen) return;

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    cursorRef.current = { x: cx, y: cy };
    anchorCursorRef.current = { x: cx, y: cy };
    anchorHandRef.current = null;
    smoothFingerRef.current = null;
    isPinchedRef.current = false;
    lastHandSeenAtRef.current = 0;
    setPinchProgress(0);
    setIsPinchingVisual(false);
    applyCursorTransform(cx, cy);

    const onResize = () => {
      const clampedX = Math.max(10, Math.min(window.innerWidth - 10, cursorRef.current.x));
      const clampedY = Math.max(10, Math.min(window.innerHeight - 10, cursorRef.current.y));
      cursorRef.current = { x: clampedX, y: clampedY };
      applyCursorTransform(clampedX, clampedY);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [isOpen, applyCursorTransform]);

  // Main Camera + MediaPipe HandLandmarker Loop
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;

    const cleanup = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      if (landmarkerRef.current) {
        try {
          landmarkerRef.current.close();
        } catch {
          // ignore close errors
        }
        landmarkerRef.current = null;
      }
    };

    const startTracking = async () => {
      setStatus('initializing');
      setErrorDetail(null);

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        setStatus('no_camera');
        setErrorDetail(
          isEn
            ? 'This browser or context does not support camera access.'
            : 'ئەم براوزەرە پشتگیری دەستگەیشتن بە کامێرا ناکات.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const vision = await FilesetResolver.forVisionTasks(WASM_BASE_URL);
        if (cancelled) return;

        const createLandmarker = async (modelPath: string, delegate: 'GPU' | 'CPU') => {
          return HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: modelPath,
              delegate,
            },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.55,
            minHandPresenceConfidence: 0.55,
            minTrackingConfidence: 0.55,
          });
        };

        let landmarker: HandLandmarker;
        try {
          landmarker = await createLandmarker(LOCAL_MODEL_URL, 'GPU');
        } catch {
          try {
            landmarker = await createLandmarker(LOCAL_MODEL_URL, 'CPU');
          } catch {
            landmarker = await createLandmarker(FALLBACK_MODEL_URL, 'CPU');
          }
        }

        if (cancelled) {
          landmarker.close();
          return;
        }
        landmarkerRef.current = landmarker;
        setStatus('ready_no_hand');
        lastVideoTimeRef.current = -1;

        const processFrame = () => {
          if (cancelled) return;
          const v = videoRef.current;
          const lm = landmarkerRef.current;

          if (v && lm && v.readyState >= 2 && v.videoWidth > 0) {
            if (v.currentTime !== lastVideoTimeRef.current) {
              lastVideoTimeRef.current = v.currentTime;
              const nowPerf = performance.now();
              const result = lm.detectForVideo(v, nowPerf);
              const landmarks = result.landmarks?.[0];

              if (landmarks && landmarks.length >= 21) {
                const indexTip = landmarks[8];
                const thumbTip = landmarks[4];
                const wrist = landmarks[0];
                const middleMcp = landmarks[9];

                // Palm scale normalization keeps pinch click reliable at any distance
                const handScale = Math.max(
                  0.06,
                  Math.hypot(wrist.x - middleMcp.x, wrist.y - middleMcp.y)
                );
                const pinchDist = Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y);
                const pinchRatio = pinchDist / handScale;

                const progress = Math.max(
                  0,
                  Math.min(1, (0.72 - pinchRatio) / (0.72 - PINCH_CLOSE_RATIO))
                );
                setPinchProgress(progress);

                // Freeze/stabilize pointer when fingers are about to touch so click stays on target
                const prevSmooth = smoothFingerRef.current;
                let smoothX = indexTip.x;
                let smoothY = indexTip.y;

                if (prevSmooth) {
                  const rawDelta = Math.hypot(indexTip.x - prevSmooth.x, indexTip.y - prevSmooth.y);
                  const isPinchApproaching = pinchRatio < PINCH_STABILIZE_RATIO || isPinchedRef.current;

                  if (isPinchApproaching) {
                    smoothX = prevSmooth.x;
                    smoothY = prevSmooth.y;
                  } else if (rawDelta < 0.0022) {
                    // Deadzone to eliminate natural hand tremor when holding steady
                    smoothX = prevSmooth.x;
                    smoothY = prevSmooth.y;
                  } else {
                    const alpha = rawDelta > 0.02 ? 0.42 : 0.2;
                    smoothX = prevSmooth.x + (indexTip.x - prevSmooth.x) * alpha;
                    smoothY = prevSmooth.y + (indexTip.y - prevSmooth.y) * alpha;
                  }
                }
                smoothFingerRef.current = { x: smoothX, y: smoothY };

                const handWasGone = nowPerf - lastHandSeenAtRef.current > HAND_LOST_REANCHOR_MS;
                lastHandSeenAtRef.current = nowPerf;

                if (!anchorHandRef.current || handWasGone) {
                  // Anchor current finger location to current cursor position (starts at center!)
                  anchorHandRef.current = { x: smoothX, y: smoothY };
                  anchorCursorRef.current = { ...cursorRef.current };
                } else {
                  const vw = window.innerWidth;
                  const vh = window.innerHeight;
                  const gain = speedPresetRef.current === 'fast' ? 3.25 : 2.35;

                  // Mirrored X: moving hand right in front of camera decreases raw webcam X
                  const rawCursorX =
                    anchorCursorRef.current.x + (anchorHandRef.current.x - smoothX) * gain * vw;
                  const rawCursorY =
                    anchorCursorRef.current.y + (smoothY - anchorHandRef.current.y) * gain * vh;

                  const minX = 10;
                  const maxX = vw - 10;
                  const minY = 10;
                  const maxY = vh - 10;

                  let clampedX = rawCursorX;
                  let clampedY = rawCursorY;

                  // Edge clutch: pushing past edges slides anchor cleanly so reverse motion responds instantly
                  if (rawCursorX < minX) {
                    clampedX = minX;
                    anchorHandRef.current.x = smoothX + (minX - anchorCursorRef.current.x) / (gain * vw);
                  } else if (rawCursorX > maxX) {
                    clampedX = maxX;
                    anchorHandRef.current.x = smoothX + (maxX - anchorCursorRef.current.x) / (gain * vw);
                  }

                  if (rawCursorY < minY) {
                    clampedY = minY;
                    anchorHandRef.current.y = smoothY - (minY - anchorCursorRef.current.y) / (gain * vh);
                  } else if (rawCursorY > maxY) {
                    clampedY = maxY;
                    anchorHandRef.current.y = smoothY - (maxY - anchorCursorRef.current.y) / (gain * vh);
                  }

                  const movedDist = Math.hypot(
                    clampedX - cursorRef.current.x,
                    clampedY - cursorRef.current.y
                  );
                  if (movedDist >= 0.5) {
                    cursorRef.current = { x: clampedX, y: clampedY };
                    applyCursorTransform(clampedX, clampedY);
                    dispatchHoverMove(clampedX, clampedY);
                  }
                }

                // Single-click pinch detection with hysteresis
                if (!isPinchedRef.current && pinchRatio < PINCH_CLOSE_RATIO) {
                  isPinchedRef.current = true;
                  setIsPinchingVisual(true);
                  setStatus('pinched');

                  if (nowPerf - lastClickAtRef.current > CLICK_COOLDOWN_MS) {
                    lastClickAtRef.current = nowPerf;
                    setClickPulseCount((c) => c + 1);
                    dispatchVirtualClick(cursorRef.current.x, cursorRef.current.y);
                  }
                } else if (isPinchedRef.current && pinchRatio > PINCH_OPEN_RATIO) {
                  isPinchedRef.current = false;
                  setIsPinchingVisual(false);
                  setStatus('tracking');
                } else if (!isPinchedRef.current) {
                  setStatus('tracking');
                }

                drawLandmarksOnMiniCanvas(landmarks, isPinchedRef.current, pinchRatio);
              } else {
                isPinchedRef.current = false;
                setIsPinchingVisual(false);
                setPinchProgress(0);
                setStatus('ready_no_hand');
                drawLandmarksOnMiniCanvas(null, false, 1);
              }
            }
          }

          rafRef.current = requestAnimationFrame(processFrame);
        };

        rafRef.current = requestAnimationFrame(processFrame);
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : '';
        const msg = err instanceof Error ? err.message : String(err);

        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setStatus('permission_denied');
          setErrorDetail(
            isEn
              ? 'Camera permission was blocked. Please allow camera access for this site and retry.'
              : 'مۆڵەتی کامێرا ڕەت کرایەوە. تکایە ڕێگە بە کامێرا بدە و دووبارە هەوڵ بدە.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setStatus('no_camera');
          setErrorDetail(
            isEn
              ? 'No front camera was detected on this device.'
              : 'هیچ کامێرایەک لەسەر ئەم ئامێرە نەدۆزرایەوە.'
          );
        } else {
          setStatus('error');
          setErrorDetail(msg || (isEn ? 'Failed to start Camera Mouse.' : 'نەتوانرا ماوسی کامێرا بکرێتەوە.'));
        }
      }
    };

    void startTracking();
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [
    isOpen,
    retrySeq,
    isEn,
    applyCursorTransform,
    dispatchHoverMove,
    dispatchVirtualClick,
    drawLandmarksOnMiniCanvas,
  ]);

  if (!isOpen) return null;

  const isTrackingActive = status === 'tracking' || status === 'pinched';

  return (
    <>
      {/* Virtual Cursor (starts at exact viewport center, moves with finger) */}
      <div
        ref={cursorNodeRef}
        aria-hidden="true"
        className="preserve-contrast pointer-events-none fixed top-0 left-0 z-[2100] will-change-transform"
        style={{
          transform: `translate3d(${cursorRef.current.x}px, ${cursorRef.current.y}px, 0)`,
        }}
      >
        <div className="relative -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
          {/* Click ripple pulse */}
          {clickPulseCount > 0 && (
            <span
              key={clickPulseCount}
              className="preserve-circle absolute w-11 h-11 rounded-full border-2 border-emerald-400 animate-ping opacity-75"
            />
          )}

          {/* Pinch progress ring */}
          <svg
            viewBox="0 0 40 40"
            className={`w-10 h-10 -rotate-90 transition-transform duration-100 ${
              isPinchingVisual ? 'scale-90' : 'scale-100'
            }`}
          >
            <circle
              cx="20"
              cy="20"
              r="15"
              fill="rgba(10, 14, 26, 0.28)"
              stroke={isTrackingActive ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.22)'}
              strokeWidth="2.5"
            />
            <circle
              cx="20"
              cy="20"
              r="15"
              fill="none"
              stroke={isPinchingVisual ? '#34d399' : '#fbbf24'}
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 15}
              strokeDashoffset={(2 * Math.PI * 15) * (1 - pinchProgress)}
            />
          </svg>

          {/* Center cursor dot */}
          <span
            className={`preserve-circle absolute rounded-full border border-slate-950 shadow-[0_0_10px_rgba(0,0,0,0.85)] transition-all duration-100 ${
              isPinchingVisual
                ? 'w-3.5 h-3.5 bg-emerald-400'
                : isTrackingActive
                ? 'w-3 h-3 bg-amber-400'
                : 'w-2.5 h-2.5 bg-white/80'
            }`}
          />
        </div>
      </div>

      {/* Compact Corner Camera HUD & Controls */}
      <aside
        dir={dir}
        aria-label={isEn ? 'Camera Mouse Controls' : 'کۆنترۆڵی ماوسی کامێرا'}
        className={`fixed bottom-16 sm:bottom-20 start-3 sm:start-5 z-[1980] w-[228px] sm:w-[252px] rounded-xl border shadow-2xl overflow-hidden transition-colors ${
          isDark
            ? 'bg-[#090d19]/95 border-amber-400/35 text-slate-100'
            : 'bg-white/95 border-stone-300 text-slate-900'
        }`}
      >
        {/* Top Bar */}
        <div
          className={`px-3 py-2 border-b flex items-center justify-between gap-2 ${
            isDark ? 'border-white/10' : 'border-stone-200'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <Camera
              className={`w-3.5 h-3.5 shrink-0 ${
                isPinchingVisual
                  ? isDark
                    ? 'text-emerald-400'
                    : 'text-emerald-700'
                  : isDark
                  ? 'text-amber-400'
                  : 'text-amber-700'
              }`}
            />
            <span className="text-xs font-extrabold truncate">
              {isEn ? 'Camera Mouse' : 'ماوس کامێرا'}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowPreviewVideo((v) => !v)}
              title={
                showPreviewVideo
                  ? isEn
                    ? 'Hide camera preview'
                    : 'شاردنەوەی وێنەی کامێرا'
                  : isEn
                  ? 'Show camera preview'
                  : 'نیشاندانی کامێرا'
              }
              className={`w-7 h-7 rounded-md flex items-center justify-center border transition-colors cursor-pointer ${
                isDark
                  ? 'bg-white/5 hover:bg-white/15 border-white/10 text-slate-300 hover:text-white'
                  : 'bg-stone-100 hover:bg-stone-200 border-stone-300 text-slate-700 hover:text-slate-950'
              }`}
            >
              {showPreviewVideo ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Turn off Camera Mouse' : 'داخستنی ماوس کامێرا'}
              title={isEn ? 'Turn off Camera Mouse' : 'داخستن'}
              className={`w-7 h-7 rounded-md flex items-center justify-center border transition-colors cursor-pointer ${
                isDark
                  ? 'bg-white/5 hover:bg-rose-500/25 border-white/10 text-slate-300 hover:text-rose-200'
                  : 'bg-stone-100 hover:bg-rose-50 border-stone-300 text-slate-700 hover:text-rose-700'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Mirrored Webcam Feed + Landmark Canvas */}
        <div
          className={`relative w-full bg-black overflow-hidden transition-all ${
            showPreviewVideo ? 'h-[126px] sm:h-[140px]' : 'h-0'
          }`}
        >
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-full object-cover -scale-x-100"
          />
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 w-full h-full object-cover"
          />

          {status === 'initializing' && (
            <div className="preserve-contrast absolute inset-0 bg-black/80 flex flex-col items-center justify-center gap-1.5 px-3 text-center text-white">
              <Loader2 className="w-5 h-5 animate-spin text-amber-400" />
              <span className="text-[11px] font-bold">
                {isEn ? 'Starting camera & hand tracking...' : 'چالاککردنی کامێرا و هەستەوەری دەست...'}
              </span>
            </div>
          )}

          {(status === 'permission_denied' || status === 'no_camera' || status === 'error') && (
            <div className="preserve-contrast absolute inset-0 bg-black/90 flex flex-col items-center justify-center gap-2 px-3 text-center text-white">
              <AlertCircle className="w-5 h-5 text-rose-400" />
              <p className="text-[11px] leading-snug text-rose-200">{errorDetail}</p>
              <button
                type="button"
                onClick={() => setRetrySeq((s) => s + 1)}
                className="px-3 py-1 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{isEn ? 'Retry' : 'هەوڵدانەوە'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Status & Controls Footer */}
        <div className="p-2.5 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold">
            {status === 'pinched' ? (
              <MousePointerClick
                className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}
              />
            ) : (
              <Hand
                className={`w-3.5 h-3.5 shrink-0 ${
                  isTrackingActive
                    ? isDark
                      ? 'text-amber-400'
                      : 'text-amber-700'
                    : isDark
                    ? 'text-slate-400'
                    : 'text-slate-500'
                }`}
              />
            )}
            <span
              className={`leading-snug ${
                status === 'pinched'
                  ? isDark
                    ? 'text-emerald-300'
                    : 'text-emerald-800'
                  : isTrackingActive
                  ? isDark
                    ? 'text-slate-200'
                    : 'text-slate-800'
                  : isDark
                  ? 'text-slate-400'
                  : 'text-slate-600'
              }`}
            >
              {status === 'pinched'
                ? isEn
                  ? 'Click!'
                  : 'کلیک کرا!'
                : status === 'tracking'
                ? isEn
                  ? 'Move finger · Pinch to click'
                  : 'پەنجەت بجوڵێنە · دوو پەنجە بنێ بەیەک بۆ کلیک'
                : status === 'ready_no_hand'
                ? isEn
                  ? 'Show your hand to the camera'
                  : 'دەستت بخەرە بەرامبەر کامێرا'
                : status === 'initializing'
                ? isEn
                  ? 'Loading hand sensor...'
                  : 'ئامادەکردنی کامێرا...'
                : isEn
                ? 'Camera unavailable'
                : 'کامێرا بەردەست نییە'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={recenterCursor}
              className={`min-h-[34px] px-2 py-1 rounded-md border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                isDark
                  ? 'bg-white/5 hover:bg-white/15 border-white/12 text-amber-300'
                  : 'bg-stone-100 hover:bg-stone-200 border-stone-300 text-amber-900'
              }`}
              title={isEn ? 'Snap cursor to center of screen' : 'گەڕاندنەوەی ماوس بۆ ناوەڕاست'}
            >
              <Crosshair className="w-3.5 h-3.5 shrink-0" />
              <span>{isEn ? 'Center' : 'ناوەڕاست'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSpeedPreset((p) => (p === 'normal' ? 'fast' : 'normal'))}
              className={`min-h-[34px] px-2 py-1 rounded-md border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                isDark
                  ? 'bg-white/5 hover:bg-white/15 border-white/12 text-slate-200'
                  : 'bg-stone-100 hover:bg-stone-200 border-stone-300 text-slate-800'
              }`}
              title={isEn ? 'Toggle cursor speed' : 'گۆڕینی خێرایی جوڵە'}
            >
              <Gauge className="w-3.5 h-3.5 shrink-0" />
              <span>
                {speedPreset === 'fast'
                  ? isEn
                    ? 'Fast'
                    : 'خێرا'
                  : isEn
                  ? 'Normal'
                  : 'ئاسایی'}
              </span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};

export default CameraMouseOverlay;
