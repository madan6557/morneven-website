import { ContentAuthorshipPanel, useContentAuthorship } from "@/components/ContentAuthorship";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BarChart3,
  CheckSquare,
  Database as DatabaseIcon,
  ExternalLink as ExternalLinkIcon,
  FilePlus,
  FileText,
  FolderOpen,
  Globe,
  History,
  LayoutGrid,
  Pause,
  Play,
  Plus,
  Redo2,
  Save,
  Trash2,
  Undo2,
  Users,
} from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ContentState } from "@/components/ContentState";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import MentionInput from "@/components/MentionInput";
import { renderWithMentions } from "@/lib/mentions";
import { useAuth } from "@/contexts/AuthContext";
import {
  activateWorkspace, addComment, createReport, provisionProjectDriveFolder, readCatalog, readComments, readHistory,
  readRevision, readWorkspace, saveWorkspace, writeMembers, writePublication, previewPublication,
} from "@/features/workspace/api";
import { toast } from "@/components/ui/sonner";
import { ActionPicker } from "@/features/workspace/EditorControls";
import { DiagramIcon, Diagrams, makeStarterDiagram } from "@/features/workspace/Diagrams";
import { LayoutRenderer, input, label, surface } from "@/features/workspace/LayoutRenderer";
import { mergeWorkspaceData } from "@/features/workspace/merge";
import { useWorkspaceCollaboration } from "@/features/workspace/canvas/useWorkspaceCollaboration";
import { useWorkspaceUserId, workspaceQueryKey } from "@/features/workspace/session";
import { blankLayout, progress, uid, type Data, type Diagram, type Kind, type Publication, type WorkspaceResponse } from "@/features/workspace/types";
import "@/features/workspace/layout.css";

const Databases = lazy(() => import("@/features/workspace/Databases").then((m) => ({ default: m.Databases })));
const LayoutEditor = lazy(() => import("@/features/workspace/LayoutEditor").then((m) => ({ default: m.LayoutEditor })));
const PublicationView = lazy(() => import("@/features/workspace/Publications").then((m) => ({ default: m.PublicationView })));
const Reports = lazy(() => import("@/features/workspace/Reports").then((m) => ({ default: m.Reports })));
const Tasks = lazy(() => import("@/features/workspace/Tasks").then((m) => ({ default: m.Tasks })));
const WorkspaceMembers = lazy(() => import("@/features/workspace/WorkspaceMembers").then((m) => ({ default: m.WorkspaceMembers })));

const views = [
  { key: "diagrams", title: "Canvas", icon: LayoutGrid },
  { key: "tasks", title: "Tasks", icon: CheckSquare },
  { key: "pages", title: "Pages", icon: FileText },
  { key: "databases", title: "Databases", icon: DatabaseIcon },
  { key: "reports", title: "Reports", icon: BarChart3 },
  { key: "published", title: "Published", icon: Globe },
  { key: "team", title: "Team", icon: Users },
  { key: "history", title: "History", icon: History },
] as const;

type ViewKey = (typeof views)[number]["key"];
const emptyCatalog = { resources: [], people: [], assignees: [], teams: [] };

export default function ProjectWorkspacePage() {
  const id = useParams().id ?? "";
  const userId = useWorkspaceUserId();
  if (!userId) {
    return (
      <div className="flex h-[100dvh] w-screen items-center justify-center bg-[#090b12] p-6">
        <ContentState kind="empty" title="Sign in to open this workspace" />
      </div>
    );
  }
  return <WorkspacePage key={userId + ":" + id} id={id} userId={userId} />;
}

