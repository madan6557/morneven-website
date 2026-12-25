/**
 * Coastline geometry. Paths are stored as absolute "M x,y x,y Z" rings in map
 * units: thousandths of a degree measured from 180° W, 90° N, with y pointing south.
 */
export type Point = [number, number];
export type Ring = Point[];
export type Box = [number, number, number, number];

export const WORLD_WIDTH = 360000;
export const WORLD_HEIGHT = 180000;
export const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
export const toUnits = (lon: number, lat: number): Point => [(lon + 180) * 1000, (90 - lat) * 1000];
export const toDegrees = ([x, y]: Point): Point => [x / 1000 - 180, 90 - y / 1000];

export function parsePath(d: string): Ring[] {
  return d
    .split("M")
    .slice(1)
    .map((ring) =>
      ring
        .replace("Z", "")
        .trim()
        .split(/\s+/)
        .map((pair) => pair.split(",").map(Number) as Point)
        .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)),
    )
    .filter((ring) => ring.length > 2);
}

/** Rounds to the stored precision, keeps rings on the map and drops collapsed ones. */
export function formatPath(rings: Ring[]): string {
  let out = "";
  for (const ring of rings) {
    const points: string[] = [];
    for (const [x, y] of ring) {
      const next = `${Math.round(clamp(x, 0, WORLD_WIDTH))},${Math.round(clamp(y, 0, WORLD_HEIGHT))}`;
      if (next !== points[points.length - 1]) points.push(next);
    }
    if (points.length > 1 && points[0] === points[points.length - 1]) points.pop();
    if (points.length > 2) out += `M${points.join(" ")}Z`;
  }
  return out;
}

export function boundsOf(rings: Ring[]): Box {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const ring of rings)
    for (const [x, y] of ring) {
      if (x < box[0]) box[0] = x;
      if (y < box[1]) box[1] = y;
      if (x > box[2]) box[2] = x;
      if (y > box[3]) box[3] = y;
    }
  return box;
}

export const centerOf = (box: Box): Point => [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
export const overlaps = (a: Box, b: Box) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

export function ringContains(ring: Ring, [px, py]: Point): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

/** Even-odd test, so a point in a lake is outside the island. */
export const contains = (rings: Ring[], p: Point) =>
  rings.reduce((inside, ring) => (ringContains(ring, p) ? !inside : inside), false);

export function signedArea(ring: Ring): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return sum / 2;
}

/** A ring nested in an odd number of others is a lake. */
export const isLake = (rings: Ring[], index: number) =>
  rings.reduce((n, ring, i) => (i !== index && ringContains(ring, rings[index][0]) ? n + 1 : n), 0) % 2 === 1;

/** Winds land one way and lakes the other, so overlapping islands fill as one landmass. */
export function orient(rings: Ring[]): Ring[] {
  return rings.map((ring, i) => (signedArea(ring) > 0 === isLake(rings, i) ? [...ring].reverse() : ring));
}

