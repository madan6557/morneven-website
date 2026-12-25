import { useEffect, useMemo, useRef, useState } from "react";
import { Crosshair, Globe2, Minus, Plus } from "lucide-react";
import type { MapData, Plate } from "./mapData";
import { MapCanvas } from "./MapCanvas";
import type { Site } from "./model";
import { MapLabelText, PinShape, pinData, placePins, routePaths } from "./pins";
import { HOME, useViewport } from "./useViewport";
import type { Viewport } from "./useViewport";

type Props = {
  map: MapData;
  site: Site;
  onPick: (site: Site) => void;
  layer: string;
  bank?: Plate;
  closed: string[];
  focus: number;
};
const keys: Record<string, string> = {
  coasts: "Filled · land submerged since the old world",
  routes: "Solid · freight   /   Dashed · relay   /   Red · closed",
  risk: "DL 1–2 · green   /   3 · amber   /   4–5 · red",
};

export function Compass() {
  return (
    <div className="gem-compass" aria-hidden="true">
      N
      <svg width="32" height="39" viewBox="0 0 32 39">
        <path d="M16 1L27 36L16 28L5 36Z" stroke="currentColor" fill="none" />
        <path d="M16 1V28L5 36Z" fill="currentColor" />
      </svg>
    </div>
  );
}

export function ZoomControls({ view, onFocus }: { view: Viewport; onFocus?: () => void }) {
  return (
    <div className="gem-zoom">
      <button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => view.zoom(1.75)}>
        <Plus />
      </button>
      <button type="button" title="Zoom out" aria-label="Zoom out" onClick={() => view.zoom(1 / 1.75)}>
        <Minus />
      </button>
      <button
        type="button"
        title="Focus on selection"
        aria-label="Focus on selection"
        disabled={!onFocus}
        onClick={onFocus}
      >
        <Crosshair />
      </button>
      <button type="button" title="Fit world" aria-label="Fit world" onClick={() => view.fly(HOME)}>
        <Globe2 />
      </button>
    </div>
  );
}

export function Chart({ map, site, onPick, layer, bank, closed, focus }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const view = useViewport(ref);
  const { w, h, cam, scale, project, fly, pan } = view;
  const [hover, setHover] = useState("");
  const points = useMemo(() => new Map(map.sites.map((s) => [s.id, s])), [map.sites]);
  const visible = useMemo(
    () =>
      layer === "wild"
        ? map.sites.filter((s) => s.wild)
        : layer === "cities"
          ? map.sites.filter((s) => !s.wild)
          : map.sites,
    [map.sites, layer],
  );
  // Lirang opens on the western bank, which is only visible up close.
  const focusOn = (k: number) => fly({ x: site.x, y: site.y, k: site.id === "lira" ? 220 : k });
  const lastFocus = useRef(focus);
  useEffect(() => {
    if (focus === lastFocus.current) return;
    lastFocus.current = focus;
    focusOn(4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  return (
    <div className="gem-scene">
      <MapCanvas
        w={w}
        h={h}
        cam={cam}
        scale={scale}
        land={map.land}
        bank={bank}
        lost={layer === "coasts" ? map.lost : undefined}
      />
      <svg
        ref={ref}
        className="gem-chart"
        width="100%"
        height="100%"
        role="group"
        tabIndex={0}
        aria-label="Gemora world map. Use the arrow keys to move and plus or minus to zoom."
        onKeyDown={view.onKey}
        onPointerMove={pan.onPointerMove}
        onPointerUp={pan.onPointerUp}
        onPointerCancel={pan.onPointerUp}
        onLostPointerCapture={pan.onPointerUp}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          pan.onPointerDown(e);
          if (!(e.target as Element).closest(".gem-pin")) e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerLeave={pan.onPointerUp}
      >
        {w > 420 && map.labels.map((label) => <MapLabelText key={label.id} label={label} view={view} />)}
        {layer === "routes" &&
          map.routes.map((r) => {
            const a = points.get(r.a);
            const b = points.get(r.b);
            if (!a || !b) return null;
            const open = !closed.includes(r.id);
            return routePaths(a, b, project).map((d, i) => (
              <path key={r.id + i} className="gem-route" data-mode={r.mode} data-closed={open ? undefined : ""} d={d}>
                <title>
                  {a.name} / {b.name} · {r.mode} · {open ? "open" : "closed"}
                </title>
              </path>
            ));
          })}
        <g data-risk={layer === "risk" ? "" : undefined}>
          {placePins(visible, view, site.id, hover).map((pin) => {
            const s = pin.site;
            return (
              <g
                key={s.id}
                className="gem-pin"
                role="button"
                tabIndex={0}
                aria-label={s.name}
                aria-pressed={s.id === site.id}
                {...pinData(s)}
                onPointerEnter={() => setHover(s.id)}
                onPointerLeave={() => setHover("")}
                onFocus={() => setHover(s.id)}
                onBlur={() => setHover("")}
                onClick={() => {
                  if (!view.dragged.current) onPick(s);
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  onPick(s);
                }}
              >
                <title>
                  {s.name} · DL-{s.danger}
                </title>
                <PinShape pin={pin} selected={s.id === site.id} />
              </g>
            );
          })}
        </g>
      </svg>
      <Compass />
      <ZoomControls view={view} onFocus={() => focusOn(6)} />
      <div className="gem-mapkey">
        {keys[layer] ?? "◆   Settlement   △   Wild zone"} <span>{cam.k.toFixed(1)}×</span>
      </div>
    </div>
  );
}
