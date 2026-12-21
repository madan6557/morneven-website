import { memo, type PointerEvent } from "react";
import { Cloud, FileText, Flag, Link2, MapPin, Sparkles, User, Wrench, BookOpen, BarChart3, CheckSquare, Database } from "lucide-react";
import type { CatalogItem, ExternalLink } from "../types";
import { categoryMeta } from "./palette";

function CategoryIcon({ category }: { category?: string }) {
  switch (category) {
    case "characters": return <User className="size-3 shrink-0" />;
    case "places": return <MapPin className="size-3 shrink-0" />;
    case "tech": return <Wrench className="size-3 shrink-0" />;
    case "events": return <Flag className="size-3 shrink-0" />;
    case "page": return <FileText className="size-3 shrink-0" />;
    case "report": return <BarChart3 className="size-3 shrink-0" />;
    case "task": return <CheckSquare className="size-3 shrink-0" />;
    case "record": return <Database className="size-3 shrink-0" />;
    case "link": return <Cloud className="size-3 shrink-0" />;
    case "note": return <BookOpen className="size-3 shrink-0" />;
    default: return <Sparkles className="size-3 shrink-0" />;
  }
}

export const EntityCard = memo(function EntityCard({
  title,
  summary,
  category,
  thumbnail,
  status,
  progress,
  accentColor,
  links = [],
  selected = false,
  peerBadge,
  shape,
  compact = false,
  showPorts = false,
  onSelect,
  onDoubleClick,
  onDragStart,
  onPortStart,
  onPortDrop,
  className = "",
  style,
}: {
  title: string;
  summary?: string;
  category?: string;
  thumbnail?: string;
  status?: string;
  progress?: number;
  accentColor?: string;
  links?: ExternalLink[];
  selected?: boolean;
  peerBadge?: { username: string; color: string };
  shape?: "start" | "step" | "decision";
  compact?: boolean;
  showPorts?: boolean;
  onSelect?: () => void;
  onDoubleClick?: () => void;
  onDragStart?: (e: PointerEvent<HTMLElement>) => void;
  onPortStart?: (e: PointerEvent<HTMLButtonElement>) => void;
  onPortDrop?: () => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const cat = categoryMeta(category);
  const accent = accentColor || cat.color;
  const ringStyle = selected
    ? { borderColor: accent, boxShadow: `0 0 0 2px ${accent}44, 0 12px 28px rgba(0,0,0,0.45)` }
    : peerBadge
      ? { borderColor: peerBadge.color, boxShadow: `0 0 0 2px ${peerBadge.color}55, 0 8px 20px rgba(0,0,0,0.35)` }
      : undefined;

  return (
    <div
      data-canvas-node="true"
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onPointerDown={onDragStart}
      onPointerUp={onPortDrop}
      onClick={(e) => { e.stopPropagation(); onSelect?.(); }}
      onDoubleClick={(e) => { e.stopPropagation(); onDoubleClick?.(); }}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.stopPropagation(); onDoubleClick?.() ?? onSelect?.(); }
        if (e.key === " ") { e.preventDefault(); e.stopPropagation(); onSelect?.(); }
      }}
      style={{ ...style, ...ringStyle }}
      className={`group relative flex flex-col border border-slate-700/75 bg-[#101420]/95 text-left text-slate-100 shadow-lg backdrop-blur-sm transition-colors hover:border-slate-500/80 focus:outline-none ${shape === "start" ? "rounded-full px-6 py-3 justify-center" : compact ? "rounded-xl p-2.5" : "rounded-xl p-3"} ${className}`}
    >
      {/* Colored top accent strip */}
      {shape !== "start" && (
        <span
          className="pointer-events-none absolute inset-x-3 top-0 h-[2px] rounded-full"
          style={{ background: accent }}
        />
      )}

      {/* Collaborator active selection pill */}
      {peerBadge && (
        <span
          className="pointer-events-none absolute -top-5 right-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-slate-950 shadow"
          style={{ background: peerBadge.color }}
        >
          {peerBadge.username}
        </span>
      )}

      <div className={`flex min-h-0 flex-1 flex-col overflow-hidden ${shape === "start" ? "justify-center" : ""}`}>
        {/* Optional thumbnail */}
        {thumbnail && !compact && (
          <div className="mb-2 h-20 w-full shrink-0 overflow-hidden rounded-lg bg-slate-900/80">
            <img src={thumbnail} alt="" className="h-full w-full object-cover" loading="lazy" />
          </div>
        )}

        {/* Meta row */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span
            className="inline-flex min-w-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium leading-none"
            style={{ background: `${accent}22`, color: accent }}
          >
            <CategoryIcon category={category} />
            <span className="truncate">{shape === "decision" ? "Decision" : cat.label}</span>
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            {status && (
              <span className="inline-flex shrink-0 items-center rounded-full border border-slate-700/80 bg-slate-900/80 px-1.5 py-0.5 text-[10px] leading-none capitalize text-slate-300">
                {status.replaceAll("_", " ")}
              </span>
            )}
            {links.length > 0 && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium leading-none text-emerald-300" title={`${links.length} attached link(s)`}>
                <Link2 className="size-2.5 shrink-0" /> {links.length}
              </span>
            )}
          </div>
        </div>

        {/* Title */}
        <h4 className={`mt-1.5 font-semibold leading-snug text-slate-100 ${compact ? "line-clamp-1 text-xs" : "line-clamp-2 text-sm"}`}>
          {title}
        </h4>

        {/* Summary */}
        {summary && !compact && (
          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
            {summary}
          </p>
        )}

        {/* Progress bar */}
        {typeof progress === "number" && (
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
              <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(100, progress))}%`, background: accent }} />
            </div>
            <span className="text-[10px] leading-none tabular-nums text-slate-400">{progress}%</span>
          </div>
        )}
      </div>

      {/* Connection ports */}
      {showPorts && (
        <>
          <span
            className="pointer-events-none absolute -left-px top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-500 bg-slate-900 opacity-0 transition group-hover:opacity-100"
            aria-hidden="true"
          />
          <button
            type="button"
            aria-label={`Connect from ${title}`}
            title="Drag to connect"
            onPointerDown={(e) => { e.stopPropagation(); onPortStart?.(e); }}
            className="absolute -right-px top-1/2 size-3.5 translate-x-1/2 -translate-y-1/2 cursor-crosshair rounded-full border-2 border-cyan-300 bg-slate-950 opacity-0 shadow transition hover:scale-125 group-hover:opacity-100 focus:opacity-100"
          />
        </>
      )}
    </div>
  );
});

export function catalogPreviewProps(item?: CatalogItem) {
  if (!item) return {};
  return {
    category: item.category ?? (item.reference.kind === "content" ? item.reference.category : item.reference.kind),
    summary: item.summary,
    thumbnail: item.thumbnail,
    status: item.status,
    progress: item.progress,
  };
}
