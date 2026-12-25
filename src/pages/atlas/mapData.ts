import type { Atlas, Route, Site } from "./model";

/** A named outline: an island, a lost coastline or a stage of the western bank. */
export interface Plate {
  id: string;
  d: string;
  name?: string;
}
export interface Stage extends Plate {
  year: number;
  title: string;
  description: string;
}
export interface MapLabel {
  id: string;
  text: string;
  x: number;
  y: number;
}
export interface MapData {
  sites: Site[];
  routes: Route[];
  labels: MapLabel[];
  land: Plate[];
  lost: Plate[];
  bank: Stage[];
}
export type LayerName = keyof MapData;
export interface LayerEdits<T> {
  set: T[];
  del: string[];
}
/** What the author changed on top of the survey files. This is what the backend stores. */
export type MapEdits = { [K in LayerName]: LayerEdits<MapData[K][number]> };
export interface PublishedMap {
  revision: number;
  updatedAt: string | null;
  edits: MapEdits;
}
export interface MapRevision {
  revision: number;
  note: string;
  authorName: string;
  createdAt: string;
}

export const LAYERS: LayerName[] = ["sites", "routes", "labels", "land", "lost", "bank"];
export const noEdits = (): MapEdits => ({
  sites: { set: [], del: [] },
  routes: { set: [], del: [] },
  labels: { set: [], del: [] },
  land: { set: [], del: [] },
  lost: { set: [], del: [] },
  bank: { set: [], del: [] },
});
export const countEdits = (edits: MapEdits) =>
  LAYERS.reduce((n, layer) => n + edits[layer].set.length + edits[layer].del.length, 0);

const SEAS: MapLabel[] = [
  { id: "tideglass-deep", x: -149, y: -18, text: "Tideglass Deep" },
  { id: "vesper-sea", x: -34, y: 22, text: "Vesper Sea" },
  { id: "sea-of-lanterns", x: 72, y: -23, text: "Sea of Lanterns" },
  { id: "southern-drift", x: -5, y: -56, text: "The Southern Drift" },
];

/** Survey outlines have no names, so an outline is identified by its shape. */
function outlineId(prefix: string, d: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < d.length; i++) hash = Math.imul(hash ^ d.charCodeAt(i), 0x01000193);
  return `${prefix}-${(hash >>> 0).toString(36)}`;
}

export function surveyMap(atlas: Atlas, land: string[]): MapData {
  return {
    sites: atlas.sites,
    routes: atlas.routes,
    labels: SEAS,
    land: land.map((d) => ({ id: outlineId("land", d), d })),
    lost: atlas.lost.map((d) => ({ id: outlineId("lost", d), d })),
    bank: atlas.changes.map(({ shape, ...stage }) => ({ id: `bank-${stage.year}`, d: shape, ...stage })),
  };
}

function merge<T extends { id: string }>(base: T[], edits?: LayerEdits<T>): T[] {
  if (!edits || (!edits.set.length && !edits.del.length)) return base;
  const changed = new Map(edits.set.map((item) => [item.id, item]));
  const removed = new Set(edits.del);
  const out: T[] = [];
  for (const item of base) {
    if (!removed.has(item.id)) out.push(changed.get(item.id) ?? item);
    changed.delete(item.id);
  }
  return [...out, ...changed.values()];
}

/** A route needs both of its ends. */
export const connected = (routes: Route[], sites: Site[]) => {
  const ids = new Set(sites.map((s) => s.id));
  return routes.every((r) => ids.has(r.a) && ids.has(r.b))
    ? routes
    : routes.filter((r) => ids.has(r.a) && ids.has(r.b));
};

export function applyEdits(base: MapData, edits: MapEdits): MapData {
  const merged = merge(base.sites, edits.sites);
  const sites = merged.length ? merged : base.sites;
  return {
    sites,
    routes: connected(merge(base.routes, edits.routes), sites),
    labels: merge(base.labels, edits.labels),
    land: merge(base.land, edits.land),
    lost: merge(base.lost, edits.lost),
    bank: merge(base.bank, edits.bank),
  };
}

const sameItem = (a: object, b: object) => {
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  return [...new Set([...Object.keys(left), ...Object.keys(right)])].every((key) => left[key] === right[key]);
};

function difference<T extends { id: string }>(base: T[], current: T[]): LayerEdits<T> {
  if (base === current) return { set: [], del: [] };
  const before = new Map(base.map((item) => [item.id, item]));
  const after = new Set(current.map((item) => item.id));
  return {
    set: current.filter((item) => {
      const old = before.get(item.id);
      return !old || (old !== item && !sameItem(old, item));
    }),
    del: base.filter((item) => !after.has(item.id)).map((item) => item.id),
  };
}

export function findEdits(base: MapData, current: MapData): MapEdits {
  return {
    sites: difference(base.sites, current.sites),
    routes: difference(base.routes, current.routes),
    labels: difference(base.labels, current.labels),
    land: difference(base.land, current.land),
    lost: difference(base.lost, current.lost),
    bank: difference(base.bank, current.bank),
  };
}
