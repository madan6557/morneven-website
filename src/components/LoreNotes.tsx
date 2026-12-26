import type { LoreFieldNote } from "@/types";

type NotedItem = { fieldNotes?: LoreFieldNote[]; observations?: LoreFieldNote[] };

const sections = (item: NotedItem) =>
  [
    { title: "Field Notes", notes: item.fieldNotes ?? [] },
    { title: "Observations", notes: item.observations ?? [] },
  ].filter(({ notes }) => notes.length > 0);

export const hasLoreNotes = (item: NotedItem) => sections(item).length > 0;

export default function LoreNotes({ item }: { item: NotedItem }) {
  return (
    <div className="space-y-6">
      {sections(item).map(({ title, notes }) => (
        <section key={title} className="space-y-2">
          <h2 className="text-xs font-heading tracking-wider text-muted-foreground uppercase">{title}</h2>
          {notes.map((note) => (
            <article key={note.id} className="hud-border bg-card p-4 space-y-2">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                <h3 className="font-heading text-sm tracking-wider text-foreground uppercase">{note.title}</h3>
                {note.date && <span className="text-[10px] font-display tracking-wider text-muted-foreground">{note.date}</span>}
              </div>
              <p className="text-sm font-body text-foreground/80 leading-relaxed whitespace-pre-line">{note.body}</p>
            </article>
          ))}
        </section>
      ))}
    </div>
  );
}