function WorkspacePage({ id, userId }: { id: string; userId: string }) {
  const cache = useQueryClient();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const selected: ViewKey = views.find((v) => v.key === params.get("view"))?.key ?? "diagrams";
  const queryKey = workspaceQueryKey(userId, "workspace", id);
  const query = useQuery({ queryKey, queryFn: () => readWorkspace(id), retry: false });
  const workspace = query.isError ? null : query.data?.workspace;
  const driveFolder = query.isError ? null : query.data?.driveFolder ?? null;
  const driveAutoProvisionAvailable = !query.isError && Boolean(query.data?.driveAutoProvisionAvailable);
  const writable = Boolean(workspace && workspace.role !== "viewer");
  const owner = workspace?.role === "owner";

  const [draft, setDraft] = useState<{ revision: number; data: Data; base: Data } | null>(null);
  const [undoStack, setUndoStack] = useState<Data[]>([]);
  const [redoStack, setRedoStack] = useState<Data[]>([]);
  const [activeDiagramId, setActiveDiagramId] = useState(params.get("diagram") ?? "");
  const [selectedCanvasId, setSelectedCanvasId] = useState<string | undefined>(undefined);
  const [motionPaused, setMotionPaused] = useState(false);
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ publication: Publication; revision: number } | null>(null);
  const [message, setMessage] = useState("");
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const data = draft?.data ?? workspace?.data;
  const activeDiagram = useMemo(
    () => data?.diagrams.find((d) => d.id === activeDiagramId) ?? data?.diagrams[0],
    [activeDiagramId, data?.diagrams],
  );

  const authorshipTarget = { entityType: "project" as const, entityId: id };
  const authorship = useContentAuthorship(workspace && selected === "team" ? authorshipTarget : undefined);
  const canDiscuss = Boolean(authorship.data?.interactionsEnabled);
  const catalogQuery = useQuery({ queryKey: workspaceQueryKey(userId, "catalog", id), queryFn: () => readCatalog(id), enabled: Boolean(workspace), retry: false });
  const catalog = catalogQuery.data ?? emptyCatalog;
  const history = useQuery({ queryKey: workspaceQueryKey(userId, "history", id), queryFn: () => readHistory(id), enabled: Boolean(workspace && selected === "history"), retry: false });
  const comments = useQuery({ queryKey: workspaceQueryKey(userId, "comments", id), queryFn: () => readComments(id), enabled: Boolean(workspace && selected === "team" && canDiscuss), retry: false });

  const replaceCache = useCallback((revision: number, nextData: Data) => {
    cache.setQueryData<WorkspaceResponse>(queryKey, (latest) =>
      latest?.workspace ? { ...latest, workspace: { ...latest.workspace, revision, data: nextData } } : latest);
    void cache.invalidateQueries({ queryKey: workspaceQueryKey(userId, "catalog", id) });
    void cache.invalidateQueries({ queryKey: workspaceQueryKey(userId, "history", id) });
  }, [cache, id, queryKey, userId]);

  const handleRemoteUpdate = useCallback(async (payload: { projectId: string; revision: number; actor: string; action: string }) => {
    const latestRes = await query.refetch();
    const remote = latestRes.data?.workspace;
    if (!remote || latestRes.isError) return;
    const currentDraft = draftRef.current;
    if (!currentDraft) {
      toast.info(`Updated by @${payload.actor}`);
      return;
    }
    const { merged, conflicts } = mergeWorkspaceData(currentDraft.base, currentDraft.data, remote.data);
    if (conflicts.length === 0) {
      setDraft({ revision: remote.revision, data: merged, base: remote.data });
      toast.success(`Merged changes from @${payload.actor}`);
    } else {
      setDraft({ revision: remote.revision, data: merged, base: remote.data });
      setError(`Concurrent edit on ${conflicts.length} item(s) from @${payload.actor}. Your local edit was kept — review and save.`);
    }
  }, [query]);

  const { rtStatus, peers, sendCursor } = useWorkspaceCollaboration({
    projectId: id,
    enabled: Boolean(workspace),
    currentUsername: user?.username,
    view: selected,
    diagramId: selected === "diagrams" ? activeDiagram?.id : undefined,
    selectedId: selectedCanvasId,
    onRemoteUpdate: (p) => void handleRemoteUpdate(p),
  });

  useEffect(() => {
    if (!draft) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft]);

  const edit = useCallback((change: Partial<Data>) => {
    if (!workspace || !data) return;
    setUndoStack((prev) => [...prev.slice(-24), data]);
    setRedoStack([]);
    setDraft({
      revision: draft?.revision ?? workspace.revision,
      base: draft?.base ?? workspace.data,
      data: { ...data, ...change },
    });
  }, [data, draft, workspace]);

  const undo = useCallback(() => {
    if (!undoStack.length || !data || !workspace) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s.slice(-24), data]);
    setDraft({ revision: draft?.revision ?? workspace.revision, base: draft?.base ?? workspace.data, data: prev });
  }, [data, draft, undoStack, workspace]);

  const redo = useCallback(() => {
    if (!redoStack.length || !data || !workspace) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s.slice(-24), data]);
    setDraft({ revision: draft?.revision ?? workspace.revision, base: draft?.base ?? workspace.data, data: next });
  }, [data, draft, redoStack, workspace]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))) {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [redo, undo]);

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

  function saveDraft() {
    if (!draft || !writable) return;
    void run(async () => {
      const result = await saveWorkspace(id, draft.revision, draft.data);
      replaceCache(result.revision, result.data);
      setDraft(null);
      setUndoStack([]);
      setRedoStack([]);
    }, "Workspace saved.");
  }

  function createDiagram(kind: Diagram["kind"]) {
    if (!data || !writable) return;
    const created = makeStarterDiagram(kind);
    edit({ diagrams: [...data.diagrams, created] });
    setActiveDiagramId(created.id);
    setParams({ view: "diagrams", diagram: created.id });
    setNewMenuOpen(false);
  }

  function publicationAction(kind: Kind, sourceId: string) {
    if (!owner || !workspace) return null;
    const published = workspace.published.some((entry) => entry.kind === kind && entry.id === sourceId);
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <Button type="button" variant="outline" size="sm" disabled={busy || Boolean(draft)} onClick={() => void run(async () => {
          const publication = await previewPublication(id, kind, sourceId);
          setPreview({ publication, revision: workspace.revision });
        })}>{published ? "Update publish" : "Publish"}</Button>
        {published && (
          <Button type="button" variant="ghost" size="sm" disabled={busy || Boolean(draft)} onClick={() => void run(async () => {
            await writePublication(id, workspace.revision, kind, sourceId, false);
            await refresh();
          }, "Publication removed.")}>Unpublish</Button>
        )}
      </div>
    );
  }

  const rtColor = rtStatus === "open" ? "bg-emerald-400" : rtStatus === "connecting" || rtStatus === "reconnecting" ? "bg-amber-400" : "bg-slate-500";

  return (
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#090b12] text-slate-100">
      {/* Compact Studio Topbar (48px) — zero website navbar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0b0e17]/95 px-2.5 backdrop-blur-md">
        {/* Left: Back + Project + Diagram Switcher */}
        <div className="flex min-w-0 items-center gap-2">
          <Link
            to={`/projects/${id}`}
            onClick={(event) => {
              if (draft && !window.confirm("Leave with unsaved workspace changes?")) event.preventDefault();
            }}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
            title="Back to project page"
          >
            <ArrowLeft className="size-3.5" />
            <span className="hidden max-w-[140px] truncate sm:inline">{query.data?.title || "Project"}</span>
          </Link>

          {workspace && data && selected === "diagrams" && (
            <div className="flex min-w-0 items-center gap-1.5">
              {activeDiagram && (
                <div className="flex h-8 min-w-0 items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/70 pl-2 pr-1">
                  <DiagramIcon kind={activeDiagram.kind} className="size-3.5 shrink-0 text-cyan-400" />
                  <select
                    aria-label="Active diagram"
                    value={activeDiagram.id}
                    onChange={(e) => {
                      setActiveDiagramId(e.target.value);
                      setParams({ view: "diagrams", diagram: e.target.value });
                    }}
                    className="h-full max-w-[160px] bg-transparent pr-1 text-xs font-medium text-slate-100 focus:outline-none sm:max-w-[220px]"
                  >
                    {data.diagrams.map((d) => <option key={d.id} value={d.id} className="bg-slate-950 text-slate-100">{d.title}</option>)}
                  </select>
                </div>
              )}

              {writable && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setNewMenuOpen((v) => !v)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2 text-xs font-medium text-slate-200 hover:border-cyan-500/60 hover:text-cyan-200"
                    title="New diagram"
                  >
                    <Plus className="size-3.5" />
                    <span className="hidden md:inline">New</span>
                  </button>
                  {newMenuOpen && (
                    <div className="absolute left-0 top-9 z-40 w-48 rounded-xl border border-slate-700 bg-slate-950/95 p-1 shadow-2xl backdrop-blur-md">
                      {([
                        ["star", "Star Chart"],
                        ["connections", "Obsidian Graph"],
                        ["flow", "Flowchart"],
                        ["board", "Spatial Board"],
                      ] as const).map(([kind, title]) => (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => createDiagram(kind)}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-200 hover:bg-slate-800"
                        >
                          <DiagramIcon kind={kind} className="size-3.5 text-cyan-300" />
                          {title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {writable && activeDiagram && (
                <button
                  type="button"
                  title="Delete active diagram"
                  aria-label="Delete active diagram"
                  onClick={() => {
                    if (!window.confirm(`Remove "${activeDiagram.title}" from the draft?`)) return;
                    const rest = data.diagrams.filter((d) => d.id !== activeDiagram.id);
                    edit({ diagrams: rest });
                    setActiveDiagramId(rest[0]?.id ?? "");
                  }}
                  className="hidden size-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-950/50 hover:text-rose-300 sm:inline-flex"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          )}

          {workspace && selected !== "diagrams" && (
            <span className="text-sm font-semibold text-slate-200">
              {views.find((v) => v.key === selected)?.title}
            </span>
          )}
        </div>

        {/* Center: Status + Undo/Redo + Motion Toggle */}
        <div className="hidden items-center gap-1.5 lg:flex">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${draft ? "border-amber-500/40 bg-amber-500/10 text-amber-200" : "border-slate-800 bg-slate-900/70 text-slate-400"}`}>
            <span className={`size-1.5 rounded-full ${draft ? "bg-amber-400" : rtColor}`} />
            {busy ? "Saving..." : draft ? "Unsaved changes" : rtStatus === "open" ? "Synced live" : "Synced"}
          </span>
          {writable && (
            <>
              <button type="button" disabled={!undoStack.length} onClick={undo} title="Undo (Ctrl+Z)" aria-label="Undo" className="inline-flex size-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-35">
                <Undo2 className="size-3.5" />
              </button>
              <button type="button" disabled={!redoStack.length} onClick={redo} title="Redo (Ctrl+Y)" aria-label="Redo" className="inline-flex size-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-35">
                <Redo2 className="size-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setMotionPaused((v) => !v)}
            title={motionPaused ? "Resume canvas animations" : "Pause canvas animations"}
            aria-label={motionPaused ? "Resume canvas animations" : "Pause canvas animations"}
            className={`inline-flex size-7 items-center justify-center rounded-lg transition ${motionPaused ? "bg-amber-500/20 text-amber-300" : "text-slate-400 hover:bg-slate-800 hover:text-white"}`}
          >
            {motionPaused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
          </button>
        </div>

        {/* Right: Drive Folder + Collaborator Presence + Save + Publish */}
        <div className="flex shrink-0 items-center gap-2">
          {driveFolder?.url ? (
            <a
              href={driveFolder.url}
              target="_blank"
              rel="noopener noreferrer"
              title={`Open ${driveFolder.folderName} in Google Drive`}
              className="hidden h-8 items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 text-xs font-medium text-emerald-300 transition hover:border-emerald-400/60 hover:bg-emerald-500/15 sm:inline-flex"
            >
              <FolderOpen className="size-3.5" />
              <span className="hidden md:inline">Drive</span>
              <ExternalLinkIcon className="size-3 opacity-80" />
            </a>
          ) : driveAutoProvisionAvailable && (writable || owner) ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(async () => {
                const res = await provisionProjectDriveFolder(id);
                cache.setQueryData<WorkspaceResponse>(queryKey, (latest) =>
                  latest ? { ...latest, driveFolder: res.driveFolder } : latest);
              }, "Google Drive folder linked")}
              title="Create or link Google Drive folder for this project"
              className="hidden h-8 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-200 disabled:opacity-50 sm:inline-flex"
            >
              <FolderOpen className="size-3.5" />
              <span className="hidden md:inline">Link Drive</span>
            </button>
          ) : null}
          {peers.length > 0 && (
            <div className="hidden items-center -space-x-1.5 sm:flex" title={`Active: ${peers.map((p) => p.username).join(", ")}`}>
              {peers.slice(0, 4).map((peer) => (
                <span
                  key={peer.username}
                  className="inline-flex size-7 items-center justify-center rounded-full border-2 border-[#0b0e17] text-[10px] font-bold text-slate-950"
                  style={{ background: peer.color }}
                  title={`@${peer.username} · ${peer.view}`}
                >
                  {peer.username.slice(0, 2).toUpperCase()}
                </span>
              ))}
              {peers.length > 4 && (
                <span className="inline-flex size-7 items-center justify-center rounded-full border-2 border-[#0b0e17] bg-slate-800 text-[10px] font-semibold text-slate-200">
                  +{peers.length - 4}
                </span>
              )}
            </div>
          )}

          {selected === "diagrams" && activeDiagram && owner && workspace && (
            <button
              type="button"
              disabled={busy || Boolean(draft)}
              onClick={() => void run(async () => {
                const publication = await previewPublication(id, "diagram", activeDiagram.id);
                setPreview({ publication, revision: workspace.revision });
              })}
              className="hidden h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-medium text-slate-200 hover:border-cyan-500/60 disabled:opacity-40 sm:inline-flex"
            >
              <Globe className="size-3.5 text-cyan-400" /> Publish
            </button>
          )}

          {writable && (
            <button
              type="button"
              disabled={!draft || busy}
              onClick={saveDraft}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition disabled:opacity-40 ${draft ? "bg-cyan-500 text-slate-950 hover:bg-cyan-400" : "border border-slate-800 bg-slate-900 text-slate-400"}`}
            >
              <Save className="size-3.5" />
              <span className="hidden sm:inline">{busy ? "Saving..." : "Save"}</span>
            </button>
          )}
        </div>
      </header>

      {/* Inline error toast banner */}
      {error && (
        <div role="alert" className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-rose-500/40 bg-rose-950/70 px-3 py-1.5 text-xs text-rose-200">
          <span className="truncate">{error}</span>
          <div className="flex items-center gap-2">
            {draft && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("Discard unsaved changes?")) {
                    setDraft(null);
                    setError("");
                    void query.refetch();
                  }
                }}
                className="underline hover:text-white"
              >
                Discard draft
              </button>
            )}
            <button type="button" onClick={() => setError("")} className="text-rose-300 hover:text-white">Dismiss</button>
          </div>
        </div>
      )}

      {/* Body: Slim Left Icon Rail + Full-Height Content */}
      <div className="flex min-h-0 flex-1 flex-col-reverse md:flex-row">
        {workspace && (
          <nav
            aria-label="Workspace modules"
            className="flex h-12 shrink-0 items-center justify-around gap-1 overflow-x-auto border-t border-slate-800 bg-[#0b0e17] px-1 md:h-full md:w-[54px] md:flex-col md:justify-start md:border-r md:border-t-0 md:py-2"
          >
            {views.map(({ key, title, icon: Icon }) => {
              const active = selected === key;
              return (
                <button
                  key={key}
                  type="button"
                  title={title}
                  aria-label={title}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setParams(key === "diagrams" && activeDiagram ? { view: key, diagram: activeDiagram.id } : { view: key })}
                  className={`flex size-9 shrink-0 items-center justify-center rounded-xl transition ${active ? "bg-cyan-500/18 text-cyan-300 ring-1 ring-cyan-500/40" : "text-slate-400 hover:bg-slate-800/80 hover:text-slate-100"}`}
                >
                  <Icon className="size-4" />
                </button>
              );
            })}
          </nav>
        )}

        <main className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
          {query.isPending && (
            <div className="flex h-full items-center justify-center"><ContentState kind="loading" title="Loading workspace studio" /></div>
          )}
          {query.isError && (
            <div className="flex h-full items-center justify-center p-6"><ContentState kind="error" title="Couldn’t load workspace" description={query.error.message} actionLabel="Retry" onAction={() => void query.refetch()} /></div>
          )}
          {!query.isError && query.data && !workspace && (
            <div className="flex h-full items-center justify-center p-6">
              <ContentState
                kind="empty"
                title={query.data.canActivate ? "Start tracking this project" : "Workspace unavailable"}
                description={query.data.canActivate ? "Create a full-viewport canvas workspace for diagrams, tasks, pages, and reports." : "Ask the project owner to add you."}
                actionLabel={query.data.canActivate ? "Activate workspace" : undefined}
                onAction={() => void run(async () => { await activateWorkspace(id); await refresh(); }, "Workspace activated.")}
              />
            </div>
          )}

          {workspace && data && selected === "diagrams" && (
            <Diagrams
              projectId={id}
              data={data}
              catalog={catalog.resources}
              activeId={activeDiagram?.id}
              onSelectActiveId={(nextId) => {
                setActiveDiagramId(nextId);
                setParams({ view: "diagrams", diagram: nextId });
              }}
              onChange={writable ? (diagrams) => edit({ diagrams }) : undefined}
              onSelectionChange={setSelectedCanvasId}
              peers={peers}
              motionPaused={motionPaused}
              onToggleMotion={() => setMotionPaused((v) => !v)}
              onCursorMove={sendCursor}
              hideChrome
            />
          )}

          {workspace && data && selected !== "diagrams" && (
            <div className="ws-studio-scroll h-full overflow-y-auto bg-background text-foreground">
              <div className="mx-auto max-w-6xl p-4 sm:p-6">
                <Suspense fallback={<ContentState kind="loading" title="Loading module" />}>
                  <fieldset disabled={busy} className="min-w-0">
                  {selected === "tasks" && <Tasks key={params.get("task") ?? "list"} items={data.tasks} people={catalog.assignees} focusId={params.get("task") ?? undefined} onChange={writable ? (tasks) => edit({ tasks }) : undefined} />}
                  {selected === "pages" && <Pages projectId={id} data={data} key={params.get("page") ?? "pages"} initialId={params.get("page") ?? undefined} writable={writable} onChange={(pages) => edit({ pages })} action={(page) => publicationAction("page", page.id)} />}
                  {selected === "databases" && <Databases key={params.get("database") + ":" + params.get("record")} data={data.databases} tasks={data.tasks}
                    catalog={catalog.resources} projectId={id} initialId={params.get("database") ?? undefined} initialRecord={params.get("record") ?? undefined}
                    onChange={writable ? (databases) => edit({ databases }) : undefined} />}
                  {selected === "reports" && <Reports reports={data.reports} onChange={writable ? (reports) => edit({ reports }) : undefined} action={(report) => publicationAction("report", report.id)}
                    create={writable ? (input) => run(async () => {
                      if (draft) throw new Error("Save your workspace changes before generating a report.");
                      const result = await createReport(id, workspace.revision, input);
                      replaceCache(result.revision, { ...data, reports: [...data.reports, result.report] });
                    }, "Report draft saved.") : undefined} />}
                  {selected === "published" && (
                    <section className={surface + " space-y-3"}>
                      <h2 className="font-semibold">Published snapshots</h2>
                      {workspace.published.length === 0 && <p className="text-sm text-muted-foreground">Nothing has been published.</p>}
                      <ul className="divide-y divide-border">
                        {workspace.published.map((item) => (
                          <li className="flex flex-wrap items-center justify-between gap-2 py-3" key={item.kind + item.id}>
                            <Link className="min-w-0 break-words text-sm text-primary underline" to={`/projects/${id}?publication=${item.kind}:${item.id}`}>{item.title}</Link>
                            {owner && <Button variant="outline" size="sm" type="button" disabled={Boolean(draft)} onClick={() => void run(async () => {
                              await writePublication(id, workspace.revision, item.kind, item.id, false);
                              await refresh();
                            }, "Publication removed.")}>Unpublish</Button>}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {selected === "team" && (
                    <div className="space-y-4">
                      {owner && <WorkspaceMembers key={workspace.revision} initial={workspace} catalog={catalog} save={(members) => void run(async () => {
                        if (draft) throw new Error("Save workspace changes before updating project access.");
                        await writeMembers(id, workspace.revision, members);
                        await refresh();
                      }, "Access updated.")} />}
                      <div className={surface + " space-y-3"}>
                        <h2 className="font-semibold">Discussion</h2>
                        {!canDiscuss && <ContentAuthorshipPanel target={authorshipTarget} />}
                        {writable && canDiscuss && (
                          <form className="space-y-2" onSubmit={(event) => {
                            event.preventDefault();
                            if (!message.trim()) return;
                            void run(async () => { await addComment(id, message.trim()); setMessage(""); await comments.refetch(); });
                          }}>
                            <MentionInput value={message} onChange={setMessage} placeholder="Write a comment or mention someone" suggestions={catalog.assignees} className={input} />
                            <Button type="submit" size="sm" disabled={!message.trim() || message.length > 3000}>Post comment</Button>
                          </form>
                        )}
                        {canDiscuss && comments.isError && <p role="alert" className="text-sm text-destructive">{comments.error.message}</p>}
                        {canDiscuss && comments.data?.map((comment) => (
                          <article key={comment.id} className="space-y-1 border-t pt-3">
                            <p className="text-sm font-medium">{comment.author} <time className="text-xs font-normal text-muted-foreground" dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleString()}</time></p>
                            <p className="break-words whitespace-pre-wrap text-sm">{renderWithMentions(comment.body, "#ae4854")}</p>
                          </article>
                        ))}
                      </div>
                    </div>
                  )}
                  {selected === "history" && (
                    <section className={surface + " space-y-3"}>
                      <h2 className="font-semibold">Revision history</h2>
                      {history.isError && <p role="alert" className="text-sm text-destructive">{history.error.message}</p>}
                      {history.data?.length === 0 && <p className="text-sm text-muted-foreground">No saved revisions yet.</p>}
                      <ol className="divide-y divide-border">
                        {history.data?.map((entry) => (
                          <li key={entry.revision} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                            <div>
                              <p className="font-medium">{entry.action}</p>
                              <p className="text-xs text-muted-foreground">Revision {entry.revision} · {entry.actor} · {new Date(entry.createdAt).toLocaleString()}</p>
                            </div>
                            {writable && <Button type="button" size="sm" variant="outline" disabled={Boolean(draft)} onClick={() => void run(async () => {
                              const restored = await readRevision(id, entry.revision);
                              setDraft({ revision: workspace.revision, data: restored, base: workspace.data });
                            }, "Revision copied to your draft.")}>Restore to draft</Button>}
                          </li>
                        ))}
                      </ol>
                    </section>
                  )}
                </fieldset>
                </Suspense>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Publish Preview Dialog */}
      <Dialog open={Boolean(preview)} onOpenChange={(open) => { if (!open && !busy) setPreview(null); }}>
        {preview && (
          <DialogContent className="max-h-[90dvh] max-w-6xl overflow-y-auto">
            <DialogHeader><DialogTitle>{preview.publication.title}</DialogTitle><DialogDescription>Guest preview</DialogDescription></DialogHeader>
            <Suspense fallback={<ContentState kind="loading" title="Loading preview" />}>
              <PublicationView publication={preview.publication} privatePreview />
            </Suspense>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button variant="outline" type="button" disabled={busy} onClick={() => setPreview(null)}>Cancel</Button>
              <Button type="button" disabled={busy} onClick={() => void run(async () => {
                await writePublication(id, preview.revision, preview.publication.kind, preview.publication.id, true);
                setPreview(null);
                await refresh();
              }, "Snapshot published.")}>Publish snapshot</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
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
