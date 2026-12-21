import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
  type WheelEvent,
} from "react";
import { Grid3x3, Map as MapIcon, Maximize2, Minus, Pause, Play, Plus } from "lucide-react";

export type CanvasTransform = { x: number; y: number; zoom: number };
export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

export type PeerCursor = {
  username: string;
  color: string;
  cursor?: { x: number; y: number };
  selectedId?: string;
  view?: string;
  diagramId?: string;
};

export type CanvasEngineHandle = {
  fitView: (padding?: number) => void;
  focusPoint: (worldX: number, worldY: number, targetZoom?: number) => void;
  screenToWorld: (clientX: number, clientY: number) => { x: number; y: number };
  getTransform: () => CanvasTransform;
};

export const CanvasEngine = forwardRef<CanvasEngineHandle, {
  bounds: Bounds;
  children: ReactNode;
  svgLayer?: ReactNode;
  footer?: ReactNode;
  toolbar?: ReactNode;
  peers?: PeerCursor[];
  motionPaused?: boolean;
  onToggleMotion?: () => void;
  snapToGrid?: boolean;
  onToggleSnap?: () => void;
  onCursorMove?: (worldX: number, worldY: number) => void;
  onBackgroundClick?: () => void;
  className?: string;
  minimapItems?: Array<{ x: number; y: number; w: number; h: number; color?: string }>;
  autoFitKey?: string;
  ariaLabel?: string;
}>(function CanvasEngine(
  {
    bounds,
    children,
    svgLayer,
    footer,
    toolbar,
    peers = [],
    motionPaused = false,
    onToggleMotion,
    snapToGrid = false,
    onToggleSnap,
    onCursorMove,
    onBackgroundClick,
    className = "",
    minimapItems = [],
    autoFitKey = "",
    ariaLabel = "Interactive workspace canvas",
  },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [tf, setTf] = useState<CanvasTransform>({ x: 80, y: 80, zoom: 1 });
  const [panning, setPanning] = useState(false);
  const [showMinimap, setShowMinimap] = useState(false);
  const spaceDown = useRef(false);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number; moved: boolean } | null>(null);
  const lastFitKey = useRef("");
  const lastCursorSent = useRef(0);
  const pendingTfRef = useRef<CanvasTransform | null>(null);
  const rafRef = useRef<number | null>(null);

  const scheduleTf = useCallback((next: CanvasTransform) => {
    pendingTfRef.current = next;
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      if (pendingTfRef.current) {
        setTf(pendingTfRef.current);
        pendingTfRef.current = null;
      }
    });
  }, []);

  useEffect(() => () => {
    if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
  }, []);

  const clampZoom = (z: number) => Math.max(0.15, Math.min(2.2, z));

  const fitView = useCallback((padding = 72) => {
    const host = hostRef.current;
    if (!host) return;
    const vw = Math.max(320, host.clientWidth);
    const vh = Math.max(240, host.clientHeight);
    const bw = Math.max(180, bounds.maxX - bounds.minX);
    const bh = Math.max(140, bounds.maxY - bounds.minY);
    const zoom = clampZoom(Math.min(1.05, (vw - padding * 2) / bw, (vh - padding * 2) / bh));
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;
    setTf({ x: vw / 2 - cx * zoom, y: vh / 2 - cy * zoom, zoom });
  }, [bounds.maxX, bounds.maxY, bounds.minX, bounds.minY]);

  const focusPoint = useCallback((worldX: number, worldY: number, targetZoom?: number) => {
    const host = hostRef.current;
    if (!host) return;
    const vw = Math.max(320, host.clientWidth);
    const vh = Math.max(240, host.clientHeight);
    setTf((prev) => {
      const z = targetZoom ? clampZoom(targetZoom) : Math.max(prev.zoom, 0.72);
      return { x: vw / 2 - worldX * z, y: vh / 2 - worldY * z, zoom: z };
    });
  }, []);

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const rect = hostRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - tf.x) / tf.zoom,
      y: (clientY - rect.top - tf.y) / tf.zoom,
    };
  }, [tf.x, tf.y, tf.zoom]);

  useImperativeHandle(ref, () => ({
    fitView,
    focusPoint,
    screenToWorld,
    getTransform: () => tf,
  }), [fitView, focusPoint, screenToWorld, tf]);

  useEffect(() => {
    if (!autoFitKey || lastFitKey.current === autoFitKey) return;
    lastFitKey.current = autoFitKey;
    const id = window.requestAnimationFrame(() => fitView(64));
    return () => window.cancelAnimationFrame(id);
  }, [autoFitKey, fitView]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
        spaceDown.current = true;
      }
      if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
        fitView();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceDown.current = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [fitView]);

  function zoomAt(nextZoom: number, screenX?: number, screenY?: number) {
    const host = hostRef.current;
    const sx = screenX ?? (host ? host.clientWidth / 2 : 0);
    const sy = screenY ?? (host ? host.clientHeight / 2 : 0);
    const prev = pendingTfRef.current ?? tf;
    const z = clampZoom(nextZoom);
    scheduleTf({
      x: sx - ((sx - prev.x) * z) / prev.zoom,
      y: sy - ((sy - prev.y) * z) / prev.zoom,
      zoom: z,
    });
  }

  function onWheel(e: WheelEvent<HTMLDivElement>) {
    e.preventDefault();
    const rect = hostRef.current?.getBoundingClientRect();
    if (!rect) return;
    const factor = Math.exp(-Math.sign(e.deltaY) * 0.11);
    zoomAt(tf.zoom * factor, e.clientX - rect.left, e.clientY - rect.top);
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 && e.button !== 1) return;
    const interactive = (e.target as HTMLElement).closest("[data-canvas-node='true'], button, a, input, select, textarea");
    if (interactive && !spaceDown.current && e.button !== 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, originX: tf.x, originY: tf.y, moved: false };
    setPanning(true);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (onCursorMove) {
      const now = Date.now();
      if (now - lastCursorSent.current > 320) {
        lastCursorSent.current = now;
        const pt = screenToWorld(e.clientX, e.clientY);
        onCursorMove(Math.round(pt.x), Math.round(pt.y));
      }
    }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    const base = pendingTfRef.current ?? tf;
    scheduleTf({ ...base, x: drag.originX + dx, y: drag.originY + dy });
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setPanning(false);
    if (!drag.moved) onBackgroundClick?.();
  }

  const gridSize = 24 * tf.zoom;
  const bw = Math.max(1, bounds.maxX - bounds.minX);
  const bh = Math.max(1, bounds.maxY - bounds.minY);
  const supportsCssZoom =
    typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("zoom", "2");
  const panX = Math.round(tf.x);
  const panY = Math.round(tf.y);
  const inversePeerScale = Math.min(1.8, Math.max(0.7, 1 / tf.zoom));

  return (
    <div
      ref={hostRef}
      role="application"
      aria-label={ariaLabel}
      tabIndex={0}
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { dragRef.current = null; setPanning(false); }}
      className={`ws-canvas-grid relative h-full w-full select-none overflow-hidden focus:outline-none ${motionPaused ? "ws-motion-paused" : ""} ${panning ? "cursor-grabbing" : "cursor-grab"} ${className}`}
      style={{
        touchAction: "none",
        backgroundPosition: `${panX}px ${panY}px`,
        backgroundSize: `${gridSize}px ${gridSize}px`,
      }}
    >
      {/* World space: separate pan layer and CSS zoom layer to keep text/borders sharp */}
      <div
        className="absolute left-0 top-0"
        style={
          supportsCssZoom
            ? { left: `${panX}px`, top: `${panY}px` }
            : { transform: `translate3d(${panX}px, ${panY}px, 0) scale(${tf.zoom})`, transformOrigin: "top left" }
        }
      >
        <div
          className="relative origin-top-left"
          style={supportsCssZoom ? { zoom: tf.zoom } : undefined}
        >
          {svgLayer}
          {children}

          {/* Live teammate cursors */}
          {peers.filter((p) => p.cursor).map((peer) => (
            <div
              key={peer.username}
              className="pointer-events-none absolute z-40"
              style={
                supportsCssZoom
                  ? { left: `${peer.cursor!.x}px`, top: `${peer.cursor!.y}px` }
                  : {
                      left: 0,
                      top: 0,
                      transform: `translate3d(${peer.cursor!.x}px, ${peer.cursor!.y}px, 0) scale(${inversePeerScale})`,
                      transformOrigin: "top left",
                    }
              }
            >
              <div style={supportsCssZoom ? { zoom: inversePeerScale } : undefined}>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M1 1 L13 6 L7 8 L5 14 Z" fill={peer.color} stroke="#090b12" strokeWidth="1" />
                </svg>
                <span
                  className="ml-3 inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold text-slate-950 shadow"
                  style={{ background: peer.color }}
                >
                  {peer.username}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Optional top overlay toolbar */}
      {toolbar && (
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-start justify-between gap-2">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">{toolbar}</div>
        </div>
      )}

      {/* Optional bottom-center footer (Quick Jump / Creation dock) */}
      {footer && (
        <div className="pointer-events-none absolute inset-x-3 bottom-14 z-20 flex justify-center sm:bottom-3 sm:pr-[240px]">
          <div className="pointer-events-auto max-w-full">{footer}</div>
        </div>
      )}

      {/* Floating bottom-right zoom & control rail */}
      <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 rounded-xl border border-slate-700/70 bg-slate-950/85 p-1 shadow-xl backdrop-blur-md">
        {onToggleSnap && (
          <button
            type="button"
            title={snapToGrid ? "Snap to grid: On" : "Snap to grid: Off"}
            aria-label="Toggle snap to grid"
            aria-pressed={snapToGrid}
            onClick={onToggleSnap}
            className={`inline-flex size-7 items-center justify-center rounded-lg transition ${snapToGrid ? "bg-cyan-500/20 text-cyan-300" : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"}`}
          >
            <Grid3x3 className="size-3.5" />
          </button>
        )}
        {onToggleMotion && (
          <button
            type="button"
            title={motionPaused ? "Resume edge animations" : "Pause edge animations"}
            aria-label={motionPaused ? "Resume animations" : "Pause animations"}
            aria-pressed={motionPaused}
            onClick={onToggleMotion}
            className={`inline-flex size-7 items-center justify-center rounded-lg transition ${motionPaused ? "bg-amber-500/20 text-amber-300" : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"}`}
          >
            {motionPaused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
          </button>
        )}
        {minimapItems.length > 0 && (
          <button
            type="button"
            title="Toggle minimap"
            aria-label="Toggle minimap"
            aria-pressed={showMinimap}
            onClick={() => setShowMinimap((v) => !v)}
            className={`inline-flex size-7 items-center justify-center rounded-lg transition ${showMinimap ? "bg-cyan-500/20 text-cyan-300" : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"}`}
          >
            <MapIcon className="size-3.5" />
          </button>
        )}
        <div className="mx-0.5 h-4 w-px bg-slate-800" />
        <button
          type="button"
          aria-label="Zoom out"
          title="Zoom out"
          onClick={() => zoomAt(tf.zoom * 0.85)}
          className="inline-flex size-7 items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          <Minus className="size-3.5" />
        </button>
        <button
          type="button"
          title="Reset zoom to 100%"
          onClick={() => zoomAt(1)}
          className="inline-flex h-7 min-w-[44px] items-center justify-center rounded-lg px-1 text-center text-[11px] font-medium leading-none tabular-nums text-slate-300 transition hover:bg-slate-800"
        >
          {Math.round(tf.zoom * 100)}%
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          title="Zoom in"
          onClick={() => zoomAt(tf.zoom * 1.18)}
          className="inline-flex size-7 items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          <Plus className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label="Fit view"
          title="Fit all nodes (F)"
          onClick={() => fitView(64)}
          className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          <Maximize2 className="size-3" /> Fit
        </button>
      </div>

      {/* Minimap */}
      {showMinimap && minimapItems.length > 0 && (
        <div className="absolute bottom-14 right-3 z-20 h-28 w-44 overflow-hidden rounded-xl border border-slate-700/70 bg-slate-950/90 p-1.5 shadow-2xl backdrop-blur-md">
          <svg viewBox={`${bounds.minX - 40} ${bounds.minY - 40} ${bw + 80} ${bh + 80}`} className="h-full w-full" aria-hidden="true">
            {minimapItems.map((item, idx) => (
              <rect
                key={idx}
                x={item.x}
                y={item.y}
                width={Math.max(18, item.w)}
                height={Math.max(12, item.h)}
                rx={6}
                fill={item.color ?? "#38bdf8"}
                fillOpacity={0.55}
              />
            ))}
          </svg>
        </div>
      )}
    </div>
  );
});
