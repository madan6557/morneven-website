import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { boundsOf, orient, overlaps, parsePath, simplify } from "./geometry";
import type { Box, Ring } from "./geometry";
import type { Plate } from "./mapData";
import type { Camera } from "./useViewport";

/** Coast detail in map units. The coarsest level that stays under half a pixel is drawn. */
const DETAIL = [400, 160, 60, 20, 0];

interface Shape {
  rings: Ring[];
  box: Box;
  paths: Map<number, Path2D>;
}
// Outlines are immutable, so each one is parsed once and dropped with its plate.
const shapes = new WeakMap<Plate, Shape>();
export function shapeOf(plate: Plate): Shape {
  let shape = shapes.get(plate);
  if (!shape) {
    const rings = parsePath(plate.d);
    shape = { rings, box: boundsOf(rings), paths: new Map() };
    shapes.set(plate, shape);
  }
  return shape;
}
function pathOf(plate: Plate, detail: number): Path2D {
  const shape = shapeOf(plate);
  let path = shape.paths.get(detail);
  if (!path) {
    path = new Path2D();
    for (const ring of orient(shape.rings)) {
      simplify(ring, detail).forEach(([x, y], i) => (i ? path!.lineTo(x, y) : path!.moveTo(x, y)));
      path.closePath();
    }
    shape.paths.set(detail, path);
  }
  return path;
}

const TOKENS = {
  landTop: "--map-land-high",
  land: "--map-land",
  coast: "--map-coast",
  glow: "--map-glow",
  grid: "--map-grid",
  bank: "--map-bank",
  bankLine: "--map-bank-line",
  lost: "--map-lost",
  lostLine: "--map-lost-line",
} as const;
type Colors = Record<keyof typeof TOKENS, string>;

/** Resolves the map's CSS colors and reads them again when the website theme changes. */
function useMapColors(ref: RefObject<HTMLCanvasElement>) {
  const [colors, setColors] = useState<Colors>();
  useLayoutEffect(() => {
    const host = ref.current?.parentElement;
    if (!host) return;
    const read = () => {
      const probe = host.appendChild(document.createElement("i"));
      const next = {} as Colors;
      for (const [name, token] of Object.entries(TOKENS)) {
        probe.style.color = `var(${token})`;
        next[name as keyof Colors] = getComputedStyle(probe).color;
      }
      probe.remove();
      setColors(next);
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    return () => observer.disconnect();
  }, [ref]);
  return colors;
}

interface Props {
  w: number;
  h: number;
  cam: Camera;
  scale: number;
  land: Plate[];
  bank?: Plate;
  lost?: Plate[];
}

export const MapCanvas = memo(function MapCanvas({ w, h, cam, scale, land, bank, lost }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const colors = useMapColors(ref);
  const joined = useRef(new WeakMap<Plate[], { detail: number; shown: Plate[]; path: Path2D }>());
  const [ratio, setRatio] = useState(() => Math.min(window.devicePixelRatio || 1, 2));
  useEffect(() => {
    const update = () => setRatio(Math.min(window.devicePixelRatio || 1, 2));
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas || !colors || typeof Path2D === "undefined") return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const width = Math.round(w * ratio);
    const height = Math.round(h * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const step = cam.k > 180 ? 0.25 : cam.k > 40 ? 1 : cam.k > 8 ? 5 : cam.k > 2 ? 10 : 30;
    const gap = step * scale;
    const left = (((w / 2 - cam.x * scale) % gap) + gap) % gap;
    const top = (((h / 2 + cam.y * scale) % gap) + gap) % gap;
    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = left; x < w; x += gap) {
      ctx.moveTo(Math.round(x) + 0.5, 0);
      ctx.lineTo(Math.round(x) + 0.5, h);
    }
    for (let y = top; y < h; y += gap) {
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(w, Math.round(y) + 0.5);
    }
    ctx.globalAlpha = 0.45;
    ctx.stroke();
    ctx.beginPath();
    for (let x = left; x < w; x += gap)
      for (let y = top; y < h; y += gap) {
        ctx.moveTo(Math.round(x) - 3, Math.round(y) + 0.5);
        ctx.lineTo(Math.round(x) + 4, Math.round(y) + 0.5);
        ctx.moveTo(Math.round(x) + 0.5, Math.round(y) - 3);
        ctx.lineTo(Math.round(x) + 0.5, Math.round(y) + 4);
      }
    ctx.globalAlpha = 1;
    ctx.stroke();

    // One map unit in pixels.
    const unit = scale / 1000;
    const detail = DETAIL.find((d) => d * unit <= 0.5)!;
    const margin = 14 / unit;
    const x0 = (cam.x + 180) * 1000 - w / 2 / unit;
    const y0 = (90 - cam.y) * 1000 - h / 2 / unit;
    const view: Box = [x0 - margin, y0 - margin, x0 + w / unit + margin, y0 + h / unit + margin];
    ctx.setTransform(ratio * unit, 0, 0, ratio * unit, -x0 * unit * ratio, -y0 * unit * ratio);
    ctx.lineJoin = "round";

    const join = (plates: Plate[]) => {
      const shown = plates.filter((p) => overlaps(shapeOf(p).box, view));
      const last = joined.current.get(plates);
      if (last?.detail === detail && last.shown.length === shown.length && last.shown.every((p, i) => p === shown[i]))
        return last.path;
      const path = new Path2D();
      for (const plate of shown) path.addPath(pathOf(plate, detail));
      joined.current.set(plates, { detail, shown, path });
      return path;
    };
    const line = (path: Path2D, color: string, pixels: number, alpha = 1) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = pixels / unit;
      ctx.stroke(path);
      ctx.globalAlpha = 1;
    };

    const coast = join(land);
    line(coast, colors.glow, 9, 0.1);
    line(coast, colors.glow, 4, 0.18);
    // The fill covers the inner half, so touching islands read as one coast.
    line(coast, colors.coast, 2.2);
    const relief = ctx.createLinearGradient(0, 10000, 0, 170000);
    relief.addColorStop(0, colors.landTop);
    relief.addColorStop(0.5, colors.land);
    relief.addColorStop(1, colors.landTop);
    ctx.fillStyle = relief;
    ctx.fill(coast);

    if (bank) {
      const path = pathOf(bank, detail);
      if (cam.k > 20) line(path, colors.bankLine, 2);
      ctx.fillStyle = colors.bank;
      ctx.fill(path);
    }
    if (lost) {
      const path = join(lost);
      ctx.fillStyle = colors.lost;
      ctx.fill(path);
      line(path, colors.lostLine, 1);
    }
  }, [w, h, cam, scale, land, bank, lost, colors, ratio]);

  return <canvas ref={ref} className="gem-canvas" aria-hidden="true" />;
});
