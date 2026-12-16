import { Eye, Star } from "lucide-react";
import { setLoreStar } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { formatCompactNumber } from "@/lib/formatNumber";
import { isDesktopApp } from "@/services/desktop/runtime";
import { ContentAuthorshipBadge, useContentAuthorship, type AuthorshipType } from "@/components/ContentAuthorship";

interface Props {
  category: string;
  id: string;
  views?: number;
  stars?: number;
  viewerStarred?: boolean;
  onChange: (metrics: { views: number; stars: number; viewerStarred: boolean }) => void;
}

const authorshipTypes: Record<string, AuthorshipType> = {
  characters: "character", places: "place", creatures: "creature", technology: "technology", events: "event", other: "other"
};

export function LoreEngagementBar({ category, id, views = 0, stars = 0, viewerStarred = false, onChange }: Props) {
  const { role } = useAuth();
  const entityType = authorshipTypes[category];
  const target = entityType ? { entityType, entityId: id } : undefined;
  const authorship = useContentAuthorship(target);
  const canStar = role !== "guest" && Boolean(authorship.data?.interactionsEnabled);

  if (isDesktopApp) return null;

  const toggleStar = async () => {
    if (!canStar) return;
    try { onChange(await setLoreStar(category, id, !viewerStarred)); }
    catch { void authorship.refetch(); }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1 rounded-sm border border-border/70 bg-background/50 px-2 py-1 text-[10px] font-display uppercase tracking-[0.08em] text-muted-foreground">
        <Eye className="h-3 w-3" />
        {formatCompactNumber(views)} views
      </span>
      {target && <ContentAuthorshipBadge target={target} />}
      {authorship.data?.interactionsEnabled && <button
        type="button"
        onClick={toggleStar}
        disabled={!canStar}
        className={`inline-flex items-center gap-1 rounded-sm border px-2 py-1 text-[10px] font-display uppercase tracking-[0.08em] transition-colors ${
          viewerStarred
            ? "border-primary/70 bg-primary/15 text-primary"
            : "border-border/70 bg-background/50 text-muted-foreground hover:border-primary/60 hover:text-primary"
        } disabled:cursor-not-allowed disabled:opacity-60`}
      >
        <Star className={`h-3 w-3 ${viewerStarred ? "fill-current" : ""}`} />
        {formatCompactNumber(stars)} stars
      </button>}
    </div>
  );
}
