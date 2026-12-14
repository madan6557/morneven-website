import { Fragment, useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Expand, Minus, Network, Plus, SlidersHorizontal, Star, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { ActionPicker } from "./EditorControls";
import { RelationPicker } from "./Databases";
import { input, label, surface } from "./LayoutRenderer";
import { resourceKey, resourceUrl, statuses, uid, type CatalogItem, type Data, type Diagram, type Edge, type FlowNode, type Flowchart, type Resource, type Sequence, type Shot, type StarChart, type Status } from "./types";

type MapNode = { id: string; label: string; x: number; y: number; detail?: string; shape?: FlowNode["shape"]; branch?: boolean };
export function GraphViewport({ nodes, edges, selected, onSelect, onMove }: {
  nodes: MapNode[]; edges: Edge[]; selected: string; onSelect: (id: string) => void; onMove?: (id: string, x: number, y: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const markerId = useId();
  const [zoom, setZoom] = useState(1);
  const gesture = useRef<{ id?: string; x: number; y: number; left: number; top: number } | null>(null);
  const [ghost, setGhost] = useState<{ id: string; x: number; y: number } | null>(null);
  const points = new Map(nodes.map((node) => [node.id, ghost?.id === node.id ? { ...node, ...ghost } : node]));
  const width = Math.max(480, ...[...points.values()].map((node) => node.x + 172));
  const height = Math.max(300, ...[...points.values()].map((node) => node.y + 82));
  function fit() {
    const viewport = ref.current;
    if (!viewport) return;
    viewport.scrollTo(0, 0);
    setZoom(Math.max(0.12, Math.min(1, viewport.clientWidth / width, viewport.clientHeight / height)));
  }
  function start(event: PointerEvent, node?: MapNode) {
    if ((event.pointerType === "touch" && !onMove) || event.button !== 0 || (node && !onMove)) return;
    event.stopPropagation();
    gesture.current = { id: node?.id, x: event.clientX, y: event.clientY, left: node?.x ?? ref.current?.scrollLeft ?? 0, top: node?.y ?? ref.current?.scrollTop ?? 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent) {
    const active = gesture.current;
    if (!active) return;
    const x = event.clientX - active.x, y = event.clientY - active.y;
    if (active.id) {
      if (Math.abs(x) + Math.abs(y) > 4) setGhost({ id: active.id, x: Math.max(0, Math.min(10000, Math.round(active.left + x / zoom))), y: Math.max(0, Math.min(10000, Math.round(active.top + y / zoom))) });
    } else if (ref.current) {
      ref.current.scrollLeft = active.left - x;
      ref.current.scrollTop = active.top - y;
    }
  }
  function end() {
    if (ghost) onMove?.(ghost.id, ghost.x, ghost.y);
    setGhost(null);
    gesture.current = null;
  }
  return <div className="min-w-0 space-y-2">
    <div className="flex flex-wrap items-center gap-2" aria-label="Diagram controls">
      <Button type="button" variant="outline" size="icon" aria-label="Zoom out" onClick={() => setZoom(Math.max(.12, zoom * .8))}><Minus /></Button>
      <span className="w-12 text-center text-sm tabular-nums">{Math.round(zoom * 100)}%</span>
      <Button type="button" variant="outline" size="icon" aria-label="Zoom in" onClick={() => setZoom(Math.min(2, zoom * 1.25))}><Plus /></Button>
      <Button type="button" variant="outline" size="sm" onClick={fit}><Expand /> Fit all</Button>
    </div>
    <div ref={ref} tabIndex={0} aria-label="Scrollable diagram"
      className="relative max-h-[60dvh] min-h-48 overflow-auto rounded-lg border bg-muted/50" style={{ height: height * zoom, touchAction: onMove ? "none" : "auto" }}
      onPointerDown={(event) => { if (!(event.target as Element).closest("button")) start(event); }} onPointerMove={move} onPointerUp={end}
      onPointerCancel={() => { gesture.current = null; setGhost(null); }}>
      <div className="relative mx-auto overflow-clip" style={{ width: width * zoom, height: height * zoom }}>
        <div className="absolute origin-top-left" style={{ width, height, transform: `scale(${zoom})` }}>
          <svg className="pointer-events-none absolute inset-0 text-primary/70" width={width} height={height} aria-hidden="true">
            <defs><marker id={markerId} markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 Z" fill="currentColor" /></marker></defs>
            {edges.map((edge) => {
              const a = points.get(edge.from), b = points.get(edge.to);
              if (!a || !b) return null;
              const x1 = a.x + (a.x <= b.x ? 148 : 0), x2 = b.x + (a.x <= b.x ? 0 : 148);
              return <g key={edge.id}>
                <path d={a.branch ? `M ${x1} ${a.y + 26} H ${x1 + 22} V ${b.y + 26} H ${x2}` : `M ${x1} ${a.y + 26} L ${x2} ${b.y + 26}`} fill="none" stroke="currentColor" strokeWidth="1.5" markerEnd={`url(#${markerId})`} />
                {edge.label && <text x={(x1 + x2) / 2} y={(a.y + b.y) / 2 + 15} textAnchor="middle" fontSize="11" fill="currentColor">{edge.label.slice(0, 28)}</text>}
              </g>;
            })}
          </svg>
          {[...points.values()].map((node) => <button type="button" key={node.id} aria-pressed={selected === node.id}
            className={`absolute grid min-h-[52px] w-[148px] place-content-center border px-2 py-1 text-left text-sm font-medium shadow-sm ${node.shape === "start" ? "rounded-full" : "rounded-md"} ${selected === node.id ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground"}`}
            style={{ left: node.x, top: node.y }} onPointerDown={(event) => start(event, node)} onClick={() => onSelect(node.id)}>
            <span className="line-clamp-2 break-words [overflow-wrap:anywhere]">{node.shape === "decision" ? "◇ " : ""}{node.label}</span>
            {node.detail && <span className="text-xs">{node.detail}</span>}
          </button>)}
        </div>
      </div>
    </div>
  </div>;
}

export function FlowEditor({ diagram, catalog = [], onChange }: { diagram: Flowchart; catalog?: CatalogItem[]; onChange?: (value: Flowchart) => void }) {
  const [selected, setSelected] = useState("");
  const [edgeFrom, setEdgeFrom] = useState("");
  const [edgeTo, setEdgeTo] = useState("");
  const [edgeLabel, setEdgeLabel] = useState("");
  const [view, setView] = useState<"diagram" | "list">("diagram");
  const node = diagram.nodes.find((item) => item.id === selected);
  const link = node?.resource ? catalog.find((entry) => resourceKey(entry.reference) === resourceKey(node.resource!)) : undefined;
  const patch = (id: string, change: Partial<FlowNode>) => onChange?.({ ...diagram, nodes: diagram.nodes.map((item) => item.id === id ? { ...item, ...change } : item) });
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" className="min-h-10" aria-pressed={view === "diagram"} variant={view === "diagram" ? "secondary" : "outline"} onClick={() => setView("diagram")}>Canvas</Button>
      <Button type="button" size="sm" className="min-h-10" aria-pressed={view === "list"} variant={view === "list" ? "secondary" : "outline"} onClick={() => setView("list")}>Node list</Button>
      {onChange && <Button type="button" size="sm" className="ml-auto min-h-10" onClick={() => {
        const id = uid();
        const count = diagram.nodes.length;
        onChange({ ...diagram, nodes: [...diagram.nodes, { id, label: "New step", shape: "step", x: 30 + count % 5 * 190, y: 28 + Math.floor(count / 5) * 100 }] });
        setSelected(id);
      }}><Plus /> Node</Button>}
    </div>
    {!diagram.nodes.length && <p className="py-8 text-center text-sm text-muted-foreground">No nodes yet.</p>}
    {!!diagram.nodes.length && view === "diagram" && <GraphViewport nodes={diagram.nodes} edges={diagram.edges} selected={selected} onSelect={setSelected}
      onMove={onChange ? (id, x, y) => patch(id, { x, y }) : undefined} />}
    {view === "list" && <div className="grid gap-2 sm:grid-cols-2">{diagram.nodes.map((item) => <button type="button" className={surface + " break-words text-left text-sm"} key={item.id} onClick={() => setSelected(item.id)}>{item.label}</button>)}</div>}
    {node && <section className={surface + " space-y-3"}>
      <h3 className="break-words font-semibold">{node.label}</h3>
      {link && <Link className="text-sm text-primary underline" to={resourceUrl(link.reference)}>{link.title}</Link>}
      <div className="space-y-1 text-sm text-muted-foreground">{diagram.edges.filter((edge) => edge.from === node.id).map((edge) => <p key={edge.id}>→ {diagram.nodes.find((item) => item.id === edge.to)?.label}{edge.label && " · " + edge.label}</p>)}</div>
      {onChange && <>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className={label}>Label <input className={input} value={node.label} maxLength={150} onChange={(e) => patch(node.id, { label: e.target.value })} /></label>
          <label className={label}>Shape <select aria-label="Shape" className={input} value={node.shape} onChange={(e) => patch(node.id, { shape: e.target.value as FlowNode["shape"] })}><option value="step">Step</option><option value="decision">Decision</option><option value="start">Start or end</option></select></label>
          <label className={label}>Horizontal position <input className={input} type="number" min={0} max={10000} value={node.x} onChange={(e) => patch(node.id, { x: Number(e.target.value) })} /></label>
          <label className={label}>Vertical position <input className={input} type="number" min={0} max={10000} value={node.y} onChange={(e) => patch(node.id, { y: Number(e.target.value) })} /></label>
        </div>
        <RelationPicker value={node.resource ? [node.resource] : []} multiple={false} catalog={catalog} onChange={(items) => patch(node.id, { resource: items[0] })} />
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ ...diagram, nodes: diagram.nodes.filter((item) => item.id !== node.id), edges: diagram.edges.filter((edge) => edge.from !== node.id && edge.to !== node.id) })}>Remove node</Button>
      </>}
    </section>}
    {onChange && diagram.nodes.length >= 2 && <details className={surface}>
      <summary className="cursor-pointer text-sm font-semibold">Connections</summary>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <label className={label}>From <select aria-label="From" className={input} value={edgeFrom} onChange={(e) => setEdgeFrom(e.target.value)}><option value="">Choose node</option>{diagram.nodes.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label className={label}>To <select aria-label="To" className={input} value={edgeTo} onChange={(e) => setEdgeTo(e.target.value)}><option value="">Choose node</option>{diagram.nodes.filter((item) => item.id !== edgeFrom).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label className={label}>Label <input className={input} maxLength={100} value={edgeLabel} onChange={(e) => setEdgeLabel(e.target.value)} /></label>
      </div>
      <Button className="mt-2" type="button" size="sm" variant="outline" disabled={!edgeFrom || !edgeTo || edgeTo === edgeFrom || !diagram.nodes.some((item) => item.id === edgeFrom) || !diagram.nodes.some((item) => item.id === edgeTo)} onClick={() => {
        onChange({ ...diagram, edges: [...diagram.edges, { id: uid(), from: edgeFrom, to: edgeTo, label: edgeLabel }] });
        setEdgeLabel("");
      }}>Add connection</Button>
      <ul className="mt-2 space-y-1">{diagram.edges.map((edge) => <li className="flex flex-wrap items-center justify-between gap-2 border-t p-1 text-sm" key={edge.id}>
        <span>{diagram.nodes.find((item) => item.id === edge.from)?.label} → {diagram.nodes.find((item) => item.id === edge.to)?.label}{edge.label && " · " + edge.label}</span>
        <Button type="button" size="sm" variant="ghost" onClick={() => onChange({ ...diagram, edges: diagram.edges.filter((value) => value.id !== edge.id) })}>Remove</Button>
      </li>)}</ul>
    </details>}
  </div>;
}

export function StarEditor({ diagram, tasks = [], onChange }: { diagram: StarChart; tasks?: Data["tasks"]; onChange?: (next: StarChart) => void }) {
  const [stageId, setStage] = useState(diagram.stages[0]?.id ?? "");
  const [expanded, setExpanded] = useState<string[]>([]);
  const [selection, setSelection] = useState("");
  const [filter, setFilter] = useState<Status | "">("");
  const mobile = useIsMobile();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [treeChoice, setTree] = useState<boolean>();
  const tree = treeChoice ?? mobile;
  const chosenSequence = useRef<HTMLButtonElement>(null);
  const [newStage, setNewStage] = useState("");
  const [newSequence, setNewSequence] = useState("");
  const activeStage = diagram.stages.find((stage) => stage.id === stageId) ?? diagram.stages[0];
  const selectedGroup = diagram.sequences.find((seq) => seq.id === selection || seq.shots.some((shot) => shot.id === selection));
  const shot = selectedGroup?.shots.find((item) => item.id === selection);
  const statusFor = (entry: Shot) => activeStage ? entry.statuses[activeStage.id] || "todo" : "todo";
  const matches = (entry: Shot) => !filter || statusFor(entry) === filter;
  const visible = diagram.sequences.filter((sequence) => !filter || sequence.shots.some(matches));
  const toggle = (id: string) => setExpanded((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const nodes: MapNode[] = [{ id: "root", label: activeStage?.name ?? "Production", x: 24, y: 24, shape: "start", branch: true }];
  const edges: Edge[] = [];
  let y = 24;
  for (const sequence of visible) {
    const shots = expanded.includes(sequence.id) ? sequence.shots.filter(matches) : [];
    nodes.push({ id: sequence.id, label: sequence.name, x: 226, y, branch: true, detail: `${sequence.shots.filter((item) => statusFor(item) === "done").length} / ${sequence.shots.length} done` });
    edges.push({ id: sequence.id, from: "root", to: sequence.id, label: "" });
    shots.forEach((item, index) => {
      nodes.push({ id: item.id, label: item.name, x: 428, y: y + index * 82, detail: statuses[statusFor(item)] });
      edges.push({ id: item.id, from: sequence.id, to: item.id, label: "" });
    });
    y += Math.max(1, shots.length) * 82;
  }
  function select(id: string) {
    setSelection(id);
    if (diagram.sequences.some((sequence) => sequence.id === id)) toggle(id);
  }
  const updateSeq = (id: string, edit: (sequence: Sequence) => Sequence) => onChange?.({ ...diagram, sequences: diagram.sequences.map((sequence) => sequence.id === id ? edit(sequence) : sequence) });
  const updateShot = (change: Partial<Shot>) => {
    if (shot && selectedGroup) updateSeq(selectedGroup.id, (value) => ({ ...value, shots: value.shots.map((item) => item.id === shot.id ? { ...shot, ...change } : item) }));
  };
  function revealSequence(id: string) {
    setSelection(id);
    if (!id) return;
    setExpanded((items) => [...new Set([...items, id])]);
    if (tree) requestAnimationFrame(() => {
      chosenSequence.current?.focus({ preventScroll: true });
      chosenSequence.current?.scrollIntoView({ block: "start" });
    });
  }
  const inspector = selectedGroup && <section className={tree ? "space-y-3 border-t pt-3" : surface + " space-y-3"}>
    <h3 className={tree ? "sr-only" : "break-words font-semibold"}>{shot?.name ?? selectedGroup.name}</h3>
    {shot ? <>
      {!onChange && shot.notes && <p className="break-words whitespace-pre-wrap text-sm leading-6">{shot.notes}</p>}
      <details open={!onChange}>
        <summary className="cursor-pointer py-2 text-sm font-medium">All stage statuses</summary>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">{diagram.stages.map((stage) => <li className="flex flex-wrap justify-between gap-2 rounded-md border p-2 text-sm" key={stage.id}>
          <span>{stage.name}</span><span>{statuses[shot.statuses[stage.id] ?? "todo"]}</span>
        </li>)}</ul>
      </details>
      {onChange && <>
        {activeStage && <label className={label}>{activeStage.name} status <select className={input} value={statusFor(shot)} onChange={(e) => updateShot({ statuses: { ...shot.statuses, [activeStage.id]: e.target.value as Status } })}>{Object.entries(statuses).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>}
        <label className={label}>Shot name <input className={input} maxLength={150} value={shot.name} onChange={(e) => updateShot({ name: e.target.value })} /></label>
        <label className={label}>Notes <textarea className={input} rows={2} value={shot.notes} onChange={(e) => updateShot({ notes: e.target.value })} /></label>
        <label className={label}>Related task <select className={input} value={shot.taskId ?? ""} onChange={(e) => updateShot({ taskId: e.target.value || undefined })}><option value="">None</option>{tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
        <Button type="button" variant="ghost" size="sm" onClick={() => {
          if (!window.confirm("Remove this shot?")) return;
          updateSeq(selectedGroup.id, (value) => ({ ...value, shots: value.shots.filter((item) => item.id !== shot.id) }));
          setSelection(selectedGroup.id);
        }}>Remove shot</Button>
      </>}
    </> : onChange && <>
      <label className={label}>Sequence name <input className={input} maxLength={150} value={selectedGroup.name} onChange={(e) => updateSeq(selectedGroup.id, (value) => ({ ...value, name: e.target.value }))} /></label>
      <Button type="button" variant="outline" size="sm" onClick={() => {
        const id = uid();
        updateSeq(selectedGroup.id, (value) => ({ ...value, shots: [...value.shots, { id, name: `Shot ${value.shots.length + 1}`, notes: "", statuses: {} }] }));
        setFilter("");
        setSelection(id);
        setExpanded((items) => [...new Set([...items, selectedGroup.id])]);
      }}><Plus /> Shot</Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => {
        if (window.confirm("Remove this sequence and its shots from the draft?")) onChange({ ...diagram, sequences: diagram.sequences.filter((item) => item.id !== selectedGroup.id) });
      }}>Remove sequence</Button>
    </>}
  </section>;
  return <div className="space-y-4">
    {diagram.sequences.length > 0 && <>
      <div className="flex flex-wrap items-end gap-3">
        {activeStage && <label className={label + " flex-1 basis-full min-[540px]:basis-52 sm:max-w-xs"}>Stage
          <select aria-label="Stage" className={input} value={activeStage.id} onChange={(event) => setStage(event.target.value)}>
            {diagram.stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}
          </select>
        </label>}
        {mobile && <Button type="button" variant="ghost" className="min-h-11 px-2" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
          <SlidersHorizontal /> Filters{filter && <span className="size-2 rounded-full bg-primary" aria-label="Active" />}
        </Button>}
        <Button type="button" variant="outline" className="ml-auto min-h-11 px-3 md:order-last md:min-h-10" onClick={() => setTree(!tree)}>
          {tree ? "Show Star Chart" : "Show sequence tree"}
        </Button>
        {(!mobile || filtersOpen) && <div className="flex w-full flex-wrap items-end gap-3 md:contents">
          <label className={label + " flex-1 basis-36 sm:max-w-48"}>Status
            <select aria-label="Status" className={input} value={filter} onChange={(event) => setFilter(event.target.value as Status | "")}>
              <option value="">All statuses</option>{Object.entries(statuses).map(([key, value]) => <option value={key} key={key}>{value}</option>)}
            </select>
          </label>
          {tree && <label className={label + " flex-1 basis-40 sm:max-w-xs"}>Jump to sequence
            <select aria-label="Jump to sequence" className={input} value={selectedGroup?.id ?? ""} onChange={(event) => revealSequence(event.target.value)}>
              <option value="">Choose sequence</option>{visible.map((seq) => <option key={seq.id} value={seq.id}>{seq.name}</option>)}
            </select>
          </label>}
        </div>}
      </div>
      {!visible.length ? <p className="py-6 text-center text-sm text-muted-foreground">No shots match this status.</p> : tree ?
        <div className="divide-y rounded-lg border bg-card">{visible.map((seq) => {
          const isOpen = expanded.includes(seq.id);
          const current = selectedGroup?.id === seq.id;
          return <section key={seq.id}>
            <button type="button" ref={current ? chosenSequence : undefined} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium hover:bg-muted"
              aria-expanded={isOpen} onClick={() => select(seq.id)}>
              <span className="min-w-0 break-words">{seq.name}</span>
              <ChevronDown aria-hidden className={`size-4 shrink-0 ${isOpen ? "rotate-180" : ""}`} />
            </button>
            {isOpen && <div className="space-y-3 px-4 pb-4">
              {seq.shots.filter(matches).map((item) => <Fragment key={item.id}>
                <button type="button" aria-expanded={item.id === shot?.id}
                  className="flex min-h-11 w-full flex-wrap items-center justify-between gap-2 rounded-md border bg-background px-3 py-2 text-left text-sm aria-expanded:border-primary"
                  onClick={() => setSelection(item.id === shot?.id ? seq.id : item.id)}>
                  <span className="break-words">{item.name}</span><span className="text-muted-foreground">{statuses[statusFor(item)]}</span>
                </button>
                {current && shot?.id === item.id && inspector}
              </Fragment>)}
              {current && !shot && onChange && inspector}
            </div>}
          </section>;
        })}</div> : <div className={selectedGroup ? "grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]" : ""}>
          <GraphViewport nodes={nodes} edges={edges} selected={selection} onSelect={select} />
          {inspector}
        </div>}
    </>}
    {onChange && <details className={surface + " space-y-3"} open={!diagram.sequences.length || !activeStage}>
      <summary className="cursor-pointer text-sm font-medium">Manage stages and sequences</summary>
      <div className="flex flex-wrap items-end gap-2">
        <label className={label}>New stage <input value={newStage} className={input} maxLength={150} onChange={(e) => setNewStage(e.target.value)} /></label>
        <Button type="button" variant="outline" disabled={!newStage.trim()} onClick={() => { const id = uid(); onChange({ ...diagram, stages: [...diagram.stages, { id, name: newStage.trim() }] }); setStage(id); setNewStage(""); }}><Plus /> Stage</Button>
        <label className={label}>New sequence <input value={newSequence} className={input} maxLength={150} onChange={(e) => setNewSequence(e.target.value)} /></label>
        <Button type="button" variant="outline" disabled={!newSequence.trim()} onClick={() => { const id = uid(); onChange({ ...diagram, sequences: [...diagram.sequences, { id, name: newSequence.trim(), shots: [] }] }); setFilter(""); revealSequence(id); setNewSequence(""); }}><Plus /> Sequence</Button>
      </div>
      {activeStage && <label className={label + " max-w-sm"}>Stage name <input className={input} maxLength={150} value={activeStage.name} onChange={(e) => onChange({ ...diagram, stages: diagram.stages.map((stage) => stage.id === activeStage.id ? { ...stage, name: e.target.value } : stage) })} /></label>}
      {activeStage && <Button type="button" variant="ghost" size="sm" onClick={() => {
        if (!window.confirm("Remove this stage and the statuses recorded for it?")) return;
        onChange({ ...diagram, stages: diagram.stages.filter((stage) => stage.id !== activeStage.id), sequences: diagram.sequences.map((seq) => ({
          ...seq, shots: seq.shots.map((item) => ({ ...item, statuses: Object.fromEntries(Object.entries(item.statuses).filter(([key]) => key !== activeStage.id)) })),
        })) });
      }}>Remove selected stage</Button>}
    </details>}
  </div>;
}

export function Connections({ data, catalog, projectId }: { data: Data; catalog: CatalogItem[]; projectId: string }) {
  const [selected, setSelected] = useState("");
  const [category, setCategory] = useState("all");
  const [list, setList] = useState(false);
  const { nodes, edges } = useMemo(() => {
    type Linked = { id: string; title: string; href: string; kind: Resource["kind"] | "page" | "diagram" };
    const lookup = new Map(catalog.map((item) => [resourceKey(item.reference), item]));
    const archiveByPath = new Map(catalog.filter((item) => item.reference.kind === "content").map((item) => [resourceUrl(item.reference), item]));
    const sources = new Map<string, Linked>();
    const linked = new Map<string, Linked>();
    const links: Edge[] = [];
    const add = (source: Linked, target: Linked) => {
      if (source.id === target.id || links.some((edge) => edge.from === source.id && edge.to === target.id)) return;
      linked.set(source.id, source);
      linked.set(target.id, target);
      links.push({ id: source.id + "→" + target.id, from: source.id, to: target.id, label: "" });
    };
    const entryFor = (entry: CatalogItem): Linked => ({
      id: resourceKey(entry.reference), title: entry.title, href: resourceUrl(entry.reference), kind: entry.reference.kind,
    });
    for (const page of data.pages) {
      const href = `/projects/${projectId}/workspace?view=pages&page=${page.id}`;
      sources.set(href, { id: "page:" + page.id, title: page.title, href, kind: "page" });
    }
    for (const db of data.databases) for (const row of db.records) {
      const ref: Resource = { kind: "record", projectId, databaseId: db.id, recordId: row.id };
      const source = entryFor({ reference: ref, title: row.title, group: db.title });
      for (const value of Object.values(row.cells)) if (Array.isArray(value)) for (const target of value) {
        const entry = lookup.get(resourceKey(target));
        if (entry) add(source, entryFor(entry));
      }
    }
    for (const page of data.pages) for (const section of page.layout.sections) for (const block of section.blocks) {
      if (block.type !== "button") continue;
      const source = sources.get(`/projects/${projectId}/workspace?view=pages&page=${page.id}`);
      const archive = archiveByPath.get(block.url);
      const target = sources.get(block.url) ?? (archive ? entryFor(archive) : undefined);
      if (source && target) add(source, target);
    }
    for (const diagram of data.diagrams) if (diagram.kind === "flow") {
      const source: Linked = { id: "diagram:" + diagram.id, title: diagram.title, href: `/projects/${projectId}/workspace?view=diagrams&diagram=${diagram.id}`, kind: "diagram" };
      for (const node of diagram.nodes) {
        const target = node.resource ? lookup.get(resourceKey(node.resource)) : undefined;
        if (target) add(source, entryFor(target));
      }
    }
    return { nodes: [...linked.values()], edges: links };
  }, [data, catalog, projectId]);
  const lookup = new Map(nodes.map((node) => [node.id, node]));
  const touching = edges.filter((edge) => edge.from === selected || edge.to === selected);
  const filterNodes = nodes.filter((node) => (category === "all" || node.kind === category) && (!selected || node.id === selected || touching.some((edge) => edge.from === node.id || edge.to === node.id)));
  const positions = filterNodes.map((node, index) => ({ id: node.id, label: node.title, x: 26 + index % 5 * 185, y: 26 + Math.floor(index / 5) * 96 }));
  return <div className="space-y-4">
    <div className="flex flex-wrap items-end gap-2">
      <label className={label}>Focus <select aria-label="Focus" className={input} value={selected} onChange={(e) => setSelected(e.target.value)}>
        <option value="">All linked items</option>{nodes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select></label>
      <label className={label}>Type <select aria-label="Type" className={input} value={category} onChange={(e) => setCategory(e.target.value)}><option value="all">All</option><option value="record">Records</option><option value="task">Tasks</option><option value="content">Archive</option><option value="page">Pages</option><option value="diagram">Diagrams</option></select></label>
      <Button type="button" variant="outline" onClick={() => setList(!list)}>{list ? "Show graph" : "Show connection list"}</Button>
    </div>
    {!nodes.length && <p className="text-sm text-muted-foreground">Link a page, diagram, or database record to see it here.</p>}
    {!list && nodes.length > 0 && <GraphViewport nodes={positions} edges={edges} selected={selected} onSelect={setSelected} />}
    {(list || selected) && <div className="grid gap-2 sm:grid-cols-2">
      {(selected ? touching : edges).map((edge) => {
        const from = lookup.get(edge.from), to = lookup.get(edge.to);
        return from && to && <div className={surface + " flex flex-wrap gap-2 break-words text-sm"} key={edge.id}>
          <Link className="text-primary underline" to={from.href}>{from.title}</Link>
          <span>{edge.to === selected ? "links here" : "→"}</span>
          <Link className="text-primary underline" to={to.href}>{to.title}</Link>
        </div>;
      })}
    </div>}
  </div>;
}

export function Diagrams({ projectId, data, catalog, onChange, action, initialId }: {
  projectId: string; data: Data; catalog: CatalogItem[]; onChange?: (items: Diagram[]) => void; action?: (diagram: Diagram) => React.ReactNode; initialId?: string;
}) {
  const [selected, setSelected] = useState(initialId ?? "");
  const diagram = data.diagrams.find((item) => item.id === selected) ?? data.diagrams[0];
  const replace = (next: Diagram) => onChange?.(data.diagrams.map((item) => item.id === next.id ? next : item));
  function create(kind: Diagram["kind"]) {
    const id = uid();
    const draft: Diagram = kind === "flow" ? { id, title: "Flowchart", kind, nodes: [], edges: [] }
      : kind === "star" ? { id, title: "Star Chart", kind, stages: [], sequences: [] }
      : { id, title: "Connection Graph", kind };
    onChange?.([...data.diagrams, draft]);
    setSelected(id);
  }
  const publishing = diagram && action?.(diagram);
  return <div className="space-y-4">
    <div className="flex flex-wrap items-end gap-3">
      {diagram && <label className={label + " flex-1 basis-40 sm:max-w-sm"}>Diagram <select aria-label="Diagram" className={input} value={diagram.id} onChange={(e) => setSelected(e.target.value)}>{data.diagrams.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>}
      {onChange && <ActionPicker label="New diagram" primary={!diagram} actions={[
        { title: "Flowchart", icon: Workflow, run: () => create("flow") },
        { title: "Star Chart", icon: Star, run: () => create("star") },
        { title: "Connection graph", icon: Network, run: () => create("connections") },
      ]}><Plus className={diagram ? "hidden sm:inline" : ""} /> <span>New<span className={diagram ? "hidden sm:inline" : ""}> diagram</span></span></ActionPicker>}
    </div>
    {!diagram && <p className="py-6 text-center text-sm text-muted-foreground">No diagrams yet.</p>}
    {diagram && <div className="space-y-4" key={diagram.id}>
      {onChange && <details className="border-b pb-2">
        <summary className="cursor-pointer py-2.5 text-sm font-medium">{publishing ? "Diagram settings & publishing" : "Diagram settings"}</summary>
        <div className="flex flex-wrap items-end gap-3 py-2">
          <label className={label + " flex-1 basis-60 sm:max-w-sm"}>Title <input className={input} maxLength={150} value={diagram.title} onChange={(e) => replace({ ...diagram, title: e.target.value })} /></label>
          {publishing}
          <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => {
            if (window.confirm("Remove this diagram from the draft?")) onChange(data.diagrams.filter((item) => item.id !== diagram.id));
          }}>Remove diagram</Button>
        </div>
      </details>}
      {diagram.kind === "flow" && <FlowEditor diagram={diagram} catalog={catalog} onChange={onChange ? replace : undefined} />}
      {diagram.kind === "star" && <StarEditor diagram={diagram} tasks={data.tasks} onChange={onChange ? replace : undefined} />}
      {diagram.kind === "connections" && <Connections data={data} catalog={catalog} projectId={projectId} />}
    </div>}
  </div>;
}
