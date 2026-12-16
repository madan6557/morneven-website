import { ContentAuthorshipPanel, useContentAuthorship } from "@/components/ContentAuthorship";
import { useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FilePlus, FileText, Plus } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { buttonVariants, Button } from "@/components/ui/button";
import { ContentState } from "@/components/ContentState";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import MentionInput from "@/components/MentionInput";
import { renderWithMentions } from "@/lib/mentions";
import {
  activateWorkspace, addComment, createReport, readCatalog, readComments, readHistory,
  readRevision, readWorkspace, saveWorkspace, writeMembers, writePublication, previewPublication,
} from "@/features/workspace/api";
import { toast } from "@/components/ui/sonner";
import { ActionPicker, DraftBar } from "@/features/workspace/EditorControls";
import { Databases } from "@/features/workspace/Databases";
import { Diagrams } from "@/features/workspace/Diagrams";
import { LayoutEditor } from "@/features/workspace/LayoutEditor";
import { LayoutRenderer, input, label, surface } from "@/features/workspace/LayoutRenderer";
import { PublicationView } from "@/features/workspace/Publications";
import { Reports } from "@/features/workspace/Reports";
import { Tasks } from "@/features/workspace/Tasks";
import { useWorkspaceUserId, workspaceQueryKey } from "@/features/workspace/session";
import { WorkspaceMembers } from "@/features/workspace/WorkspaceMembers";
import { blankLayout, progress, uid, type Data, type Kind, type Publication, type WorkspaceResponse } from "@/features/workspace/types";

const views = [
  ["tasks", "Tasks"], ["pages", "Pages"], ["databases", "Databases"], ["diagrams", "Diagrams"],
  ["reports", "Reports"], ["published", "Published"], ["team", "Team"], ["history", "History"],
] as const;

const emptyCatalog = { resources: [], people: [], assignees: [], teams: [] };
export default function ProjectWorkspacePage() {
  const id = useParams().id ?? "";
  const userId = useWorkspaceUserId();
  if (!userId) return <ContentState kind="empty" title="Sign in to open this workspace" />;
  return <WorkspacePage key={userId + ":" + id} id={id} userId={userId} />;
}

