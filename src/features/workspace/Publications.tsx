import { lazy, Suspense, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Maximize2, X } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { isDesktopApp } from "@/services/desktop/runtime";
import { useWorkspaceUserId, workspaceQueryKey } from "./session";
import type { Project } from "@/types";
import { readPublications, readWorkspace } from "./api";
import { collectionContext } from "./layoutContext";
import type { DetailModalTarget } from "./canvas/DetailModal";
import { LayoutRenderer, surface } from "./LayoutRenderer";
import { ReportView } from "./Reports";
import type { Publication, PublishedConnections } from "./types";

const StarChartCanvas = lazy(() => import("./canvas/StarChartCanvas").then((m) => ({ default: m.StarChartCanvas })));
const ObsidianGraphCanvas = lazy(() => import("./canvas/ObsidianGraphCanvas").then((m) => ({ default: m.ObsidianGraphCanvas })));
const FlowchartCanvas = lazy(() => import("./canvas/FlowchartCanvas").then((m) => ({ default: m.FlowchartCanvas })));
const SpatialBoardCanvas = lazy(() => import("./canvas/SpatialBoardCanvas").then((m) => ({ default: m.SpatialBoardCanvas })));
const DetailModal = lazy(() => import("./canvas/DetailModal").then((m) => ({ default: m.DetailModal })));

function DiagramPublication({
  diagram,
  privatePreview,
}: {
  diagram: Extract<Publication, { kind: "diagram" }>["snapshot"];
  privatePreview?: boolean;
}) {
  const [fullscreen, setFullscreen] = useState(false);
  const [modalTarget, setModalTarget] = useState<DetailModalTarget | null>(null);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setFullscreen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const canvas = (
    <Suspense fallback={<div className="flex h-full w-full items-center justify-center bg-[#090b12] text-xs text-slate-400">Loading diagram...</div>}>
      {diagram.kind === "star" && (
        <StarChartCanvas
          diagram={diagram}
          onSelect={() => undefined}
          onOpenModal={(selection) => setModalTarget({ kind: "star", diagram, selection })}
        />
      )}
      {diagram.kind === "flow" && (
        <FlowchartCanvas
          diagram={diagram}
          onSelectNode={() => undefined}
          onSelectEdge={() => undefined}
          onOpenModal={(node) => setModalTarget({ kind: "flow-node", node })}
        />
      )}
      {diagram.kind === "board" && (
        <SpatialBoardCanvas
          diagram={diagram}
          onSelectNode={() => undefined}
          onSelectFrame={() => undefined}
          onSelectEdge={() => undefined}
          onOpenModal={(node) => setModalTarget({ kind: "board-node", node })}
        />
      )}
      {diagram.kind === "publishedConnections" && (
        <ObsidianGraphCanvas
          published={diagram as PublishedConnections}
          onSelect={() => undefined}
          onOpenModal={(node) => setModalTarget({ kind: "graph-node", node })}
        />
      )}
    </Suspense>
  );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          {diagram.title} · Interactive read-only canvas
        </span>
        <Button type="button" variant="outline" size="sm" onClick={() => setFullscreen(true)}>
          <Maximize2 className="size-3.5" /> Fullscreen explorer
        </Button>
      </div>

      {!fullscreen && (
        <div className="h-[64dvh] min-h-[420px] overflow-hidden rounded-xl border border-slate-800 bg-[#090b12]">
          {canvas}
        </div>
      )}

      {fullscreen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#090b12]">
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950/95 px-4 text-slate-100">
            <span className="truncate text-sm font-semibold">{diagram.title}</span>
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <X className="size-3.5" /> Exit fullscreen
            </button>
          </div>
          <div className="min-h-0 flex-1">{canvas}</div>
        </div>
      )}

      {diagram.kind === "publishedConnections" && !privatePreview && diagram.entries.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1 text-xs">
          {diagram.entries.map((entry) => (
            <Link
              key={entry.id}
              to={`?publication=${entry.kind}:${entry.id}`}
              className="rounded-full border border-border bg-background px-2.5 py-1 text-primary hover:underline"
            >
              {entry.title}
            </Link>
          ))}
        </div>
      )}

      {modalTarget && (
        <Suspense fallback={null}>
          <DetailModal
            target={modalTarget}
            catalog={[]}
            onNavigateStar={(selection) => {
              if (diagram.kind === "star") setModalTarget({ kind: "star", diagram, selection });
            }}
            onClose={() => setModalTarget(null)}
          />
        </Suspense>
      )}
    </div>
  );
}

export function PublicationView({ publication, project, privatePreview = false }: { publication: Publication; project?: Project; privatePreview?: boolean }) {
  if (publication.kind === "page") return <LayoutRenderer document={publication.snapshot.layout} context={project ? collectionContext(project) : undefined} />;
  if (publication.kind === "report") return <ReportView report={publication.snapshot} />;
  return <DiagramPublication diagram={publication.snapshot} privatePreview={privatePreview} />;
}

export function ProjectPublications({ project }: { project: Project }) {
  const [params] = useSearchParams();
  const userId = useWorkspaceUserId();
  const publicQuery = useQuery({ queryKey: ["project-publications", project.id], queryFn: () => readPublications(project.id), retry: false, enabled: !isDesktopApp });
  const privateQuery = useQuery({
    queryKey: workspaceQueryKey(userId, "workspace", project.id), queryFn: () => readWorkspace(project.id), retry: false,
    enabled: !isDesktopApp && userId !== null,
  });
  const items = publicQuery.data ?? [];
  const active = items.find((item) => item.kind + ":" + item.id === params.get("publication"));
  const hasWorkspace = Boolean(userId && !privateQuery.isError && (privateQuery.data?.workspace ?? privateQuery.data?.canActivate));
  if (!items.length && !hasWorkspace) return null;
  return <section className={surface + " space-y-3"}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-heading text-xl font-semibold">Project pages</h2>
      {hasWorkspace && <Link className="inline-flex items-center gap-2 text-sm text-primary underline underline-offset-4" to={`/projects/${project.id}/workspace`}>Workspace <ArrowUpRight className="size-4" /></Link>}
    </div>
    {items.length > 0 && <nav className="flex flex-wrap gap-2" aria-label="Published project pages">
      {items.map((item) => <Link key={item.kind + item.id} className={`min-w-0 break-words rounded-md border px-3 py-2 text-sm ${item === active ? "border-primary bg-primary/10 font-semibold" : "bg-background"}`}
        aria-current={item === active ? "page" : undefined} to={`?publication=${item.kind}:${item.id}`}>{item.title}</Link>)}
    </nav>}
    {active && <div className="min-w-0 pt-2" key={active.id}><PublicationView publication={active} project={project} /></div>}
  </section>;
}
