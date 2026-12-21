import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { Frame, Network, Plus, Star, Trash2, Workflow } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import type { StarSelection } from "./canvas/StarChartCanvas";
import type { InspectorTarget } from "./canvas/DetailInspector";
import type { DetailModalTarget } from "./canvas/DetailModal";
import type { PeerCursor } from "./canvas/CanvasEngine";

const StarChartCanvas = lazy(() => import("./canvas/StarChartCanvas").then((m) => ({ default: m.StarChartCanvas })));
const ObsidianGraphCanvas = lazy(() => import("./canvas/ObsidianGraphCanvas").then((m) => ({ default: m.ObsidianGraphCanvas })));
const FlowchartCanvas = lazy(() => import("./canvas/FlowchartCanvas").then((m) => ({ default: m.FlowchartCanvas })));
const SpatialBoardCanvas = lazy(() => import("./canvas/SpatialBoardCanvas").then((m) => ({ default: m.SpatialBoardCanvas })));
const DetailInspector = lazy(() => import("./canvas/DetailInspector").then((m) => ({ default: m.DetailInspector })));
const DetailModal = lazy(() => import("./canvas/DetailModal").then((m) => ({ default: m.DetailModal })));

function CanvasLoading({ label = "Loading canvas..." }: { label?: string }) {
  return (
    <div className="ws-canvas-grid flex h-full w-full items-center justify-center text-xs text-slate-400">
      {label}
    </div>
  );
}
import {
  uid,
  type CatalogItem,
  type Data,
  type Diagram,
  type Flowchart,
  type SpatialBoard,
  type StarChart,
  type Status,
} from "./types";

export function makeStarterDiagram(kind: Diagram["kind"]): Diagram {
  const id = uid();
  if (kind === "star") {
    const s1 = uid();
    const s2 = uid();
    const s3 = uid();
    const s4 = uid();
    return {
      id,
      title: "Production Star Chart",
      kind: "star",
      stages: [
        { id: s1, name: "Concept", color: "#eab308", description: "Visual target and story beat approval" },
        { id: s2, name: "Layout", color: "#34d399", description: "Camera blocking and staging" },
        { id: s3, name: "Animation", color: "#22d3ee", description: "Character and secondary motion" },
        { id: s4, name: "Compositing", color: "#a78bfa", description: "Final color and grade" },
      ],
      sequences: [
        {
          id: uid(),
          name: "SQ01 Opening",
          summary: "Establishing sequence and world introduction",
          shots: [
            { id: uid(), name: "SH010", notes: "Wide establishing sweep", duration: "4.5s", frames: "108", version: "v02", statuses: { [s1]: "done", [s2]: "done", [s3]: "in_progress", [s4]: "todo" } },
            { id: uid(), name: "SH020", notes: "Protagonist reveal close-up", duration: "3.2s", frames: "77", version: "v01", statuses: { [s1]: "done", [s2]: "review", [s3]: "todo", [s4]: "todo" } },
          ],
        },
        {
          id: uid(),
          name: "SQ02 Inciting Beat",
          summary: "Core tension turn",
          shots: [
            { id: uid(), name: "SH030", notes: "Signal flare ignition", duration: "2.8s", frames: "68", version: "v03", statuses: { [s1]: "done", [s2]: "finalizing", [s3]: "todo", [s4]: "todo" } },
          ],
        },
      ],
    };
  }
  if (kind === "board") {
    const n1 = uid();
    const n2 = uid();
    return {
      id,
      title: "Spatial Lore Board",
      kind: "board",
      frames: [{ id: uid(), title: "Core Concept Group", x: 0, y: 0, width: 700, height: 320, color: "#22d3ee" }],
      nodes: [
        { id: n1, title: "World Premise", body: "Attach a project page, character, or Google Drive folder to turn this into a live reference card.", cardKind: "note", x: 40, y: 70, width: 260, height: 150, color: "#eab308" },
        { id: n2, title: "Visual Reference", body: "Link external renders or moodboards from OneDrive, Google Drive, or Dropbox.", cardKind: "link", x: 400, y: 70, width: 260, height: 150, color: "#34d399" },
      ],
      edges: [{ id: uid(), from: n1, to: n2, label: "inspires", style: "animated" }],
    };
  }
  if (kind === "connections") {
    return { id, title: "Knowledge Graph", kind: "connections", pinned: {}, customEdges: [], hiddenGroups: [] };
  }
  const startId = uid();
  const stepId = uid();
  return {
    id,
    title: "Pipeline Flowchart",
    kind: "flow",
    nodes: [
      { id: startId, label: "Start", shape: "start", x: 80, y: 100, color: "#34d399" },
      { id: stepId, label: "Production Step", shape: "step", x: 360, y: 100, notes: "Double-click to expand details or attach External Drive links.", color: "#22d3ee" },
    ],
    edges: [{ id: uid(), from: startId, to: stepId, label: "next", style: "solid" }],
  };
}

