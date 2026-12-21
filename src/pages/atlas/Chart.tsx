import {
  memo,
  useCallback,
  useRef,
  useState,
  useEffect,
  useMemo,
  useLayoutEffect,
} from "react";
import { Crosshair, Globe2, Minus, Plus } from "lucide-react";
import type { Atlas, Site } from "./model";

type Camera = { x: number; y: number; k: number };
type Props = {
  atlas: Atlas;
  land: string[];
  site: Site;
  onPick: (site: Site) => void;
  layer: string;
  shoal: string;
  closed: string[];
  focus: number;
};
const home = { x: 0, y: 8, k: 1 };
const majors = new Set(
  "iron lira nine sable alto south opal rime dune wastes tideglass pampa".split(
    " ",
  ),
);
const seaNames: [[number, number, string], ...[number, number, string][]] = [
  [-149, -18, "TIDEGLASS DEEP"],
  [-34, 22, "VESPER SEA"],
  [72, -23, "SEA OF LANTERNS"],
  [-5, -56, "THE SOUTHERN DRIFT"],
];
const bound = (v: number, l: number, h: number) => Math.max(l, Math.min(h, v));
const camera = (x: number, y: number, k: number) => ({
  x: bound(x, -180, 180),
  y: bound(y, -87, 87),
  k: bound(k, 1, 640),
});
const Coast = memo(function Coast({
  land,
  texture,
}: {
  land: string[];
  texture: boolean;
}) {
  const outline = useMemo(() => land.join(""), [land]);
  return (
    <g transform="translate(-180 -90) scale(.001)">
      <defs>
        <linearGradient id="gem-land" x2="0.18" y2="1">
          <stop stopColor="#8b99ae" />
          <stop offset=".32" stopColor="#566d87" />
          <stop offset=".59" stopColor="#3d7374" />
          <stop offset=".78" stopColor="#445e77" />
          <stop offset="1" stopColor="#9eacc0" />
        </linearGradient>
        <pattern
          id="gem-paper"
          patternUnits="userSpaceOnUse"
          width="1400"
          height="1400"
        >
          <path
            d="M0 1400L1400 0"
            stroke="#caedee"
            strokeOpacity=".1"
            strokeWidth="130"
          />
        </pattern>
        <path
          d={outline}
          id="gem-plates"
          fillRule="evenodd"
          vectorEffect="non-scaling-stroke"
        />
      </defs>
      <use
        href="#gem-plates"
        fill="none"
        stroke="#5bbfcb"
        strokeWidth="11"
        opacity=".07"
      />
      <use
        href="#gem-plates"
        fill="none"
        stroke="#69bdcd"
        strokeWidth="4"
        opacity=".15"
      />
      <use
        href="#gem-plates"
        fill="url(#gem-land)"
        stroke="#97bec3"
        strokeWidth=".8"
      />
      {texture && <use href="#gem-plates" fill="url(#gem-paper)" />}
    </g>
  );
});
export function Chart({
  atlas,
  land,
  site,
  onPick,
  layer,
  closed,
  shoal,
  focus,
}: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, resize] = useState({ w: 820, h: 530 });
  const [cam, set] = useState<Camera>(home);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moving = useRef(false);
  const { w, h } = size,
    scale = Math.min(w / 372, h / 180) * cam.k;
  const points = useMemo(
    () => Object.fromEntries(atlas.sites.map((s) => [s.id, s])),
    [atlas],
  );
  const [hover, setHover] = useState("");
  const center = (s: Site, k: number) => set(camera(s.x, s.y, k));
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (width && height) resize({ w: width, h: height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const lastFocus = useRef(0);
  useEffect(() => {
    if (focus > 0 && focus !== lastFocus.current) {
      lastFocus.current = focus;
      center(site, site.id === "lira" ? 220 : 4);
    }
  }, [focus, site]);
  const zoom = useCallback(
    (f: number, x = w / 2, y = h / 2) => {
      set((c) => {
        const next = bound(c.k * f, 1, 640),
          d = (1 / c.k - 1 / next) / Math.min(w / 372, h / 180);
        return next === 1
          ? home
          : camera(c.x + (x - w / 2) * d, c.y - (y - h / 2) * d, next);
      });
    },
    [w, h],
  );
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoom(
        Math.exp(-bound(e.deltaY, -150, 150) * 0.0035),
        e.clientX - r.left,
        e.clientY - r.top,
      );
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoom]);
  const projected = (x: number, y: number) => [
    (x - cam.x) * scale + w / 2,
    (cam.y - y) * scale + h / 2,
  ];
  const visible = (s: Site) =>
    layer === "wild" ? s.wild : layer === "cities" ? !s.wild : true;
  const step =
    cam.k > 180 ? 0.25 : cam.k > 40 ? 1 : cam.k > 8 ? 5 : cam.k > 2 ? 10 : 30;
  const spacing = step * scale;
  const order = [...atlas.sites].sort(
    (a, b) => Number(b.id === site.id) - Number(a.id === site.id),
  );
  const labels: number[][] = [];
  const markers = order
    .map((s) => {
      if (!visible(s)) return null;
      const [x, y] = projected(s.x, s.y);
      if (x < -12 || x > w + 12 || y < -12 || y > h + 12) return null;
      const chosen = s.id === site.id,
        hot = hover === s.id;
      const color = chosen
        ? "#ffd48b"
        : layer === "risk"
          ? ["", "#94e6cc", "#c8eed8", "#ffd283", "#ff9273", "#ff5974"][
              s.danger
            ]
          : s.wild
            ? "#d4b9ff"
            : "#76e6da";
      const width = s.name.length * 6.15 + 16;
      const dx = bound(x - width / 2, 5, w - width - 5),
        dy = y > 42 ? y - 33 : y + 14;
      const label =
        chosen ||
        hot ||
        ((cam.k > 2 || (majors.has(s.id) && w > 545)) &&
          !atlas.sites.some((p) => {
            const [cx, cy] = projected(p.x, p.y);
            return (
              p.id !== s.id &&
              visible(p) &&
              cx > dx - 7 &&
              cx < dx + width + 7 &&
              cy > dy - 6 &&
              cy < dy + 23
            );
          }) &&
          !labels.some(
            ([l, r, t]) =>
              r > dx - 3 && l < dx + width + 3 && Math.abs(t - dy) < 20,
          ));
      if (label) labels.push([dx, dx + width, dy]);
      return (
        <g
          key={s.id}
          className="gem-pin"
          role="button"
          tabIndex={0}
          aria-label={s.name}
          aria-pressed={chosen}
          onPointerEnter={() => setHover(s.id)}
          onPointerLeave={() => setHover("")}
          onFocus={() => setHover(s.id)}
          onBlur={() => setHover("")}
          onClick={() => {
            if (!moving.current) onPick(s);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onPick(s);
            }
          }}
        >
          <title>
            {s.name} · DL-{s.danger}
          </title>
          <circle cx={x} cy={y} r={10} fill="transparent" />
          {chosen && (
            <>
              <circle
                cx={x}
                cy={y}
                r="16"
                stroke={color}
                fill={color}
                fillOpacity=".14"
                strokeOpacity=".5"
              />
              <circle cx={x} cy={y} r="10" fill="none" stroke={color} />
            </>
          )}
          <path
            d={s.wild ? "M0 -5L5 4H-5Z" : "M-4 -4H4V4H-4Z"}
            transform={`translate(${x} ${y}) rotate(${s.wild ? 0 : 45})`}
            fill={color}
            stroke="#132135"
            strokeWidth="1.4"
          />
          {label && (
            <g transform={`translate(${dx} ${dy})`}>
              <rect
                width={width}
                height="18"
                fill={chosen ? "#f9d18f" : "#0c1c2c"}
                fillOpacity={chosen || hot ? 1 : 0.84}
                rx="3"
              />
              <text
                x={width / 2}
                y={12.5}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="600"
                fill={chosen ? "#221d1a" : "#ebf4f6"}
              >
                {s.name}
              </text>
            </g>
          )}
        </g>
      );
    })
    .reverse();
  const release = (id: number) => pointers.current.delete(id);
  return (
    <div className="gem-scene">
      <svg
        ref={ref}
        className="gem-chart"
        width="100%"
        height="100%"
        role="group"
        aria-label="Gemora world map"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          if (!pointers.current.size) moving.current = false;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (!(e.target as Element).closest(".gem-pin"))
            e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={(e) => release(e.pointerId)}
        onPointerCancel={(e) => release(e.pointerId)}
        onPointerLeave={(e) => release(e.pointerId)}
        onPointerMove={(e) => {
          const p = pointers.current.get(e.pointerId);
          if (!p) return;
          const dx = e.clientX - p.x,
            dy = e.clientY - p.y;
          if (!moving.current && Math.hypot(dx, dy) < 4) return;
          moving.current = true;
          const other = Array.from(pointers.current.entries()).find(
            ([id]) => id !== e.pointerId,
          )?.[1];
          if (other) {
            const box = e.currentTarget.getBoundingClientRect();
            zoom(
              Math.hypot(e.clientX - other.x, e.clientY - other.y) /
                Math.max(1, Math.hypot(p.x - other.x, p.y - other.y)),
              (e.clientX + other.x) / 2 - box.left,
              (e.clientY + other.y) / 2 - box.top,
            );
          } else set((c) => camera(c.x - dx / scale, c.y + dy / scale, c.k));
          p.x = e.clientX;
          p.y = e.clientY;
        }}
      >
        <defs>
          <pattern
            id="gem-grid"
            x={(w / 2 - cam.x * scale) % spacing}
            y={(h / 2 + cam.y * scale) % spacing}
            width={spacing}
            height={spacing}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M0 ${spacing}V0H${spacing}`}
              stroke="#89beda"
              opacity=".21"
              fill="none"
            />
            <path d="M0 4V0H4" stroke="#a7c4df" opacity=".55" fill="none" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#gem-grid)" />
        <g
          transform={`translate(${w / 2 - cam.x * scale} ${h / 2 + cam.y * scale}) scale(${scale})`}
        >
          <Coast land={land} texture={cam.k < 10} />
          <path
            transform="translate(-180 -90) scale(.001)"
            d={shoal}
            fill="#75b79d"
            stroke="#b6ffe6"
            vectorEffect="non-scaling-stroke"
            strokeWidth={cam.k > 20 ? 1 : 0}
          >
            <title>Western bank · Lirang</title>
          </path>
          {layer === "coasts" && (
            <path
              transform="translate(-180 -90) scale(.001)"
              d={atlas.lost.join("")}
              fill="#f2a877"
              stroke="#ffd098"
              fillRule="evenodd"
              vectorEffect="non-scaling-stroke"
              strokeWidth=".9"
              opacity=".91"
            />
          )}
        </g>
        {cam.k < 2.4 &&
          w > 550 &&
          seaNames.map(([x, y, name]) => {
            const [a, b] = projected(x, y);
            return (
              <text
                key={name}
                x={a}
                y={b}
                textAnchor="middle"
                fill="#93aac9"
                fontSize={w > 560 ? 10 : 7}
                letterSpacing={w > 560 ? 2 : 1}
                opacity=".75"
              >
                {name}
              </text>
            );
          })}
        {layer === "routes" &&
          atlas.routes.map((r) => {
            const a = points[r.a],
              b = points[r.b],
              cross = Math.abs(a.x - b.x) > 180;
            const dx = cross ? Math.sign(a.x - b.x) * 360 : 0,
              active = !closed.includes(r.id);
            return (cross ? [0, -dx] : [0]).map((off) => {
              const [x, y] = projected(a.x + off, a.y),
                [u, v] = projected(b.x + dx + off, b.y);
              return (
                <path
                  key={r.id + off}
                  d={`M${x} ${y}Q${(x + u) / 2} ${(y + v) / 2 - Math.abs(x - u) * 0.17} ${u} ${v}`}
                  fill="none"
                  stroke={
                    active
                      ? r.mode === "relay"
                        ? "#dec5ff"
                        : "#9af1dd"
                      : "#ff8979"
                  }
                  strokeOpacity={active ? 0.67 : 1}
                  strokeWidth={active ? 1.15 : 2.2}
                  strokeDasharray={
                    r.mode === "relay" ? "4 5" : active ? "" : "5 3"
                  }
                >
                  <title>
                    {a.name} / {b.name} · {r.mode} ·{" "}
                    {active ? "open" : "closed"}
                  </title>
                </path>
              );
            });
          })}
        {markers}
      </svg>
      <div className="gem-compass" aria-hidden="true">
        N
        <svg width="32" height="39" viewBox="0 0 32 39">
          <path d="M16 1L27 36L16 28L5 36Z" stroke="currentColor" fill="none" />
          <path d="M16 1V28L5 36Z" fill="currentColor" />
        </svg>
      </div>
      <div className="gem-zoom">
        <button title="Zoom in" aria-label="Zoom in" onClick={() => zoom(1.75)}>
          <Plus />
        </button>
        <button
          title="Zoom out"
          aria-label="Zoom out"
          onClick={() => zoom(1 / 1.75)}
        >
          <Minus />
        </button>
        <button
          title="Focus on selection"
          aria-label="Focus on selection"
          onClick={() => center(site, site.id === "lira" ? 220 : 6)}
        >
          <Crosshair />
        </button>
        <button
          title="Fit world"
          aria-label="Fit world"
          onClick={() => set(home)}
        >
          <Globe2 />
        </button>
      </div>
      <div className="gem-mapkey">
        {layer === "coasts"
          ? "Amber · land submerged since the old world"
          : layer === "routes"
            ? "Solid · freight   /   Dashed · relay   /   Red · closed"
            : layer === "risk"
              ? "DL 1–2 · green   /   3 · amber   /   4–5 · red"
              : "◆   Settlement   △   Wild zone"}{" "}
        <span>{cam.k.toFixed(1)}×</span>
      </div>
    </div>
  );
}
