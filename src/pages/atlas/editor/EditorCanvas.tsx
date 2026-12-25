import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import {
  centerOf,
  contains,
  formatPath,
  overlaps,
  pullVertex,
  rotateBy,
  scaleBy,
  simplify,
  toDegrees,
  toUnits,
  translate,
} from "../geometry";
import type { Box, Point, Ring } from "../geometry";
import { Compass, ZoomControls } from "../Chart";
import { MapCanvas, shapeOf } from "../MapCanvas";
import type { LayerName, MapData, MapLabel, Plate } from "../mapData";
import type { Site } from "../model";
import { MapLabelText, PinShape, pinData, placePins, routePaths } from "../pins";
import { DRAG_THRESHOLD, useViewport } from "../useViewport";
import { areaOf, findItem, findOutline, formatLatLon, newId, putItem, removeItem } from "./draft";
import type { Change, Selection } from "./draft";

export type Tool = "select" | "reshape" | "island" | "lake" | "site" | "label" | "route";
export interface Vertex {
  ring: number;
  index: number;
}
type Screen = [number, number];

type Gesture =
  | { kind: "pan"; click: boolean }
  | { kind: "item"; layer: "sites" | "labels"; id: string }
  | { kind: "route"; id: string }
  | { kind: "move" }
  | { kind: "scale"; anchor: Point; corner: Point }
  | { kind: "rotate"; center: Point }
  | { kind: "vertex"; vertex: Vertex; radius: number; added: boolean }
  | { kind: "draw"; before: Ring; trail: Point[] };
type Active = Gesture & { start: Screen; from: Point; map: MapData; rings: Ring[]; tag: string; moved: boolean };

interface Props {
  map: MapData;
  selection: Selection | null;
  onSelect: (selection: Selection | null) => void;
  tool: Tool;
  onTool: (tool: Tool) => void;
  change: Change;
  onUndo: () => void;
  onRedo: () => void;
  hidden: ReadonlySet<LayerName>;
  vertex: Vertex | null;
  onVertex: (vertex: Vertex | null) => void;
  softness: number;
  /** Goes up when the selection should be brought into view. */
  focus: number;
  onMessage: (message: string) => void;
}

const HINTS: Record<Tool, string> = {
  select: "Click to select, drag to move. Drag the sea to pan.",
  reshape: "Drag a point to reshape the coast. Drag a + to add a point, double-click a point to remove it.",
  island: "Click point by point or draw freehand. Enter or the first point closes the island, Esc cancels.",
  lake: "Outline a lake inside the selected island. Enter closes it, Esc cancels.",
  site: "Click where the new location should be.",
  label: "Click where the new label should be.",
  route: "Click the two locations that the route connects.",
};
const VERTEX_GAP = 11;
const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** Vertices to show: the ones in view, thinned so that they never overlap. */
function visibleVertices(rings: Ring[], toScreen: (p: Point) => Screen, w: number, h: number) {
  const handles: (Vertex & { x: number; y: number; dense: boolean })[] = [];
  const middles: (Vertex & { x: number; y: number })[] = [];
  rings.forEach((ring, r) => {
    let last: (typeof handles)[number] | undefined;
    let first: (typeof handles)[number] | undefined;
    ring.forEach((p, index) => {
      const [x, y] = toScreen(p);
      if (x < -20 || x > w + 20 || y < -20 || y > h + 20) return;
      if (last && Math.hypot(x - last.x, y - last.y) < VERTEX_GAP) {
        last.dense = true;
        return;
      }
      const handle = { ring: r, index, x, y, dense: !!last && last.index !== index - 1 };
      if (last && last.index === index - 1 && Math.hypot(x - last.x, y - last.y) > 28)
        middles.push({ ring: r, index, x: (x + last.x) / 2, y: (y + last.y) / 2 });
      handles.push(handle);
      last = handle;
      first ??= handle;
    });
    if (first && last && first.index === 0 && last.index === ring.length - 1 && first !== last)
      if (Math.hypot(first.x - last.x, first.y - last.y) > 28)
        middles.push({ ring: r, index: ring.length, x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 });
  });
  return { handles, middles };
}

