import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Columns3, Plus, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ActionPicker } from "./EditorControls";
import { input, label, surface } from "./LayoutRenderer";
import { resourceKey, resourceUrl, statuses, uid, type Calculation, type CatalogItem, type Cell, type Database, type Field, type FieldKind, type RecordRow, type Resource, type View, type ViewKind, type WorkItem } from "./types";

const fieldKinds: FieldKind[] = ["text", "number", "date", "select", "checkbox", "relation", "rollup", "formula"];
const viewKinds: ViewKind[] = ["table", "board", "list", "calendar", "timeline", "gallery"];
const newView = (kind: ViewKind): View => ({ id: uid(), title: kind[0].toUpperCase() + kind.slice(1), kind, direction: "asc", filterValue: "" });
const numeric = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : null;

export function RelationPicker({ value, catalog, onChange, multiple = true }: { value: Resource[]; catalog: CatalogItem[]; onChange: (value: Resource[]) => void; multiple?: boolean }) {
  const [query, setQuery] = useState("");
  const selected = new Map(value.map((ref) => [resourceKey(ref), ref]));
  const labels = new Map(catalog.map((item) => [resourceKey(item.reference), item.title]));
  const findings = catalog.filter((item) => !selected.has(resourceKey(item.reference)) && (item.title + " " + item.group).toLowerCase().includes(query.toLowerCase())).slice(0, 30);
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2">{value.map((ref) => <Button key={resourceKey(ref)} type="button" size="sm" variant="outline" className="h-auto min-h-10 max-w-full whitespace-normal [overflow-wrap:anywhere]" onClick={() => onChange(value.filter((item) => resourceKey(item) !== resourceKey(ref)))}>{labels.get(resourceKey(ref)) ?? "Unavailable"} ×</Button>)}</div>
    <input type="search" className={input} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search related items" aria-label="Search related items" />
    <select className={input} value="" aria-label="Add a relation" onChange={(event) => {
      const match = findings.find((item) => resourceKey(item.reference) === event.target.value);
      if (match) onChange(multiple ? [...value, match.reference] : [match.reference]);
    }}>
      <option value="">Choose related item</option>
      {findings.map((item) => <option key={resourceKey(item.reference)} value={resourceKey(item.reference)}>{item.title} · {item.group}</option>)}
    </select>
  </div>;
}

function valueFor(field: Field, row: RecordRow, catalog: Map<string, CatalogItem>): Cell | undefined {
  if (field.kind === "formula") {
    const left = numeric(row.cells[field.source ?? ""]);
    const right = numeric(row.cells[field.right ?? ""]);
    if (left === null || right === null) return undefined;
    switch (field.calculation) {
      case "add": return left + right;
      case "subtract": return left - right;
      case "multiply": return left * right;
      case "divide": return right ? left / right : undefined;
      default: return undefined;
    }
  }
  if (field.kind === "rollup") {
    const related = row.cells[field.source ?? ""];
    if (!Array.isArray(related)) return field.calculation === "count" ? 0 : undefined;
    const available = related.flatMap((ref) => { const entry = catalog.get(resourceKey(ref)); return entry ? [entry] : []; });
    if (field.calculation === "count") return available.length;
    const raw = available.map((entry) => entry.values?.[field.targetField ?? "done"]);
    if (field.calculation === "percent") {
      const flags = raw.filter((value) => typeof value === "boolean");
      return flags.length ? Math.round(100 * flags.filter(Boolean).length / flags.length) + "%" : undefined;
    }
    const numbers = raw.filter((value): value is number => typeof value === "number");
    const sum = numbers.reduce((total, value) => total + value, 0);
    return field.calculation === "average" ? numbers.length ? sum / numbers.length : undefined : sum;
  }
  return row.cells[field.id];
}

function textFor(value: Cell | undefined, catalog: Map<string, CatalogItem>) {
  if (Array.isArray(value)) return value.flatMap((ref) => catalog.get(resourceKey(ref))?.title ?? []).join(", ");
  if (typeof value === "number") return Number.isFinite(value) ? Number(value.toFixed(3)).toString() : "";
  return value === undefined ? "" : typeof value === "boolean" ? value ? "Yes" : "No" : value;
}

