import { ExternalLink as ExternalLinkIcon, Maximize2, PinOff, Plus, Trash2, X } from "lucide-react";
import { Link } from "react-router-dom";
import { ExternalDriveLinks } from "./ExternalDriveLinks";
import { FRAME_COLORS, STAR_STATUS_META, categoryMeta } from "./palette";
import type { StarSelection } from "./StarChartCanvas";
import type { GraphEdge, GraphNode } from "./ObsidianGraphCanvas";
import {
  resourceKey,
  resourceUrl,
  statuses,
  uid,
  type BoardFrame,
  type BoardNode,
  type CatalogItem,
  type Diagram,
  type Edge,
  type EdgeStyle,
  type FlowNode,
  type Resource,
  type Status,
} from "../types";

export type InspectorTarget =
  | { kind: "flow-node"; node: FlowNode }
  | { kind: "flow-edge"; edge: Edge }
  | { kind: "board-node"; node: BoardNode }
  | { kind: "board-frame"; frame: BoardFrame }
  | { kind: "board-edge"; edge: Edge }
  | { kind: "star"; selection: StarSelection }
  | { kind: "graph-node"; node: GraphNode; edge?: GraphEdge | null };

function ResourceSelector({
  value,
  catalog,
  onChange,
}: {
  value?: Resource;
  catalog: CatalogItem[];
  onChange: (next?: Resource) => void;
}) {
  const currentKey = value ? resourceKey(value) : "";
  const selectedItem = catalog.find((c) => resourceKey(c.reference) === currentKey);
  return (
    <div className="space-y-1.5">
      <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
        Linked Project Item
      </label>
      <select
        aria-label="Linked project item"
        value={currentKey}
        onChange={(e) => {
          const picked = catalog.find((c) => resourceKey(c.reference) === e.target.value);
          onChange(picked?.reference);
        }}
        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
      >
        <option value="">None (standalone card)</option>
        {catalog.map((item) => (
          <option key={resourceKey(item.reference)} value={resourceKey(item.reference)}>
            [{item.group}] {item.title}
          </option>
        ))}
      </select>
      {selectedItem && (
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-xs">
          <p className="font-medium text-slate-100">{selectedItem.title}</p>
          {selectedItem.summary && <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-400">{selectedItem.summary}</p>}
          <Link to={resourceUrl(selectedItem.reference)} className="mt-1 inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:underline">
            Open source <ExternalLinkIcon className="size-3" />
          </Link>
        </div>
      )}
    </div>
  );
}

function ColorSwatches({ value, onChange }: { value?: string; onChange: (color: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {FRAME_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={`Set color ${color}`}
          onClick={() => onChange(color)}
          className={`size-5 rounded-full border-2 transition ${value === color ? "scale-110 border-white" : "border-transparent hover:scale-105"}`}
          style={{ background: color }}
        />
      ))}
    </div>
  );
}