export function EditorCanvas(props: Props) {
  const { map, selection, onSelect, tool, onTool, change, hidden, vertex, onVertex, softness, focus, onMessage } = props;
  const ref = useRef<SVGSVGElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const view = useViewport(ref);
  const { w, h, cam, scale, project, unproject, pan, fly } = view;
  const gesture = useRef<Active | null>(null);
  const gestures = useRef(0);
  const space = useRef(false);
  const [sketch, setSketch] = useState<Ring>([]);
  const [routeFrom, setRouteFrom] = useState("");
  const [hover, setHover] = useState("");
  const outline = findOutline(map, selection);
  const unit = scale / 1000;
  const drawing = tool === "island" || tool === "lake";

  useEffect(() => {
    setSketch([]);
    setRouteFrom("");
    if (tool !== "reshape") onVertex(null);
  }, [tool, onVertex]);

  const toScreen = (p: Point): Screen => project(...toDegrees(p));
  const at = (e: { clientX: number; clientY: number }) => {
    const box = ref.current!.getBoundingClientRect();
    const screen: Screen = [e.clientX - box.left, e.clientY - box.top];
    const degrees = unproject(...screen);
    return { screen, degrees, units: toUnits(...degrees) };
  };
  /** The frame around an outline. It leaves room to grab even the smallest island. */
  const frameOf = (box: Box) => {
    const [x0, y0] = toScreen([box[0], box[1]]);
    const [x1, y1] = toScreen([box[2], box[3]]);
    const px = Math.max(8, (40 - (x1 - x0)) / 2);
    const py = Math.max(8, (40 - (y1 - y0)) / 2);
    return { x0: x0 - px, y0: y0 - py, x1: x1 + px, y1: y1 + py };
  };
  const grabs = (plate: Plate, [x, y]: Screen, p: Point) => {
    const { box, rings } = shapeOf(plate);
    const f = frameOf(box);
    const small = (box[2] - box[0]) * unit < 40 && (box[3] - box[1]) * unit < 40;
    return small ? x > f.x0 && x < f.x1 && y > f.y0 && y < f.y1 : contains(rings, p);
  };

  // Bring the selection into view only when asked, so clicking never moves the map.
  const lastFocus = useRef(focus);
  useEffect(() => {
    if (focus === lastFocus.current || !selection) return;
    lastFocus.current = focus;
    if (outline) {
      const { box } = shapeOf(outline);
      const [x, y] = toDegrees(centerOf(box));
      const wide = Math.max((box[2] - box[0]) / 1000 / (w * 0.6), (box[3] - box[1]) / 1000 / (h * 0.6), 1e-5);
      fly({ x, y, k: 1 / wide / Math.min(w / 372, h / 180) });
    } else if (selection.layer === "routes") {
      const route = findItem(map, "routes", selection.id);
      const a = route && findItem(map, "sites", route.a);
      const b = route && findItem(map, "sites", route.b);
      if (a && b) fly({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, k: Math.min(6, 200 / (Math.abs(a.x - b.x) + 20)) });
    } else {
      const item = findItem(map, selection.layer as "sites" | "labels", selection.id);
      if (item) fly({ x: item.x, y: item.y, k: Math.max(cam.k, 5) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  const bankStage =
    selection?.layer === "bank" ? outline : [...map.bank].sort((a, b) => a.year - b.year)[map.bank.length - 1];
  const showBank = !hidden.has("bank") || selection?.layer === "bank";
  const showLost = !hidden.has("lost") || selection?.layer === "lost";
  const noPlates = useMemo<Plate[]>(() => [], []);

  /** The outline under the pointer. Islets smaller than a fingertip get some slack. */
  function outlineAt(p: Point): Selection | null {
    const layers: [LayerName, Plate[]][] = [
      ["bank", showBank && bankStage ? [bankStage] : []],
      ["lost", showLost ? map.lost : []],
      ["land", hidden.has("land") ? [] : map.land],
    ];
    const slack = 6 / unit;
    const point: Box = [p[0], p[1], p[0], p[1]];
    for (const [layer, plates] of layers) {
      const hit = [...plates].reverse().find((plate) => {
        const { box, rings } = shapeOf(plate);
        return overlaps(box, point) && contains(rings, p);
      });
      if (hit) return { layer, id: hit.id };
    }
    for (const [layer, plates] of layers) {
      const near = plates
        .filter((plate) => {
          const [x0, y0, x1, y1] = shapeOf(plate).box;
          return (
            Math.max(x1 - x0, y1 - y0) * unit < 24 &&
            overlaps([x0 - slack, y0 - slack, x1 + slack, y1 + slack], point)
          );
        })
        .sort((a, b) => areaOf(a) - areaOf(b))[0];
      if (near) return { layer, id: near.id };
    }
    return null;
  }

  function saveOutline(base: MapData, rings: Ring[], tag?: string) {
    if (!selection) return;
    const plate = findOutline(base, selection);
    const d = formatPath(rings);
    if (plate && d) change(putItem(base, selection.layer, { ...plate, d }), tag);
  }

  function finishSketch(ring: Ring) {
    setSketch([]);
    const d = formatPath([ring]);
    if (!d) return onMessage("An outline needs at least three points.");
    if (tool === "island") {
      const plate = { id: newId("land"), d };
      change(putItem(map, "land", plate));
      onSelect({ layer: "land", id: plate.id });
      onTool("select");
      return;
    }
    const target = outline && contains(shapeOf(outline).rings, ring[0]) ? selection : outlineAt(ring[0]);
    const plate = findOutline(map, target);
    if (!plate || !target) return onMessage("Start the lake inside an island.");
    change(putItem(map, target.layer, { ...plate, d: plate.d + d }));
    onSelect(target);
    onTool("select");
  }

  function removeVertex({ ring, index }: Vertex) {
    if (!outline) return;
    const rings = shapeOf(outline)
      .rings.map((points, r) => (r === ring ? points.filter((_, i) => i !== index) : points))
      .filter((points) => points.length > 2);
    if (!rings.length) return onMessage("An island needs at least three points. Delete the island instead.");
    saveOutline(map, rings);
    onVertex(null);
  }

  function pickRouteEnd(site: Site) {
    if (!routeFrom) return setRouteFrom(site.id);
    if (routeFrom === site.id) return setRouteFrom("");
    const same = map.routes.find((r) => [r.a, r.b].includes(site.id) && [r.a, r.b].includes(routeFrom));
    const route = same ?? { id: newId("route"), a: routeFrom, b: site.id, mode: "sea" };
    if (same) onMessage("These locations already have a route.");
    else change(putItem(map, "routes", route));
    onSelect({ layer: "routes", id: route.id });
    setRouteFrom("");
    onTool("select");
  }

  function begin(e: PointerEvent<SVGSVGElement>) {
    if (e.button === 2) return;
    pan.onPointerDown(e);
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    const { screen, units } = at(e);
    const start = (g: Gesture) => {
      gesture.current = {
        ...g,
        start: screen,
        from: units,
        map,
        rings: outline ? shapeOf(outline).rings : [],
        tag: `gesture-${++gestures.current}`,
        moved: false,
      };
    };
    // A second finger always means pan and zoom.
    if (gesture.current || e.button === 1 || space.current) return start({ kind: "pan", click: false });
    if (drawing) return start({ kind: "draw", before: sketch, trail: [units] });
    if (tool === "site" || tool === "label") return start({ kind: "pan", click: true });

    const target = e.target as Element;
    const handle = target.closest<SVGElement>("[data-handle]")?.dataset;
    if (handle && outline) {
      const { box, rings } = shapeOf(outline);
      if (handle.handle === "rotate") return start({ kind: "rotate", center: centerOf(box) });
      if (handle.handle === "scale") {
        const cx = Number(handle.cx);
        const cy = Number(handle.cy);
        return start({
          kind: "scale",
          corner: [box[cx ? 2 : 0], box[cy ? 3 : 1]],
          anchor: [box[cx ? 0 : 2], box[cy ? 1 : 3]],
        });
      }
      const spot = { ring: Number(handle.ring), index: Number(handle.index) };
      const radius = Math.max(softness, handle.dense ? VERTEX_GAP * 1.6 : 0) / unit;
      start({ kind: "vertex", vertex: spot, radius, added: handle.handle === "middle" });
      if (handle.handle === "middle") {
        const points = rings[spot.ring];
        const before = points[spot.index - 1];
        const after = points[spot.index % points.length];
        const added: Point = [(before[0] + after[0]) / 2, (before[1] + after[1]) / 2];
        gesture.current!.rings = rings.map((ring, r) =>
          r === spot.ring ? [...ring.slice(0, spot.index), added, ...ring.slice(spot.index)] : ring,
        );
      }
      onVertex(spot);
      return;
    }
    const item = target.closest<SVGElement>("[data-layer]")?.dataset;
    // Labels lie on top of islands, so an island that is already selected goes first.
    if (item?.layer === "labels" && tool === "select" && outline && grabs(outline, screen, units))
      return start({ kind: "move" });
    if (item?.layer === "routes") return start({ kind: "route", id: item.id! });
    if (item) return start({ kind: "item", layer: item.layer as "sites" | "labels", id: item.id! });
    if (tool === "select" && outline && grabs(outline, screen, units)) return start({ kind: "move" });
    start({ kind: "pan", click: true });
  }

  function move(e: PointerEvent<SVGSVGElement>) {
    const { screen, degrees, units } = at(e);
    if (readout.current) readout.current.textContent = formatLatLon(degrees[0], degrees[1], cam.k > 20 ? 3 : 2);
    const g = gesture.current;
    if (!g) return;
    if (g.kind === "pan") return pan.onPointerMove(e);
    pan.follow(e);
    if (!g.moved && Math.hypot(screen[0] - g.start[0], screen[1] - g.start[1]) < DRAG_THRESHOLD) return;
    g.moved = true;
    const dx = units[0] - g.from[0];
    const dy = units[1] - g.from[1];
    if (g.kind === "draw") {
      const last = g.trail[g.trail.length - 1];
      if (Math.hypot(units[0] - last[0], units[1] - last[1]) * unit < 2) return;
      g.trail.push(units);
      setSketch([...g.before, ...g.trail]);
    } else if (g.kind === "item") {
      if (tool === "route") return;
      const item = findItem(g.map, g.layer, g.id);
      if (!item) return;
      const [x, y] = toDegrees([item.x * 1000 + 180000 + dx, 90000 - item.y * 1000 + dy]);
      change(
        putItem(g.map, g.layer, {
          ...item,
          x: round3(Math.max(-180, Math.min(180, x))),
          y: round3(Math.max(-90, Math.min(90, y))),
        } as Site | MapLabel),
        g.tag,
      );
      if (selection?.id !== g.id) onSelect({ layer: g.layer, id: g.id });
    } else if (g.kind === "move") saveOutline(g.map, translate(g.rings, dx, dy), g.tag);
    else if (g.kind === "rotate") {
      const angle = (p: Point) => Math.atan2(p[1] - g.center[1], p[0] - g.center[0]);
      let turn = angle(units) - angle(g.from);
      if (e.shiftKey) turn = Math.round(turn / (Math.PI / 12)) * (Math.PI / 12);
      saveOutline(g.map, rotateBy(g.rings, g.center, turn), g.tag);
    } else if (g.kind === "scale") {
      const width = g.corner[0] - g.anchor[0] || 1;
      const height = g.corner[1] - g.anchor[1] || 1;
      let fx = (g.corner[0] + dx - g.anchor[0]) / width;
      let fy = (g.corner[1] + dy - g.anchor[1]) / height;
      if (!e.shiftKey) fx = fy = (fx * width ** 2 + fy * height ** 2) / (width ** 2 + height ** 2);
      saveOutline(g.map, scaleBy(g.rings, g.anchor, Math.max(0.02, fx), Math.max(0.02, fy)), g.tag);
    } else if (g.kind === "vertex")
      saveOutline(
        g.map,
        g.rings.map((ring, r) =>
          r === g.vertex.ring ? pullVertex(ring, g.vertex.index, dx, dy, g.radius) : ring,
        ),
        g.tag,
      );
  }

  function end(e: PointerEvent<SVGSVGElement>) {
    pan.onPointerUp(e);
    const g = gesture.current;
    gesture.current = null;
    if (!g || e.type === "pointercancel") return;
    const { screen, degrees, units } = at(e);
    if (g.kind === "draw") {
      if (g.moved) {
        const drawn = simplify([...g.before, ...g.trail], 1.2 / unit);
        // A shape drawn in one stroke closes itself.
        if (!g.before.length && g.trail.length > 12) return finishSketch(drawn);
        return setSketch(drawn);
      }
      const first = sketch.length > 2 && toScreen(sketch[0]);
      if (first && Math.hypot(first[0] - screen[0], first[1] - screen[1]) < 12) return finishSketch(sketch);
      return setSketch([...sketch, units]);
    }
    if (g.moved || view.dragged.current) return;
    if (g.kind === "item") {
      const site = g.layer === "sites" && findItem(map, "sites", g.id);
      if (tool === "route" && site) return pickRouteEnd(site);
      return onSelect({ layer: g.layer, id: g.id });
    }
    if (g.kind === "vertex" && g.added) return saveOutline(g.map, g.rings);
    if (g.kind === "route") return onSelect({ layer: "routes", id: g.id });
    if (g.kind !== "pan" && g.kind !== "move") return;
    if (g.kind === "pan" && !g.click) return;
    const [x, y] = degrees.map(round3);
    if (Math.abs(x) > 180 || Math.abs(y) > 90) return;
    if (tool === "site") {
      const near = [...map.sites].sort(
        (a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y),
      )[0];
      const site: Site = {
        id: newId("site"),
        name: "New location",
        x,
        y,
        biome: near?.biome ?? "Unsurveyed",
        zone: near?.zone ?? "mild",
        danger: 1,
        desc: "",
        root: "",
        offset: Math.round(x / 15),
      };
      change(putItem(map, "sites", site));
      onSelect({ layer: "sites", id: site.id });
      return onTool("select");
    }
    if (tool === "label") {
      const label = { id: newId("label"), text: "New label", x, y };
      change(putItem(map, "labels", label));
      onSelect({ layer: "labels", id: label.id });
      return onTool("select");
    }
    if (tool !== "route") onSelect(outlineAt(units));
  }

  function key(e: React.KeyboardEvent) {
    const command = e.ctrlKey || e.metaKey;
    const letter = e.key.toLowerCase();
    if (e.key === " ") {
      space.current = true;
      e.preventDefault();
    } else if (command && (letter === "y" || (letter === "z" && e.shiftKey))) {
      e.preventDefault();
      props.onRedo();
    } else if (command && letter === "z") {
      e.preventDefault();
      if (sketch.length) setSketch(sketch.slice(0, -1));
      else props.onUndo();
    } else if (e.key === "Escape") {
      if (sketch.length) setSketch([]);
      else if (routeFrom) setRouteFrom("");
      else if (vertex) onVertex(null);
      else if (tool !== "select") onTool("select");
      else onSelect(null);
    } else if (e.key === "Enter" && sketch.length) {
      e.preventDefault();
      finishSketch(sketch);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      if (sketch.length) setSketch(sketch.slice(0, -1));
      else if (vertex) removeVertex(vertex);
      else if (selection?.layer === "sites" && map.sites.length === 1) onMessage("The map needs at least one location.");
      else if (selection) {
        change(removeItem(map, selection));
        onSelect(null);
      }
    } else if (selection && selection.layer !== "routes" && e.key.startsWith("Arrow") && !command) {
      e.preventDefault();
      const by = (e.shiftKey ? 10 : 1) / unit;
      const dx = e.key === "ArrowLeft" ? -by : e.key === "ArrowRight" ? by : 0;
      const dy = e.key === "ArrowUp" ? -by : e.key === "ArrowDown" ? by : 0;
      const tag = `nudge-${selection.id}`;
      if (outline) saveOutline(map, translate(shapeOf(outline).rings, dx, dy), tag);
      else {
        const item = findItem(map, selection.layer as "sites" | "labels", selection.id);
        if (item)
          change(
            putItem(map, selection.layer, {
              ...item,
              x: round3(Math.max(-180, Math.min(180, item.x + dx / 1000))),
              y: round3(Math.max(-90, Math.min(90, item.y - dy / 1000))),
            } as Site | MapLabel),
            tag,
          );
      }
    } else view.onKey(e);
  }

  const frame = outline && tool === "select" ? frameOf(shapeOf(outline).box) : null;
  const vertices =
    outline && tool === "reshape" ? visibleVertices(shapeOf(outline).rings, toScreen, w, h) : null;
  const sites = useMemo(() => new Map(map.sites.map((s) => [s.id, s])), [map.sites]);
  const start = sites.get(routeFrom);
  const sketchPoints = sketch.map(toScreen);
  const mapShift = `translate(${w / 2 - (cam.x + 180) * scale} ${h / 2 - (90 - cam.y) * scale}) scale(${unit})`;

  return (
    <div className="gem-scene gem-editor-scene" data-tool={tool}>
      <MapCanvas
        w={w}
        h={h}
        cam={cam}
        scale={scale}
        land={hidden.has("land") ? noPlates : map.land}
        bank={showBank ? bankStage : undefined}
        lost={showLost ? map.lost : undefined}
      />
      <svg
        ref={ref}
        className="gem-chart"
        role="application"
        tabIndex={0}
        aria-label="Map editor canvas"
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyDown={key}
        onKeyUp={(e) => {
          if (e.key === " ") space.current = false;
        }}
        onBlur={() => {
          space.current = false;
        }}
      >
        {!hidden.has("routes") &&
          map.routes.map((r) => {
            const a = sites.get(r.a);
            const b = sites.get(r.b);
            if (!a || !b) return null;
            const chosen = selection?.id === r.id;
            return (
              <g key={r.id} data-layer="routes" data-id={r.id} className="gem-edit-route">
                {routePaths(a, b, project).map((d, i) => (
                  <g key={i}>
                    <path className="gem-route-hit" d={d} />
                    <path className="gem-route" data-mode={r.mode} data-chosen={chosen ? "" : undefined} d={d} />
                  </g>
                ))}
              </g>
            );
          })}
        {outline && <path className="gem-outline" d={outline.d} transform={mapShift} />}
        {!hidden.has("labels") &&
          map.labels.map((label) => (
            <g
              key={label.id}
              data-layer="labels"
              data-id={label.id}
              className="gem-edit-label"
              data-chosen={selection?.id === label.id ? "" : undefined}
            >
              <MapLabelText label={label} view={view} />
            </g>
          ))}
        {!hidden.has("sites") &&
          placePins(map.sites, view, selection?.id, hover).map((pin) => (
            <g
              key={pin.site.id}
              className="gem-pin"
              data-layer="sites"
              data-id={pin.site.id}
              aria-pressed={selection?.id === pin.site.id || routeFrom === pin.site.id}
              {...pinData(pin.site)}
              onPointerEnter={() => setHover(pin.site.id)}
              onPointerLeave={() => setHover("")}
            >
              <PinShape pin={pin} selected={selection?.id === pin.site.id || routeFrom === pin.site.id} />
            </g>
          ))}
        {start && (
          <text className="gem-hint-text" x={project(start.x, start.y)[0] + 16} y={project(start.x, start.y)[1] + 5}>
            Pick the other end
          </text>
        )}
        {frame && (
          <g className="gem-frame">
            <rect x={frame.x0} y={frame.y0} width={frame.x1 - frame.x0} height={frame.y1 - frame.y0} />
            <line x1={(frame.x0 + frame.x1) / 2} x2={(frame.x0 + frame.x1) / 2} y1={frame.y0} y2={frame.y0 - 24} />
            <circle data-handle="rotate" cx={(frame.x0 + frame.x1) / 2} cy={frame.y0 - 24} r={7}>
              <title>Rotate. Hold Shift for 15° steps.</title>
            </circle>
            {[0, 1].flatMap((cx) =>
              [0, 1].map((cy) => (
                <rect
                  key={`${cx}${cy}`}
                  data-handle="scale"
                  data-cx={cx}
                  data-cy={cy}
                  className={cx === cy ? "nwse" : "nesw"}
                  x={(cx ? frame.x1 : frame.x0) - 6}
                  y={(cy ? frame.y1 : frame.y0) - 6}
                  width={12}
                  height={12}
                >
                  <title>Resize. Hold Shift to stretch.</title>
                </rect>
              )),
            )}
          </g>
        )}
        {vertices && (
          <g className="gem-vertices">
            {vertices.middles.map((v) => (
              <g key={`m${v.ring}-${v.index}`} data-handle="middle" data-ring={v.ring} data-index={v.index}>
                <circle cx={v.x} cy={v.y} r={10} className="gem-pin-hit" />
                <path d={`M${v.x - 4} ${v.y}h8M${v.x} ${v.y - 4}v8`} />
              </g>
            ))}
            {vertices.handles.map((v) => (
              <circle
                key={`${v.ring}-${v.index}`}
                data-handle="vertex"
                data-ring={v.ring}
                data-index={v.index}
                data-dense={v.dense ? "1" : undefined}
                data-chosen={vertex?.ring === v.ring && vertex.index === v.index ? "" : undefined}
                cx={v.x}
                cy={v.y}
                r={5}
                onDoubleClick={() => removeVertex(v)}
              />
            ))}
          </g>
        )}
        {sketchPoints.length > 0 && (
          <g className="gem-sketch">
            <path d={`M${sketchPoints.map((p) => p.join(",")).join("L")}${sketchPoints.length > 2 ? "Z" : ""}`} />
            {sketchPoints.length < 80 &&
              sketchPoints.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i ? 4 : 7} />)}
          </g>
        )}
      </svg>
      <Compass />
      <ZoomControls view={view} />
      <div className="gem-mapkey">
        <span>{HINTS[tool]}</span>
        <span className="gem-readout">
          <span ref={readout} /> {cam.k.toFixed(1)}×
        </span>
      </div>
    </div>
  );
}