function Value({ value, catalog }: { value: Cell | undefined; catalog: Map<string, CatalogItem> }) {
  if (!Array.isArray(value)) return <>{textFor(value, catalog) || "—"}</>;
  const links = value.flatMap((ref) => {
    const entry = catalog.get(resourceKey(ref));
    return entry ? [{ ref, title: entry.title }] : [];
  });
  return links.length ? <ul className="flex flex-wrap gap-2">
    {links.map(({ ref, title }) => <li key={resourceKey(ref)}><Link className="break-words text-primary underline underline-offset-2" to={resourceUrl(ref)}>{title}</Link></li>)}
  </ul> : <>—</>;
}

function FieldInput({ field, value, catalog, onChange }: { field: Field; value: Cell | undefined; catalog: CatalogItem[]; onChange: (value: Cell | undefined) => void }) {
  if (field.kind === "relation") return <div className="space-y-1"><span className="text-sm font-medium">{field.name}</span><RelationPicker catalog={catalog} value={Array.isArray(value) ? value : []} onChange={onChange} multiple={field.multiple !== false} /></div>;
  if (field.kind === "checkbox") return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} /> {field.name}</label>;
  if (field.kind === "select") return <label className={label}>{field.name}<select className={input} value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value || undefined)}><option value="">None</option>{field.options.map((option) => <option key={option}>{option}</option>)}</select></label>;
  if (field.kind === "formula" || field.kind === "rollup") return null;
  return <label className={label}>{field.name}<input className={input} type={field.kind} maxLength={4000} step="any" value={typeof value === "string" || typeof value === "number" ? value : ""} onChange={(e) => onChange(e.target.value === "" ? undefined : field.kind === "number" ? e.target.valueAsNumber : e.target.value)} /></label>;
}

function ViewSettings({ view, fields, remove, onChange }: { view: View; fields: Field[]; remove?: () => void; onChange: (entry: View) => void }) {
  function selector(title: string, key: "groupBy" | "dateField" | "endDateField" | "sortField" | "filterField", options: Field[]) {
    return <label className={label}>{title}<select className={input} value={view[key] ?? ""} onChange={(e) => onChange({ ...view, [key]: e.target.value || undefined })}>
      <option value="">None</option>{options.map((field) => <option value={field.id} key={field.id}>{field.name}</option>)}
    </select></label>;
  }
  const dates = fields.filter((field) => field.kind === "date");
  return <details className="border-b pb-2">
    <summary className="cursor-pointer py-2.5 text-sm font-medium">View options{view.filterField && view.filterValue && " · Filtered"}</summary>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <label className={label}>View name <input className={input} maxLength={150} value={view.title} onChange={(e) => onChange({ ...view, title: e.target.value })} /></label>
      <label className={label}>Display <select className={input} value={view.kind} onChange={(e) => onChange({ ...view, kind: e.target.value as ViewKind })}>{viewKinds.map((kind) => <option key={kind}>{kind}</option>)}</select></label>
      {view.kind === "board" && selector("Group by", "groupBy", fields)}
      {["calendar", "timeline"].includes(view.kind) && selector(view.kind === "timeline" ? "Start date" : "Date", "dateField", dates)}
      {view.kind === "timeline" && selector("End date", "endDateField", dates)}
      {selector("Sort by", "sortField", fields)}
      <label className={label}>Order <select className={input} value={view.direction} onChange={(e) => onChange({ ...view, direction: e.target.value as View["direction"] })}><option value="asc">Ascending</option><option value="desc">Descending</option></select></label>
      {selector("Filter by", "filterField", fields)}
      {view.filterField && <label className={label}>Contains <input className={input} value={view.filterValue} maxLength={100} onChange={(e) => onChange({ ...view, filterValue: e.target.value })} /></label>}
    </div>
    {remove && <Button type="button" variant="ghost" size="sm" className="mt-2 text-destructive" onClick={remove}>Remove view</Button>}
  </details>;
}