export function DetailInspector({
  target,
  diagram,
  catalog,
  writable,
  onChangeDiagram,
  onExpand,
  onClose,
}: {
  target: InspectorTarget;
  diagram: Diagram;
  catalog: CatalogItem[];
  writable: boolean;
  onChangeDiagram?: (next: Diagram) => void;
  onExpand: () => void;
  onClose: () => void;
}) {
  const inputCls = "w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none";

  return (
    <aside
      aria-label="Detail inspector"
      className="ws-studio-scroll flex h-full w-full shrink-0 flex-col border-l border-slate-800 bg-[#0b0e17]/95 text-slate-100 backdrop-blur-md md:w-[336px]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Inspector</span>
        <div className="flex items-center gap-1">
          {target.type !== "flow-edge" && target.type !== "board-edge" && target.type !== "board-frame" && (
            <button
              type="button"
              onClick={onExpand}
              title="Open rich detail modal"
              className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-700 px-2 text-[11px] font-medium text-slate-200 hover:border-cyan-500/60 hover:text-cyan-200"
            >
              <Maximize2 className="size-3" /> Expand
            </button>
          )}
          <button
            type="button"
            aria-label="Close inspector"
            onClick={onClose}
            className="inline-flex size-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
        {/* Flow Node */}
        {target.kind === "flow-node" && diagram.kind === "flow" && (() => {
          const node = diagram.nodes.find((n) => n.id === target.node.id) ?? target.node;
          const patch = (change: Partial<FlowNode>) => onChangeDiagram?.({
            ...diagram,
            nodes: diagram.nodes.map((n) => (n.id === node.id ? { ...n, ...change } : n)),
          });
          return (
            <>
              <div className="space-y-2">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Label</label>
                <input disabled={!writable} className={inputCls} value={node.label} maxLength={150} onChange={(e) => patch({ label: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] uppercase tracking-wider text-slate-400">Shape</label>
                  <select disabled={!writable} className={inputCls} value={node.shape} onChange={(e) => patch({ shape: e.target.value as FlowNode["shape"] })}>
                    <option value="start">Start / End</option>
                    <option value="step">Step</option>
                    <option value="decision">Decision</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] uppercase tracking-wider text-slate-400">Status</label>
                  <select disabled={!writable} className={inputCls} value={node.status ?? ""} onChange={(e) => patch({ status: e.target.value || undefined })}>
                    <option value="">Default</option>
                    {Object.entries(statuses).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Accent color</label>
                <ColorSwatches value={node.color} onChange={(color) => writable && patch({ color })} />
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Notes</label>
                <textarea disabled={!writable} className={inputCls} rows={3} maxLength={2000} value={node.notes ?? ""} onChange={(e) => patch({ notes: e.target.value })} placeholder="Context or acceptance notes..." />
              </div>
              <ResourceSelector value={node.resource} catalog={catalog} onChange={(resource) => writable && patch({ resource })} />
              <ExternalDriveLinks links={node.links} onChange={writable ? (links) => patch({ links }) : undefined} />
              {writable && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeDiagram?.({
                      ...diagram,
                      nodes: diagram.nodes.filter((n) => n.id !== node.id),
                      edges: diagram.edges.filter((e) => e.from !== node.id && e.to !== node.id),
                    });
                    onClose();
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-950/60"
                >
                  <Trash2 className="size-3.5" /> Remove node
                </button>
              )}
            </>
          );
        })()}

        {/* Edge inspector (flow / board) */}
        {(target.kind === "flow-edge" || target.kind === "board-edge") && (diagram.kind === "flow" || diagram.kind === "board") && (() => {
          const edge = diagram.edges.find((e) => e.id === target.edge.id) ?? target.edge;
          const patch = (change: Partial<Edge>) => onChangeDiagram?.({
            ...diagram,
            edges: diagram.edges.map((e) => (e.id === edge.id ? { ...e, ...change } : e)),
          });
          return (
            <>
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Edge label</label>
                <input disabled={!writable} className={inputCls} maxLength={100} value={edge.label} onChange={(e) => patch({ label: e.target.value })} placeholder="e.g. approved, triggers..." />
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Line style</label>
                <select disabled={!writable} className={inputCls} value={edge.style ?? "solid"} onChange={(e) => patch({ style: e.target.value as EdgeStyle })}>
                  <option value="solid">Solid</option>
                  <option value="dashed">Dashed</option>
                  <option value="animated">Animated flow</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Color</label>
                <ColorSwatches value={edge.color} onChange={(color) => writable && patch({ color })} />
              </div>
              {writable && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeDiagram?.({ ...diagram, edges: diagram.edges.filter((e) => e.id !== edge.id) });
                    onClose();
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-950/60"
                >
                  <Trash2 className="size-3.5" /> Delete connection
                </button>
              )}
            </>
          );
        })()}

        {/* Spatial Board Node */}
        {target.kind === "board-node" && diagram.kind === "board" && (() => {
          const node = diagram.nodes.find((n) => n.id === target.node.id) ?? target.node;
          const patch = (change: Partial<BoardNode>) => onChangeDiagram?.({
            ...diagram,
            nodes: diagram.nodes.map((n) => (n.id === node.id ? { ...n, ...change } : n)),
          });
          return (
            <>
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Title</label>
                <input disabled={!writable} className={inputCls} value={node.title} maxLength={140} onChange={(e) => patch({ title: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] uppercase tracking-wider text-slate-400">Card type</label>
                  <select disabled={!writable} className={inputCls} value={node.cardKind} onChange={(e) => patch({ cardKind: e.target.value as BoardNode["cardKind"] })}>
                    <option value="entity">Entity</option>
                    <option value="note">Note</option>
                    <option value="media">Media</option>
                    <option value="link">Drive Link</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] uppercase tracking-wider text-slate-400">Status</label>
                  <select disabled={!writable} className={inputCls} value={node.status ?? ""} onChange={(e) => patch({ status: e.target.value || undefined })}>
                    <option value="">Default</option>
                    {Object.entries(statuses).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Content / Notes</label>
                <textarea disabled={!writable} className={inputCls} rows={4} maxLength={4000} value={node.body ?? ""} onChange={(e) => patch({ body: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Accent color</label>
                <ColorSwatches value={node.color} onChange={(color) => writable && patch({ color })} />
              </div>
              <ResourceSelector value={node.resource} catalog={catalog} onChange={(resource) => writable && patch({ resource })} />
              <ExternalDriveLinks links={node.links} onChange={writable ? (links) => patch({ links }) : undefined} />
              {writable && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeDiagram?.({
                      ...diagram,
                      nodes: diagram.nodes.filter((n) => n.id !== node.id),
                      edges: diagram.edges.filter((e) => e.from !== node.id && e.to !== node.id),
                    });
                    onClose();
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-950/60"
                >
                  <Trash2 className="size-3.5" /> Remove card
                </button>
              )}
            </>
          );
        })()}

        {/* Spatial Board Frame */}
        {target.kind === "board-frame" && diagram.kind === "board" && (() => {
          const frame = diagram.frames.find((f) => f.id === target.frame.id) ?? target.frame;
          const patch = (change: Partial<BoardFrame>) => onChangeDiagram?.({
            ...diagram,
            frames: diagram.frames.map((f) => (f.id === frame.id ? { ...f, ...change } : f)),
          });
          return (
            <>
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Frame title</label>
                <input disabled={!writable} className={inputCls} value={frame.title} maxLength={120} onChange={(e) => patch({ title: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Frame color</label>
                <ColorSwatches value={frame.color} onChange={(color) => writable && patch({ color })} />
              </div>
              {writable && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeDiagram?.({ ...diagram, frames: diagram.frames.filter((f) => f.id !== frame.id) });
                    onClose();
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-950/60"
                >
                  <Trash2 className="size-3.5" /> Remove frame
                </button>
              )}
            </>
          );
        })()}

        {/* Star Chart Selection */}
        {target.kind === "star" && diagram.kind === "star" && (() => {
          const sel = target.selection;
          if (sel.type === "stage") {
            const stage = diagram.stages.find((s) => s.id === sel.stage.id) ?? sel.stage;
            const patch = (change: Partial<typeof stage>) => onChangeDiagram?.({
              ...diagram,
              stages: diagram.stages.map((s) => (s.id === stage.id ? { ...s, ...change } : s)),
            });
            return (
              <>
                <div className="space-y-1.5">
                  <label className="block text-[11px] uppercase tracking-wider text-slate-400">Stage name</label>
                  <input disabled={!writable} className={inputCls} value={stage.name} onChange={(e) => patch({ name: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[11px] uppercase tracking-wider text-slate-400">Description</label>
                  <textarea disabled={!writable} className={inputCls} rows={3} value={stage.description ?? ""} onChange={(e) => patch({ description: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[11px] uppercase tracking-wider text-slate-400">Color</label>
                  <ColorSwatches value={stage.color} onChange={(color) => writable && patch({ color })} />
                </div>
              </>
            );
          }
          if (sel.type === "sequence") {
            const seq = diagram.sequences.find((s) => s.id === sel.sequence.id) ?? sel.sequence;
            const patch = (change: Partial<typeof seq>) => onChangeDiagram?.({
              ...diagram,
              sequences: diagram.sequences.map((s) => (s.id === seq.id ? { ...s, ...change } : s)),
            });
            return (
              <>
                <div className="space-y-1.5">
                  <label className="block text-[11px] uppercase tracking-wider text-slate-400">Sequence name</label>
                  <input disabled={!writable} className={inputCls} value={seq.name} onChange={(e) => patch({ name: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[11px] uppercase tracking-wider text-slate-400">Summary</label>
                  <textarea disabled={!writable} className={inputCls} rows={3} value={seq.summary ?? ""} onChange={(e) => patch({ summary: e.target.value })} />
                </div>
                <ResourceSelector value={seq.resource} catalog={catalog} onChange={(resource) => writable && patch({ resource })} />
                <ExternalDriveLinks links={seq.links} onChange={writable ? (links) => patch({ links }) : undefined} />
                {writable && (
                  <button
                    type="button"
                    onClick={() => {
                      const num = String((seq.shots.length + 1) * 10).padStart(3, "0");
                      const first = diagram.stages[0]?.id;
                      patch({
                        shots: [...seq.shots, { id: uid(), name: `SH${num}`, notes: "", statuses: first ? { [first]: "todo" } : {} }],
                      });
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-500/20 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30"
                  >
                    <Plus className="size-3.5" /> Add shot to {seq.name}
                  </button>
                )}
              </>
            );
          }
          const seq = diagram.sequences.find((s) => s.id === sel.sequence.id) ?? sel.sequence;
          const shot = seq.shots.find((s) => s.id === sel.shot.id) ?? sel.shot;
          const patchShot = (change: Partial<typeof shot>) => onChangeDiagram?.({
            ...diagram,
            sequences: diagram.sequences.map((s) =>
              s.id === seq.id ? { ...s, shots: s.shots.map((x) => (x.id === shot.id ? { ...x, ...change } : x)) } : s,
            ),
          });
          return (
            <>
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Shot name</label>
                <input disabled={!writable} className={inputCls} value={shot.name} onChange={(e) => patchShot({ name: e.target.value })} />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] uppercase text-slate-400">Duration</label>
                  <input disabled={!writable} className={inputCls} placeholder="4.2s" value={shot.duration ?? ""} onChange={(e) => patchShot({ duration: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] uppercase text-slate-400">Frames</label>
                  <input disabled={!writable} className={inputCls} placeholder="101" value={shot.frames ?? ""} onChange={(e) => patchShot({ frames: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] uppercase text-slate-400">Ver.</label>
                  <input disabled={!writable} className={inputCls} placeholder="v01" value={shot.version ?? ""} onChange={(e) => patchShot({ version: e.target.value })} />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Media URL (Image / GDrive preview)</label>
                <input disabled={!writable} className={inputCls} placeholder="https://..." value={shot.mediaUrl ?? ""} onChange={(e) => patchShot({ mediaUrl: e.target.value || undefined })} />
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Reference URL</label>
                <input disabled={!writable} className={inputCls} placeholder="https://..." value={shot.refUrl ?? ""} onChange={(e) => patchShot({ refUrl: e.target.value || undefined })} />
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Stage statuses</label>
                <div className="space-y-1.5">
                  {diagram.stages.map((st) => {
                    const current = shot.statuses[st.id] ?? "todo";
                    const sm = STAR_STATUS_META[current];
                    return (
                      <div key={st.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5">
                        <span className="truncate text-xs text-slate-300">{st.name}</span>
                        <select
                          disabled={!writable}
                          aria-label={`${st.name} status`}
                          value={current}
                          onChange={(e) => patchShot({ statuses: { ...shot.statuses, [st.id]: e.target.value as Status } })}
                          style={{ color: sm.color }}
                          className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[11px] font-medium focus:outline-none"
                        >
                          {Object.entries(STAR_STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.glyph} {v.label}</option>)}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400">Notes</label>
                <textarea disabled={!writable} className={inputCls} rows={3} value={shot.notes} onChange={(e) => patchShot({ notes: e.target.value })} />
              </div>
              <ResourceSelector value={shot.resource} catalog={catalog} onChange={(resource) => writable && patchShot({ resource })} />
              <ExternalDriveLinks links={shot.links} onChange={writable ? (links) => patchShot({ links }) : undefined} />
            </>
          );
        })()}

        {/* Obsidian Graph Node */}
        {target.kind === "graph-node" && (() => {
          const node = target.node;
          const meta = categoryMeta(node.category);
          const isPinned = diagram.kind === "connections" && Boolean(diagram.pinned?.[node.id]);
          return (
            <>
              <div className="flex items-center gap-2">
                <span className="rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ background: meta.bg, color: meta.color }}>
                  {meta.label}
                </span>
                {node.catalog && (
                  <Link to={resourceUrl(node.catalog.reference)} className="ml-auto inline-flex items-center gap-1 text-xs text-cyan-300 hover:underline">
                    Open item <ExternalLinkIcon className="size-3" />
                  </Link>
                )}
              </div>
              {node.thumbnail && (
                <img src={node.thumbnail} alt="" className="h-32 w-full rounded-xl object-cover" />
              )}
              <h3 className="text-base font-bold text-slate-100">{node.label}</h3>
              {node.summary && <p className="text-xs leading-relaxed text-slate-300">{node.summary}</p>}
              {isPinned && diagram.kind === "connections" && writable && onChangeDiagram && (
                <button
                  type="button"
                  onClick={() => {
                    const nextPinned = { ...(diagram.pinned ?? {}) };
                    delete nextPinned[node.id];
                    onChangeDiagram({ ...diagram, pinned: nextPinned });
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:border-amber-400/50 hover:text-amber-300"
                >
                  <PinOff className="size-3.5" /> Unpin node position
                </button>
              )}
            </>
          );
        })()}
      </div>
    </aside>
  );
}
