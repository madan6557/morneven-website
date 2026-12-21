import { memo, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, ExternalLink, Film, Plus, Search, Sparkles } from "lucide-react";
import { STAR_STATUS_META } from "./palette";
import { CanvasEngine, type CanvasEngineHandle, type PeerCursor } from "./CanvasEngine";
import { uid, type Sequence, type Shot, type StarChart, type StarStage, type Status } from "../types";

const FILTER_ORDER: Status[] = ["done", "finalizing", "review", "in_progress", "blocked", "todo"];

const RadialRing = memo(function RadialRing({ percent, color, size = 32, stroke = 3 }: { percent: number; color: string; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = c - (clamped / 100) * c;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0 -rotate-90" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(148,163,184,0.2)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        className="transition-all duration-300"
      />
    </svg>
  );
});

export type StarSelection =
  | { type: "stage"; stage: StarStage }
  | { type: "sequence"; sequence: Sequence }
  | { type: "shot"; sequence: Sequence; shot: Shot };

function statusOf(shot: Shot, stageId: string): Status {
  return shot.statuses[stageId] ?? "todo";
}

function sequenceSummaryStatus(seq: Sequence, stageId: string): { status: Status; percent: number } {
  if (!seq.shots.length) return { status: "todo", percent: 0 };
  const doneCount = seq.shots.filter((s) => statusOf(s, stageId) === "done").length;
  const pct = Math.round((doneCount / seq.shots.length) * 100);
  if (doneCount === seq.shots.length) return { status: "done", percent: 100 };
  if (seq.shots.some((s) => statusOf(s, stageId) === "blocked")) return { status: "blocked", percent: pct };
  if (seq.shots.some((s) => statusOf(s, stageId) === "finalizing")) return { status: "finalizing", percent: pct };
  if (seq.shots.some((s) => statusOf(s, stageId) === "review")) return { status: "review", percent: pct };
  if (seq.shots.some((s) => statusOf(s, stageId) === "in_progress")) return { status: "in_progress", percent: pct };
  return { status: "todo", percent: pct };
}

