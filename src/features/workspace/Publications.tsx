import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { isDesktopApp } from "@/services/desktop/runtime";
import { useWorkspaceUserId, workspaceQueryKey } from "./session";
import type { Project } from "@/types";
import { readPublications, readWorkspace } from "./api";
import { collectionContext } from "./layoutContext";
import { FlowEditor, GraphViewport, StarEditor } from "./Diagrams";
import { LayoutRenderer, surface } from "./LayoutRenderer";
import { ReportView } from "./Reports";
import type { Edge, Publication } from "./types";
import { useState } from "react";

export function PublicationView({ publication, project, privatePreview = false }: { publication: Publication; project?: Project; privatePreview?: boolean }) {
  if (publication.kind === "page") return <LayoutRenderer document={publication.snapshot.layout} context={project ? collectionContext(project) : undefined} />;
  if (publication.kind === "report") return <ReportView report={publication.snapshot} />;
  const diagram = publication.snapshot;
  if (diagram.kind === "flow") return <FlowEditor diagram={diagram} />;
  if (diagram.kind === "star") return <StarEditor diagram={diagram} />;
  return <PublishedConnections entries={diagram.entries} edges={diagram.edges ?? []} privatePreview={privatePreview} />;
}
function PublishedConnections({ entries, edges, privatePreview }: { edges: Edge[]; entries: Array<{ id: string; kind: string; title: string }>; privatePreview: boolean }) {
  const [selected, setSelected] = useState("");
  const [list, setList] = useState(false);
  const center = { id: "root", label: "Project archive", x: 20, y: 25 };
  const nodes = [center, ...entries.map((item, index) => ({ id: item.id, label: item.title, x: 190 + (index % 5) * 170, y: 110 + Math.floor(index / 5) * 100 }))];
  return <div className="space-y-3">
    <Button type="button" variant="outline" size="sm" onClick={() => setList(!list)}>{list ? "Show graph" : "Show linked pages"}</Button>
    {!list && <GraphViewport nodes={nodes} edges={[...entries.map((item) => ({ id: "root:" + item.id, from: "root", to: item.id, label: "" })), ...edges]} selected={selected} onSelect={setSelected} />}
    <div className="flex flex-wrap gap-3">{entries.filter((item) => list || item.id === selected).map((item) =>
      privatePreview ? <span className="break-words" key={item.id}>{item.title}</span>
        : <Link className="break-words text-primary underline" to={`?publication=${item.kind}:${item.id}`} key={item.id}>{item.title}</Link>
    )}</div>
  </div>;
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