export function DiagramIcon({ kind, className = "size-3.5" }: { kind: Diagram["kind"]; className?: string }) {
  if (kind === "star") return <Star className={className} />;
  if (kind === "connections") return <Network className={className} />;
  if (kind === "board") return <Frame className={className} />;
  return <Workflow className={className} />;
}

export function FlowEditor({ diagram, catalog = [], onChange }: { diagram: Flowchart; catalog?: CatalogItem[]; onChange?: (value: Flowchart) => void }) {
  const [modalTarget, setModalTarget] = useState<DetailModalTarget | null>(null);
  return (
    <div className="h-[68dvh] min-h-[420px] overflow-hidden rounded-xl border border-slate-800">
      <Suspense fallback={<CanvasLoading />}>
        <FlowchartCanvas
          diagram={diagram}
          catalog={catalog}
          onSelectNode={() => undefined}
          onSelectEdge={() => undefined}
          onOpenModal={(node) => setModalTarget({ kind: "flow-node", node })}
          onChange={onChange}
        />
        {modalTarget && <DetailModal target={modalTarget} catalog={catalog} onClose={() => setModalTarget(null)} />}
      </Suspense>
    </div>
  );
}

export function StarEditor({ diagram, onChange }: { diagram: StarChart; tasks?: Data["tasks"]; onChange?: (next: StarChart) => void }) {
  const [modalTarget, setModalTarget] = useState<DetailModalTarget | null>(null);
  return (
    <div className="h-[68dvh] min-h-[420px] overflow-hidden rounded-xl border border-slate-800">
      <Suspense fallback={<CanvasLoading />}>
        <StarChartCanvas
          diagram={diagram}
          onSelect={() => undefined}
          onOpenModal={(selection) => setModalTarget({ kind: "star", diagram, selection })}
          onChange={onChange}
        />
        {modalTarget && (
          <DetailModal
            target={modalTarget}
            catalog={[]}
            onNavigateStar={(selection) => setModalTarget({ kind: "star", diagram, selection })}
            onClose={() => setModalTarget(null)}
          />
        )}
      </Suspense>
    </div>
  );
}

export function BoardEditor({ diagram, catalog = [], onChange }: { diagram: SpatialBoard; catalog?: CatalogItem[]; onChange?: (next: SpatialBoard) => void }) {
  const [modalTarget, setModalTarget] = useState<DetailModalTarget | null>(null);
  return (
    <div className="h-[68dvh] min-h-[420px] overflow-hidden rounded-xl border border-slate-800">
      <Suspense fallback={<CanvasLoading />}>
        <SpatialBoardCanvas
          diagram={diagram}
          catalog={catalog}
          onSelectNode={() => undefined}
          onSelectFrame={() => undefined}
          onSelectEdge={() => undefined}
          onOpenModal={(node) => setModalTarget({ kind: "board-node", node })}
          onChange={onChange}
        />
        {modalTarget && <DetailModal target={modalTarget} catalog={catalog} onClose={() => setModalTarget(null)} />}
      </Suspense>
    </div>
  );
}

