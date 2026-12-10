import { useCallback, useDeferredValue, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getProjectsPage } from "@/services/api";
import { AuthenticatedImage } from "@/components/AuthenticatedImage";
import type { Project } from "@/types";
import { useAuth } from "@/contexts/AuthContext";
import { useArchivePage } from "@/hooks/useArchivePage";
import { Archive, Plus, Search } from "lucide-react";
import { ContentState } from "@/components/ContentState";
import { canAccessAuthorPanel } from "@/lib/pl";
import { projectCredit } from "@/lib/contentIdentity";

const tabs = ["All", "Planning", "On Progress", "On Hold", "Completed", "Canceled", "Archived"] as const;
type Tab = typeof tabs[number];
const PROJECT_PAGE_SIZE = 24;

function projectStatusClass(status: Project["status"]) {
  switch (status) {
    case "Planning":
      return "text-primary";
    case "On Progress":
      return "text-accent";
    case "On Hold":
      return "text-accent-orange";
    case "Completed":
      return "text-accent-yellow";
    default:
      return "text-destructive";
  }
}

export default function ProjectsPage() {
  const [params, setParams] = useSearchParams();
  const selected = params.get("tab") as Tab;
  const active: Tab = tabs.includes(selected) ? selected : "All";
  function setActive(value: Tab) {
    const next = new URLSearchParams(params);
    if (value === "All") next.delete("tab");
    else next.set("tab", value);
    setParams(next, { replace: true });
  }
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const { personnelLevel, track } = useAuth();
  const canCreateProject = canAccessAuthorPanel({ level: personnelLevel, track, section: "projects" });
  const fetchPage = useCallback((page: number) => getProjectsPage({
    page,
    pageSize: PROJECT_PAGE_SIZE,
    status: active === "All" || active === "Archived" ? undefined : active,
    archived: active === "Archived",
    search: deferredSearch,
  }), [active, deferredSearch]);
  const { items: projects, pageInfo, loading, error, loadNext } = useArchivePage(fetchPage);
  const hasFilters = Boolean(search.trim()) || active !== "All";

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 md:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl tracking-[0.1em] text-primary">PROJECTS</h1>
          <div className="mecha-line w-32 mt-2" />
        </div>
        {canCreateProject && (
          <Link to="/author?tab=projects&action=create" className="inline-flex w-fit items-center gap-1 rounded-sm bg-primary px-3 py-1.5 text-xs font-display tracking-wider text-primary-foreground transition-opacity hover:opacity-90">
            <Plus className="h-3 w-3" /> New project
          </Link>
        )}
      </div>

      <div className="flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search projects"
            placeholder="Search projects"
            className="adaptive-surface-soft h-11 w-full rounded-md border py-2 pl-10 pr-3 text-sm font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span id="project-status-label">Status</span>
          <select aria-labelledby="project-status-label" value={active} onChange={(e) => setActive(e.target.value as Tab)} className="h-11 flex-1 rounded-md border bg-card px-3 text-foreground">
            {tabs.map((tab) => <option key={tab} value={tab}>{tab === "On Progress" ? "In progress" : tab}</option>)}
          </select>
        </label>
      </div>

      {error && (
        <ContentState kind="error" title={projects.length ? "Couldn’t load more projects" : "Couldn’t load projects"} description={error} actionLabel="Retry" onAction={loadNext} />
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {loading && projects.length === 0 && (
          <div className="col-span-full">
            <ContentState
              kind="loading"
              title="Loading projects"
            />
          </div>
        )}
        {!loading && !error && projects.length === 0 && (
          <div className="col-span-full">
            <ContentState
              kind="empty"
              title={hasFilters ? "No matching projects" : "No projects yet"}
              actionLabel={hasFilters ? "Clear filters" : undefined}
              onAction={() => { setSearch(""); setActive("All"); }}
            />
          </div>
        )}
        {projects.map((p) => {
          const credit = projectCredit(p);

          return (
            <Link key={p.id} to={`/projects/${p.id}`} className="block">
              <div className={`hud-border adaptive-surface-interactive overflow-hidden hover:glow-primary transition-shadow ${p.archived ? "opacity-70" : ""}`}>
                {p.thumbnail ? (
                  <div className="adaptive-surface-muted aspect-video rounded-sm overflow-hidden">
                    <AuthenticatedImage src={p.thumbnail} alt={p.title} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                  </div>
                ) : (
                  <div className="adaptive-surface-muted aspect-video rounded-sm flex items-center justify-center">
                    <span className="text-xs text-muted-foreground font-heading tracking-wider">NO IMAGE</span>
                  </div>
                )}
                <div className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-heading text-base text-foreground">{p.title}</h3>
                    {p.archived && (
                      <span className="text-[9px] font-display tracking-wider uppercase border border-muted-foreground/40 text-muted-foreground px-1.5 py-0.5 rounded-sm flex items-center gap-1">
                        <Archive className="h-2.5 w-2.5" /> Archived
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground font-body line-clamp-2">{p.shortDesc}</p>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className={`inline-block text-[10px] font-display tracking-wider uppercase ${projectStatusClass(p.status)}`}>{p.status}</span>
                    {credit && (
                      <span className="text-[9px] font-display tracking-wider uppercase text-muted-foreground">
                        by {credit}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-3 pt-2">
        {pageInfo && projects.length > 0 && (
          <p className="text-[11px] font-display tracking-wider text-muted-foreground uppercase">
            Showing {projects.length} of {pageInfo.total}
          </p>
        )}
        {pageInfo?.hasNextPage && !error && (
          <button
            type="button"
            onClick={loadNext}
            disabled={loading}
            className="px-4 py-2 text-xs font-display tracking-wider border border-primary text-primary rounded-sm hover:bg-primary hover:text-primary-foreground disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-primary transition-colors"
          >
            {loading ? "LOADING..." : "LOAD MORE"}
          </button>
        )}
        {loading && !pageInfo?.hasNextPage && !error && (
          <p className="text-sm text-muted-foreground font-body">Loading projects...</p>
        )}
      </div>
    </div>
  );
}