function WorkspacePage({ id, userId }: { id: string; userId: string }) {
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const selected = views.find(([key]) => key === params.get("view"))?.[0] ?? "tasks";
  const queryKey = workspaceQueryKey(userId, "workspace", id);
  const query = useQuery({ queryKey, queryFn: () => readWorkspace(id), retry: false });
  const workspace = query.isError ? null : query.data?.workspace;
  const writable = Boolean(workspace && workspace.role !== "viewer");
  const owner = workspace?.role === "owner";
  const [draft, setDraft] = useState<{ revision: number; data: Data; base: Data } | null>(null);
  const data = draft?.data ?? workspace?.data;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ publication: Publication; revision: number } | null>(null);
  const [message, setMessage] = useState("");
  const authorshipTarget = { entityType: "project" as const, entityId: id };
  const authorship = useContentAuthorship(workspace && selected === "team" ? authorshipTarget : undefined);
  const canDiscuss = Boolean(authorship.data?.interactionsEnabled);
  const catalogQuery = useQuery({ queryKey: workspaceQueryKey(userId, "catalog", id), queryFn: () => readCatalog(id), enabled: Boolean(workspace), retry: false });
  const catalog = catalogQuery.data ?? emptyCatalog;
  const history = useQuery({ queryKey: workspaceQueryKey(userId, "history", id), queryFn: () => readHistory(id), enabled: Boolean(workspace && selected === "history"), retry: false });
  const comments = useQuery({ queryKey: workspaceQueryKey(userId, "comments", id), queryFn: () => readComments(id), enabled: Boolean(workspace && selected === "team" && canDiscuss), retry: false });

  useEffect(() => {
    if (!draft) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft]);

  useEffect(() => {
    if (error && !preview) document.getElementById("workspace-error")?.scrollIntoView({ block: "nearest" });
  }, [error, preview]);

  function edit(change: Partial<Data>) {
    if (!workspace || !data) return;
    setDraft({ revision: draft?.revision ?? workspace.revision, base: draft?.base ?? workspace.data, data: { ...data, ...change } });
  }
  function replaceCache(revision: number, data: Data) {
    cache.setQueryData<WorkspaceResponse>(queryKey, (latest) =>
      latest?.workspace ? { ...latest, workspace: { ...latest.workspace, revision, data } } : latest);
    void cache.invalidateQueries({ queryKey: workspaceQueryKey(userId, "catalog", id) });
    void cache.invalidateQueries({ queryKey: workspaceQueryKey(userId, "history", id) });
  }
  async function run(action: () => Promise<void>, success?: string) {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      await action();
      if (success) toast.success(success);
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn’t complete this action.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    const latest = await query.refetch();
    if (latest.isError) throw latest.error;
    void cache.invalidateQueries({ queryKey: workspaceQueryKey(userId, "catalog", id) });
    void cache.invalidateQueries({ queryKey: workspaceQueryKey(userId, "history", id) });
    void cache.invalidateQueries({ queryKey: ["project-publications", id] });
  }
  function publicationAction(kind: Kind, sourceId: string) {
    if (!owner || !workspace) return null;
    const published = workspace.published.some((entry) => entry.kind === kind && entry.id === sourceId);
    return <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="sm" disabled={busy || Boolean(draft)} onClick={() => void run(async () => {
        const publication = await previewPublication(id, kind, sourceId);
        setPreview({ publication, revision: workspace.revision });
      })}>{published ? "Preview update" : "Preview for guests"}</Button>
      {published && <Button type="button" variant="ghost" size="sm" disabled={busy || Boolean(draft)} onClick={() => void run(async () => {
        await writePublication(id, workspace.revision, kind, sourceId, false);
        await refresh();
      }, "Publication removed.")}>Unpublish</Button>}
    </div>;
  }

  return <div className="workspace-editor mx-auto max-w-7xl space-y-4 p-4 pt-2 sm:space-y-6 sm:p-6">
    <header className="space-y-2">
      <Link to={`/projects/${id}`} className={buttonVariants({ variant: "ghost", size: "sm", className: "-ml-2 h-auto min-h-10 max-w-full whitespace-normal px-2 text-left text-muted-foreground" })} onClick={(event) => {
        if (draft && !window.confirm("Leave with unsaved workspace changes?")) event.preventDefault();
      }}><ArrowLeft /> {query.data?.title || "Project archive"}</Link>
      <h1 className="font-display text-xl text-primary sm:text-2xl">Project workspace</h1>
    </header>
    {error && <div id="workspace-error" className="scroll-mt-16 space-y-2 rounded-md border border-destructive/50 bg-card p-3">
      <p role="alert" className="text-sm text-destructive">{error}</p>
      {draft && <Button type="button" size="sm" className="h-auto whitespace-normal" variant="outline" onClick={() => void run(async () => {
        const result = await query.refetch();
        const latest = result.data?.workspace;
        if (!latest || result.isError) throw new Error("Couldn’t reload the workspace.");
        const keys = ["tasks", "pages", "databases", "diagrams", "reports"] as const;
        const merged = structuredClone(latest.data);
        for (const key of keys) {
          const edited = JSON.stringify(draft.data[key]) !== JSON.stringify(draft.base[key]);
          if (!edited) continue;
          if (JSON.stringify(draft.base[key]) !== JSON.stringify(latest.data[key])) throw new Error(`Both revisions changed ${key}. Your draft is still open.`);
          Object.assign(merged, { [key]: draft.data[key] });
        }
        setDraft({ revision: latest.revision, data: merged, base: latest.data });
      }, "Latest revision loaded. Review and save your draft.")}>Merge changes from latest revision</Button>}
      {draft && <Button type="button" size="sm" variant="ghost" onClick={() => {
        if (window.confirm("Discard your unsaved changes and load the latest revision?")) {
          setDraft(null);
          setError("");
          void query.refetch();
        }
      }}>Discard draft</Button>}
    </div>}
    {query.isPending && <ContentState kind="loading" title="Loading workspace" />}
    {query.isError && <ContentState kind="error" title="Couldn’t load workspace" description={query.error.message} actionLabel="Retry" onAction={() => void query.refetch()} />}
    {!query.isError && query.data && !workspace && <ContentState kind="empty" title={query.data.canActivate ? "Start tracking this project" : "Workspace unavailable"}
      description={query.data.canActivate ? "Create a workspace for project tasks, pages, and reports." : "Ask the project owner to add you."}
      actionLabel={query.data.canActivate ? "Activate workspace" : undefined}
      onAction={() => void run(async () => { await activateWorkspace(id); await refresh(); }, "Workspace activated.")} />}
    {workspace && data && <>
      <div>
        <select aria-label="Workspace section" className={input + " workspace-switcher bg-card font-medium"} value={selected} onChange={(event) => setParams({ view: event.target.value })}>
          {views.map(([key, title]) => <option key={key} value={key}>{title}</option>)}
        </select>
        <nav className="workspace-tabs flex-wrap gap-x-1 border-b" aria-label="Workspace sections">
          {views.map(([key, title]) => <button type="button" key={key}
            className="min-h-11 border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-foreground"
            aria-current={selected === key ? "page" : undefined} onClick={() => setParams({ view: key })}>{title}</button>)}
        </nav>
      </div>
      <fieldset disabled={busy} className="min-w-0">
        {selected === "tasks" && <Tasks key={params.get("task") ?? "list"} items={data.tasks} people={catalog.assignees} focusId={params.get("task") ?? undefined} onChange={writable ? (tasks) => edit({ tasks }) : undefined} />}
        {selected === "pages" && <Pages projectId={id} data={data} key={params.get("page") ?? "pages"} initialId={params.get("page") ?? undefined} writable={writable} onChange={(pages) => edit({ pages })} action={(page) => publicationAction("page", page.id)} />}
        {selected === "databases" && <Databases key={params.get("database") + ":" + params.get("record")} data={data.databases} tasks={data.tasks}
          catalog={catalog.resources} projectId={id} initialId={params.get("database") ?? undefined} initialRecord={params.get("record") ?? undefined}
          onChange={writable ? (databases) => edit({ databases }) : undefined} />}
        {selected === "diagrams" && <Diagrams key={params.get("diagram") ?? "diagrams"} initialId={params.get("diagram") ?? undefined} projectId={id} data={data} catalog={catalog.resources} onChange={writable ? (diagrams) => edit({ diagrams }) : undefined} action={(item) => publicationAction("diagram", item.id)} />}
        {selected === "reports" && <Reports reports={data.reports} onChange={writable ? (reports) => edit({ reports }) : undefined} action={(report) => publicationAction("report", report.id)}
          create={writable ? (input) => run(async () => {
            if (draft) throw new Error("Save your workspace changes before generating a report.");
            const result = await createReport(id, workspace.revision, input);
            replaceCache(result.revision, { ...data, reports: [...data.reports, result.report] });
          }, "Report draft saved.") : undefined} />}
        {selected === "published" && <section className={surface + " space-y-3"}>
          <h2 className="font-semibold">Published snapshots</h2>
          {workspace.published.length === 0 && <p className="text-sm text-muted-foreground">Nothing has been published.</p>}
          <ul className="divide-y divide-border">
            {workspace.published.map((item) => <li className="flex flex-wrap items-center justify-between gap-2 py-3" key={item.kind + item.id}>
              <Link className="min-w-0 break-words text-sm text-primary underline" to={`/projects/${id}?publication=${item.kind}:${item.id}`}>{item.title}</Link>
              {owner && <Button variant="outline" size="sm" type="button" disabled={Boolean(draft)} onClick={() => void run(async () => {
                await writePublication(id, workspace.revision, item.kind, item.id, false);
                await refresh();
              }, "Publication removed.")}>Unpublish</Button>}
            </li>)}
          </ul>
        </section>}
        {selected === "team" && <div className="space-y-4">
          {owner && <WorkspaceMembers key={workspace.revision} initial={workspace} catalog={catalog} save={(members) => void run(async () => {
            if (draft) throw new Error("Save workspace changes before updating project access.");
            await writeMembers(id, workspace.revision, members);
            await refresh();
          }, "Access updated.")} />}
          <div className={surface + " space-y-3"}>
            <h2 className="font-semibold">Discussion</h2>
            {!canDiscuss && <ContentAuthorshipPanel target={authorshipTarget} />}
            {writable && canDiscuss && <form className="space-y-2" onSubmit={(event) => {
              event.preventDefault();
              if (!message.trim()) return;
              void run(async () => { await addComment(id, message.trim()); setMessage(""); await comments.refetch(); });
            }}>
              <MentionInput value={message} onChange={setMessage} placeholder="Write a comment or mention someone" suggestions={catalog.assignees} className={input} />
              <Button type="submit" size="sm" disabled={!message.trim() || message.length > 3000}>Post comment</Button>
            </form>}
            {canDiscuss && comments.isError && <p role="alert" className="text-sm text-destructive">{comments.error.message}</p>}
            {canDiscuss && comments.data?.map((comment) => <article key={comment.id} className="space-y-1 border-t pt-3">
              <p className="text-sm font-medium">{comment.author} <time className="text-xs font-normal text-muted-foreground" dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleString()}</time></p>
              <p className="break-words whitespace-pre-wrap text-sm">{renderWithMentions(comment.body, "#ae4854")}</p>
            </article>)}
          </div>
        </div>}
        {selected === "history" && <section className={surface + " space-y-3"}>
          <h2 className="font-semibold">Revision history</h2>
          {history.isError && <p role="alert" className="text-sm text-destructive">{history.error.message}</p>}
          {history.data?.length === 0 && <p className="text-sm text-muted-foreground">No saved revisions yet.</p>}
          <ol className="divide-y divide-border">{history.data?.map((entry) => <li key={entry.revision} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <div><p className="font-medium">{entry.action}</p><p className="text-xs text-muted-foreground">Revision {entry.revision} · {entry.actor} · {new Date(entry.createdAt).toLocaleString()}</p></div>
            {writable && <Button type="button" size="sm" variant="outline" disabled={Boolean(draft)} onClick={() => void run(async () => {
              const restored = await readRevision(id, entry.revision);
              setDraft({ revision: workspace.revision, data: restored, base: workspace.data });
            }, "Revision copied to your draft.")}>Restore to draft</Button>}
          </li>)}</ol>
        </section>}
      </fieldset>
      {writable && draft && <DraftBar label="Save changes" busy={busy} onSave={() => void run(async () => {
        const result = await saveWorkspace(id, draft.revision, draft.data);
        replaceCache(result.revision, result.data);
        setDraft(null);
      }, "Workspace saved.")} />}
    </>}
    <Dialog open={Boolean(preview)} onOpenChange={(open) => { if (!open && !busy) setPreview(null); }}>
      {preview && <DialogContent className="max-w-6xl">
        <DialogHeader><DialogTitle>{preview.publication.title}</DialogTitle><DialogDescription>Guest preview</DialogDescription></DialogHeader>
        <PublicationView publication={preview.publication} privatePreview />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter><Button variant="outline" type="button" disabled={busy} onClick={() => setPreview(null)}>Cancel</Button>
          <Button type="button" disabled={busy} onClick={() => void run(async () => {
            await writePublication(id, preview.revision, preview.publication.kind, preview.publication.id, true);
            setPreview(null);
            await refresh();
          }, "Snapshot published.")}>Publish snapshot</Button>
        </DialogFooter>
      </DialogContent>}
    </Dialog>
  </div>;
}

