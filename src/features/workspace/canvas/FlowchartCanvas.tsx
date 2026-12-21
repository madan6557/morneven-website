import { useEffect, useMemo, useRef, useState } from "react";
import { LayoutGrid, Plus, Trash2 } from "lucide-react";
import { CanvasEngine, type CanvasEngineHandle, type PeerCursor } from "./CanvasEngine";
import { EntityCard, catalogPreviewProps } from "./EntityCard";
import { resourceKey, uid, type CatalogItem, type Edge, type FlowNode, type Flowchart } from "../types";

const DEFAULT_W = 228;
const DEFAULT_H = 104;

function autoLayoutNodes(nodes: FlowNode[], edges: Edge[]): FlowNode[] {
  const inDegree = new Map(nodes.map((n) => [n.id, 0]));
  const adj = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
  for (const e of edges) {
    if (inDegree.has(e.to) && adj.has(e.from)) {
      inDegree.set(e.to, (inDegree.get(e.to) ?? 0) + 1);
      adj.get(e.from)!.push(e.to);
    }
  }
  const layer = new Map<string, number>();
  const queue = nodes.filter((n) => (inDegree.get(n.id) ?? 0) === 0).map((n) => n.id);
  for (const id of queue) layer.set(id, 0);
  while (queue.length) {
    const id = queue.shift()!;
    const lv = layer.get(id) ?? 0;
    for (const next of adj.get(id) ?? []) {
      layer.set(next, Math.max(layer.get(next) ?? 0, lv + 1));
      inDegree.set(next, (inDegree.get(next) ?? 1) - 1);
      if (inDegree.get(next) === 0) queue.push(next);
    }
  }
  const buckets = new Map<number, FlowNode[]>();
  for (const n of nodes) {
    const lv = layer.get(n.id) ?? 0;
    const list = buckets.get(lv) ?? [];
    list.push(n);
    buckets.set(lv, list);
  }
  const placed = new Map<string, { x: number; y: number }>();
  for (const [lv, list] of [...buckets.entries()].sort((a, b) => a[0] - b[0])) {
    list.forEach((n, idx) => {
      placed.set(n.id, { x: 40 + lv * 300, y: 60 + idx * 155 });
    });
  }
  return nodes.map((n) => ({ ...n, ...(placed.get(n.id) ?? {}) }));
}

