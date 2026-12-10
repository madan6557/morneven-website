import { useCallback, useDeferredValue, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Search } from "lucide-react";
import { getGalleryPage } from "@/services/api";
import { AuthenticatedImage } from "@/components/AuthenticatedImage";
import { ContentMetricPill } from "@/components/ContentMetricPill";
import { ContentState } from "@/components/ContentState";
import { useArchivePage } from "@/hooks/useArchivePage";
import { useAuth } from "@/contexts/AuthContext";
import { canAccessAuthorPanel } from "@/lib/pl";

const typeTabs = ["All", "Image", "Video"] as const;
type GalleryTypeTab = typeof typeTabs[number];
type SortOption = "newest" | "oldest" | "title";

function getResponsivePageSize() {
  if (typeof window === "undefined") return 24;
  if (window.matchMedia("(max-width: 640px)").matches) return 12;
  if (window.matchMedia("(max-width: 1024px)").matches) return 18;
  return 24;
}

export default function GalleryPage() {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<GalleryTypeTab>("All");
  const [sort, setSort] = useState<SortOption>("newest");
  const [pageSize, setPageSize] = useState(getResponsivePageSize);
  const deferredSearch = useDeferredValue(search);
  const { personnelLevel, track } = useAuth();
  const canUploadGallery = canAccessAuthorPanel({ level: personnelLevel, track, section: "gallery" });

  useEffect(() => {
    const updatePageSize = () => setPageSize(getResponsivePageSize());
    window.addEventListener("resize", updatePageSize);
    return () => window.removeEventListener("resize", updatePageSize);
  }, []);

  const fetchPage = useCallback((page: number) => getGalleryPage({
    page,
    pageSize,
    search: deferredSearch,
    sort,
    type: typeFilter === "Image" ? "image" : typeFilter === "Video" ? "video" : "All",
  }), [deferredSearch, pageSize, sort, typeFilter]);
  const { items, pageInfo, loading: isLoading, error, loadNext } = useArchivePage(fetchPage);
  const hasFilters = Boolean(search.trim()) || typeFilter !== "All";

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 md:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl tracking-[0.1em] text-primary">GALLERY</h1>
          <div className="mecha-line w-32 mt-2" />
        </div>
        {canUploadGallery && (
          <Link to="/author?tab=gallery&action=create" className="inline-flex w-fit items-center gap-1 rounded-sm bg-primary px-3 py-1.5 text-xs font-display tracking-wider text-primary-foreground transition-opacity hover:opacity-90">
            <Plus className="h-3 w-3" /> UPLOAD
          </Link>
        )}
      </div>

      {/* Search and filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:min-w-52 sm:flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="search"
            aria-label="Search gallery"
            placeholder="Search gallery"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-11 w-full pl-10 pr-3 py-2 bg-card border border-border rounded-sm text-sm font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {typeTabs.map((t) => (
            <button
              key={t}
              aria-pressed={typeFilter === t}
              onClick={() => setTypeFilter(t)}
              className={`min-h-11 rounded-md border px-3 py-2 text-sm transition-colors
                ${typeFilter === t ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:bg-muted"}`}
            >
              {t}
            </button>
          ))}
          <label className="flex items-center gap-2 text-sm">
            <span id="gallery-sort-label">Sort</span>
            <select aria-labelledby="gallery-sort-label" className="h-11 rounded-md border bg-card px-2" value={sort} onChange={(e) => setSort(e.target.value as SortOption)}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="title">Title A–Z</option>
            </select>
          </label>
        </div>
      </div>

      {/* Grid */}
      <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))]">
        {items.map((item) => {
          const thumbnailSrc = item.thumbnail || (item.type === "image" ? item.mediaUrl || item.videoUrl : "");

          return (
            <Link key={item.id} to={`/gallery/${item.id}`} className="block group">
              <div className="hud-border-sm bg-card overflow-hidden hover:glow-primary transition-shadow">
                <div className="aspect-video bg-muted overflow-hidden flex items-center justify-center relative">
                  {thumbnailSrc ? (
                    <AuthenticatedImage
                      src={thumbnailSrc}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-xs text-muted-foreground font-heading tracking-wider">
                      {item.type === "video" ? "VIDEO" : "IMAGE"}
                    </span>
                  )}
                  {item.type === "video" && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-primary/80 flex items-center justify-center">
                        <div className="w-0 h-0 border-l-[8px] border-l-primary-foreground border-t-[5px] border-t-transparent border-b-[5px] border-b-transparent ml-0.5" />
                      </div>
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <h3 className="text-sm font-heading break-words text-foreground group-hover:text-primary transition-colors">{item.title}</h3>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] text-muted-foreground font-body">{item.date}</p>
                      {item.uploadedBy && (
                        <p className="mt-0.5 truncate text-[9px] font-display uppercase tracking-wider text-muted-foreground">
                          by {item.uploadedBy}
                        </p>
                      )}
                    </div>
                    <ContentMetricPill kind="views" value={item.views} label="Views" />
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {error && (
        <ContentState kind="error" title={items.length ? "Couldn’t load more gallery items" : "Couldn’t load gallery"} description={error} actionLabel="Retry" onAction={loadNext} />
      )}
      {!isLoading && !error && items.length === 0 && (
        <ContentState kind="empty" title={hasFilters ? "No matching items" : "No gallery items yet"} actionLabel={hasFilters ? "Clear filters" : undefined} onAction={() => { setSearch(""); setTypeFilter("All"); }} />
      )}

      {(pageInfo || isLoading) && (
        <div className="flex flex-col items-center gap-3 pt-2">
          {pageInfo && items.length > 0 && (
            <p className="text-[11px] font-display tracking-wider text-muted-foreground uppercase">
              Showing {items.length} of {pageInfo.total}
            </p>
          )}
          {pageInfo?.hasNextPage && !error && (
            <button
              onClick={loadNext}
              disabled={isLoading}
              className="px-4 py-2 text-xs font-display tracking-wider border border-primary text-primary rounded-sm hover:bg-primary hover:text-primary-foreground disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-primary transition-colors"
            >
              {isLoading ? "LOADING..." : "LOAD MORE"}
            </button>
          )}
          {isLoading && !pageInfo?.hasNextPage && !error && (
            <p className="text-xs text-muted-foreground font-body">Loading gallery...</p>
          )}
        </div>
      )}
    </div>
  );
}