function Pages({ projectId, data, writable, onChange, action, initialId }: { projectId: string; data: Data; initialId?: string; writable: boolean; onChange: (pages: Data["pages"]) => void; action: (page: Data["pages"][number]) => ReactNode }) {
  const [id, setId] = useState(initialId ?? "");
  const page = data.pages.find((item) => item.id === id) ?? data.pages[0];
  const publishing = page && action(page);
  return <div className="space-y-4">
    <div className="flex flex-wrap items-end gap-2">
      {page && <label className={label + " flex-1 basis-40 sm:max-w-sm"}>Page <select aria-label="Page" className={input} value={page.id} onChange={(event) => setId(event.target.value)}>{data.pages.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>}
      {writable && <ActionPicker label="New page" primary={!page} actions={[
        { title: "Blank page", icon: FilePlus, run: () => {
          const pageId = uid();
          onChange([...data.pages, { id: pageId, title: "New page", layout: blankLayout() }]);
          setId(pageId);
        } },
        { title: "Project brief", icon: FileText, run: () => {
          const pageId = uid();
          onChange([...data.pages, { id: pageId, title: "Project brief", layout: {
            schemaVersion: 1, sections: [{ id: uid(), columns: 2, blocks: [
              { id: uid(), wide: true, type: "text", title: "Objective", body: "" },
              { id: uid(), wide: false, type: "text", title: "Deliverables", body: "" },
              { id: uid(), wide: false, type: "progress", label: "Task completion", source: "project", value: 0 },
            ] }],
          } }]);
          setId(pageId);
        } },
      ]}><Plus className={page ? "hidden sm:inline" : ""} /> <span>New<span className={page ? "hidden sm:inline" : ""}> page</span></span></ActionPicker>}
    </div>
    {!page ? <p className="py-6 text-center text-sm text-muted-foreground">No pages yet.</p> : writable ? <div className="space-y-4" key={page.id}>
      <details className="border-b pb-2" open={page.id === id && !page.layout.sections.length}>
        <summary className="cursor-pointer py-2.5 text-sm font-medium">{publishing ? "Page settings & publishing" : "Page settings"}</summary>
        <div className="flex flex-wrap items-end gap-3 py-2">
          <label className={label}>Title <input className={input + " max-w-lg"} value={page.title} maxLength={150} onChange={(e) => onChange(data.pages.map((item) => item.id === page.id ? { ...item, title: e.target.value } : item))} /></label>
          {publishing}
          <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => {
            if (window.confirm("Remove this page from the draft?")) onChange(data.pages.filter((item) => item.id !== page.id));
          }}>Remove page</Button>
        </div>
      </details>
      <LayoutEditor document={page.layout} onChange={(layout) => onChange(data.pages.map((item) => item.id === page.id ? { ...item, layout } : item))} allowProgress context={{ percent: progress(data.tasks) }} linkChoices={[
        ...data.pages.filter((item) => item.id !== page.id).map((item) => ({ title: item.title, url: `/projects/${projectId}/workspace?view=pages&page=${item.id}` })),
        ...data.diagrams.map((item) => ({ title: item.title, url: `/projects/${projectId}/workspace?view=diagrams&diagram=${item.id}` })),
      ]} />
    </div> : <LayoutRenderer document={page.layout} context={{ percent: progress(data.tasks) }} />}
  </div>;
}