export function FlowchartCanvas({
  diagram,
  catalog = [],
  selectedId,
  selectedEdgeId,
  onSelectNode,
  onSelectEdge,
  onOpenModal,
  onChange,
  peers = [],
  motionPaused,
  onToggleMotion,
  onCursorMove,
}: {
  diagram: Flowchart;
  catalog?: CatalogItem[];
  selectedId?: string;
  selectedEdgeId?: string;
  onSelectNode: (node: FlowNode | null) => void;
  onSelectEdge: (edge: Edge | null) => void;
  onOpenModal: (node: FlowNode) => void;
  onChange?: (next: Flowchart) => void;
  peers?: PeerCursor[];
  motionPaused?: boolean;
  onToggleMotion?: () => void;
  onCursorMove?: (x: number, y: number) => void;
}) {
  const canvasRef = useRef<CanvasEngineHandle>(null);
  const [snap, setSnap] = useState(true);
  const [connectingFrom, setConnectingFrom] = useState<string | null>(null);
  const [wireTo, setWireTo] = useState<{ x: number; y: number } | null>(null);
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null);
  const [measuredSizes, setMeasuredSizes] = useState<Record<string, { w: number; h: number }>>({});
  const nodeElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragRef = useRef<{ id: string; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);

  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      setMeasuredSizes((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          const id = el.dataset.flowNodeId;
          if (!id) continue;
          const w = Math.round(el.offsetWidth);
          const h = Math.round(el.offsetHeight);
          if (!prev[id] || prev[id].w !== w || prev[id].h !== h) {
            next[id] = { w, h };
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    });
    for (const el of nodeElsRef.current.values()) ro.observe(el);
    return () => ro.disconnect();
  }, [diagram.nodes]);

  const nodeSize = (n: FlowNode) => ({
    w: measuredSizes[n.id]?.w || n.width || DEFAULT_W,
    h: measuredSizes[n.id]?.h || n.height || DEFAULT_H,
  });

  const catalogMap = useMemo(() => new Map(catalog.map((c) => [resourceKey(c.reference), c])), [catalog]);

  const nodesWithDrag = useMemo(
    () => diagram.nodes.map((n) => (dragPos?.id === n.id ? { ...n, x: dragPos.x, y: dragPos.y } : n)),
    [diagram.nodes, dragPos],
  );
  const nodeMap = useMemo(() => new Map(nodesWithDrag.map((n) => [n.id, n])), [nodesWithDrag]);

  const bounds = useMemo(() => {
    if (!nodesWithDrag.length) return { minX: 0, minY: 0, maxX: 600, maxY: 360 };
    return {
      minX: Math.min(...nodesWithDrag.map((n) => n.x)) - 60,
      minY: Math.min(...nodesWithDrag.map((n) => n.y)) - 60,
      maxX: Math.max(...nodesWithDrag.map((n) => n.x + (measuredSizes[n.id]?.w || n.width || DEFAULT_W))) + 60,
      maxY: Math.max(...nodesWithDrag.map((n) => n.y + (measuredSizes[n.id]?.h || n.height || DEFAULT_H))) + 60,
    };
  }, [nodesWithDrag, measuredSizes]);

  const peerByNode = useMemo(() => {
    const map = new Map<string, { username: string; color: string }>();
    for (const p of peers) {
      if (p.selectedId && p.diagramId === diagram.id) map.set(p.selectedId, { username: p.username, color: p.color });
    }
    return map;
  }, [diagram.id, peers]);

  function addNode(shape: FlowNode["shape"] = "step") {
    if (!onChange) return;
    const id = uid();
    const count = diagram.nodes.length;
    const nextNode: FlowNode = {
      id,
      label: shape === "start" ? "Start / End" : shape === "decision" ? "Decision" : "New step",
      shape,
      x: 60 + (count % 4) * 270,
      y: 60 + Math.floor(count / 4) * 150,
    };
    onChange({ ...diagram, nodes: [...diagram.nodes, nextNode] });
    onSelectNode(nextNode);
  }

  const snapVal = (v: number) => (snap ? Math.round(v / 20) * 20 : Math.round(v));

  return (
    <div
      className="relative h-full w-full"
      onPointerMove={(e) => {
        if (connectingFrom && canvasRef.current) {
          setWireTo(canvasRef.current.screenToWorld(e.clientX, e.clientY));
        }
      }}
      onPointerUp={() => {
        if (connectingFrom) {
          setConnectingFrom(null);
          setWireTo(null);
        }
      }}
    >
      <CanvasEngine
        ref={canvasRef}
        bounds={bounds}
        peers={peers}
        snapToGrid={snap}
        onToggleSnap={() => setSnap((v) => !v)}
        motionPaused={motionPaused}
        onToggleMotion={onToggleMotion}
        onCursorMove={onCursorMove}
        autoFitKey={`flow:${diagram.id}:${diagram.nodes.length > 0 ? "r" : "e"}`}
        minimapItems={nodesWithDrag.map((n) => {
          const sz = nodeSize(n);
          return { x: n.x, y: n.y, w: sz.w, h: sz.h, color: n.color ?? "#22d3ee" };
        })}
        onBackgroundClick={() => { onSelectNode(null); onSelectEdge(null); }}
        ariaLabel={`${diagram.title} flowchart canvas`}
        toolbar={
          onChange ? (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-700/70 bg-slate-950/85 p-1 shadow-xl backdrop-blur-md">
              <button type="button" onClick={() => addNode("start")} className="inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800"><Plus className="size-3.5 text-emerald-400" /> Start</button>
              <button type="button" onClick={() => addNode("step")} className="inline-flex h-7 items-center gap-1 rounded-lg bg-cyan-500/20 px-2.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30"><Plus className="size-3.5" /> Step</button>
              <button type="button" onClick={() => addNode("decision")} className="inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800"><Plus className="size-3.5 text-amber-400" /> Decision</button>
              <div className="mx-0.5 h-4 w-px bg-slate-800" />
              <button
                type="button"
                onClick={() => onChange({ ...diagram, nodes: autoLayoutNodes(diagram.nodes, diagram.edges) })}
                className="inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <LayoutGrid className="size-3.5" /> Auto-layout
              </button>
            </div>
          ) : null
        }
        svgLayer={
          <svg className="pointer-events-none absolute left-0 top-0 z-0 overflow-visible" width="1" height="1" aria-hidden="true">
            <defs>
              <marker id={`flow-arrow-${diagram.id}`} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0 0 L8 4 L0 8 Z" fill="#64748b" />
              </marker>
            </defs>
            {diagram.edges.map((edge) => {
              const a = nodeMap.get(edge.from);
              const b = nodeMap.get(edge.to);
              if (!a || !b) return null;
              const asz = nodeSize(a);
              const bsz = nodeSize(b);
              const x1 = a.x + asz.w;
              const y1 = a.y + asz.h / 2;
              const x2 = b.x;
              const y2 = b.y + bsz.h / 2;
              const dx = Math.max(60, Math.abs(x2 - x1) * 0.5);
              const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
              const color = edge.color || (selectedEdgeId === edge.id ? "#22d3ee" : "#64748b");
              const clipped = edge.label ? edge.label.slice(0, 28) : "";
              const lw = clipped.length * 6.8 + 12;
              return (
                <g key={edge.id}>
                  <path
                    d={d}
                    fill="none"
                    stroke={color}
                    strokeWidth={selectedEdgeId === edge.id ? 2.6 : 1.9}
                    strokeDasharray={edge.style === "dashed" ? "6 6" : undefined}
                    className={edge.style === "animated" ? "ws-edge-animated" : undefined}
                    markerEnd={`url(#flow-arrow-${diagram.id})`}
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={16}
                    className="pointer-events-auto cursor-pointer"
                    onClick={(e) => { e.stopPropagation(); onSelectEdge(edge); }}
                  />
                  {clipped && (
                    <g transform={`translate(${(x1 + x2) / 2}, ${(y1 + y2) / 2 - 8})`}>
                      <rect x={-lw / 2} y={-8.5} width={lw} height={17} rx={6} fill="#090b12" stroke="#334155" strokeWidth="1" />
                      <text textAnchor="middle" y={0} dominantBaseline="central" fill="#cbd5e1" fontSize="10">{clipped}</text>
                    </g>
                  )}
                </g>
              );
            })}
            {connectingFrom && wireTo && nodeMap.get(connectingFrom) && (() => {
              const a = nodeMap.get(connectingFrom)!;
              const asz = nodeSize(a);
              const x1 = a.x + asz.w;
              const y1 = a.y + asz.h / 2;
              return <path d={`M ${x1} ${y1} C ${x1 + 60} ${y1}, ${wireTo.x - 60} ${wireTo.y}, ${wireTo.x} ${wireTo.y}`} fill="none" stroke="#22d3ee" strokeWidth="2" strokeDasharray="5 5" />;
            })()}
          </svg>
        }
        footer={
          selectedEdgeId && onChange ? (
            <div className="flex items-center gap-2 rounded-full border border-slate-700 bg-slate-950/90 px-3 py-1 text-xs text-slate-200 shadow-xl">
              <span>Edge selected</span>
              <button
                type="button"
                onClick={() => {
                  onChange({ ...diagram, edges: diagram.edges.filter((e) => e.id !== selectedEdgeId) });
                  onSelectEdge(null);
                }}
                className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[11px] font-medium text-rose-300 hover:bg-rose-500/30"
              >
                <Trash2 className="size-3" /> Delete edge
              </button>
            </div>
          ) : null
        }
      >
        {nodesWithDrag.map((node) => {
          const item = node.resource ? catalogMap.get(resourceKey(node.resource)) : undefined;
          const preview = catalogPreviewProps(item);
          return (
            <div
              key={node.id}
              data-flow-node-id={node.id}
              ref={(el) => {
                if (el) nodeElsRef.current.set(node.id, el);
                else nodeElsRef.current.delete(node.id);
              }}
              className="pointer-events-auto absolute z-10"
              style={{ left: node.x, top: node.y, width: node.width ?? DEFAULT_W }}
            >
              <EntityCard
                title={node.label}
                summary={node.notes || preview.summary}
                category={preview.category ?? (node.shape === "start" ? "project" : node.shape === "decision" ? "events" : "note")}
                thumbnail={preview.thumbnail}
                status={node.status || preview.status}
                progress={preview.progress}
                accentColor={node.color}
                links={node.links}
                shape={node.shape}
                selected={selectedId === node.id}
                peerBadge={peerByNode.get(node.id)}
                showPorts={Boolean(onChange)}
                style={{ width: "100%", minHeight: node.height ?? DEFAULT_H }}
                onSelect={() => onSelectNode(node)}
                onDoubleClick={() => onOpenModal(node)}
                onDragStart={(e) => {
                  if (!onChange || e.button !== 0) return;
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragRef.current = { id: node.id, sx: e.clientX, sy: e.clientY, ox: node.x, oy: node.y, moved: false };
                }}
                onPortStart={() => { if (onChange) setConnectingFrom(node.id); }}
                onPortDrop={() => {
                  if (connectingFrom && connectingFrom !== node.id && onChange) {
                    onChange({ ...diagram, edges: [...diagram.edges, { id: uid(), from: connectingFrom, to: node.id, label: "", style: "solid" }] });
                    setConnectingFrom(null);
                    setWireTo(null);
                  }
                }}
              />
            </div>
          );
        })}
      </CanvasEngine>

      {useNodeDragBridge(dragRef, canvasRef, snap, setDragPos, (id, x, y) => {
        if (!onChange) return;
        onChange({ ...diagram, nodes: diagram.nodes.map((n) => (n.id === id ? { ...n, x, y } : n)) });
      })}
    </div>
  );
}

