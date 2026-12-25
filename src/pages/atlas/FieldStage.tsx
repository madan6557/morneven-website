import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent, ReactNode, RefObject } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { useResolvedImageUrl } from "@/hooks/useResolvedImageUrl";
import type { MapZoneStatus } from "@/types";
import { clamp } from "./geometry";
import { DRAG_THRESHOLD } from "./useViewport";

export const ZONES: Record<MapZoneStatus, { label: string; color: string; ring: string }> = {
  safe: { label: "Safe", color: "bg-success", ring: "ring-success/40" },
  caution: { label: "Caution", color: "bg-accent-yellow", ring: "ring-accent-yellow/40" },
  danger: { label: "Danger", color: "bg-accent-orange", ring: "ring-accent-orange/40" },
  restricted: { label: "Restricted", color: "bg-destructive", ring: "ring-destructive/40" },
  mission: { label: "Mission", color: "bg-secondary", ring: "ring-secondary/40" },
};
export const ZONE_LIST = Object.keys(ZONES) as MapZoneStatus[];

/** Pan and zoom for the field map, which is an image rather than coordinates. */
export function useStage() {
  const viewport = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const dragged = useRef(false);

  const zoom = useCallback((factor: number, clientX?: number, clientY?: number) => {
    const box = viewport.current?.getBoundingClientRect();
    setView((v) => {
      const scale = clamp(v.scale * factor, 0.5, 8);
      if (!box || clientX === undefined || clientY === undefined) {
        const f = scale / v.scale;
        return { scale, x: v.x * f, y: v.y * f };
      }
      const x = clientX - box.left - box.width / 2;
      const y = clientY - box.top - box.height / 2;
      return { scale, x: x - ((x - v.x) / v.scale) * scale, y: y - ((y - v.y) / v.scale) * scale };
    });
  }, []);
  const reset = useCallback(() => setView({ scale: 1, x: 0, y: 0 }), []);

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX, e.clientY);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoom]);

  /** Position on the map image, from 0 to 1 on both axes. */
  const locate = (e: { clientX: number; clientY: number }) => {
    const box = sheet.current!.getBoundingClientRect();
    return {
      x: clamp((e.clientX - box.left) / box.width, 0, 1),
      y: clamp((e.clientY - box.top) / box.height, 0, 1),
    };
  };
  const release = () => {
    drag.current = null;
  };
  const handlers = {
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      if (e.button !== 0 || (e.target as Element).closest("[data-map-control]")) return;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      dragged.current = false;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      const d = drag.current;
      if (d?.id !== e.pointerId) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!dragged.current && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      dragged.current = true;
      setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    onPointerUp: release,
    onPointerCancel: release,
  };
  return { viewport, sheet, view, zoom, reset, locate, dragged, handlers };
}
export type Stage = ReturnType<typeof useStage>;

const PLAIN_RATIO = 10 / 7;

/** The image, sized to fit. Pins are placed on the image, so they line up on every screen. */
export function FieldSheet({ stage, image, children }: { stage: Stage; image: string; children: ReactNode }) {
  const url = useResolvedImageUrl(image);
  const [ratio, setRatio] = useState(PLAIN_RATIO);
  const [broken, setBroken] = useState("");
  const shown = url && broken !== url;
  const { view } = stage;
  return (
    <div className="absolute inset-0 grid place-items-center [container-type:size]">
      <div
        ref={stage.sheet as RefObject<HTMLDivElement>}
        className="relative"
        style={{
          aspectRatio: shown ? ratio : PLAIN_RATIO,
          width: `min(100cqw, ${100 * (shown ? ratio : PLAIN_RATIO)}cqh)`,
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
        }}
      >
        {shown ? (
          <img
            src={url}
            alt="Gemora map"
            className="pointer-events-none size-full"
            draggable={false}
            onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight || PLAIN_RATIO)}
            onError={() => setBroken(url)}
          />
        ) : (
          <svg viewBox="0 0 1000 700" className="pointer-events-none size-full" aria-hidden="true">
            <defs>
              <pattern id="field-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="hsl(var(--border))" strokeWidth="0.5" opacity="0.6" />
              </pattern>
            </defs>
            <rect width="1000" height="700" fill="hsl(var(--card))" />
            <rect width="1000" height="700" fill="url(#field-grid)" />
            <path d="M 200 200 Q 350 150 500 220 T 800 250 Q 850 350 750 450 T 500 500 Q 300 480 220 380 Z" fill="hsl(var(--muted))" stroke="hsl(var(--primary))" strokeWidth="1.5" opacity="0.7" />
            <path d="M 150 500 Q 250 480 320 530 T 480 580 Q 420 620 320 620 T 180 580 Z" fill="hsl(var(--muted))" stroke="hsl(var(--primary))" strokeWidth="1.5" opacity="0.6" />
            <text x="500" y="60" textAnchor="middle" className="font-display" fontSize="32" fill="hsl(var(--muted-foreground))" opacity="0.4" letterSpacing="8">GEMORA</text>
          </svg>
        )}
        {children}
      </div>
    </div>
  );
}

const controlClass =
  "flex h-10 w-10 items-center justify-center rounded-sm border border-border bg-background/90 transition-colors hover:bg-muted";
export function StageControls({ stage }: { stage: Stage }) {
  return (
    <div data-map-control="true" className="absolute right-3 top-3 z-30 flex flex-col gap-1">
      <button type="button" onClick={() => stage.zoom(1.25)} className={controlClass} aria-label="Zoom in">
        <Plus className="h-4 w-4" />
      </button>
      <button type="button" onClick={() => stage.zoom(1 / 1.25)} className={controlClass} aria-label="Zoom out">
        <Minus className="h-4 w-4" />
      </button>
      <button type="button" onClick={stage.reset} className={controlClass} aria-label="Reset view">
        <RotateCcw className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function ZonePin({ name, status, scale, selected }: { name: string; status: MapZoneStatus; scale: number; selected?: boolean }) {
  const zone = ZONES[status];
  return (
    <span className="block" style={{ transform: `translate(-50%, -6px) scale(${1 / scale})`, transformOrigin: "50% 6px" }}>
      <span className="flex flex-col items-center gap-1.5">
        <span className={`h-3 w-3 rounded-full ring-4 ${zone.color} ${selected ? "ring-primary" : zone.ring}`} />
        <span className={`whitespace-nowrap rounded-sm px-1.5 py-0.5 font-heading text-[11px] ${selected ? "bg-primary text-primary-foreground" : "bg-background/85 text-foreground"}`}>
          {name}
        </span>
      </span>
    </span>
  );
}