function CalendarView({ records, dateFor, open }: { records: RecordRow[]; dateFor: (row: RecordRow) => string; open: (row: RecordRow) => void }) {
  const [month, setMonth] = useState(() => new Date((records.find((record) => dateFor(record)) ? dateFor(records.find((record) => dateFor(record))!) : new Date().toISOString().slice(0, 10)) + "T00:00:00Z"));
  const year = month.getUTCFullYear();
  const index = month.getUTCMonth();
  const days = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, index, 1)).getUTCDay();
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="font-semibold">{month.toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" })}</h4>
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setMonth(new Date(Date.UTC(year, index - 1, 1)))}>Previous</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setMonth(new Date(Date.UTC(year, index + 1, 1)))}>Next</Button>
      </div>
    </div>
    <div className="hidden grid-cols-7 gap-1 md:grid">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span key={day} className="p-2 text-xs font-semibold">{day}</span>)}</div>
    <div className="grid gap-1 md:grid-cols-7">
      {Array.from({ length: firstWeekday }, (_, i) => <span key={i} className="hidden md:block" />)}
      {Array.from({ length: days }, (_, i) => {
        const date = new Date(Date.UTC(year, index, i + 1)).toISOString().slice(0, 10);
        const entries = records.filter((row) => dateFor(row) === date);
        return <div key={date} className={`${entries.length ? "" : "hidden md:block"} min-w-0 rounded-md border bg-card p-1.5 md:min-h-14`}>
          <time className="block text-xs text-muted-foreground" dateTime={date}>{i + 1}</time>
          {entries.map((row) => <button type="button" key={row.id} className="w-full break-words rounded bg-primary/10 px-1 py-1 text-left text-xs text-foreground" onClick={() => open(row)}>{row.title}</button>)}
        </div>;
      })}
    </div>
  </div>;
}

function TableView({ db, rows, catalog, open }: { db: Database; rows: RecordRow[]; catalog: Map<string, CatalogItem>; open: (row: RecordRow) => void }) {
  return <div className="workspace-table">
    <div className="workspace-table-grid overflow-x-auto rounded-lg border">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted"><tr><th scope="col" className="min-w-40 p-3">Name</th>{db.fields.map((field) => <th className="min-w-28 p-3" scope="col" key={field.id}>{field.name}</th>)}</tr></thead>
        <tbody className="divide-y divide-border">{rows.map((row) => <tr className="bg-card align-top" key={row.id}>
          <th scope="row" className="p-3 font-medium"><button type="button" onClick={() => open(row)} className="max-w-64 break-words text-left hover:underline">{row.title}</button></th>
          {db.fields.map((field) => <td className="max-w-72 break-words p-3" key={field.id}><Value value={valueFor(field, row, catalog)} catalog={catalog} /></td>)}
        </tr>)}</tbody>
      </table>
    </div>
    <div className="workspace-table-cards space-y-2">{rows.map((row) => <article key={row.id} className={surface + " space-y-2"}>
      <button type="button" className="flex min-h-10 w-full items-center justify-between gap-3 break-words text-left font-semibold hover:underline" onClick={() => open(row)}>
        {row.title}<ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </button>
      <dl className="grid gap-2 text-sm">{db.fields.filter((field) => textFor(valueFor(field, row, catalog), catalog)).slice(0, 3).map((field) => <div className="grid grid-cols-2 gap-2 break-words" key={field.id}><dt className="text-muted-foreground">{field.name}</dt><dd><Value value={valueFor(field, row, catalog)} catalog={catalog} /></dd></div>)}</dl>
    </article>)}</div>
  </div>;
}

