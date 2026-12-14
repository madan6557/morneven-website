import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, List, Columns3, SlidersHorizontal, CalendarDays, ChevronRight, CircleCheck, Circle, CircleAlert, CircleDashed, CircleOff } from "lucide-react";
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
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [owner, setOwner] = useState("");
  const [active, setActive] = useState<WorkItem | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(() => focusId ? items.find((item) => item.id === focusId) ?? null : null);
  const open = active ?? selected;
  const itemsById = new Map(items.map((item) => [item.id, item]));
  const visible = items.filter((item) => (!owner || item.assignee === owner) && item.title.toLowerCase().includes(filter.trim().toLowerCase()));
  const percent = progress(items);
  const hasFilters = Boolean(filter || owner);
  const editing = Boolean(open && itemsById.has(open.id));
  const assigned = [...new Set([...people, ...items.map((item) => item.assignee).filter(Boolean)])];
  const patch = (next: Partial<WorkItem>) => setActive(open ? { ...open, ...next } : null);
  const close = () => { setActive(null); setSelected(null); setError(""); };

  function apply() {
    if (!open || !onChange) return;
    if (!open.title.trim()) return setError("Enter a task title.");
    if (open.start && open.due && open.start > open.due) return setError("Due date can’t be before the start date.");
    onChange(itemsById.has(open.id) ? items.map((item) => item.id === open.id ? { ...open, title: open.title.trim() } : item) : [...items, { ...open, title: open.title.trim() }]);
    close();
  }

  function renderItem(item: WorkItem) {
    const StatusIcon = { done: CircleCheck, blocked: CircleAlert, canceled: CircleOff, todo: Circle,
      finalizing: CircleDashed, in_progress: CircleDashed, review: CircleDashed }[item.status];
    const details = item.parentId || item.kind === "milestone" || item.assignee || item.due || item.priority !== "normal";
    return <button type="button" key={item.id} onClick={() => { setSelected(item); setActive(null); }}
      className={`flex min-w-0 items-center gap-3 px-4 py-4 text-left hover:bg-muted focus-visible:z-10 ${view === "board" ? "rounded-md border bg-background" : "first:rounded-t-lg last:rounded-b-lg"}`}>
      <span className={`flex min-w-0 flex-1 flex-col gap-2 ${view === "list" ? "sm:flex-row sm:items-center sm:gap-6" : ""}`}>
        <span className="min-w-0 flex-1">
          <span className="block break-words font-medium leading-snug">{item.title}</span>
          {details && <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {item.parentId && <span>↳ {itemsById.get(item.parentId)?.title}</span>}
            {item.kind === "milestone" && <span>Milestone</span>}
            {item.assignee && <span>{item.assignee}</span>}
            {item.due && <time className="inline-flex items-center gap-1.5" dateTime={item.due}><CalendarDays className="size-3.5" aria-hidden />{item.due}</time>}
            {item.priority !== "normal" && <span className="capitalize">{item.priority} priority</span>}
          </span>}
        </span>
        {view === "list" && <span className="flex shrink-0 items-center gap-2 text-sm sm:w-32">
          <StatusIcon aria-hidden className={`size-4 ${item.status === "blocked" ? "text-destructive" : item.status === "done" ? "text-success" : "text-muted-foreground"}`} />
          {statuses[item.status]}
        </span>}
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </button>;
  }
  return <div className="space-y-4 sm:space-y-5">
    <div className="flex flex-wrap items-center gap-4 sm:gap-8">
      {items.length > 0 && <div className="min-w-0 flex-1 basis-36 space-y-2">
        <div className="flex items-center justify-between gap-2 text-sm font-medium"><span>{items.length} {items.length === 1 ? "task" : "tasks"}</span><span className="tabular-nums">{percent}% done</span></div>
        <progress className="workspace-progress" aria-label="Task completion" value={percent} max={100} />
      </div>}
      {onChange && <Button type="button" className="min-h-11 px-3" onClick={() => setActive(blank())}><Plus /> New task</Button>}
    </div>
    {items.length > 0 && <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Task view" className="inline-flex rounded-lg bg-muted p-1">
          <Button type="button" size="sm" className="min-h-10 px-2.5" aria-pressed={view === "list"} variant={view === "list" ? "outline" : "ghost"} onClick={() => setView("list")}><List /> List</Button>
          <Button type="button" size="sm" className="min-h-10 px-2.5" aria-pressed={view === "board"} variant={view === "board" ? "outline" : "ghost"} onClick={() => setView("board")}><Columns3 /> Board</Button>
        </div>
        <Button type="button" variant="ghost" className="min-h-11 px-2" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
          <SlidersHorizontal /> Filters{hasFilters && <span className="size-2 rounded-full bg-primary" aria-label="Active" />}
        </Button>
      </div>
      {filtersOpen && <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3">
        <input type="search" className={input + " flex-1 basis-52"} placeholder="Find tasks" aria-label="Find tasks" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <select aria-label="Filter by assignee" className={input + " flex-1 basis-48"} value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="">All assignees</option>{assigned.map((person) => <option key={person}>{person}</option>)}
        </select>
        {hasFilters && <Button type="button" variant="ghost" onClick={() => { setFilter(""); setOwner(""); }}>Clear filters</Button>}
      </div>}
    </>}
    {visible.length === 0 ? <div className="space-y-3 py-8 text-center">
      <p className="text-sm text-muted-foreground">{items.length ? "No matching tasks." : "No tasks yet."}</p>
      {items.length > 0 && !filtersOpen && <Button type="button" variant="outline" onClick={() => { setFilter(""); setOwner(""); }}>Clear filters</Button>}
    </div> : view === "list" ? <div className="grid divide-y rounded-lg border bg-card">{visible.map(renderItem)}</div> :
      <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {(Object.keys(statuses) as Status[]).map((status) => {
          const group = visible.filter((item) => item.status === status);
          return group.length > 0 && <section className={surface + " grid gap-3"} key={status}>
            <h3 className="flex justify-between gap-2 text-sm font-semibold">{statuses[status]} <span className="font-normal text-muted-foreground">{group.length}</span></h3>
            {group.map(renderItem)}
          </section>;
        })}
      </div>}
    <Dialog open={Boolean(open)} onOpenChange={(state) => { if (!state) close(); }}>
      {open && <DialogContent className="max-w-xl [overflow-wrap:anywhere]">
        <DialogHeader>
          <DialogTitle>{editing ? onChange ? "Edit task" : "Task details" : "New task"}</DialogTitle>
          <DialogDescription className="sr-only">{open.kind === "milestone" ? "Milestone" : "Project task"}</DialogDescription>
        </DialogHeader>
        <form className="min-w-0 space-y-3" onSubmit={(event) => { event.preventDefault(); apply(); }}>
          <fieldset disabled={!onChange} className="grid min-w-0 gap-3">
            <label className={label}>Title <input className={input} value={open.title} maxLength={150}
              aria-invalid={!!error && !open.title.trim()} onChange={(e) => { setError(""); patch({ title: e.target.value }); }} /></label>
            <div className="grid min-w-0 gap-3 min-[400px]:grid-cols-2">
              <label className={label}>Status <select className={input} value={open.status} onChange={(e) => patch({ status: e.target.value as Status })}>{Object.entries(statuses).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
              <label className={label}>Due <input type="date" className={input} value={open.due} onChange={(e) => { setError(""); patch({ due: e.target.value }); }} /></label>
              <label className={label + " min-[400px]:col-span-2"}>Assignee <select className={input} value={open.assignee} onChange={(e) => patch({ assignee: e.target.value })}>
                <option value="">Unassigned</option>{[...new Set([...people, ...(open.assignee ? [open.assignee] : [])])].map((person) => <option key={person}>{person}</option>)}
              </select></label>
            </div>
            {(open.status === "blocked" || selected?.blockers) && <label className={label}>Blockers <textarea className={input} rows={2} value={open.blockers} onChange={(e) => patch({ blockers: e.target.value })} /></label>}
            <details className="min-w-0 border-t" open={!!(selected?.start || selected?.notes || selected?.parentId || selected?.dependsOn.length || selected?.kind === "milestone" || (selected && selected.priority !== "normal") || selected?.blockers)}>
              <summary className="cursor-pointer py-3 text-sm font-medium">More details</summary>
              <div className="grid min-w-0 gap-4">
                <div className="grid min-w-0 gap-3 min-[400px]:grid-cols-2">
                  <label className={label}>Type <select className={input} value={open.kind} onChange={(e) => patch({ kind: e.target.value as WorkItem["kind"] })}><option value="task">Task</option><option value="milestone">Milestone</option></select></label>
                  <label className={label}>Starts <input type="date" className={input} value={open.start} onChange={(e) => { setError(""); patch({ start: e.target.value }); }} /></label>
                </div>
                <label className={label}>Priority <select className={input} value={open.priority} onChange={(e) => patch({ priority: e.target.value as WorkItem["priority"] })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
                <label className={label}>Notes <textarea className={input} rows={2} value={open.notes} onChange={(e) => patch({ notes: e.target.value })} /></label>
                {open.status !== "blocked" && !selected?.blockers && <label className={label}>Blockers <textarea className={input} rows={2} value={open.blockers} onChange={(e) => patch({ blockers: e.target.value })} /></label>}
                {items.some((item) => item.id !== open.id) && <>
                  <label className={label}>Parent task <select className={input} value={open.parentId ?? ""} onChange={(e) => patch({ parentId: e.target.value || null })}>
                    <option value="">None</option>{items.filter((item) => item.id !== open.id).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                  </select></label>
                  <fieldset className="max-h-40 min-w-0 space-y-1 overflow-y-auto rounded-md border px-3 pb-2">
                    <legend className="text-sm font-medium">Depends on</legend>
                    {items.filter((item) => item.id !== open.id).map((item) => <label className="flex min-h-10 items-center gap-3 text-sm [overflow-wrap:anywhere]" key={item.id}>
                      <input className="size-4 shrink-0 accent-primary" type="checkbox" checked={open.dependsOn.includes(item.id)} onChange={(e) => patch({ dependsOn: e.target.checked ? [...open.dependsOn, item.id] : open.dependsOn.filter((id) => id !== item.id) })} /> {item.title}
                    </label>)}
                  </fieldset>
                </>}
              </div>
            </details>
          </fieldset>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {onChange && <DialogFooter className="flex-row flex-wrap justify-end">
            {editing && <Button type="button" variant="ghost" className="mr-auto px-2 text-destructive" onClick={() => {
              if (!window.confirm("Remove this task from the draft?")) return;
              onChange(items.filter((item) => item.id !== open.id).map((item) => ({ ...item, parentId: item.parentId === open.id ? null : item.parentId, dependsOn: item.dependsOn.filter((id) => id !== open.id) })));
              close();
            }}>Remove</Button>}
            <Button type="button" variant="outline" className="min-h-11 px-3" onClick={close}>Cancel</Button>
            <Button type="submit" className="min-h-11 px-3">{editing ? "Apply" : "Add task"}</Button>
          </DialogFooter>}
        </form>
      </DialogContent>}
    </Dialog>
    {focusId && !itemsById.has(focusId) && <Link to="?view=tasks" className="text-sm text-muted-foreground">Task unavailable. Show all tasks.</Link>}
  </div>;
}
