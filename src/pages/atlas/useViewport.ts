import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent, RefObject } from "react";
import { clamp } from "./geometry";

export interface Camera {
  x: number;
  y: number;
  k: number;
}
export const HOME: Camera = { x: 0, y: 8, k: 1 };
export const MAX_ZOOM = 640;
export const DRAG_THRESHOLD = 4;
const place = (x: number, y: number, k: number): Camera => ({
  x: clamp(x, -180, 180),
  y: clamp(y, -87, 87),
  k: clamp(k, 1, MAX_ZOOM),
});
const stillMotion = () =>
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Pan, wheel, pinch and keyboard navigation shared by the map and its editor. */
export function useViewport(ref: RefObject<HTMLElement | SVGSVGElement>) {
  const [size, resize] = useState({ w: 820, h: 530 });
  const [cam, setCam] = useState<Camera>(HOME);
  const latest = useRef({ size, cam });
  latest.current = { size, cam };
  const flight = useRef(0);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragged = useRef(false);

  const { w, h } = size;
  const fit = Math.min(w / 372, h / 180);
  const scale = fit * cam.k;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) resize({ w: width, h: height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);

  const stop = useCallback(() => cancelAnimationFrame(flight.current), []);
  useEffect(() => stop, [stop]);

  const jump = useCallback(
    (next: Camera) => {
      stop();
      setCam(place(next.x, next.y, next.k));
    },
    [stop],
  );

  const fly = useCallback(
    (target: Camera) => {
      stop();
      const to = place(target.x, target.y, target.k);
      const from = latest.current.cam;
      if (stillMotion()) return setCam(to);
      const start = performance.now();
      const step = (now: number) => {
        const t = clamp((now - start) / 420, 0, 1);
        const ease = 1 - (1 - t) ** 3;
        const k = from.k * (to.k / from.k) ** ease;
        // Follow the zoom, so the target stays in view all the way in.
        const travel = from.k === to.k ? ease : (1 / from.k - 1 / k) / (1 / from.k - 1 / to.k);
        setCam({ x: from.x + (to.x - from.x) * travel, y: from.y + (to.y - from.y) * travel, k });
        if (t < 1) flight.current = requestAnimationFrame(step);
        else setCam(to);
      };
      flight.current = requestAnimationFrame(step);
    },
    [stop],
  );

  const zoom = useCallback(
    (factor: number, px?: number, py?: number) => {
      stop();
      setCam((c) => {
        const { w, h } = latest.current.size;
        const next = clamp(c.k * factor, 1, MAX_ZOOM);
        const d = (1 / c.k - 1 / next) / Math.min(w / 372, h / 180);
        return next === 1
          ? HOME
          : place(c.x + ((px ?? w / 2) - w / 2) * d, c.y - ((py ?? h / 2) - h / 2) * d, next);
      });
    },
    [stop],
  );

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wheel = (event: Event) => {
      const e = event as WheelEvent;
      e.preventDefault();
      const box = el.getBoundingClientRect();
      const lines = e.deltaMode === 1 ? 16 : 1;
      zoom(
        Math.exp(-clamp(e.deltaY * lines, -150, 150) * 0.0035),
        e.clientX - box.left,
        e.clientY - box.top,
      );
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [ref, zoom]);

  const project = useCallback(
    (lon: number, lat: number): [number, number] => [
      (lon - cam.x) * scale + w / 2,
      (cam.y - lat) * scale + h / 2,
    ],
    [cam, scale, w, h],
  );
  const unproject = useCallback(
    (px: number, py: number): [number, number] => [
      cam.x + (px - w / 2) / scale,
      cam.y - (py - h / 2) / scale,
    ],
    [cam, scale, w, h],
  );

  const pan = useMemo(() => {
    const end = (e: PointerEvent) => pointers.current.delete(e.pointerId);
    return {
      onPointerDown(e: PointerEvent) {
        stop();
        if (!pointers.current.size) dragged.current = false;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      },
      onPointerMove(e: PointerEvent) {
        const p = pointers.current.get(e.pointerId);
        if (!p) return;
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        if (!dragged.current && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        dragged.current = true;
        const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
        if (other) {
          const box = e.currentTarget.getBoundingClientRect();
          zoom(
            Math.hypot(e.clientX - other.x, e.clientY - other.y) /
              Math.max(1, Math.hypot(p.x - other.x, p.y - other.y)),
            (e.clientX + other.x) / 2 - box.left,
            (e.clientY + other.y) / 2 - box.top,
          );
        } else
          setCam((c) => {
            const { w, h } = latest.current.size;
            const s = Math.min(w / 372, h / 180) * c.k;
            return place(c.x - dx / s, c.y + dy / s, c.k);
          });
        p.x = e.clientX;
        p.y = e.clientY;
      },
      /** Keeps a finger's position current while something else handles its drag. */
      follow(e: PointerEvent) {
        if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      },
      onPointerUp: end,
    };
  }, [stop, zoom]);

  /** Returns true when the key moved the map. */
  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      const { size, cam } = latest.current;
      const step = 60 / (Math.min(size.w / 372, size.h / 180) * cam.k);
      if (e.key === "+" || e.key === "=") zoom(1.5);
      else if (e.key === "-" || e.key === "_") zoom(1 / 1.5);
      else if (e.key === "0") fly(HOME);
      else if (e.key === "ArrowLeft") jump({ ...cam, x: cam.x - step });
      else if (e.key === "ArrowRight") jump({ ...cam, x: cam.x + step });
      else if (e.key === "ArrowUp") jump({ ...cam, y: cam.y + step });
      else if (e.key === "ArrowDown") jump({ ...cam, y: cam.y - step });
      else return false;
      e.preventDefault();
      return true;
    },
    [zoom, fly, jump],
  );

  return { w, h, cam, scale, project, unproject, zoom, fly, jump, pan, dragged, onKey };
}
export type Viewport = ReturnType<typeof useViewport>;
