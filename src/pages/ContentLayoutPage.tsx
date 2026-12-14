import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { Button, buttonVariants } from "@/components/ui/button";
import { ContentState } from "@/components/ContentState";
import { showValidation } from "@/components/ui/validation-dialog";
import { getCharacter, getCreature, getEvent, getGalleryItem, getNewsItem, getOther, getPlace, getProject, getTech } from "@/services/api";
import { collectionContext, type ContextItem } from "@/features/workspace/layoutContext";
import { useWorkspaceUserId, workspaceQueryKey } from "@/features/workspace/session";
import { readLayout, writeLayout } from "@/features/workspace/api";
import { ActionPicker, DraftBar } from "@/features/workspace/EditorControls";
import { toast } from "@/components/ui/sonner";
import { LayoutEditor } from "@/features/workspace/LayoutEditor";
import { resourceUrl, type ContentKind, type Layout, type LayoutDraft } from "@/features/workspace/types";

const getEntry: Record<ContentKind, (id: string) => Promise<ContextItem | null | undefined>> = {
  project: getProject, characters: getCharacter, places: getPlace, tech: getTech, creatures: getCreature,
  events: getEvent, other: getOther, gallery: (id) => getGalleryItem(id).then(() => ({})), news: getNewsItem,
};

export default function ContentLayoutPage() {
  const params = useParams();
  const id = params.entityId ?? "";
  const kind = params.kind as ContentKind;
  const userId = useWorkspaceUserId();
  if (!userId) return <ContentState kind="empty" title="Sign in to edit this layout" />;
  if (!Object.prototype.hasOwnProperty.call(getEntry, kind) || !id) return <ContentState kind="empty" title="Content page not found" />;
  return <ContentLayoutForm key={userId + ":" + kind + ":" + id} kind={kind} id={id} userId={userId} />;
}

function ContentLayoutForm({ kind, id, userId }: { kind: ContentKind; id: string; userId: string }) {
  const query = useQuery({ queryKey: workspaceQueryKey(userId, "layout-draft", kind, id), queryFn: () => readLayout(kind, id), retry: false });
  const contextQuery = useQuery({ queryKey: workspaceQueryKey(userId, "layout-entry", kind, id), queryFn: () => getEntry[kind](id), retry: false });
  const cache = useQueryClient();
  const [saved, setSaved] = useState<LayoutDraft | null>(null);
  const [draft, setDraft] = useState<Layout | null>(null);
  const [draftRevision, setDraftRevision] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const baseline = query.isError ? undefined : saved ?? query.data;
  const document = baseline ? draft ?? baseline.draft : undefined;
  const dirty = Boolean(draft && JSON.stringify(draft) !== JSON.stringify(baseline?.draft));

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (error) window.document.getElementById("layout-error")?.scrollIntoView({ block: "nearest" });
  }, [error]);

  async function save(action: "save" | "publish" | "unpublish") {
    if (!document || !baseline || busy) return;
    setError("");
    setBusy(true);
    try {
      const next = await writeLayout(kind, id, draftRevision ?? baseline.revision, document, action);
      const state = { ...next, progress: baseline.progress };
      setSaved(state);
      setDraft(null);
      setDraftRevision(null);
      cache.setQueryData(workspaceQueryKey(userId, "layout-draft", kind, id), state);
      void cache.invalidateQueries({ queryKey: ["published-layout", kind, id] });
      toast.success(action === "publish" ? "Layout published." : action === "unpublish" ? "Layout unpublished." : "Draft saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn’t save the layout.");
    } finally {
      setBusy(false);
    }
  }
  const entries = kind === "gallery" ? [] : kind === "news" ? ["documents"] as const : ["documents", "metadata"] as const;
  return <div className="workspace-editor mx-auto max-w-6xl space-y-5 p-4 pt-2 sm:space-y-6 sm:p-6">
    <nav className="flex flex-wrap items-center gap-2" aria-label="Layout navigation">
      <Link to="/author" className={buttonVariants({ variant: "ghost", size: "sm", className: "-ml-2 px-2 min-h-10 text-muted-foreground" })} onClick={(event) => {
        if (dirty && !window.confirm("Leave with unsaved layout changes?")) event.preventDefault();
      }}><ArrowLeft /> Author Panel</Link>
      <Link to={resourceUrl({ kind: "content", category: kind, id })} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "ghost", size: "sm", className: "ml-auto px-2 min-h-10" })}><Eye /> Published page</Link>
    </nav>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><p className="text-sm font-medium text-muted-foreground">{baseline?.published ? "Published layout" : "Layout draft"}</p><h1 className="mt-1 font-display text-xl text-primary sm:text-2xl">Page layout</h1></div>
      {baseline && <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy || !document?.sections.some((section) => section.blocks.length)} onClick={() => showValidation({
          variant: "info", title: "Publish layout?", description: "Archive readers will see this layout.", confirmLabel: "Publish", cancelLabel: "Cancel", onConfirm: () => save("publish"),
        })}>Publish</Button>
        {baseline.published && <ActionPicker label="Publishing options" disabled={busy} actions={[
          { title: "Unpublish", icon: EyeOff, destructive: true, run: () => showValidation({
            variant: "warning", title: "Unpublish layout?", description: "Readers will see the original page. Your layout stays in drafts.",
            confirmLabel: "Unpublish", cancelLabel: "Cancel", onConfirm: () => save("unpublish"),
          }) },
        ]} />}
      </div>}
    </div>
    {error && <div id="layout-error" className="scroll-mt-16 space-y-2">
      <p role="alert" className="text-sm text-destructive">{error}</p>
      <Button type="button" variant="outline" size="sm" onClick={async () => {
        if (dirty && !window.confirm("Replace this unsaved layout with the latest saved revision?")) return;
        const result = await query.refetch();
        if (result.data) { setSaved(result.data); setDraft(null); setDraftRevision(null); setError(""); }
      }}>Reload saved layout</Button>
    </div>}
    {query.isPending && <ContentState kind="loading" title="Loading layout" />}
    {query.isError && <ContentState kind="error" title="Couldn’t load layout" description={query.error.message} actionLabel="Retry" onAction={() => void query.refetch()} />}
    {document && <fieldset className="min-w-0" disabled={busy}>
      <LayoutEditor document={document} onChange={(next) => {
          if (draftRevision === null && baseline) setDraftRevision(baseline.revision);
          setDraft(next);
        }} entries={[...entries]} mediaFolder={kind === "project" ? "projects" : kind === "gallery" || kind === "news" ? kind : "lore"} allowProgress={kind === "project" && baseline?.progress != null}
        context={{ ...collectionContext(contextQuery.data ?? {}), percent: baseline?.progress ?? undefined }} />
    </fieldset>}
    {dirty && document && <DraftBar label="Save draft" busy={busy} onSave={() => void save("save")} />}
  </div>;
}