export function Diagrams({
  data,
  catalog,
  activeId,
  onSelectActiveId,
  onChange,
  onSelectionChange,
  peers = [],
  motionPaused,
  onToggleMotion,
  onCursorMove,
  action,
  hideChrome = false,
}: {
  projectId?: string;
  initialId?: string;
  data: Data;
  catalog: CatalogItem[];
  activeId?: string;
  onSelectActiveId?: (id: string) => void;
  onChange?: (diagrams: Data["diagrams"]) => void;
  onSelectionChange?: (selectedId?: string) => void;
  peers?: PeerCursor[];
  motionPaused?: boolean;
  onToggleMotion?: () => void;
  onCursorMove?: (x: number, y: number) => void;
  action?: (diagram: Diagram) => ReactNode;
  hideChrome?: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const [internalId, setInternalId] = useState(data.diagrams[0]?.id ?? "");
  const [inspector, setInspector] = useState<InspectorTarget | null>(null);
  const [modalTarget, setModalTarget] = useState<DetailModalTarget | null>(null);
  const currentId = activeId ?? internalId;
  const diagram = useMemo(
    () => data.diagrams.find((d) => d.id === currentId) ?? data.diagrams[0],
    [currentId, data.diagrams],
  );
  const writable = Boolean(onChange);
  const effectivePaused = Boolean(motionPaused || prefersReduced);

  useEffect(() => {
    setInspector(null);
    setModalTarget(null);
    onSelectionChange?.(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId]);

  const selectDiagram = (id: string) => {
    setInternalId(id);
    onSelectActiveId?.(id);
    setInspector(null);
    onSelectionChange?.(undefined);
  };

  const replaceDiagram = (next: Diagram) => {
    if (!onChange) return;
    onChange(data.diagrams.map((d) => (d.id === next.id ? next : d)));
  };

  const createDiagram = (kind: Diagram["kind"]) => {
    if (!onChange) return;
    const created = makeStarterDiagram(kind);
    onChange([...data.diagrams, created]);
    selectDiagram(created.id);
  };

  const deleteDiagram = () => {
    if (!diagram || !onChange) return;
    if (!window.confirm(`Remove "${diagram.title}" from the draft?`)) return;
    const remaining = data.diagrams.filter((d) => d.id !== diagram.id);
    onChange(remaining);
    selectDiagram(remaining[0]?.id ?? "");
  };

  const updateSelected = (next: InspectorTarget | null, id?: string) => {
    setInspector(next);
    onSelectionChange?.(id);
  };

  const selectedId =
    inspector?.kind === "flow-node" ? inspector.node.id
      : inspector?.kind === "board-node" ? inspector.node.id
        : inspector?.kind === "board-frame" ? inspector.frame.id
          : inspector?.kind === "graph-node" ? inspector.node.id
            : inspector?.kind === "star"
              ? inspector.selection.type === "shot"
                ? inspector.selection.shot.id
                : inspector.selection.type === "sequence"
                  ? inspector.selection.sequence.id
                  : inspector.selection.stage.id
              : undefined;

  const selectedEdgeId =
    inspector?.kind === "flow-edge" || inspector?.kind === "board-edge" ? inspector.edge.id : undefined;

  const handleExpandInspector = () => {
    if (!inspector || !diagram) return;
    if (inspector.kind === "star" && diagram.kind === "star") {
      setModalTarget({ kind: "star", diagram, selection: inspector.selection });
    } else if (inspector.kind === "flow-node") {
      setModalTarget({ kind: "flow-node", node: inspector.node });
    } else if (inspector.kind === "board-node") {
      setModalTarget({ kind: "board-node", node: inspector.node });
    } else if (inspector.kind === "graph-node") {
      setModalTarget({ kind: "graph-node", node: inspector.node });
    }
  };

  const handleUpdateShotStatus = (seqId: string, shotId: string, stageId: string, status: Status) => {
    if (!diagram || diagram.kind !== "star" || !onChange) return;
    replaceDiagram({
      ...diagram,
      sequences: diagram.sequences.map((seq) =>
        seq.id === seqId
          ? { ...seq, shots: seq.shots.map((sh) => (sh.id === shotId ? { ...sh, statuses: { ...sh.statuses, [stageId]: status } } : sh)) }
          : seq,
      ),
    });
  };

  if (!diagram) {
    return (
      <div className="ws-canvas-grid flex h-full w-full items-center justify-center p-6">
        <div className="w-full max-w-2xl space-y-5 rounded-2xl border border-slate-800 bg-[#0d111d]/95 p-6 shadow-2xl backdrop-blur-md">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-cyan-400">Canvas Studio</p>
            <h2 className="mt-1 text-xl font-bold text-slate-100">Create your first interactive diagram</h2>
            <p className="mt-1 text-sm text-slate-400">
              Start on a full-viewport canvas to map production pipelines, lore relations, flowcharts, or spatial boards linked to project items and external cloud drives.
            </p>
          </div>
          {writable ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                { kind: "star", title: "Star Chart", desc: "Stage pipeline strip, alternating sequences, shots, and media/drive links." },
                { kind: "connections", title: "Obsidian Graph", desc: "Force-directed relation map across lore, pages, tasks, and reports." },
                { kind: "flow", title: "Flowchart", desc: "Rich entity-backed cards, drag-to-connect ports, and auto-layout." },
                { kind: "board", title: "Spatial Board", desc: "Freeform Obsidian Canvas with resizable frames, notes, and drive cards." },
              ] as const).map((tpl) => (
                <button
                  key={tpl.kind}
                  type="button"
                  onClick={() => createDiagram(tpl.kind)}
                  className="flex flex-col items-start gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-left transition hover:border-cyan-500/60 hover:bg-slate-900"
                >
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300">
                    <DiagramIcon kind={tpl.kind} className="size-4" />
                  </span>
                  <p className="text-sm font-semibold text-slate-100">{tpl.title}</p>
                  <p className="text-xs leading-relaxed text-slate-400">{tpl.desc}</p>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No diagrams have been added to this workspace yet.</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#090b12]">
      {!hideChrome && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/90 px-3 py-1.5">
          <div className="flex items-center gap-2">
            <select
              aria-label="Select diagram"
              value={diagram.id}
              onChange={(e) => selectDiagram(e.target.value)}
              className="h-8 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              {data.diagrams.map((d) => <option key={d.id} value={d.id}>{d.title} ({d.kind})</option>)}
            </select>
            {writable && (
              <input
                aria-label="Diagram title"
                value={diagram.title}
                maxLength={150}
                onChange={(e) => replaceDiagram({ ...diagram, title: e.target.value })}
                className="h-8 w-44 rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
              />
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {action?.(diagram)}
            {writable && (
              <>
                <button type="button" onClick={() => createDiagram("star")} className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-700 px-2 text-[11px] text-slate-300 hover:border-cyan-500/50"><Plus className="size-3" /> Star</button>
                <button type="button" onClick={() => createDiagram("board")} className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-700 px-2 text-[11px] text-slate-300 hover:border-cyan-500/50"><Plus className="size-3" /> Board</button>
                <button type="button" aria-label="Remove diagram" onClick={deleteDiagram} className="inline-flex size-7 items-center justify-center rounded-md text-slate-400 hover:bg-rose-950/60 hover:text-rose-300"><Trash2 className="size-3.5" /></button>
              </>
            )}
          </div>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="min-w-0 flex-1">
          <Suspense fallback={<CanvasLoading />}>
            {diagram.kind === "star" && (
              <StarChartCanvas
                diagram={diagram}
                selectedId={selectedId}
                peers={peers}
                motionPaused={effectivePaused}
                onToggleMotion={onToggleMotion}
                onCursorMove={onCursorMove}
                onSelect={(sel: StarSelection | null) =>
                  updateSelected(
                    sel ? { kind: "star", selection: sel } : null,
                    sel ? (sel.type === "shot" ? sel.shot.id : sel.type === "sequence" ? sel.sequence.id : sel.stage.id) : undefined,
                  )
                }
                onOpenModal={(sel) => setModalTarget({ kind: "star", diagram, selection: sel })}
                onChange={writable ? replaceDiagram : undefined}
              />
            )}

            {diagram.kind === "connections" && (
              <ObsidianGraphCanvas
                diagram={diagram}
                data={data}
                catalog={catalog}
                selectedId={selectedId}
                peers={peers}
                motionPaused={effectivePaused}
                onToggleMotion={onToggleMotion}
                onCursorMove={onCursorMove}
                onSelect={(node) => updateSelected(node ? { kind: "graph-node", node } : null, node?.id)}
                onOpenModal={(node) => setModalTarget({ kind: "graph-node", node })}
                onChange={writable ? replaceDiagram : undefined}
              />
            )}

            {diagram.kind === "flow" && (
              <FlowchartCanvas
                diagram={diagram}
                catalog={catalog}
                selectedId={selectedId}
                selectedEdgeId={selectedEdgeId}
                peers={peers}
                motionPaused={effectivePaused}
                onToggleMotion={onToggleMotion}
                onCursorMove={onCursorMove}
                onSelectNode={(node) => updateSelected(node ? { kind: "flow-node", node } : null, node?.id)}
                onSelectEdge={(edge) => updateSelected(edge ? { kind: "flow-edge", edge } : null, edge?.id)}
                onOpenModal={(node) => setModalTarget({ kind: "flow-node", node })}
                onChange={writable ? replaceDiagram : undefined}
              />
            )}

            {diagram.kind === "board" && (
              <SpatialBoardCanvas
                diagram={diagram}
                catalog={catalog}
                selectedId={selectedId}
                selectedEdgeId={selectedEdgeId}
                peers={peers}
                motionPaused={effectivePaused}
                onToggleMotion={onToggleMotion}
                onCursorMove={onCursorMove}
                onSelectNode={(node) => updateSelected(node ? { kind: "board-node", node } : null, node?.id)}
                onSelectFrame={(frame) => updateSelected(frame ? { kind: "board-frame", frame } : null, frame?.id)}
                onSelectEdge={(edge) => updateSelected(edge ? { kind: "board-edge", edge } : null, edge?.id)}
                onOpenModal={(node) => setModalTarget({ kind: "board-node", node })}
                onChange={writable ? replaceDiagram : undefined}
              />
            )}
          </Suspense>
        </div>

        {/* Docked Right Inspector Sidebar (overlay drawer on mobile) */}
        {inspector && (
          <div className="fixed inset-y-0 right-0 z-30 w-full max-w-[340px] shadow-2xl md:static md:w-[336px] md:shadow-none">
            <Suspense fallback={null}>
              <DetailInspector
                target={inspector}
                diagram={diagram}
                catalog={catalog}
                writable={writable}
                onChangeDiagram={writable ? replaceDiagram : undefined}
                onExpand={handleExpandInspector}
                onClose={() => updateSelected(null, undefined)}
              />
            </Suspense>
          </div>
        )}
      </div>

      {/* Rich Detail Modal */}
      {modalTarget && (
        <Suspense fallback={null}>
          <DetailModal
            target={modalTarget}
            catalog={catalog}
            data={data}
            onNavigateStar={(selection) => {
              if (diagram.kind === "star") setModalTarget({ kind: "star", diagram, selection });
            }}
            onUpdateShotStatus={writable ? handleUpdateShotStatus : undefined}
            onClose={() => setModalTarget(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
