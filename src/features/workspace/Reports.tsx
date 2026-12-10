import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { input, label, surface } from "./LayoutRenderer";
import type { Report } from "./types";

export function ReportView({ report }: { report: Report }) {
  const id = useId();
  return <article className={surface + " space-y-4"}>
    <div>
      <p className="text-sm text-muted-foreground"><time dateTime={report.from}>{report.from}</time> – <time dateTime={report.to}>{report.to}</time></p>
      <h2 className="break-words font-heading text-xl font-semibold">{report.title}</h2>
    </div>
    <div className="space-y-1">
      <p id={id} className="text-sm font-medium">Task completion · {report.percent}%</p>
      <progress className="workspace-progress" aria-labelledby={id} max={100} value={report.percent} />
    </div>
    {report.note && <p className="max-w-prose break-words whitespace-pre-wrap text-sm leading-6">{report.note}</p>}
    <div className="grid gap-4 sm:grid-cols-3">
      {[
        { title: "Completed", entries: report.done },
        { title: "Blocked", entries: report.blocked },
        { title: "Upcoming", entries: report.upcoming.map((item) => `${item.title} · ${item.due}`) },
      ].map(({ title, entries }) => <section className="min-w-0 space-y-2" key={title}>
        <h3 className="text-sm font-semibold">{title}</h3>
        {entries.length ? <ul className="space-y-1 break-words pl-4 text-sm list-disc">{entries.map((entry, index) => <li key={index}>{entry}</li>)}</ul> : <p className="text-sm text-muted-foreground">None</p>}
      </section>)}
    </div>
  </article>;
}

const shift = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export function Reports({ reports, create, onChange, action }: {
  reports: Report[]; create?: (input: Pick<Report, "title" | "from" | "to" | "note">) => Promise<boolean>;
  onChange?: (items: Report[]) => void; action?: (report: Report) => React.ReactNode;
}) {
  const [title, setTitle] = useState("Weekly progress");
  const [from, setFrom] = useState(() => shift(-6));
  const [to, setTo] = useState(() => shift(0));
  const [note, setNote] = useState("");
  return <div className="space-y-4">
    {create && <form className={surface + " space-y-3"} onSubmit={async (e) => {
      e.preventDefault();
      if (await create({ title: title.trim(), from, to, note })) setNote("");
    }}>
      <h2 className="font-semibold">Generate report</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className={label}>Title <input className={input} value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} required /></label>
        <label className={label}>From <input className={input} type="date" value={from} onChange={(e) => setFrom(e.target.value)} required /></label>
        <label className={label}>Through <input className={input} type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} required /></label>
      </div>
      <label className={label}>Notes <textarea className={input} value={note} onChange={(e) => setNote(e.target.value)} maxLength={12000} rows={2} /></label>
      <Button type="submit" disabled={!title.trim() || !from || !to || from > to}>Save report draft</Button>
    </form>}
    {reports.length === 0 && <p className="py-5 text-center text-sm text-muted-foreground">No reports yet.</p>}
    {[...reports].reverse().map((report) => <section key={report.id} className="space-y-2">
      <ReportView report={report} />
      {onChange && <details className="rounded-md border p-3">
        <summary className="cursor-pointer text-sm font-medium">Edit report notes</summary>
        <div className="mt-2 space-y-2">
          <label className={label}>Title <input className={input} maxLength={150} value={report.title} onChange={(e) => onChange(reports.map((item) => item.id === report.id ? { ...report, title: e.target.value } : item))} /></label>
          <label className={label}>Notes <textarea className={input} value={report.note} rows={2} onChange={(e) => onChange(reports.map((item) => item.id === report.id ? { ...report, note: e.target.value } : item))} /></label>
        </div>
      </details>}
      <div className="flex flex-wrap gap-2">
        {action?.(report)}
        {onChange && <Button type="button" size="sm" variant="ghost" onClick={() => onChange(reports.filter((item) => item.id !== report.id))}>Remove report draft</Button>}
      </div>
    </section>)}
  </div>;
}