export function StarChartCanvas({
  diagram,
  selectedId,
  onSelect,
  onOpenModal,
  onChange,
  peers = [],
  motionPaused,
  onToggleMotion,
  onCursorMove,
}: {
  diagram: StarChart;
  selectedId?: string;
  onSelect: (sel: StarSelection | null) => void;
  onOpenModal: (sel: StarSelection) => void;
  onChange?: (next: StarChart) => void;
  peers?: PeerCursor[];
  motionPaused?: boolean;
  onToggleMotion?: () => void;
  onCursorMove?: (x: number, y: number) => void;
}) {
  const canvasRef = useRef<CanvasEngineHandle>(null);
  const [activeStageId, setActiveStageId] = useState(diagram.stages[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<Status | "">("");
  const [mode, setMode] = useState<"map" | "tree">("map");
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(diagram.sequences.slice(0, 6).map((s) => [s.id, true])),
  );

  const stage = diagram.stages.find((s) => s.id === activeStageId) ?? diagram.stages[0];
  const stageId = stage?.id ?? "";
  const allShots = useMemo(() => diagram.sequences.flatMap((s) => s.shots), [diagram.sequences]);

  const stageStats = useMemo(() => {
    return diagram.stages.map((st) => {
      const total = allShots.length;
      const done = allShots.filter((sh) => statusOf(sh, st.id) === "done").length;
      const percent = total ? Math.round((done / total) * 100) : 0;
      return { stage: st, done, total, percent };
    });
  }, [allShots, diagram.stages]);

  const filteredSequences = useMemo(() => {
    const q = search.trim().toLowerCase();
    return diagram.sequences
      .map((seq) => {
        const shots = seq.shots.filter((sh) => {
          const matchesStatus = !statusFilter || statusOf(sh, stageId) === statusFilter;
          const matchesQuery = !q || sh.name.toLowerCase().includes(q) || sh.notes.toLowerCase().includes(q) || seq.name.toLowerCase().includes(q);
          return matchesStatus && matchesQuery;
        });
        const seqMatch = !q || seq.name.toLowerCase().includes(q) || (seq.summary ?? "").toLowerCase().includes(q);
        if (statusFilter && !shots.length) return null;
        if (q && !shots.length && !seqMatch) return null;
        return { ...seq, visibleShots: shots };
      })
      .filter((s): s is Sequence & { visibleShots: Shot[] } => Boolean(s));
  }, [diagram.sequences, search, stageId, statusFilter]);

  const layout = useMemo(() => {
    const spineY = 340;
    const rootPos = { x: 40, y: spineY - 46, w: 224, h: 92 };
    const seqPositions: Array<{
      seq: Sequence & { visibleShots: Shot[] };
      x: number;
      y: number;
      w: number;
      h: number;
      above: boolean;
      status: Status;
      percent: number;
      shots: Array<{ shot: Shot; x: number; y: number; w: number; h: number; status: Status }>;
    }> = [];

    let cursorX = 340;
    filteredSequences.forEach((seq, index) => {
      const above = index % 2 === 0;
      const w = 228;
      const h = 88;
      const y = above ? spineY - 178 : spineY + 90;
      const isOpen = expanded[seq.id] ?? false;
      const { status, percent } = sequenceSummaryStatus(seq, stageId);
      const shotNodes: Array<{ shot: Shot; x: number; y: number; w: number; h: number; status: Status }> = [];
      let slotW = w;
      if (isOpen && seq.visibleShots.length) {
        const cols = Math.min(3, Math.max(1, Math.ceil(seq.visibleShots.length / 2)));
        const sw = 186;
        const sh = 66;
        const gapX = 16;
        const gapY = 14;
        const totalWidth = cols * sw + (cols - 1) * gapX;
        slotW = Math.max(w, totalWidth);
        seq.visibleShots.forEach((shot, sIdx) => {
          const col = sIdx % cols;
          const row = Math.floor(sIdx / cols);
          const sx = cursorX + (slotW - totalWidth) / 2 + col * (sw + gapX);
          const sy = above
            ? y - 54 - (row + 1) * sh - row * gapY
            : y + h + 54 + row * (sh + gapY);
          shotNodes.push({ shot, x: sx, y: sy, w: sw, h: sh, status: statusOf(shot, stageId) });
        });
      }
      const seqX = cursorX + (slotW - w) / 2;
      seqPositions.push({
        seq,
        x: seqX,
        y,
        w,
        h,
        above,
        status,
        percent,
        shots: shotNodes,
      });
      cursorX += slotW + 84;
    });

    const allX = [rootPos.x, rootPos.x + rootPos.w];
    const allY = [rootPos.y, rootPos.y + rootPos.h];
    for (const sp of seqPositions) {
      allX.push(sp.x, sp.x + sp.w);
      allY.push(sp.y, sp.y + sp.h);
      for (const sh of sp.shots) {
        allX.push(sh.x, sh.x + sh.w);
        allY.push(sh.y, sh.y + sh.h);
      }
    }
    return {
      spineY,
      rootPos,
      seqPositions,
      bounds: {
        minX: Math.min(...allX) - 60,
        minY: Math.min(...allY) - 80,
        maxX: Math.max(...allX) + 80,
        maxY: Math.max(...allY) + 80,
      },
    };
  }, [expanded, filteredSequences, stageId]);

  const allExpanded = diagram.sequences.length > 0 && diagram.sequences.every((s) => expanded[s.id]);
  const minimapItems = useMemo(() => {
    const items: Array<{ x: number; y: number; w: number; h: number; color?: string }> = [
      { x: layout.rootPos.x, y: layout.rootPos.y, w: layout.rootPos.w, h: layout.rootPos.h, color: "#eab308" },
    ];
    for (const sp of layout.seqPositions) {
      const m = STAR_STATUS_META[sp.status];
      items.push({ x: sp.x, y: sp.y, w: sp.w, h: sp.h, color: m.color });
      for (const sh of sp.shots) {
        items.push({ x: sh.x, y: sh.y, w: sh.w, h: sh.h, color: STAR_STATUS_META[sh.status].color });
      }
    }
    return items;
  }, [layout]);

  function addSequence() {
    if (!onChange) return;
    const seqId = uid();
    const num = String(diagram.sequences.length + 1).padStart(2, "0");
    const firstStage = diagram.stages[0]?.id;
    const nextSeq: Sequence = {
      id: seqId,
      name: `SQ${num} New Sequence`,
      summary: "Describe sequence beat or objective",
      shots: [{
        id: uid(),
        name: `SH010`,
        notes: "",
        statuses: firstStage ? { [firstStage]: "in_progress" } : {},
      }],
    };
    setExpanded((prev) => ({ ...prev, [seqId]: true }));
    onChange({ ...diagram, sequences: [...diagram.sequences, nextSeq] });
    onSelect({ type: "sequence", sequence: nextSeq });
  }

  function addStage() {
    if (!onChange) return;
    const name = window.prompt("New pipeline stage name (e.g. Lighting, Compositing)");
    if (!name?.trim()) return;
    const st: StarStage = { id: uid(), name: name.trim(), color: "#22d3ee" };
    onChange({ ...diagram, stages: [...diagram.stages, st] });
    setActiveStageId(st.id);
  }

  const activeStageStats = stageStats.find((s) => s.stage.id === stageId);
  const activeStageColor = stage?.color || "#22d3ee";

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#090b12]">
      {/* Top Pipeline Stage Strip (twinkle.morneven.com pattern) */}
      <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-slate-800/80 bg-slate-950/80 px-3 py-2 backdrop-blur-md">
        {stageStats.map(({ stage: st, percent, done, total }) => {
          const isActive = st.id === stageId;
          const color = st.color || (percent === 100 ? "#eab308" : "#22d3ee");
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => {
                setActiveStageId(st.id);
                onSelect({ type: "stage", stage: st });
              }}
              onDoubleClick={() => onOpenModal({ type: "stage", stage: st })}
              className={`flex shrink-0 items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-left transition ${isActive ? "border-cyan-400/60 bg-slate-900 shadow-[0_0_20px_rgba(34,211,238,0.14)]" : "border-slate-800/80 bg-slate-950/50 hover:border-slate-700 hover:bg-slate-900/60"}`}
            >
              <RadialRing percent={percent} color={color} size={28} stroke={3} />
              <div className="leading-tight">
                <p className={`text-xs font-semibold ${isActive ? "text-slate-100" : "text-slate-300"}`}>{st.name}</p>
                <p className="text-[10px] tabular-nums text-slate-400">{done}/{total} · {percent}%</p>
              </div>
            </button>
          );
        })}
        {onChange && (
          <button
            type="button"
            onClick={addStage}
            className="inline-flex h-[42px] shrink-0 items-center gap-1 self-center rounded-xl border border-dashed border-slate-700 px-3 text-xs font-medium text-slate-400 transition hover:border-cyan-500/60 hover:text-cyan-300"
          >
            <Plus className="size-3.5" /> Stage
          </button>
        )}
      </div>

      {/* Filter & View Toggle Strip */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800/70 bg-[#0b0e17]/95 px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search sequence or shot..."
              className="h-7 w-44 rounded-lg border border-slate-800 bg-slate-950/80 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none sm:w-52"
            />
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter("")}
            className={`inline-flex h-7 items-center justify-center rounded-full border px-2.5 text-[11px] font-medium leading-none transition ${!statusFilter ? "border-slate-500 bg-slate-800 text-slate-100" : "border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"}`}
          >
            All
          </button>
          {FILTER_ORDER.map((st) => {
            const meta = STAR_STATUS_META[st];
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(active ? "" : st)}
                style={active ? { background: meta.bg, borderColor: meta.border, color: meta.color } : undefined}
                className={`inline-flex h-7 items-center justify-center gap-1 rounded-full border px-2.5 text-[11px] font-medium leading-none transition ${active ? "" : "border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"}`}
              >
                <span className="leading-none">{meta.glyph}</span>
                {meta.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1.5">
          {mode === "map" && (
            <button
              type="button"
              onClick={() => {
                if (allExpanded) setExpanded({});
                else setExpanded(Object.fromEntries(diagram.sequences.map((s) => [s.id, true])));
              }}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 text-[11px] font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              {allExpanded ? <ChevronsDownUp className="size-3.5" /> : <ChevronsUpDown className="size-3.5" />}
              {allExpanded ? "Collapse" : "Expand all"}
            </button>
          )}
          <div className="inline-flex h-7 shrink-0 items-center rounded-lg border border-slate-800 bg-slate-950/80 p-0.5">
            <button
              type="button"
              onClick={() => setMode("map")}
              className={`inline-flex h-full items-center whitespace-nowrap rounded-md px-2 text-[11px] font-medium leading-none transition ${mode === "map" ? "bg-slate-800 text-cyan-300" : "text-slate-400 hover:text-slate-200"}`}
            >
              Star Map
            </button>
            <button
              type="button"
              onClick={() => setMode("tree")}
              className={`inline-flex h-full items-center whitespace-nowrap rounded-md px-2 text-[11px] font-medium leading-none transition ${mode === "tree" ? "bg-slate-800 text-cyan-300" : "text-slate-400 hover:text-slate-200"}`}
            >
              Scene Tree
            </button>
          </div>
          {onChange && (
            <button
              type="button"
              onClick={addSequence}
              className="inline-flex h-7 items-center gap-1 rounded-lg bg-cyan-500 px-2.5 text-[11px] font-semibold text-slate-950 transition hover:bg-cyan-400"
            >
              <Plus className="size-3.5" /> Sequence
            </button>
          )}
        </div>
      </div>

      {/* Main Content: Star Map or Scene Tree */}
      {mode === "tree" ? (
        <div className="ws-studio-scroll flex-1 overflow-y-auto p-4">
          <div className="mx-auto max-w-4xl space-y-2.5">
            {filteredSequences.map((seq) => {
              const isOpen = expanded[seq.id] ?? true;
              const { status, percent } = sequenceSummaryStatus(seq, stageId);
              const meta = STAR_STATUS_META[status];
              return (
                <section key={seq.id} className="overflow-hidden rounded-xl border border-slate-800 bg-[#0e121d]">
                  <div className="flex items-center gap-2 px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => setExpanded((prev) => ({ ...prev, [seq.id]: !isOpen }))}
                      className="inline-flex size-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white"
                      aria-label={isOpen ? "Collapse sequence" : "Expand sequence"}
                    >
                      {isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelect({ type: "sequence", sequence: seq })}
                      onDoubleClick={() => onOpenModal({ type: "sequence", sequence: seq })}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <RadialRing percent={percent} color={meta.color} size={26} stroke={2.5} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-100">{seq.name}</p>
                        {seq.summary && <p className="truncate text-xs text-slate-400">{seq.summary}</p>}
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none" style={{ background: meta.bg, borderColor: meta.border, color: meta.color }}>
                        {meta.glyph} {percent}%
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModal({ type: "sequence", sequence: seq })}
                      className="rounded-md border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200"
                    >
                      Inspect
                    </button>
                  </div>
                  {isOpen && (
                    <div className="grid gap-2 border-t border-slate-800/80 bg-slate-950/50 p-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {seq.visibleShots.map((shot) => {
                        const st = statusOf(shot, stageId);
                        const sm = STAR_STATUS_META[st];
                        return (
                          <button
                            key={shot.id}
                            type="button"
                            onClick={() => onSelect({ type: "shot", sequence: seq, shot })}
                            onDoubleClick={() => onOpenModal({ type: "shot", sequence: seq, shot })}
                            className={`flex flex-col gap-1 rounded-lg border p-2.5 text-left transition ${selectedId === shot.id ? "border-cyan-400/70 bg-slate-900" : "border-slate-800 bg-[#111624] hover:border-slate-700"}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-semibold text-slate-100">{shot.name}</span>
                              <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium leading-none" style={{ color: sm.color }}>{sm.glyph} {sm.label}</span>
                            </div>
                            <p className="line-clamp-1 text-[11px] text-slate-400">{shot.notes || "No notes"}</p>
                            {(shot.frames || shot.duration || shot.links?.length) && (
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                                {shot.duration && <span>{shot.duration}</span>}
                                {shot.frames && <span>{shot.frames}f</span>}
                                {shot.links?.length ? <span className="inline-flex items-center gap-0.5 text-emerald-400"><ExternalLink className="size-2.5" />{shot.links.length}</span> : null}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
            {!filteredSequences.length && (
              <p className="py-12 text-center text-sm text-slate-500">No sequences match the active filters.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="relative min-h-0 flex-1">
          <CanvasEngine
            ref={canvasRef}
            bounds={layout.bounds}
            minimapItems={minimapItems}
            peers={peers}
            motionPaused={motionPaused}
            onToggleMotion={onToggleMotion}
            onCursorMove={onCursorMove}
            autoFitKey={`${diagram.id}:${stageId}:${filteredSequences.length}`}
            onBackgroundClick={() => onSelect(null)}
            ariaLabel={`${diagram.title} Star Chart`}
            svgLayer={
              <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width="1" height="1" aria-hidden="true">
                {/* Horizontal constellation spine */}
                {layout.seqPositions.length > 0 && (
                  <line
                    x1={layout.rootPos.x + layout.rootPos.w}
                    y1={layout.spineY}
                    x2={Math.max(
                      layout.rootPos.x + layout.rootPos.w,
                      layout.seqPositions[layout.seqPositions.length - 1].x + layout.seqPositions[layout.seqPositions.length - 1].w / 2 - 90,
                    )}
                    y2={layout.spineY}
                    stroke="rgba(148,163,184,0.22)"
                    strokeWidth="2"
                    strokeDasharray="4 6"
                  />
                )}
                {/* Curves from spine to sequences + from sequences to shots */}
                {layout.seqPositions.map((sp) => {
                  const meta = STAR_STATUS_META[sp.status];
                  const sx = sp.x + sp.w / 2;
                  const anchorX = Math.max(layout.rootPos.x + layout.rootPos.w, sx - 90);
                  const endY = sp.above ? sp.y + sp.h : sp.y;
                  const midY = (layout.spineY + endY) / 2;
                  return (
                    <g key={sp.seq.id}>
                      <path
                        d={`M ${anchorX} ${layout.spineY} C ${anchorX + 35} ${layout.spineY}, ${sx} ${midY}, ${sx} ${endY}`}
                        fill="none"
                        stroke={meta.color}
                        strokeWidth={2}
                        strokeOpacity={0.72}
                        strokeDasharray={meta.dashed ? "6 7" : undefined}
                        className={meta.animated ? "ws-edge-animated" : undefined}
                      />
                      <circle cx={anchorX} cy={layout.spineY} r={3.5} fill={meta.color} />
                      {sp.shots.map((sh) => {
                        const sm = STAR_STATUS_META[sh.status];
                        const startY = sp.above ? sp.y : sp.y + sp.h;
                        const targetX = sh.x + sh.w / 2;
                        const targetY = sp.above ? sh.y + sh.h : sh.y;
                        const cY = (startY + targetY) / 2;
                        return (
                          <path
                            key={sh.shot.id}
                            d={`M ${sx} ${startY} C ${sx} ${cY}, ${targetX} ${cY}, ${targetX} ${targetY}`}
                            fill="none"
                            stroke={sm.color}
                            strokeWidth={1.6}
                            strokeOpacity={0.68}
                            strokeDasharray={sm.dashed ? "5 6" : undefined}
                            className={sm.animated ? "ws-edge-animated" : undefined}
                          />
                        );
                      })}
                    </g>
                  );
                })}
              </svg>
            }
            footer={
              diagram.sequences.length > 0 ? (
                <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-slate-700/70 bg-slate-950/88 px-2 py-1 shadow-2xl backdrop-blur-md">
                  <span className="shrink-0 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Jump</span>
                  {layout.seqPositions.map((sp) => {
                    const meta = STAR_STATUS_META[sp.status];
                    return (
                      <button
                        key={sp.seq.id}
                        type="button"
                        onClick={() => {
                          canvasRef.current?.focusPoint(sp.x + sp.w / 2, sp.y + sp.h / 2, 0.85);
                          onSelect({ type: "sequence", sequence: sp.seq });
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-800 bg-slate-900/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-200 transition hover:border-cyan-500/60 hover:text-white"
                      >
                        <span className="size-1.5 rounded-full" style={{ background: meta.color }} />
                        {sp.seq.name.split(" ")[0]}
                      </button>
                    );
                  })}
                </div>
              ) : null
            }
          >
            {/* Active Stage Root Node */}
            {stage && (
              <div
                data-canvas-node="true"
                role="button"
                tabIndex={0}
                onClick={(e) => { e.stopPropagation(); onSelect({ type: "stage", stage }); }}
                onDoubleClick={(e) => { e.stopPropagation(); onOpenModal({ type: "stage", stage }); }}
                style={{
                  left: layout.rootPos.x,
                  top: layout.rootPos.y,
                  width: layout.rootPos.w,
                  height: layout.rootPos.h,
                  borderColor: `${activeStageColor}88`,
                  boxShadow: `0 0 28px ${activeStageColor}2e, 0 10px 30px rgba(0,0,0,0.45)`,
                }}
                className="absolute flex cursor-pointer items-center gap-3 rounded-2xl border bg-[#101627]/95 p-3.5 text-left backdrop-blur-md transition hover:brightness-110"
              >
                <RadialRing percent={activeStageStats?.percent ?? 0} color={activeStageColor} size={46} stroke={4} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                    <Sparkles className="size-3" style={{ color: activeStageColor }} /> Active Stage
                  </p>
                  <p className="truncate text-sm font-bold text-slate-100">{stage.name}</p>
                  <p className="text-[11px] tabular-nums text-slate-400">
                    {activeStageStats?.done ?? 0}/{activeStageStats?.total ?? 0} shots · {activeStageStats?.percent ?? 0}%
                  </p>
                </div>
              </div>
            )}

            {/* Alternating Sequence Cards + Fanned Shot Cards */}
            {layout.seqPositions.map((sp) => {
              const meta = STAR_STATUS_META[sp.status];
              const isOpen = expanded[sp.seq.id] ?? false;
              const isSel = selectedId === sp.seq.id;
              return (
                <div key={sp.seq.id}>
                  <div
                    data-canvas-node="true"
                    role="button"
                    tabIndex={0}
                    onClick={(e) => { e.stopPropagation(); onSelect({ type: "sequence", sequence: sp.seq }); }}
                    onDoubleClick={(e) => { e.stopPropagation(); onOpenModal({ type: "sequence", sequence: sp.seq }); }}
                    style={{
                      left: sp.x,
                      top: sp.y,
                      width: sp.w,
                      height: sp.h,
                      borderColor: isSel ? meta.color : meta.border,
                      boxShadow: isSel ? `0 0 0 2px ${meta.color}55, ${meta.glow}` : meta.glow,
                    }}
                    className="absolute flex cursor-pointer flex-col justify-between rounded-2xl border bg-[#0f1422]/95 p-3 text-left backdrop-blur-md transition hover:brightness-110"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-slate-100">{sp.seq.name}</p>
                        <p className="truncate text-[10px] text-slate-400">
                          {sp.seq.visibleShots.length} shots · <span style={{ color: meta.color }}>{meta.glyph} {meta.label}</span>
                        </p>
                      </div>
                      <RadialRing percent={sp.percent} color={meta.color} size={28} stroke={3} />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        aria-label={isOpen ? `Collapse ${sp.seq.name}` : `Expand ${sp.seq.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpanded((prev) => ({ ...prev, [sp.seq.id]: !isOpen }));
                        }}
                        className="inline-flex h-6 items-center gap-1 rounded-full border border-slate-700/80 bg-slate-900/80 px-2 text-[10px] font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200"
                      >
                        {isOpen ? "− Hide shots" : `+ ${sp.seq.visibleShots.length} shots`}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenModal({ type: "sequence", sequence: sp.seq });
                        }}
                        className="inline-flex h-6 items-center gap-1 rounded-full px-2 text-[10px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
                      >
                        <Film className="size-3" /> Reel
                      </button>
                    </div>
                  </div>

                  {sp.shots.map((sh) => {
                    const sm = STAR_STATUS_META[sh.status];
                    const shotSel = selectedId === sh.shot.id;
                    return (
                      <div
                        key={sh.shot.id}
                        data-canvas-node="true"
                        role="button"
                        tabIndex={0}
                        onClick={(e) => { e.stopPropagation(); onSelect({ type: "shot", sequence: sp.seq, shot: sh.shot }); }}
                        onDoubleClick={(e) => { e.stopPropagation(); onOpenModal({ type: "shot", sequence: sp.seq, shot: sh.shot }); }}
                        style={{
                          left: sh.x,
                          top: sh.y,
                          width: sh.w,
                          height: sh.h,
                          borderColor: shotSel ? sm.color : sm.border,
                          boxShadow: shotSel ? `0 0 0 2px ${sm.color}55, ${sm.glow}` : undefined,
                        }}
                        className="absolute flex cursor-pointer flex-col justify-between rounded-xl border bg-[#111728]/95 px-2.5 py-2 text-left transition hover:brightness-110"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate text-[11px] font-semibold text-slate-100">{sh.shot.name}</span>
                          <span className="shrink-0 text-[11px] leading-none" style={{ color: sm.color }} title={sm.label}>{sm.glyph}</span>
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400">
                          <span className="truncate">{sh.shot.notes || sm.label}</span>
                          {sh.shot.links?.length ? (
                            <span className="inline-flex shrink-0 items-center gap-0.5 text-emerald-400">
                              <ExternalLink className="size-2.5" /> {sh.shot.links.length}
                            </span>
                          ) : sh.shot.duration ? (
                            <span className="shrink-0 tabular-nums text-slate-500">{sh.shot.duration}</span>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </CanvasEngine>
        </div>
      )}
    </div>
  );
}
