import { useCallback, useMemo, useState } from "react";
import { centerOf, toDegrees } from "../geometry";
import { shapeOf } from "../MapCanvas";
import { connected } from "../mapData";
import type { LayerName, MapData, Plate } from "../mapData";

export type Item<L extends LayerName = LayerName> = MapData[L][number];
export interface Selection {
  layer: LayerName;
  id: string;
}
export type Change = (next: MapData, tag?: string) => void;
export const OUTLINES: LayerName[] = ["land", "lost", "bank"];
export const isOutline = (layer: LayerName) => OUTLINES.includes(layer);

export const newId = (prefix: string) => `${prefix}-${crypto.getRandomValues(new Uint32Array(2)).join("").slice(0, 12)}`;

export const findItem = <L extends LayerName>(map: MapData, layer: L, id: string) =>
  (map[layer] as Item[]).find((item) => item.id === id) as Item<L> | undefined;

export const findOutline = (map: MapData, selection: Selection | null) =>
  selection && isOutline(selection.layer) ? (findItem(map, selection.layer, selection.id) as Plate) : undefined;

/** Replaces the item with the same ID, or adds it. */
export function putItem(map: MapData, layer: LayerName, item: Item): MapData {
  const items = map[layer] as Item[];
  const known = items.some((old) => old.id === item.id);
  return { ...map, [layer]: known ? items.map((old) => (old.id === item.id ? item : old)) : [...items, item] };
}

export function removeItem(map: MapData, { layer, id }: Selection): MapData {
  const next = { ...map, [layer]: (map[layer] as Item[]).filter((item) => item.id !== id) } as MapData;
  return layer === "sites" ? { ...next, routes: connected(next.routes, next.sites) } : next;
}

export const formatLatLon = (lon: number, lat: number, digits = 1) =>
  `${Math.abs(lat).toFixed(digits)}° ${lat < 0 ? "S" : "N"} ${Math.abs(lon).toFixed(digits)}° ${lon < 0 ? "W" : "E"}`;

export function itemName(map: MapData, layer: LayerName, item: Item): string {
  if (layer === "sites") return (item as Item<"sites">).name || "Unnamed location";
  if (layer === "labels") return (item as Item<"labels">).text || "Empty label";
  if (layer === "routes") {
    const { a, b } = item as Item<"routes">;
    return [a, b].map((id) => findItem(map, "sites", id)?.name ?? id).join(" / ");
  }
  if (layer === "bank") {
    const stage = item as Item<"bank">;
    return `${stage.year} YAR · ${stage.title || "Untitled"}`;
  }
  const plate = item as Plate;
  return plate.name || formatLatLon(...toDegrees(centerOf(shapeOf(plate).box)));
}

export const areaOf = (plate: Plate) => {
  const [x0, y0, x1, y1] = shapeOf(plate).box;
  return (x1 - x0) * (y1 - y0);
};

interface Timeline {
  past: MapData[];
  present: MapData;
  future: MapData[];
  tag?: string;
}
const HISTORY_LIMIT = 100;

/** Undo history. Changes that share a tag, such as one drag, are undone together. */
export function useDraft(initial: MapData) {
  const [timeline, setTimeline] = useState<Timeline>({ past: [], present: initial, future: [] });
  const change = useCallback<Change>((next, tag) => {
    setTimeline((t) => {
      if (next === t.present) return t;
      if (tag && tag === t.tag) return { ...t, present: next, future: [] };
      return { past: [...t.past, t.present].slice(-HISTORY_LIMIT), present: next, future: [], tag };
    });
  }, []);
  const undo = useCallback(
    () =>
      setTimeline((t) =>
        t.past.length
          ? { past: t.past.slice(0, -1), present: t.past[t.past.length - 1], future: [t.present, ...t.future] }
          : t,
      ),
    [],
  );
  const redo = useCallback(
    () =>
      setTimeline((t) =>
        t.future.length ? { past: [...t.past, t.present], present: t.future[0], future: t.future.slice(1) } : t,
      ),
    [],
  );
  return useMemo(
    () => ({
      map: timeline.present,
      canUndo: timeline.past.length > 0,
      canRedo: timeline.future.length > 0,
      change,
      undo,
      redo,
    }),
    [timeline, change, undo, redo],
  );
}
