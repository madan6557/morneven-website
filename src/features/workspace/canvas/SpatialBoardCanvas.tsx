import { useEffect, useMemo, useRef, useState } from "react";
import { Cloud, FilePlus2, Frame, Plus, StickyNote, Trash2 } from "lucide-react";
import { CanvasEngine, type CanvasEngineHandle, type PeerCursor } from "./CanvasEngine";
import { EntityCard, catalogPreviewProps } from "./EntityCard";
import { FRAME_COLORS } from "./palette";
import { resourceKey, uid, type BoardFrame, type BoardNode, type CatalogItem, type Edge, type SpatialBoard } from "../types";

export function SpatialBoardCanvas({
  diagram,
  catalog = [],
  selectedId,
  selectedEdgeId,
  onSelectNode,
  onSelectFrame,
  onSelectEdge,
  onOpenModal,
  onChange,
  peers = [],
  motionPaused,
  onToggleMotion,
  onCursorMove,
}: {
  diagram: SpatialBoard;
  catalog?: CatalogItem[];
  selectedId?: string;
  selectedEdgeId?: string;
  onSelectNode: (node: BoardNode | null) => void;
  onSelectFrame: (frame: BoardFrame | null) => void;
  onSelectEdge: (edge: Edge | null) => void;
  onOpenModal: (node: BoardNode) => void;
  onChange?: (next: SpatialBoard) => void;
  peers?: PeerCursor[];
  motionPaused?: boolean;
  onToggleMotion?: () => void;
  onCursorMove?: (x: number, y: number) => void;
}) {
  const canvasRef = useRef<CanvasEngineHandle>(null);
  const [snap, setSnap] = useState(true);
  const [connectingFrom, setConnectingFrom] = useState<string | null>(null);
  const [wireTo, setWireTo] = useState<{ x: number; y: number } | null>(null);
  const [activeDrag, setActiveDrag] = useState<{ kind: "node" | "frame" | "resize-node" | "resize-frame"; id: string; x: number; y: number; w: number; h: number } | null>(null);
  const dragRef = useRef<{ kind: "node" | "frame" | "resize-node" | "resize-frame"; id: string; sx: number; sy: number; ox: number; oy: number; ow: number; oh: number; moved: boolean } | null>(null);

  const catalogMap = useMemo(() => new Map(catalog.map((c) => [resourceKey(c.reference), c])), [catalog]);
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const diagramRef = useRef(diagram);
  diagramRef.current = diagram;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const connectingRef = useRef(connectingFrom);
  connectingRef.current = connectingFrom;
  const activeDragRef = useRef(activeDrag);
  activeDragRef.current = activeDrag;
  const pendingRafRef = useRef<number | null>(null);
  const pendingActionRef = useRef<(() => void) | null>(null);

  const scheduleFrame = (fn: () => void) => {
    pendingActionRef.current = fn;
    if (pendingRafRef.current !== null) return;
    pendingRafRef.current = window.requestAnimationFrame(() => {
      pendingRafRef.current = null;
      const run = pendingActionRef.current;
      pendingActionRef.current = null;
      run?.();
    });
  };

  useEffect(() => {
    const snapVal = (v: number) => (snapRef.current ? Math.round(v / 20) * 20 : Math.round(v));
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) {
        if (connectingRef.current && canvasRef.current) {
          const cx = e.clientX;
          const cy = e.clientY;
          scheduleFrame(() => {
            if (canvasRef.current) setWireTo(canvasRef.current.screenToWorld(cx, cy));
          });
        }
        return;
      }
      const zoom = canvasRef.current?.getTransform().zoom ?? 1;
      const dx = (e.clientX - d.sx) / zoom;
      const dy = (e.clientY - d.sy) / zoom;
      if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
      const nextDrag = d.kind === "resize-node" || d.kind === "resize-frame"
        ? {
            kind: d.kind,
            id: d.id,
            x: d.ox,
            y: d.oy,
            w: Math.max(d.kind === "resize-frame" ? 220 : 180, snapVal(d.ow + dx)),
            h: Math.max(d.kind === "resize-frame" ? 160 : 96, snapVal(d.oh + dy)),
          }
        : { kind: d.kind, id: d.id, x: snapVal(d.ox + dx), y: snapVal(d.oy + dy), w: d.ow, h: d.oh };
      activeDragRef.current = nextDrag;
      scheduleFrame(() => setActiveDrag(nextDrag));
    };
    const onUp = () => {
      if (pendingRafRef.current !== null) {
        window.cancelAnimationFrame(pendingRafRef.current);
        pendingRafRef.current = null;
        pendingActionRef.current = null;
      }
      const d = dragRef.current;
      if (d) {
        dragRef.current = null;
        const latest = activeDragRef.current;
        const curDiagram = diagramRef.current;
        const commit = onChangeRef.current;
        if (d.moved && commit && latest) {
          if (d.kind === "node" || d.kind === "resize-node") {
            commit({
              ...curDiagram,
              nodes: curDiagram.nodes.map((n) => (n.id === d.id ? { ...n, x: latest.x, y: latest.y, width: latest.w, height: latest.h } : n)),
            });
          } else {
            commit({
              ...curDiagram,
              frames: curDiagram.frames.map((f) => (f.id === d.id ? { ...f, x: latest.x, y: latest.y, width: latest.w, height: latest.h } : f)),
            });
          }
        }
        activeDragRef.current = null;
        setActiveDrag(null);
      }
      if (connectingRef.current) {
        setConnectingFrom(null);
        setWireTo(null);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      if (pendingRafRef.current !== null) window.cancelAnimationFrame(pendingRafRef.current);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);

  const nodes = useMemo(() => diagram.nodes.map((n) => (
    activeDrag && (activeDrag.kind === "node" || activeDrag.kind === "resize-node") && activeDrag.id === n.id
      ? { ...n, x: activeDrag.x, y: activeDrag.y, width: activeDrag.w, height: activeDrag.h }
      : n
  )), [activeDrag, diagram.nodes]);

  const frames = useMemo(() => diagram.frames.map((f) => (
    activeDrag && (activeDrag.kind === "frame" || activeDrag.kind === "resize-frame") && activeDrag.id === f.id
      ? { ...f, x: activeDrag.x, y: activeDrag.y, width: activeDrag.w, height: activeDrag.h }
      : f
  )), [activeDrag, diagram.frames]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const bounds = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const f of frames) { xs.push(f.x, f.x + f.width); ys.push(f.y, f.y + f.height); }
    for (const n of nodes) { xs.push(n.x, n.x + n.width); ys.push(n.y, n.y + n.height); }
    if (!xs.length) return { minX: -200, minY: -140, maxX: 640, maxY: 420 };
    return { minX: Math.min(...xs) - 80, minY: Math.min(...ys) - 80, maxX: Math.max(...xs) + 80, maxY: Math.max(...ys) + 80 };
  }, [frames, nodes]);

  function addCard(cardKind: BoardNode["cardKind"]) {
    if (!onChange) return;
    const id = uid();
    const offset = (diagram.nodes.length % 5) * 30;
    const next: BoardNode = {
      id,
      title: cardKind === "note" ? "New note" : cardKind === "entity" ? "Entity card" : cardKind === "link" ? "External Drive" : "Media card",
      body: cardKind === "note" ? "Write lore, production notes, or decisions..." : "",
      cardKind,
      x: 80 + offset,
      y: 80 + offset,
      width: 260,
      height: 150,
    };
    onChange({ ...diagram, nodes: [...diagram.nodes, next] });
    onSelectNode(next);
  }

  function addFrame() {
    if (!onChange) return;
    const color = FRAME_COLORS[diagram.frames.length % FRAME_COLORS.length];
    const next: BoardFrame = {
      id: uid(),
      title: `Group ${diagram.frames.length + 1}`,
      x: 20 + diagram.frames.length * 40,
      y: 20 + diagram.frames.length * 40,
      width: 560,
      height: 360,
      color,
    };
    onChange({ ...diagram, frames: [...diagram.frames, next] });
    onSelectFrame(next);
  }

  const peerByNode = useMemo(() => {
    const map = new Map<string, { username: string; color: string }>();
    for (const p of peers) {
      if (p.selectedId && p.diagramId === diagram.id) map.set(p.selectedId, { username: p.username, color: p.color });
    }
    return map;
  }, [diagram.id, peers]);

  return (
    <div className="relative h-full w-full">
      <CanvasEngine
        ref={canvasRef}
        bounds={bounds}
        peers={peers}
        snapToGrid={snap}
        onToggleSnap={() => setSnap((v) => !v)}
        motionPaused={motionPaused}
        onToggleMotion={onToggleMotion}
        onCursorMove={onCursorMove}
        autoFitKey={`board:${diagram.id}:${nodes.length + frames.length > 0 ? "r" : "e"}`}
        minimapItems={[
          ...frames.map((f) => ({ x: f.x, y: f.y, w: f.width, h: f.height, color: f.color ?? "#64748b" })),
          ...nodes.map((n) => ({ x: n.x, y: n.y, w: n.width, h: n.height, color: n.color ?? "#22d3ee" })),
        ]}
        onBackgroundClick={() => { onSelectNode(null); onSelectFrame(null); onSelectEdge(null); }}
        ariaLabel={`${diagram.title} spatial board`}
        footer={
          onChange ? (
            <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-slate-700/80 bg-slate-950/90 p-1.5 shadow-2xl backdrop-blur-md">
              <button type="button" onClick={() => addCard("entity")} className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-cyan-500/20 px-3 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30"><Plus className="size-3.5" /> Entity</button>
              <button type="button" onClick={() => addCard("note")} className="inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-200 hover:bg-slate-800"><StickyNote className="size-3.5 text-amber-300" /> Note</button>
              <button type="button" onClick={() => addCard("link")} className="inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-200 hover:bg-slate-800"><Cloud className="size-3.5 text-emerald-300" /> Drive</button>
              <button type="button" onClick={() => addCard("media")} className="inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-200 hover:bg-slate-800"><FilePlus2 className="size-3.5 text-violet-300" /> Media</button>
              <div className="mx-0.5 h-5 w-px bg-slate-800" />
              <button type="button" onClick={addFrame} className="inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-200 hover:bg-slate-800"><Frame className="size-3.5 text-slate-300" /> Frame</button>
              {selectedEdgeId && (
                <button
                  type="button"
                  onClick={() => { onChange({ ...diagram, edges: diagram.edges.filter((e) => e.id !== selectedEdgeId) }); onSelectEdge(null); }}
                  className="inline-flex h-8 items-center gap-1 rounded-xl bg-rose-500/20 px-2.5 text-xs font-medium text-rose-300 hover:bg-rose-500/30"
                >
                  <Trash2 className="size-3.5" /> Remove arrow
                </button>
              )}
            </div>
          ) : null
        }
        svgLayer={
          <svg className="pointer-events-none absolute left-0 top-0 z-[1] overflow-visible" width="1" height="1" aria-hidden="true">
            <defs>
              <marker id={`board-arrow-${diagram.id}`} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0 0 L8 4 L0 8 Z" fill="#94a3b8" />
              </marker>
            </defs>
            {diagram.edges.map((edge) => {
              const a = nodeMap.get(edge.from);
              const b = nodeMap.get(edge.to);
              if (!a || !b) return null;
              const aCenterX = a.x + a.width / 2;
              const bCenterX = b.x + b.width / 2;
              const leftToRight = aCenterX <= bCenterX;
              const x1 = leftToRight ? a.x + a.width : a.x;
              const y1 = a.y + a.height / 2;
              const x2 = leftToRight ? b.x : b.x + b.width;
              const y2 = b.y + b.height / 2;
              const mx = (x1 + x2) / 2;
              const my = (y1 + y2) / 2 - 22;
              const d = `M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`;
              const color = edge.color || (selectedEdgeId === edge.id ? "#22d3ee" : "#94a3b8");
              return (
                <g key={edge.id}>
                  <path
                    d={d}
                    fill="none"
                    stroke={color}
                    strokeWidth={selectedEdgeId === edge.id ? 2.5 : 1.8}
                    strokeDasharray={edge.style === "dashed" ? "6 6" : undefined}
                    className={edge.style === "animated" ? "ws-edge-animated" : undefined}
                    markerEnd={`url(#board-arrow-${diagram.id})`}
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={16}
                    className="pointer-events-auto cursor-pointer"
                    onClick={(e) => { e.stopPropagation(); onSelectEdge(edge); }}
                  />
                  {edge.label && (() => {
                    const clipped = edge.label.slice(0, 28);
                    const lw = clipped.length * 6.8 + 12;
                    return (
                      <g transform={`translate(${mx}, ${(y1 + y2) / 2 - 11})`}>
                        <rect x={-lw / 2} y={-8.5} width={lw} height={17} rx={6} fill="#090b12" stroke="#334155" strokeWidth="1" />
                        <text textAnchor="middle" y={0} dominantBaseline="central" fill="#cbd5e1" fontSize="10">{clipped}</text>
                      </g>
                    );
                  })()}
                </g>
              );
            })}
            {connectingFrom && wireTo && nodeMap.get(connectingFrom) && (() => {
              const a = nodeMap.get(connectingFrom)!;
              return <line x1={a.x + a.width} y1={a.y + a.height / 2} x2={wireTo.x} y2={wireTo.y} stroke="#22d3ee" strokeWidth="2" strokeDasharray="5 5" />;
            })()}
          </svg>
        }
      >
        {/* Resizable colored group frames (behind cards) */}
        {frames.map((frame) => {
          const color = frame.color || "#64748b";
          const isSel = selectedId === frame.id;
          return (
            <div
              key={frame.id}
              data-canvas-node="true"
              style={{
                left: frame.x,
                top: frame.y,
                width: frame.width,
                height: frame.height,
                borderColor: isSel ? color : `${color}55`,
                background: `${color}12`,
              }}
              onClick={(e) => { e.stopPropagation(); onSelectFrame(frame); }}
              className="absolute z-0 rounded-2xl border-2 border-dashed"
            >
              <div
                onPointerDown={(e) => {
                  if (!onChange || e.button !== 0) return;
                  e.stopPropagation();
                  dragRef.current = { kind: "frame", id: frame.id, sx: e.clientX, sy: e.clientY, ox: frame.x, oy: frame.y, ow: frame.width, oh: frame.height, moved: false };
                }}
                style={{ background: `${color}28`, color }}
                className="flex cursor-move items-center justify-between rounded-t-[14px] px-3 py-1.5 text-xs font-semibold"
              >
                <span className="truncate">{frame.title}</span>
              </div>
              {onChange && (
                <button
                  type="button"
                  aria-label={`Resize ${frame.title}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    dragRef.current = { kind: "resize-frame", id: frame.id, sx: e.clientX, sy: e.clientY, ox: frame.x, oy: frame.y, ow: frame.width, oh: frame.height, moved: false };
                  }}
                  className="absolute bottom-1 right-1 size-4 cursor-nwse-resize rounded-sm border-b-2 border-r-2 border-slate-400/70 opacity-70 hover:opacity-100"
                />
              )}
            </div>
          );
        })}

        {/* Spatial Cards */}
        {nodes.map((node) => {
          const item = node.resource ? catalogMap.get(resourceKey(node.resource)) : undefined;
          const preview = catalogPreviewProps(item);
          return (
            <div key={node.id} className="absolute z-10" style={{ left: node.x, top: node.y, width: node.width, height: node.height }}>
              <EntityCard
                title={node.title}
                summary={node.body || preview.summary}
                category={preview.category ?? node.cardKind}
                thumbnail={preview.thumbnail}
                status={node.status || preview.status}
                progress={preview.progress}
                accentColor={node.color}
                links={node.links}
                selected={selectedId === node.id}
                peerBadge={peerByNode.get(node.id)}
                showPorts={Boolean(onChange)}
                style={{ width: "100%", height: "100%" }}
                onSelect={() => onSelectNode(node)}
                onDoubleClick={() => onOpenModal(node)}
                onDragStart={(e) => {
                  if (!onChange || e.button !== 0) return;
                  e.stopPropagation();
                  dragRef.current = { kind: "node", id: node.id, sx: e.clientX, sy: e.clientY, ox: node.x, oy: node.y, ow: node.width, oh: node.height, moved: false };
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
              {onChange && (
                <button
                  type="button"
                  aria-label={`Resize ${node.title}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    dragRef.current = { kind: "resize-node", id: node.id, sx: e.clientX, sy: e.clientY, ox: node.x, oy: node.y, ow: node.width, oh: node.height, moved: false };
                  }}
                  className="absolute bottom-1 right-1 size-3.5 cursor-nwse-resize rounded-sm border-b-2 border-r-2 border-slate-500/70 opacity-60 hover:opacity-100"
                />
              )}
            </div>
          );
        })}
      </CanvasEngine>
    </div>
  );
}