function useNodeDragBridge(
  dragRef: React.MutableRefObject<{ id: string; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>,
  canvasRef: React.RefObject<CanvasEngineHandle | null>,
  snap: boolean,
  setDragPos: (pos: { id: string; x: number; y: number } | null) => void,
  commit: (id: string, x: number, y: number) => void,
) {
  const latestRef = useRef({ snap, setDragPos, commit });
  latestRef.current = { snap, setDragPos, commit };
  useEffect(() => {
    let raf: number | null = null;
    let pending: { id: string; x: number; y: number } | null = null;
    const snapCoord = (v: number) => (latestRef.current.snap ? Math.round(v / 20) * 20 : Math.round(v));
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const zoom = canvasRef.current?.getTransform().zoom ?? 1;
      const dx = (e.clientX - d.sx) / zoom;
      const dy = (e.clientY - d.sy) / zoom;
      if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
      pending = { id: d.id, x: snapCoord(d.ox + dx), y: snapCoord(d.oy + dy) };
      if (raf !== null) return;
      raf = window.requestAnimationFrame(() => {
        raf = null;
        if (pending) {
          latestRef.current.setDragPos(pending);
          pending = null;
        }
      });
    };
    const onUp = (e: PointerEvent) => {
      if (raf !== null) {
        window.cancelAnimationFrame(raf);
        raf = null;
        pending = null;
      }
      const d = dragRef.current;
      if (!d) return;
      dragRef.current = null;
      if (d.moved) {
        const zoom = canvasRef.current?.getTransform().zoom ?? 1;
        latestRef.current.commit(d.id, snapCoord(d.ox + (e.clientX - d.sx) / zoom), snapCoord(d.oy + (e.clientY - d.sy) / zoom));
      }
      latestRef.current.setDragPos(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      if (raf !== null) window.cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [canvasRef, dragRef]);
  return null;
}