export function Databases({ data, tasks, catalog, onChange, projectId, initialId, initialRecord }: {
  data: Database[]; tasks: WorkItem[]; catalog: CatalogItem[]; onChange?: (next: Database[]) => void; projectId: string; initialId?: string; initialRecord?: string;
}) {
  const [selected, setSelected] = useState(initialId ?? "tasks");
  const [viewId, setViewId] = useState("");
  const [editing, setEditing] = useState<RecordRow | null>(() => data.find((db) => db.id === initialId)?.records.find((row) => row.id === initialRecord) ?? null);
  const [search, setSearch] = useState("");
  const builtIn = useMemo<Database>(() => ({
    id: "tasks", title: "Project tasks", fields: [
      { id: "status", name: "Status", kind: "select", options: [] },
      { id: "due", name: "Due", kind: "date", options: [] },
      { id: "start", name: "Start", kind: "date", options: [] },
      { id: "assignee", name: "Assignee", kind: "text", options: [] },
    ],
    views: viewKinds.map((kind) => ({ ...newView(kind), id: kind, groupBy: "status", dateField: kind === "timeline" ? "start" : "due", endDateField: "due" })),
    records: tasks.map((task) => ({ id: task.id, title: task.title, cells: { status: statuses[task.status], due: task.due, start: task.start, assignee: task.assignee } })),
  }), [tasks]);
  const db = (selected === "tasks" ? builtIn : data.find((entry) => entry.id === selected)) ?? builtIn;
  const edit = db.id !== "tasks" && onChange;
  const index = useMemo(() => new Map(catalog.map((item) => [resourceKey(item.reference), item])), [catalog]);
  const view = db.views.find((item) => item.id === viewId) ?? db.views[0];
  const get = (row: RecordRow, fieldId?: string) => {
    const field = db.fields.find((item) => item.id === fieldId);
    return field ? textFor(valueFor(field, row, index), index) : "";
  };
  const rows = db.records.filter((row) => row.title.toLowerCase().includes(search.toLowerCase()) && (!view.filterField || get(row, view.filterField).toLowerCase().includes(view.filterValue.toLowerCase())))
    .sort((a, b) => (view.sortField ? get(a, view.sortField).localeCompare(get(b, view.sortField), undefined, { numeric: true }) : a.title.localeCompare(b.title)) * (view.direction === "desc" ? -1 : 1));
  const replace = (next: Database) => onChange?.(data.map((item) => item.id === db.id ? next : item));
  const open = (row: RecordRow) => setEditing(row);
  const groups = [...new Set(rows.map((row) => get(row, view.groupBy) || "Unassigned"))];
  const addDatabase = (template: boolean) => {
    const firstView = newView(template ? "board" : "table");
    const field = { id: uid(), name: "Status", kind: "select", options: ["To do", "In progress", "Done"] } as const;
    const entry: Database = {
      id: uid(), title: template ? "Production tracker" : "Untitled database",
      fields: template ? [{ ...field, options: [...field.options] }, { id: uid(), name: "Due", kind: "date", options: [] }] : [],
      records: [], views: [template ? { ...firstView, groupBy: field.id } : firstView],
    };
    onChange?.([...data, entry]);
    setSelected(entry.id);
    setSearch("");
    setViewId("");
  };

  return <div className="space-y-4">
    <div className="flex flex-wrap items-end gap-2">
      <label className={label + " flex-1 basis-40 sm:max-w-sm"}>Database <select aria-label="Database" className={input} value={db.id} onChange={(e) => { setSelected(e.target.value); setViewId(""); setSearch(""); }}>
        <option value="tasks">Project tasks</option>{data.map((entry) => <option value={entry.id} key={entry.id}>{entry.title}</option>)}
      </select></label>
      {onChange && <ActionPicker label="New database" disabled={data.length >= 36} actions={[
        { title: "Blank database", icon: Table2, run: () => addDatabase(false) },
        { title: "Production tracker", icon: Columns3, run: () => addDatabase(true) },
      ]}><Plus className="hidden sm:inline" /> <span>New<span className="hidden sm:inline"> database</span></span></ActionPicker>}
      {edit && <Button type="button" className="sm:ml-auto" onClick={() => open({ id: uid(), title: "", cells: {} })}><Plus /> New record</Button>}
    </div>
    {edit && <details key={db.id} className="border-b pb-2">
      <summary className="cursor-pointer py-2.5 text-sm font-medium">Database properties</summary>
      <div className="mt-3 space-y-3">
        <label className={label}>Name <input className={input} maxLength={150} value={db.title} onChange={(e) => replace({ ...db, title: e.target.value })} /></label>
        {db.fields.map((field) => {
          const update = (next: Field) => replace({ ...db, fields: db.fields.map((previous) => previous.id === next.id ? next : previous) });
          return <div className="space-y-2 rounded-md border p-3" key={field.id}>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className={label}>Property <input className={input} maxLength={150} value={field.name} onChange={(e) => update({ ...field, name: e.target.value })} /></label>
              <label className={label}>Type <select aria-label="Type" className={input} value={field.kind} disabled={db.records.some((record) => record.cells[field.id] !== undefined)} onChange={(e) => update({ id: field.id, name: field.name, kind: e.target.value as FieldKind, options: [] })}>{fieldKinds.map((kind) => <option key={kind}>{kind}</option>)}</select></label>
            </div>
            {field.kind === "relation" && <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={field.multiple !== false} disabled={db.records.some((row) => Array.isArray(row.cells[field.id]) && (row.cells[field.id] as Resource[]).length > 1)} onChange={(e) => update({ ...field, multiple: e.target.checked })} />
              Allow multiple related items
            </label>}
            {field.kind === "select" && <label className={label}>Options separated by commas <input className={input} defaultValue={field.options.join(", ")} onBlur={(e) => update({ ...field, options: [...new Set(e.target.value.split(",").map((item) => item.trim()).filter(Boolean))].slice(0, 20) })} /></label>}
            {["formula", "rollup"].includes(field.kind) && <div className="grid gap-2 sm:grid-cols-3">
              <label className={label}>Source <select className={input} value={field.source ?? ""} onChange={(e) => update({ ...field, source: e.target.value || undefined })}><option value="">Choose property</option>{db.fields.filter((item) => item.kind === (field.kind === "formula" ? "number" : "relation")).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
              <label className={label}>Operation <select className={input} value={field.calculation ?? ""} onChange={(e) => update({ ...field, calculation: e.target.value as Calculation || undefined })}><option value="">Choose operation</option>{(field.kind === "formula" ? ["add", "subtract", "multiply", "divide"] : ["count", "sum", "average", "percent"]).map((value) => <option key={value}>{value}</option>)}</select></label>
              {field.kind === "formula"
                ? <label className={label}>Second property <select className={input} value={field.right ?? ""} onChange={(e) => update({ ...field, right: e.target.value || undefined })}><option value="">Choose property</option>{db.fields.filter((item) => item.kind === "number").map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
                : <label className={label}>Related property <input className={input} value={field.targetField ?? ""} placeholder="done" onChange={(e) => update({ ...field, targetField: e.target.value || undefined })} /></label>}
            </div>}
            <Button type="button" variant="ghost" size="sm" disabled={db.fields.some((item) => item.source === field.id || item.right === field.id)} onClick={() => {
              if (!window.confirm("Remove this property and its values from the draft?")) return;
              replace({ ...db, fields: db.fields.filter((item) => item.id !== field.id), records: db.records.map((row) => ({ ...row, cells: Object.fromEntries(Object.entries(row.cells).filter(([key]) => key !== field.id)) })) });
            }}>Remove property</Button>
          </div>;
        })}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={db.fields.length >= 36} onClick={() => replace({ ...db, fields: [...db.fields, { id: uid(), name: "New property", kind: "text", options: [] }] })}><Plus /> Property</Button>
          <Button type="button" variant="ghost" onClick={() => {
            if (!window.confirm("Remove this database and its records from the draft?")) return;
            onChange(data.filter((entry) => entry.id !== db.id));
            setSelected("tasks");
            setViewId("");
          }}>Remove database</Button>
        </div>
      </div>
    </details>}
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Database view" value={view.id} className={input + " flex-1 basis-40 sm:max-w-56"} onChange={(event) => setViewId(event.target.value)}>
        {db.views.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
      {edit && <Button type="button" className="min-h-11 px-2" variant="ghost" onClick={() => { const next = newView("table"); replace({ ...db, views: [...db.views, next] }); setViewId(next.id); }}><Plus /> New view</Button>}
      <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find records" aria-label="Find records" className={input + " sm:ml-auto sm:w-52"} />
    </div>
    {edit && <ViewSettings key={view.id} view={view} fields={db.fields}
      onChange={(next) => replace({ ...db, views: db.views.map((item) => item.id === view.id ? next : item) })}
      remove={db.views.length > 1 ? () => {
        if (!window.confirm("Remove this view? The records will stay in the database.")) return;
        replace({ ...db, views: db.views.filter((item) => item.id !== view.id) });
        setViewId("");
      } : undefined} />}
    {rows.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{db.records.length ? "No matching records." : "No records yet."}</p>}
    {view.kind === "table" && rows.length > 0 && <TableView db={db} rows={rows} catalog={index} open={open} />}
    {view.kind === "board" && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {groups.map((group) => <section className={surface + " space-y-2"} key={group}>
        <h4 className="break-words text-sm font-semibold capitalize">{group}</h4>
        {rows.filter((row) => (get(row, view.groupBy) || "Unassigned") === group).map((row) => <button className="block w-full break-words rounded-md border bg-background p-2 text-left text-sm" type="button" key={row.id} onClick={() => open(row)}>{row.title}</button>)}
      </section>)}
    </div>}
    {view.kind === "calendar" && (view.dateField ? <CalendarView key={db.id + view.id} records={rows} dateFor={(row) => get(row, view.dateField)} open={open} /> : <p className="text-sm text-muted-foreground">Choose a date property in View options.</p>)}
    {view.kind === "timeline" && rows.length > 0 && <Timeline rows={rows} start={(row) => get(row, view.dateField) || get(row, view.endDateField)} end={(row) => get(row, view.endDateField)} open={open} />}
    {(view.kind === "list" || view.kind === "gallery") && <div className={view.kind === "gallery" ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3" : "space-y-2"}>
      {rows.map((row) => <article className={surface + " space-y-2"} key={row.id}>
        <button type="button" className="break-words text-left font-semibold hover:underline" onClick={() => open(row)}>{row.title}</button>
        {view.kind === "gallery" && <dl className="space-y-1 text-sm">{db.fields.slice(0, 3).map((field) => <div className="grid grid-cols-2 gap-2 break-words" key={field.id}><dt className="text-muted-foreground">{field.name}</dt><dd><Value value={valueFor(field, row, index)} catalog={index} /></dd></div>)}</dl>}
      </article>)}
    </div>}
    <Dialog open={editing !== null} onOpenChange={(state) => { if (!state) setEditing(null); }}>
      {editing && <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>{edit ? db.records.some((row) => row.id === editing.id) ? "Edit record" : "New record" : editing.title}</DialogTitle><DialogDescription>{db.title}</DialogDescription></DialogHeader>
        {edit ? <>
          <label className={label}>Name <input className={input} maxLength={150} value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} /></label>
          {db.fields.map((field) => <FieldInput key={field.id} field={field} value={editing.cells[field.id]} catalog={catalog} onChange={(value) => {
            const cells = { ...editing.cells };
            if (value === undefined) delete cells[field.id];
            else cells[field.id] = value;
            setEditing({ ...editing, cells });
          }} />)}
          <DialogFooter>
            {db.records.some((row) => row.id === editing.id) && <Button type="button" variant="ghost" onClick={() => {
              if (!window.confirm("Remove this record from the draft?")) return;
              replace({ ...db, records: db.records.filter((row) => row.id !== editing.id) });
              setEditing(null);
            }}>Remove</Button>}
            <Button type="button" disabled={!editing.title.trim()} onClick={() => {
              replace({ ...db, records: db.records.some((row) => row.id === editing.id) ? db.records.map((row) => row.id === editing.id ? editing : row) : [...db.records, editing] });
              setEditing(null);
            }}>Apply</Button>
          </DialogFooter>
        </> : <>
          <dl className="space-y-2 text-sm">{db.fields.map((field) => <div key={field.id} className="grid grid-cols-2 gap-2 break-words"><dt className="text-muted-foreground">{field.name}</dt><dd><Value value={valueFor(field, editing, index)} catalog={index} /></dd></div>)}</dl>
          {db.id === "tasks" && <Link to={resourceUrl({ kind: "task", projectId, recordId: editing.id })} onClick={() => setEditing(null)} className="text-sm text-primary underline">Open task</Link>}
        </>}
      </DialogContent>}
    </Dialog>
  </div>;
}

function Timeline({ rows, start, end, open }: { rows: RecordRow[]; start: (row: RecordRow) => string; end: (row: RecordRow) => string; open: (row: RecordRow) => void }) {
  const entries = rows.flatMap((row) => {
    const first = Date.parse(start(row));
    const last = Date.parse(end(row));
    return Number.isFinite(first) ? [{ row, first, last: Number.isFinite(last) ? Math.max(first, last) : first }] : [];
  });
  if (!entries.length) return <p className="text-sm text-muted-foreground">No dated records to show.</p>;
  const min = Math.min(...entries.map((entry) => entry.first));
  const max = Math.max(...entries.map((entry) => entry.last));
  const range = Math.max(86400000, max - min + 86400000);
  return <div className="space-y-2">{entries.sort((a, b) => a.first - b.first).map(({ row, first, last }) => (
    <button type="button" className={surface + " grid w-full gap-2 text-left sm:grid-cols-[1fr_2fr]"} key={row.id} onClick={() => open(row)}>
      <span className="min-w-0 break-words text-sm font-medium">{row.title}<span className="block text-xs text-muted-foreground">{start(row)}{end(row) && end(row) !== start(row) ? " – " + end(row) : ""}</span></span>
      <span className="relative self-center rounded bg-muted h-2"><span className="absolute h-2 rounded bg-primary" style={{ left: (first - min) / range * 100 + "%", width: (last - first + 86400000) / range * 100 + "%" }} /></span>
    </button>
  ))}</div>;
}