function keepFarPoints(ring: Ring, from: number, to: number, limit: number, keep: Uint8Array) {
  const stack = [[from, to]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = ring[a];
    const [bx, by] = ring[b % ring.length];
    const dx = bx - ax;
    const dy = by - ay;
    const length = dx * dx + dy * dy;
    let far = limit;
    let index = -1;
    for (let i = a + 1; i < b; i++) {
      const t = length ? clamp(((ring[i][0] - ax) * dx + (ring[i][1] - ay) * dy) / length, 0, 1) : 0;
      const ex = ring[i][0] - ax - t * dx;
      const ey = ring[i][1] - ay - t * dy;
      const distance = ex * ex + ey * ey;
      if (distance > far) {
        far = distance;
        index = i;
      }
    }
    if (index > 0) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
}

/** Douglas-Peucker on a closed ring. A ring never drops below a triangle. */
export function simplify(ring: Ring, tolerance: number): Ring {
  if (ring.length < 5 || tolerance <= 0) return ring;
  let half = 0;
  let far = -1;
  ring.forEach(([x, y], i) => {
    const distance = (x - ring[0][0]) ** 2 + (y - ring[0][1]) ** 2;
    if (distance > far) {
      far = distance;
      half = i;
    }
  });
  const keep = new Uint8Array(ring.length);
  keep[0] = keep[half] = 1;
  keepFarPoints(ring, 0, half, tolerance ** 2, keep);
  keepFarPoints(ring, half, ring.length, tolerance ** 2, keep);
  const out = ring.filter((_, i) => keep[i]);
  return out.length > 2 ? out : [ring[0], ring[half >> 1 || 1], ring[half]];
}

export const transform = (rings: Ring[], change: (p: Point) => Point): Ring[] =>
  rings.map((ring) => ring.map(change));

/** Moves by whole units and stops at the map edge, so moving never bends a coast. */
export function translate(rings: Ring[], dx: number, dy: number): Ring[] {
  const box = boundsOf(rings);
  const x = Math.round(clamp(dx, -box[0], WORLD_WIDTH - box[2]));
  const y = Math.round(clamp(dy, -box[1], WORLD_HEIGHT - box[3]));
  return transform(rings, ([a, b]) => [a + x, b + y]);
}

export const scaleBy = (rings: Ring[], [cx, cy]: Point, fx: number, fy = fx): Ring[] =>
  transform(rings, ([x, y]) => [cx + (x - cx) * fx, cy + (y - cy) * fy]);

export function rotateBy(rings: Ring[], [cx, cy]: Point, radians: number): Ring[] {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return transform(rings, ([x, y]) => [
    cx + (x - cx) * cos - (y - cy) * sin,
    cy + (x - cx) * sin + (y - cy) * cos,
  ]);
}

/** Drags one vertex and pulls its neighbours along, fading out at `radius`. */
export function pullVertex(ring: Ring, index: number, dx: number, dy: number, radius: number): Ring {
  const [ox, oy] = ring[index];
  return ring.map(([x, y], i) => {
    if (i === index) return [x + dx, y + dy];
    const distance = Math.hypot(x - ox, y - oy);
    if (distance >= radius) return [x, y];
    const weight = (1 - (distance / radius) ** 2) ** 2;
    return [x + dx * weight, y + dy * weight];
  });
}

export const formatCoordinates = (rings: Ring[]) =>
  rings
    .map((ring) => ring.map((p) => toDegrees(p).map((v) => Number(v.toFixed(3))).join(", ")).join("\n"))
    .join("\n\n");

const isPair = (v: unknown): v is Point =>
  Array.isArray(v) && typeof v[0] === "number" && typeof v[1] === "number";

function ringsInJson(value: unknown): Ring[] {
  if (Array.isArray(value)) {
    if (value.length && value.every(isPair)) return [value.map(([lon, lat]) => [lon, lat] as Point)];
    return value.flatMap(ringsInJson);
  }
  if (!value || typeof value !== "object") return [];
  const node = value as Record<string, unknown>;
  return ringsInJson(node.coordinates ?? node.geometry ?? node.features ?? node.geometries);
}

/** Reads "longitude, latitude" lines (blank line between rings) or GeoJSON polygons. */
export function parseCoordinates(text: string): Ring[] {
  const source = text.trim();
  let degrees: Ring[];
  if (/^[[{]/.test(source)) {
    try {
      degrees = ringsInJson(JSON.parse(source));
    } catch {
      throw new Error("This GeoJSON can't be read.");
    }
  } else {
    degrees = source.split(/\n\s*\n/).map((block, b) =>
      block
        .split("\n")
        .filter((line) => line.trim())
        .map((line, i) => {
          const pair = line.trim().split(/[\s,;]+/).map(Number);
          if (pair.length !== 2 || !pair.every(Number.isFinite))
            throw new Error(`Line ${i + 1} of outline ${b + 1} needs a longitude and a latitude.`);
          return pair as Point;
        }),
    );
  }
  if (!degrees.length || degrees.some((ring) => ring.length < 3))
    throw new Error("Each outline needs at least three points.");
  if (degrees.some((ring) => ring.some(([lon, lat]) => Math.abs(lon) > 180 || Math.abs(lat) > 90)))
    throw new Error("Longitude runs from -180 to 180 and latitude from -90 to 90.");
  return degrees.map((ring) => ring.map(([lon, lat]) => toUnits(lon, lat)));
}
