import { useRef, useState } from "react";
import type { PointerEvent, ReactNode } from "react";
import { MapPin, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MapMarker, MapZoneStatus } from "@/types";
import { FieldSheet, StageControls, ZONES, ZONE_LIST, ZonePin, useStage } from "../FieldStage";
import { clamp } from "../geometry";
import { DRAG_THRESHOLD } from "../useViewport";
import { newId } from "./draft";

interface Props {
  markers: MapMarker[];
  onChange: (markers: MapMarker[]) => void;
  onSave: () => void;
  saving: boolean;
  dirty: boolean;
  /** False until the saved markers have loaded. */
  ready: boolean;
  image: string;
  /** The background image picker, which belongs to the Author Panel. */
  imageField: ReactNode;
}
const fieldClass = "w-full rounded-sm border border-border bg-background px-2 py-2 text-sm font-body text-foreground";
const place = (v: number) => Math.round(clamp(v, 0, 1) * 10000) / 10000;

export default function FieldMapEditor({ markers, onChange, onSave, saving, dirty, ready, image, imageField }: Props) {
  const stage = useStage();
  const [selected, setSelected] = useState("");
  const [adding, setAdding] = useState(false);
  const drag = useRef<{ id: string; x: number; y: number; fromX: number; fromY: number; moved: boolean } | null>(null);
  const marker = markers.find((m) => m.id === selected);
  const edit = (id: string, patch: Partial<MapMarker>) =>
    onChange(markers.map((m) => (m.id === id ? { ...m, ...patch } : m)));

  function dragPin(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < DRAG_THRESHOLD) return;
    d.moved = true;
    const box = stage.sheet.current!.getBoundingClientRect();
    edit(d.id, {
      x: place(d.fromX + (e.clientX - d.x) / box.width),
      y: place(d.fromY + (e.clientY - d.y) / box.height),
    });
  }
  function add(e: { clientX: number; clientY: number }) {
    const spot = stage.locate(e);
    const next: MapMarker = {
      id: newId("mk"),
      name: "New marker",
      status: "safe",
      x: place(spot.x),
      y: place(spot.y),
      description: "",
      loreLink: "",
    };
    onChange([...markers, next]);
    setSelected(next.id);
    setAdding(false);
  }

  return (
    <div className="space-y-4">
      {imageField}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant={adding ? "default" : "outline"} aria-pressed={adding} disabled={!ready} onClick={() => setAdding(!adding)}>
          <MapPin /> {adding ? "Click the map to place it" : "Add marker"}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {dirty ? "Unsaved changes" : `${markers.length} ${markers.length === 1 ? "marker" : "markers"}`}
        </p>
        <Button type="button" className="ml-auto" disabled={!dirty} isLoading={saving} onClick={onSave}>
          <Save /> Save markers
        </Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="relative h-[55dvh] min-h-[360px] overflow-hidden border border-border bg-background">
          <StageControls stage={stage} />
          <div
            ref={stage.viewport}
            className={`absolute inset-0 touch-none select-none ${adding ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
            {...stage.handlers}
            onClick={(e) => {
              if (stage.dragged.current || (e.target as Element).closest("[data-map-control]")) return;
              if (adding) add(e);
              else setSelected("");
            }}
          >
            <FieldSheet stage={stage} image={image}>
              {markers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-map-control="true"
                  className={`absolute h-0 w-0 cursor-move touch-none ${m.id === selected ? "z-10" : ""}`}
                  style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }}
                  aria-label={`${m.name}. Drag or use the arrow keys to move.`}
                  aria-pressed={m.id === selected}
                  onClick={() => setSelected(m.id)}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setSelected(m.id);
                    drag.current = { id: m.id, x: e.clientX, y: e.clientY, fromX: m.x, fromY: m.y, moved: false };
                  }}
                  onPointerMove={dragPin}
                  onPointerUp={() => (drag.current = null)}
                  onPointerCancel={() => (drag.current = null)}
                  onKeyDown={(e) => {
                    const step = e.shiftKey ? 0.02 : 0.002;
                    const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
                    const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
                    if (!dx && !dy) return;
                    e.preventDefault();
                    edit(m.id, { x: place(m.x + dx), y: place(m.y + dy) });
                  }}
                >
                  <ZonePin name={m.name} status={m.status} scale={stage.view.scale} selected={m.id === selected} />
                </button>
              ))}
            </FieldSheet>
          </div>
        </div>
        {marker ? (
          <div className="space-y-3 text-sm">
            <label className="block space-y-1">
              <span className="text-muted-foreground">Name</span>
              <input className={fieldClass} value={marker.name} onChange={(e) => edit(marker.id, { name: e.target.value })} />
            </label>
            <label className="block space-y-1">
              <span className="text-muted-foreground">Status</span>
              <select className={fieldClass} value={marker.status} onChange={(e) => edit(marker.id, { status: e.target.value as MapZoneStatus })}>
                {ZONE_LIST.map((status) => (
                  <option key={status} value={status}>
                    {ZONES[status].label}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(["x", "y"] as const).map((axis) => (
                <label key={axis} className="block space-y-1">
                  <span className="text-muted-foreground">{axis === "x" ? "From left (%)" : "From top (%)"}</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    className={fieldClass}
                    value={Number((marker[axis] * 100).toFixed(2))}
                    onChange={(e) => edit(marker.id, { [axis]: place(Number(e.target.value) / 100) })}
                  />
                </label>
              ))}
            </div>
            <label className="block space-y-1">
              <span className="text-muted-foreground">Description</span>
              <textarea rows={4} className={fieldClass} value={marker.description} onChange={(e) => edit(marker.id, { description: e.target.value })} />
            </label>
            <label className="block space-y-1">
              <span className="text-muted-foreground">Lore link</span>
              <input className={fieldClass} placeholder="/lore/places/place-001" value={marker.loreLink ?? ""} onChange={(e) => edit(marker.id, { loreLink: e.target.value })} />
            </label>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => {
                onChange(markers.filter((m) => m.id !== marker.id));
                setSelected("");
              }}
            >
              <Trash2 /> Delete marker
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Select a marker to edit it, or drag it to a new place.</p>
        )}
      </div>
    </div>
  );
}
