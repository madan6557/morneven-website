import type { MapLabel } from "./mapData";
import type { Site } from "./model";
import { clamp } from "./geometry";
import type { Viewport } from "./useViewport";

const majors = new Set(
  "iron lira nine sable alto south opal rime dune wastes tideglass pampa".split(" "),
);

export interface PlacedPin {
  site: Site;
  x: number;
  y: number;
  label?: { x: number; y: number; width: number };
}

/** Projects the pins in view and gives a name to each one that has room for it. */
export function placePins(
  sites: Site[],
  view: Pick<Viewport, "w" | "h" | "cam" | "project">,
  selected?: string,
  hovered?: string,
): PlacedPin[] {
  const { w, h, cam, project } = view;
  const pins = sites
    .map((site) => {
      const [x, y] = project(site.x, site.y);
      return { site, x, y };
    })
    .filter(({ x, y }) => x > -12 && x < w + 12 && y > -12 && y < h + 12)
    .sort((a, b) => Number(b.site.id === selected) - Number(a.site.id === selected));
  const taken: { l: number; r: number; t: number }[] = [];
  return pins
    .map((pin): PlacedPin => {
      const { site, x, y } = pin;
      const width = site.name.length * 6.6 + 16;
      const l = clamp(x - width / 2, 5, Math.max(5, w - width - 5));
      const t = y > 42 ? y - 34 : y + 14;
      const wanted = site.id === selected || site.id === hovered;
      const fits =
        (cam.k > 2 || (majors.has(site.id) && w > 545)) &&
        !pins.some(
          (p) => p.site.id !== site.id && p.x > l - 7 && p.x < l + width + 7 && p.y > t - 6 && p.y < t + 25,
        ) &&
        !taken.some((o) => o.r > l - 3 && o.l < l + width + 3 && Math.abs(o.t - t) < 22);
      if (!wanted && !fits) return pin;
      taken.push({ l, r: l + width, t });
      return { ...pin, label: { x: l, y: t, width } };
    })
    .reverse();
}

export function PinShape({ pin, selected }: { pin: PlacedPin; selected: boolean }) {
  const { site, x, y, label } = pin;
  return (
    <>
      <circle className="gem-pin-hit" cx={x} cy={y} r={13} />
      {selected && (
        <>
          <circle className="gem-pin-halo" cx={x} cy={y} r={16} />
          <circle className="gem-pin-ring" cx={x} cy={y} r={10} />
        </>
      )}
      <path
        className="gem-pin-mark"
        d={site.wild ? "M0 -6L6 5H-6Z" : "M0 -6L6 0L0 6L-6 0Z"}
        transform={`translate(${x} ${y})`}
      />
      {label && (
        <g className="gem-pin-label" transform={`translate(${label.x} ${label.y})`}>
          <path
            d={`M0 0H${label.width - 6}L${label.width} 6V20H6L0 14Z`}
          />
          <text x={label.width / 2} y={14}>
            {site.name}
          </text>
        </g>
      )}
    </>
  );
}

export const pinData = (site: Site) => ({
  "data-wild": site.wild ? "" : undefined,
  "data-danger": site.danger,
});

export function MapLabelText({ label, view }: { label: MapLabel; view: Pick<Viewport, "project" | "w"> }) {
  const [x, y] = view.project(label.x, label.y);
  return (
    <text className="gem-label" x={x} y={y} fontSize={view.w > 560 ? 11 : 8}>
      {label.text}
    </text>
  );
}

/** Routes bow northward, and the ones that cross 180° are drawn on both sides of the map. */
export function routePaths(a: Site, b: Site, project: Viewport["project"]): string[] {
  const crosses = Math.abs(a.x - b.x) > 180;
  const shift = crosses ? Math.sign(a.x - b.x) * 360 : 0;
  return (crosses ? [0, -shift] : [0]).map((offset) => {
    const [x, y] = project(a.x + offset, a.y);
    const [u, v] = project(b.x + shift + offset, b.y);
    return `M${x} ${y}Q${(x + u) / 2} ${(y + v) / 2 - Math.abs(x - u) * 0.17} ${u} ${v}`;
  });
}
