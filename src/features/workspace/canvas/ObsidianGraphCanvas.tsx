import { useEffect, useMemo, useRef, useState } from "react";
import { Link2, Pause, Pin, Play, RefreshCw, Search, Trash2 } from "lucide-react";
import { CanvasEngine, type CanvasEngineHandle, type PeerCursor } from "./CanvasEngine";
import { categoryMeta } from "./palette";
import { resourceKey, uid, type CatalogItem, type ConnectionsDiagram, type CustomRelationEdge, type Data, type PublishedConnections } from "../types";

export type GraphNode = {
  id: string;
  label: string;
  group: string;
  category: string;
  summary?: string;
  thumbnail?: string;
  catalog?: CatalogItem;
  x: number;
  y: number;
  pinned?: boolean;
};

export type GraphEdge = {
  id: string;
  from: string;
  to: string;
  label: string;
  custom?: boolean;
  style?: "solid" | "dashed" | "animated";
};

function buildGraphFromWorkspace(data: Data, catalog: CatalogItem[], diagram: ConnectionsDiagram) {
  const nodes = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];
  const edgeKeys = new Set<string>();
  const addNode = (id: string, label: string, category: string, group: string, extra?: Partial<GraphNode>) => {
    if (nodes.has(id)) return;
    const pinned = diagram.pinned?.[id];
    const hash = [...id].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
    const angle = ((hash % 360) * Math.PI) / 180;
    const radius = 150 + (hash % 180);
    nodes.set(id, {
      id,
      label,
      category,
      group,
      x: pinned?.x ?? Math.cos(angle) * radius,
      y: pinned?.y ?? Math.sin(angle) * radius,
      pinned: Boolean(pinned),
      ...extra,
    });
  };
  const addEdge = (from: string, to: string, label = "", custom = false, style?: GraphEdge["style"], id?: string) => {
    if (from === to || !nodes.has(from) || !nodes.has(to)) return;
    const key = custom ? `custom:${id}` : `${from}->${to}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ id: id ?? key, from, to, label, custom, style });
  };

  for (const item of catalog) {
    const id = resourceKey(item.reference);
    const cat = item.category ?? (item.reference.kind === "content" ? item.reference.category : item.reference.kind);
    addNode(id, item.title, cat, cat, { summary: item.summary, thumbnail: item.thumbnail, catalog: item });
  }
  const hasCatalogKindId = (kind: "page" | "report", recId: string) =>
    [...nodes.values()].some((n) => n.catalog?.reference.kind === kind && n.catalog.reference.recordId === recId);
  for (const page of data.pages) {
    if (!hasCatalogKindId("page", page.id)) addNode(`page:${page.id}`, page.title, "page", "page");
  }
  for (const report of data.reports) {
    if (!hasCatalogKindId("report", report.id)) addNode(`report:${report.id}`, report.title, "report", "report", { summary: `${report.from} → ${report.to}` });
  }
  for (const diag of data.diagrams) {
    if (diag.id === diagram.id) continue;
    addNode(`diagram:${diag.id}`, diag.title, "diagram", "diagram");
    if (diag.kind === "flow" || diag.kind === "board") {
      for (const n of diag.nodes) {
        if (n.resource) addEdge(`diagram:${diag.id}`, resourceKey(n.resource), "references");
      }
    }
  }
  for (const db of data.databases) {
    for (const row of db.records) {
      const source = [...nodes.keys()].find((k) => k.endsWith(`:${row.id}`));
      if (!source) continue;
      for (const value of Object.values(row.cells)) {
        if (!Array.isArray(value)) continue;
        for (const ref of value) addEdge(source, resourceKey(ref), "related");
      }
    }
  }
  for (const ce of diagram.customEdges ?? []) {
    addEdge(ce.from, ce.to, ce.label, true, ce.style, ce.id);
  }
  return { nodes: [...nodes.values()], edges };
}

function buildGraphFromPublished(pub: PublishedConnections) {
  const nodes: GraphNode[] = [
    { id: "root", label: pub.title || "Project Archive", category: "project", group: "project", x: 0, y: 0, pinned: true },
  ];
  pub.entries.forEach((entry, idx) => {
    const pinned = pub.pinned?.[entry.id];
    const angle = (idx / Math.max(1, pub.entries.length)) * Math.PI * 2;
    nodes.push({
      id: entry.id,
      label: entry.title,
      category: entry.kind,
      group: entry.kind,
      x: pinned?.x ?? Math.cos(angle) * 230,
      y: pinned?.y ?? Math.sin(angle) * 190,
      pinned: Boolean(pinned),
    });
  });
  const edges: GraphEdge[] = [
    ...pub.entries.map((entry) => ({ id: `root:${entry.id}`, from: "root", to: entry.id, label: "" })),
    ...(pub.edges ?? []).map((e) => ({ ...e, custom: false })),
    ...(pub.customEdges ?? []).map((e) => ({ ...e, custom: true })),
  ];
  return { nodes, edges };
}

export function ObsidianGraphCanvas({
  diagram,
  published,
  data,
  catalog = [],
  selectedId,
  onSelect,
  onOpenModal,
  onChange,
  peers = [],
  motionPaused,
  onToggleMotion,
  onCursorMove,
}: {
  diagram?: ConnectionsDiagram;
  published?: PublishedConnections;
  data?: Data;
  catalog?: CatalogItem[];
  selectedId?: string;
  onSelect: (node: GraphNode | null, edge?: GraphEdge | null) => void;
  onOpenModal: (node: GraphNode) => void;
  onChange?: (next: ConnectionsDiagram) => void;
  peers?: PeerCursor[];
  motionPaused?: boolean;
  onToggleMotion?: () => void;
  onCursorMove?: (x: number, y: number) => void;
}) {
  const canvasRef = useRef<CanvasEngineHandle>(null);
  const [search, setSearch] = useState("");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [linkMode, setLinkMode] = useState(false);
  const [linkFrom, setLinkFrom] = useState<string | null>(null);
  const [physicsActive, setPhysicsActive] = useState(true);
  const [hidden, setHidden] = useState<string[]>(diagram?.hiddenGroups ?? []);
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const dragRef = useRef<{ id: string; startX: number; startY: number; ox: number; oy: number; moved: boolean } | null>(null);

  const rawGraph = useMemo(() => {
    if (published) return buildGraphFromPublished(published);
    if (diagram && data) return buildGraphFromWorkspace(data, catalog, diagram);
    return { nodes: [] as GraphNode[], edges: [] as GraphEdge[] };
  }, [catalog, data, diagram, published]);

  const categories = useMemo(
    () => [...new Set(rawGraph.nodes.map((n) => n.category))].sort(),
    [rawGraph.nodes],
  );

  const visibleNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rawGraph.nodes.filter((n) => {
      if (hidden.includes(n.category)) return false;
      if (!q) return true;
      return n.label.toLowerCase().includes(q) || n.category.toLowerCase().includes(q);
    });
  }, [hidden, rawGraph.nodes, search]);

  const visibleSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);
  const visibleEdges = useMemo(
    () => rawGraph.edges.filter((e) => visibleSet.has(e.from) && visibleSet.has(e.to)),
    [rawGraph.edges, visibleSet],
  );
  const nodeById = useMemo(
    () => new Map(visibleNodes.map((n) => [n.id, n])),
    [visibleNodes],
  );
  const degreeMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of visibleEdges) {
      map.set(e.from, (map.get(e.from) ?? 0) + 1);
      map.set(e.to, (map.get(e.to) ?? 0) + 1);
    }
    return map;
  }, [visibleEdges]);

  // Lightweight deterministic force layout
  useEffect(() => {
    if (!physicsActive || motionPaused || visibleNodes.length === 0) return;
    const pos: Record<string, { x: number; y: number; vx: number; vy: number }> = {};
    for (const n of visibleNodes) {
      const p = diagram?.pinned?.[n.id] ?? positions[n.id] ?? { x: n.x, y: n.y };
      pos[n.id] = { x: p.x, y: p.y, vx: 0, vy: 0 };
    }
    let step = 0;
    let raf = 0;
    const tick = () => {
      if (step++ > 70) {
        setPhysicsActive(false);
        return;
      }
      const list = visibleNodes;
      for (let i = 0; i < list.length; i++) {
        const a = pos[list[i].id];
        if (!a) continue;
        // Center gravity
        a.vx += -a.x * 0.004;
        a.vy += -a.y * 0.004;
        // Repulsion
        for (let j = i + 1; j < list.length; j++) {
          const b = pos[list[j].id];
          if (!b) continue;
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist2 = dx * dx + dy * dy + 25;
          const dist = Math.sqrt(dist2);
          const force = Math.min(2600 / dist2, 8);
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          a.vx += fx;
          a.vy += fy;
          b.vx -= fx;
          b.vy -= fy;
        }
      }
      // Spring attraction along edges
      for (const e of visibleEdges) {
        const a = pos[e.from];
        const b = pos[e.to];
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const target = 190;
        const pull = (dist - target) * 0.018;
        const fx = (dx / dist) * pull;
        const fy = (dy / dist) * pull;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }
      const next: Record<string, { x: number; y: number }> = {};
      let maxStepMove = 0;
      for (const n of list) {
        const p = pos[n.id];
        if (!p) continue;
        if (diagram?.pinned?.[n.id] || n.pinned || dragRef.current?.id === n.id) {
          next[n.id] = { x: p.x, y: p.y };
        } else {
          p.vx *= 0.82;
          p.vy *= 0.82;
          const mx = Math.max(-18, Math.min(18, p.vx));
          const my = Math.max(-18, Math.min(18, p.vy));
          const move = Math.hypot(mx, my);
          if (move > maxStepMove) maxStepMove = move;
          p.x += mx;
          p.y += my;
          next[n.id] = { x: Math.round(p.x), y: Math.round(p.y) };
        }
      }
      setPositions(next);
      if (step > 10 && maxStepMove < 0.25) {
        setPhysicsActive(false);
        return;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [physicsActive, motionPaused, visibleNodes.length, visibleEdges.length]);

  const coords = (n: GraphNode) => positions[n.id] ?? diagram?.pinned?.[n.id] ?? { x: n.x, y: n.y };

  const focusId = hoveredId ?? selectedId ?? null;
  const neighbors = useMemo(() => {
    if (!focusId) return null;
    const set = new Set<string>([focusId]);
    for (const e of visibleEdges) {
      if (e.from === focusId) set.add(e.to);
      if (e.to === focusId) set.add(e.from);
    }
    return set;
  }, [focusId, visibleEdges]);

  const bounds = useMemo(() => {
    if (!visibleNodes.length) return { minX: -240, minY: -180, maxX: 240, maxY: 180 };
    const xs = visibleNodes.map((n) => coords(n).x);
    const ys = visibleNodes.map((n) => coords(n).y);
    return { minX: Math.min(...xs) - 100, minY: Math.min(...ys) - 100, maxX: Math.max(...xs) + 100, maxY: Math.max(...ys) + 100 };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [positions, visibleNodes]);

  function toggleCategory(cat: string) {
    const next = hidden.includes(cat) ? hidden.filter((c) => c !== cat) : [...hidden, cat];
    setHidden(next);
    if (diagram && onChange) onChange({ ...diagram, hiddenGroups: next });
  }

  function handleNodeClick(node: GraphNode) {
    if (linkMode && diagram && onChange) {
      if (!linkFrom) {
        setLinkFrom(node.id);
        return;
      }
      if (linkFrom !== node.id) {
        const edgeLabel = window.prompt("Relation label (optional, e.g. allied with, documents)") ?? "";
        const nextEdge: CustomRelationEdge = { id: uid(), from: linkFrom, to: node.id, label: edgeLabel.trim().slice(0, 80), style: "solid" };
        onChange({ ...diagram, customEdges: [...(diagram.customEdges ?? []), nextEdge] });
      }
      setLinkFrom(null);
      setLinkMode(false);
      return;
    }
    onSelect(node);
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#090b12]">
      {/* Filter & Physics Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-950/85 px-3 py-2 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter entities..."
              className="h-7 w-40 rounded-lg border border-slate-800 bg-slate-950 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none sm:w-48"
            />
          </div>
          {categories.map((cat) => {
            const meta = categoryMeta(cat);
            const active = !hidden.includes(cat);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => toggleCategory(cat)}
                className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition ${active ? "text-slate-100" : "border-slate-800 text-slate-500 opacity-60 hover:opacity-100"}`}
                style={active ? { borderColor: `${meta.color}66`, background: meta.bg } : undefined}
              >
                <span className="size-2 rounded-full" style={{ background: meta.color }} />
                {meta.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1.5">
          {diagram && onChange && (
            <button
              type="button"
              onClick={() => { setLinkMode((v) => !v); setLinkFrom(null); }}
              className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition ${linkMode ? "border-cyan-400 bg-cyan-500/20 text-cyan-200" : "border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700"}`}
            >
              <Link2 className="size-3.5" /> {linkMode ? (linkFrom ? "Select target" : "Select source") : "Draw link"}
            </button>
          )}
          <button
            type="button"
            onClick={() => setPhysicsActive((v) => !v)}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-[11px] font-medium text-slate-300 hover:border-slate-700"
          >
            {physicsActive ? <Pause className="size-3" /> : <Play className="size-3" />}
            {physicsActive ? "Pause physics" : "Run physics"}
          </button>
          <button
            type="button"
            title="Reheat layout"
            onClick={() => { setPhysicsActive(true); }}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2 text-[11px] text-slate-300 hover:border-slate-700"
          >
            <RefreshCw className="size-3" />
          </button>
        </div>
      </div>

      {/* Obsidian Canvas */}
      <div className="relative min-h-0 flex-1">
        <CanvasEngine
          ref={canvasRef}
          bounds={bounds}
          peers={peers}
          motionPaused={motionPaused}
          onToggleMotion={onToggleMotion}
          onCursorMove={onCursorMove}
          autoFitKey={`conn:${diagram?.id ?? published?.id ?? "pub"}:${visibleNodes.length > 0 ? "ready" : "empty"}`}
          onBackgroundClick={() => { onSelect(null); setLinkFrom(null); setLinkMode(false); }}
          ariaLabel="Obsidian connection graph"
          svgLayer={
            <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width="1" height="1" aria-hidden="true">
              {visibleEdges.map((edge) => {
                const aNode = nodeById.get(edge.from);
                const bNode = nodeById.get(edge.to);
                if (!aNode || !bNode) return null;
                const a = coords(aNode);
                const b = coords(bNode);
                const active = !neighbors || (neighbors.has(edge.from) && neighbors.has(edge.to));
                const mx = (a.x + b.x) / 2;
                const my = (a.y + b.y) / 2;
                return (
                  <g key={edge.id} opacity={active ? (neighbors ? 0.95 : 0.45) : 0.08} className="transition-opacity duration-200">
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={edge.custom ? "#22d3ee" : "#94a3b8"}
                      strokeWidth={active && neighbors ? 2 : 1.25}
                      strokeDasharray={edge.style === "dashed" ? "5 5" : undefined}
                      className={edge.style === "animated" ? "ws-edge-animated" : undefined}
                    />
                    {edge.label && (active && neighbors) && (() => {
                      const clipped = edge.label.slice(0, 28);
                      const w = clipped.length * 6.4 + 12;
                      return (
                        <g transform={`translate(${mx}, ${my})`}>
                          <rect x={-w / 2} y={-8.5} width={w} height={17} rx={6} fill="#090b12" stroke="#334155" strokeWidth="1" />
                          <text textAnchor="middle" y={0} dominantBaseline="central" fill="#cbd5e1" fontSize="10" className="font-medium">
                            {clipped}
                          </text>
                        </g>
                      );
                    })()}
                  </g>
                );
              })}
            </svg>
          }
          footer={
            diagram && onChange && selectedId && (diagram.customEdges ?? []).some((e) => e.from === selectedId || e.to === selectedId) ? (
              <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-slate-700 bg-slate-950/90 px-3 py-1 text-[11px] text-slate-300 shadow-xl">
                <span className="text-slate-500">Custom links:</span>
                {(diagram.customEdges ?? []).filter((e) => e.from === selectedId || e.to === selectedId).map((ce) => (
                  <button
                    key={ce.id}
                    type="button"
                    onClick={() => onChange({ ...diagram, customEdges: (diagram.customEdges ?? []).filter((x) => x.id !== ce.id) })}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-700 px-2 py-0.5 text-slate-200 hover:border-rose-500/60 hover:text-rose-300"
                    title="Click to remove custom link"
                  >
                    {ce.label || "link"} <Trash2 className="size-2.5" />
                  </button>
                ))}
              </div>
            ) : null
          }
        >
          {visibleNodes.map((node) => {
            const p = coords(node);
            const meta = categoryMeta(node.category);
            const isDimmed = Boolean(neighbors && !neighbors.has(node.id));
            const isSelected = selectedId === node.id || linkFrom === node.id;
            const isPinned = Boolean(diagram?.pinned?.[node.id]);
            const deg = degreeMap.get(node.id) ?? 0;
            const radius = Math.min(20, Math.max(9, 8 + deg * 1.6));
            return (
              <div
                key={node.id}
                data-canvas-node="true"
                role="button"
                tabIndex={0}
                onMouseEnter={() => setHoveredId(node.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === node.id ? null : prev))}
                onPointerDown={(e) => {
                  if (!diagram || !onChange || e.button !== 0 || linkMode) return;
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragRef.current = { id: node.id, startX: e.clientX, startY: e.clientY, ox: p.x, oy: p.y, moved: false };
                }}
                onPointerMove={(e) => {
                  const d = dragRef.current;
                  if (!d || d.id !== node.id) return;
                  const zoom = canvasRef.current?.getTransform().zoom ?? 1;
                  const dx = (e.clientX - d.startX) / zoom;
                  const dy = (e.clientY - d.startY) / zoom;
                  if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
                  setPositions((prev) => ({ ...prev, [node.id]: { x: Math.round(d.ox + dx), y: Math.round(d.oy + dy) } }));
                }}
                onPointerUp={(e) => {
                  const d = dragRef.current;
                  if (!d || d.id !== node.id) return;
                  dragRef.current = null;
                  if (d.moved && diagram && onChange) {
                    const zoom = canvasRef.current?.getTransform().zoom ?? 1;
                    const finalPos = {
                      x: Math.round(d.ox + (e.clientX - d.startX) / zoom),
                      y: Math.round(d.oy + (e.clientY - d.startY) / zoom),
                    };
                    onChange({ ...diagram, pinned: { ...(diagram.pinned ?? {}), [node.id]: finalPos } });
                  }
                }}
                onClick={(e) => { e.stopPropagation(); handleNodeClick(node); }}
                onDoubleClick={(e) => { e.stopPropagation(); onOpenModal(node); }}
                style={{
                  left: p.x,
                  top: p.y,
                  width: radius * 2,
                  height: radius * 2,
                  transform: "translate(-50%, -50%)",
                  opacity: isDimmed ? 0.16 : 1,
                }}
                className="group absolute cursor-pointer transition-opacity duration-200 focus:outline-none"
              >
                <div
                  style={{
                    width: radius * 2,
                    height: radius * 2,
                    background: node.thumbnail ? `url(${node.thumbnail}) center/cover` : meta.color,
                    boxShadow: isSelected ? `0 0 0 3px ${meta.color}55, 0 0 24px ${meta.color}88` : `0 0 14px ${meta.color}44`,
                    borderColor: isSelected ? "#fff" : meta.color,
                  }}
                  className="relative rounded-full border-2 transition-transform group-hover:scale-110"
                >
                  {isPinned && (
                    <span className="absolute -right-1 -top-1 inline-flex size-3.5 items-center justify-center rounded-full bg-slate-950 text-amber-300 ring-1 ring-amber-400/50" title="Pinned">
                      <Pin className="size-2" />
                    </span>
                  )}
                </div>
                <span className={`pointer-events-none absolute left-1/2 top-full mt-1.5 max-w-[140px] -translate-x-1/2 truncate whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium transition ${isSelected ? "bg-slate-900 text-white ring-1 ring-slate-600" : "bg-slate-950/75 text-slate-300 group-hover:text-white"}`}>
                  {node.label}
                </span>
              </div>
            );
          })}
        </CanvasEngine>
        {!visibleNodes.length && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <p className="rounded-xl border border-slate-800 bg-slate-950/90 px-4 py-3 text-sm text-slate-400">
              No entities to map yet. Add Lore items, Pages, Tasks, or Reports to populate the Obsidian graph.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
