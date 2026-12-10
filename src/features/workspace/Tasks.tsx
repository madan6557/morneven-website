import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, List, Columns3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { input, label, surface } from "./LayoutRenderer";
import { statuses, uid, type Status, type WorkItem, progress } from "./types";

const blank = (): WorkItem => ({
  id: uid(), title: "", kind: "task", parentId: null, status: "todo", priority: "normal",
  assignee: "", start: "", due: "", blockers: "", notes: "", dependsOn: [], completedOn: "",
});
export function Tasks({ items, people, onChange, focusId }: { items: WorkItem[]; people: string[]; onChange?: (items: WorkItem[]) => void; focusId?: string }) {
  const [view, setView] = useState<"list" | "board">("list");
  const [filter, setFilter] = useState("");
  const [owner, setOwner] = useState("");
  const [active, setActive] = useState<WorkItem | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(() => focusId ? items.find((item) => item.id === focusId) ?? null : null);
  const open = active ?? selected;
  const itemsById = new Map(items.map((item) => [item.id, item]));
  const visible = items.filter((item) => (!owner || item.assignee === owner) && item.title.toLowerCase().includes(filter.toLowerCase()));
  const percent = progress(items);
  const patch = (next: Partial<WorkItem>) => setActive(open ? { ...open, ...next } : null);
  const close = () => { setActive(null); setSelected(null); setError(""); };

  function apply() {
    if (!open || !onChange) return;
    if (!open.title.trim()) return setError("Enter a task title.");
    if (open.start && open.due && open.start > open.due) return setError("Due date must follow the start date.");
    onChange(itemsById.has(open.id) ? items.map((item) => item.id === open.id ? { ...open, title: open.title.trim() } : item) : [...items, { ...open, title: open.title.trim() }]);
    close();
  }

  function renderItem(item: WorkItem) {
    return <button type="button" key={item.id} onClick={() => { setSelected(item); setActive(null); }}
      className="min-w-0 rounded-md border bg-background p-3 text-left hover:border-primary/60">
      <span className="block break-words font-medium">{item.title}</span>
      {item.parentId && <span className="block break-words text-xs text-muted-foreground">↳ {itemsById.get(item.parentId)?.title}</span>}
      <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className={item.status === "blocked" ? "text-destructive" : ""}>{statuses[item.status]}</span>
        {item.kind === "milestone" && <span>Milestone</span>}
        {item.assignee && <span>{item.assignee}</span>}
        {item.due && <time dateTime={item.due}>{item.due}</time>}
        {item.priority !== "normal" && <span className="capitalize">{item.priority} priority</span>}
      </span>
    </button>;
  }
  return <div className="space-y-4">
    <div className={surface + " space-y-2"}>
      <div className="flex items-center justify-between gap-2 text-sm font-medium"><span>Task completion</span><span>{percent}%</span></div>
      <progress className="workspace-progress" aria-label="Task completion" value={percent} max={100} />
    </div>
    <div className="flex flex-wrap items-end gap-2">
      <input type="search" className={input + " max-w-xs"} placeholder="Find tasks" aria-label="Find tasks" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <select aria-label="Filter by assignee" className={input + " w-auto max-w-full"} value={owner} onChange={(e) => setOwner(e.target.value)}>
        <option value="">All assignees</option>{people.map((person) => <option key={person}>{person}</option>)}
      </select>
      <Button type="button" size="sm" variant={view === "list" ? "default" : "outline"} onClick={() => setView("list")}><List /> List</Button>
      <Button type="button" size="sm" variant={view === "board" ? "default" : "outline"} onClick={() => setView("board")}><Columns3 /> Board</Button>
      {onChange && <Button type="button" size="sm" className="sm:ml-auto" onClick={() => setActive(blank())}><Plus /> New task</Button>}
    </div>
    {visible.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">{items.length ? "No matching tasks." : "No tasks yet."}</p>}
    {view === "list" ? <div className="grid gap-2 sm:grid-cols-2">{visible.map(renderItem)}</div> :
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(Object.keys(statuses) as Status[]).map((status) => <section className={surface + " grid content-start gap-2"} key={status}>
          <h3 className="text-sm font-semibold">{statuses[status]}</h3>
          {visible.filter((item) => item.status === status).map(renderItem)}
        </section>)}
      </div>}
    <Dialog open={Boolean(open)} onOpenChange={(state) => { if (!state) close(); }}>
      {open && <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>{itemsById.has(open.id) ? open.title : "New task"}</DialogTitle>
          <DialogDescription>{open.kind === "milestone" ? "Milestone" : "Project task"}</DialogDescription>
        </DialogHeader>
        <fieldset disabled={!onChange} className="grid gap-3">
          <label className={label}>Title <input className={input} value={open.title} maxLength={150} onChange={(e) => patch({ title: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className={label}>Type <select className={input} value={open.kind} onChange={(e) => patch({ kind: e.target.value as WorkItem["kind"] })}><option value="task">Task</option><option value="milestone">Milestone</option></select></label>
            <label className={label}>Status <select className={input} value={open.status} onChange={(e) => patch({ status: e.target.value as Status })}>{Object.entries(statuses).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
            <label className={label}>Priority <select className={input} value={open.priority} onChange={(e) => patch({ priority: e.target.value as WorkItem["priority"] })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
            <label className={label}>Assignee <select className={input} value={open.assignee} onChange={(e) => patch({ assignee: e.target.value })}>
              <option value="">Unassigned</option>{[...new Set([...people, ...(open.assignee ? [open.assignee] : [])])].map((person) => <option key={person}>{person}</option>)}
            </select></label>
            <label className={label}>Starts <input type="date" className={input} value={open.start} onChange={(e) => patch({ start: e.target.value })} /></label>
            <label className={label}>Due <input type="date" className={input} value={open.due} onChange={(e) => patch({ due: e.target.value })} /></label>
          </div>
          <label className={label}>Parent task <select className={input} value={open.parentId ?? ""} onChange={(e) => patch({ parentId: e.target.value || null })}>
            <option value="">None</option>{items.filter((item) => item.id !== open.id).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select></label>
          {items.length > 1 && <fieldset className="max-h-32 space-y-2 overflow-y-auto rounded-md border px-3 pb-3">
            <legend className="text-sm font-medium">Depends on</legend>
            {items.filter((item) => item.id !== open.id).map((item) => <label className="flex items-start gap-2 text-sm" key={item.id}>
              <input type="checkbox" checked={open.dependsOn.includes(item.id)} onChange={(e) => patch({ dependsOn: e.target.checked ? [...open.dependsOn, item.id] : open.dependsOn.filter((id) => id !== item.id) })} /> {item.title}
            </label>)}
          </fieldset>}
          <label className={label}>Notes <textarea className={input} rows={2} value={open.notes} onChange={(e) => patch({ notes: e.target.value })} /></label>
          <label className={label}>Blockers <textarea className={input} rows={2} value={open.blockers} onChange={(e) => patch({ blockers: e.target.value })} /></label>
        </fieldset>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {onChange && <DialogFooter>
          {itemsById.has(open.id) && <Button type="button" variant="ghost" onClick={() => {
            if (!window.confirm("Remove this task from the draft?")) return;
            onChange(items.filter((item) => item.id !== open.id).map((item) => ({ ...item, parentId: item.parentId === open.id ? null : item.parentId, dependsOn: item.dependsOn.filter((id) => id !== open.id) })));
            close();
          }}>Remove</Button>}
          <Button type="button" variant="outline" onClick={close}>Cancel</Button>
          <Button type="button" onClick={apply}>Apply</Button>
        </DialogFooter>}
      </DialogContent>}
    </Dialog>
    {focusId && !itemsById.has(focusId) && <Link to="?view=tasks" className="text-sm text-muted-foreground">Task unavailable. Show all tasks.</Link>}
  </div>;
}
