import { useMemo, useState } from "react";
import { ChevronRight, ExternalLink as ExternalLinkIcon, Film, Image as ImageIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LayoutRenderer } from "../LayoutRenderer";
import { ReportView } from "../Reports";
import { ExternalDriveLinks } from "./ExternalDriveLinks";
import { isImageUrl, safeExternalHref, toDriveEmbedUrl } from "./externalDrive";
import { STAR_STATUS_META, categoryMeta } from "./palette";
import type { StarSelection } from "./StarChartCanvas";
import type { GraphNode } from "./ObsidianGraphCanvas";
import {
  progress,
  resourceKey,
  resourceUrl,
  type BoardNode,
  type CatalogItem,
  type Data,
  type FlowNode,
  type StarChart,
  type Status,
} from "../types";

export type DetailModalTarget =
  | { kind: "star"; diagram: StarChart; selection: StarSelection }
  | { kind: "flow-node"; node: FlowNode }
  | { kind: "board-node"; node: BoardNode }
  | { kind: "graph-node"; node: GraphNode };

function LinkedEntityPreview({ item, data }: { item?: CatalogItem; data?: Data }) {
  if (!item) return null;
  const { reference } = item;
  if (reference.kind === "page" && data) {
    const page = data.pages.find((p) => p.id === reference.recordId);
    if (page) {
      return (
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
          <LayoutRenderer document={page.layout} context={{ percent: progress(data.tasks) }} />
        </div>
      );
    }
  }
  if (reference.kind === "report" && data) {
    const report = data.reports.find((r) => r.id === reference.recordId);
    if (report) return <ReportView report={report} />;
  }
  const cat = categoryMeta(item.category);
  return (
    <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ background: cat.bg, color: cat.color }}>
          {cat.label}
        </span>
        <Link to={resourceUrl(item.reference)} className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:underline">
          Open full item <ExternalLinkIcon className="size-3.5" />
        </Link>
      </div>
      {item.thumbnail && <img src={item.thumbnail} alt="" className="max-h-56 w-full rounded-lg object-cover" />}
      <h4 className="text-base font-semibold text-slate-100">{item.title}</h4>
      {item.summary && <p className="text-sm leading-relaxed text-slate-300">{item.summary}</p>}
    </div>
  );
}

function MediaFrame({ url, label }: { url?: string; label: string }) {
  const safe = safeExternalHref(url);
  if (!safe) return null;
  const embed = toDriveEmbedUrl(safe);
  if (isImageUrl(safe)) {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-black">
        <img src={safe} alt={label} className="max-h-[420px] w-full object-contain" />
      </div>
    );
  }
  if (embed) {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-black">
        <iframe
          title={label}
          src={embed}
          className="h-[360px] w-full border-0"
          allow="autoplay; fullscreen"
          sandbox="allow-scripts allow-same-origin allow-popups"
        />
      </div>
    );
  }
  return (
    <a
      href={safe}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm text-cyan-300 hover:border-cyan-500/50"
    >
      <span className="truncate">{safe}</span>
      <span className="ml-2 inline-flex shrink-0 items-center gap-1 font-medium">Open in Drive <ExternalLinkIcon className="size-4" /></span>
    </a>
  );
}

export function DetailModal({
  target,
  onNavigateStar,
  onUpdateShotStatus,
  catalog,
  data,
  onClose,
}: {
  target: DetailModalTarget | null;
  onNavigateStar?: (sel: StarSelection) => void;
  onUpdateShotStatus?: (seqId: string, shotId: string, stageId: string, status: Status) => void;
  catalog: CatalogItem[];
  data?: Data;
  onClose: () => void;
}) {
  const [mediaTab, setMediaTab] = useState<"media" | "ref">("media");
  const catalogMap = useMemo(
    () => new Map(catalog.map((c) => [resourceKey(c.reference), c])),
    [catalog],
  );
  if (!target) return null;

  const lookup = (ref?: { kind: string }) =>
    ref ? catalogMap.get(resourceKey(ref as CatalogItem["reference"])) : undefined;

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="ws-studio-scroll max-h-[88dvh] max-w-4xl overflow-y-auto border-slate-800 bg-[#0c101b] text-slate-100">
        {target.kind === "star" && (() => {
          const { diagram, selection } = target;
          if (selection.type === "stage") {
            const st = selection.stage;
            const shots = diagram.sequences.flatMap((seq) => seq.shots.map((shot) => ({ seq, shot })));
            const done = shots.filter(({ shot }) => shot.statuses[st.id] === "done").length;
            const pct = shots.length ? Math.round((done / shots.length) * 100) : 0;
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-lg">
                    <span className="size-2.5 rounded-full" style={{ background: st.color || "#22d3ee" }} />
                    {st.name}
                  </DialogTitle>
                  <DialogDescription className="text-slate-400">
                    Stage overview · {done}/{shots.length} shots completed ({pct}%)
                  </DialogDescription>
                </DialogHeader>
                {st.description && <p className="text-sm text-slate-300">{st.description}</p>}
                <div className="grid gap-2 sm:grid-cols-2">
                  {diagram.sequences.map((seq) => {
                    const sd = seq.shots.filter((sh) => sh.statuses[st.id] === "done").length;
                    const sp = seq.shots.length ? Math.round((sd / seq.shots.length) * 100) : 0;
                    return (
                      <button
                        key={seq.id}
                        type="button"
                        onClick={() => onNavigateStar?.({ type: "sequence", sequence: seq })}
                        className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition hover:border-cyan-500/50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{seq.name}</p>
                          <p className="text-xs text-slate-400">{sd}/{seq.shots.length} done ({sp}%)</p>
                        </div>
                        <ChevronRight className="size-4 text-slate-500" />
                      </button>
                    );
                  })}
                </div>
              </>
            );
          }

          if (selection.type === "sequence") {
            const seq = diagram.sequences.find((s) => s.id === selection.sequence.id) ?? selection.sequence;
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-lg"><Film className="size-4 text-cyan-400" /> {seq.name}</DialogTitle>
                  <DialogDescription className="text-slate-400">Sequence reel · {seq.shots.length} shots</DialogDescription>
                </DialogHeader>
                {seq.summary && <p className="text-sm text-slate-300">{seq.summary}</p>}
                <ExternalDriveLinks links={seq.links} />
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {seq.shots.map((shot) => {
                    const st0 = diagram.stages[0]?.id;
                    const stStatus = st0 ? (shot.statuses[st0] ?? "todo") : "todo";
                    const sm = STAR_STATUS_META[stStatus];
                    return (
                      <button
                        key={shot.id}
                        type="button"
                        onClick={() => onNavigateStar?.({ type: "shot", sequence: seq, shot })}
                        className="flex flex-col gap-1.5 rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-left transition hover:border-cyan-500/60"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold">{shot.name}</span>
                          <span className="text-xs" style={{ color: sm.color }}>{sm.glyph}</span>
                        </div>
                        <p className="line-clamp-2 text-xs text-slate-400">{shot.notes || "No shot notes."}</p>
                        {(shot.duration || shot.frames || shot.version) && (
                          <p className="text-[11px] tabular-nums text-slate-500">
                            {[shot.duration, shot.frames && `${shot.frames}f`, shot.version].filter(Boolean).join(" · ")}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
                <LinkedEntityPreview item={lookup(seq.resource)} data={data} />
              </>
            );
          }

          const seq = diagram.sequences.find((s) => s.id === selection.sequence.id) ?? selection.sequence;
          const shot = seq.shots.find((s) => s.id === selection.shot.id) ?? selection.shot;
          const activeUrl = mediaTab === "media" ? shot.mediaUrl : shot.refUrl;
          return (
            <>
              <DialogHeader>
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <button type="button" onClick={() => onNavigateStar?.({ type: "sequence", sequence: seq })} className="hover:text-cyan-300">{seq.name}</button>
                  <ChevronRight className="size-3.5" />
                  <span className="text-slate-200">{shot.name}</span>
                </div>
                <DialogTitle className="text-xl">{shot.name}</DialogTitle>
                <DialogDescription className="text-slate-400">
                  {[shot.duration && `Duration ${shot.duration}`, shot.frames && `${shot.frames} frames`, shot.version && `Version ${shot.version}`].filter(Boolean).join(" · ") || "Shot detail"}
                </DialogDescription>
              </DialogHeader>
              {(shot.mediaUrl || shot.refUrl) && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => setMediaTab("media")} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${mediaTab === "media" ? "bg-cyan-500/20 text-cyan-200" : "text-slate-400 hover:bg-slate-800"}`}>
                      <Film className="size-3.5" /> Media preview
                    </button>
                    <button type="button" onClick={() => setMediaTab("ref")} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${mediaTab === "ref" ? "bg-cyan-500/20 text-cyan-200" : "text-slate-400 hover:bg-slate-800"}`}>
                      <ImageIcon className="size-3.5" /> Reference
                    </button>
                    {safeExternalHref(activeUrl) && (
                      <a href={safeExternalHref(activeUrl)!} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:underline">
                        Open in Drive <ExternalLinkIcon className="size-3.5" />
                      </a>
                    )}
                  </div>
                  <MediaFrame url={activeUrl} label={shot.name} />
                </div>
              )}
              {shot.notes && <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-300">{shot.notes}</p>}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Multi-Stage Pipeline</p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {diagram.stages.map((st) => {
                    const cur = shot.statuses[st.id] ?? "todo";
                    const sm = STAR_STATUS_META[cur];
                    return (
                      <div key={st.id} className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
                        <p className="text-xs font-medium text-slate-300">{st.name}</p>
                        {onUpdateShotStatus ? (
                          <select
                            aria-label={`${st.name} status for ${shot.name}`}
                            value={cur}
                            onChange={(e) => onUpdateShotStatus(seq.id, shot.id, st.id, e.target.value as Status)}
                            style={{ color: sm.color }}
                            className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-semibold focus:outline-none"
                          >
                            {Object.entries(STAR_STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.glyph} {v.label}</option>)}
                          </select>
                        ) : (
                          <p className="mt-1 text-xs font-semibold" style={{ color: sm.color }}>{sm.glyph} {sm.label}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
              <ExternalDriveLinks links={shot.links} />
              <LinkedEntityPreview item={lookup(shot.resource)} data={data} />
            </>
          );
        })()}

        {target.kind === "flow-node" && (
          <>
            <DialogHeader>
              <DialogTitle>{target.node.label}</DialogTitle>
              <DialogDescription className="text-slate-400">Flow node details & linked project documentation</DialogDescription>
            </DialogHeader>
            {target.node.notes && <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-300">{target.node.notes}</p>}
            <LinkedEntityPreview item={lookup(target.node.resource)} data={data} />
            <ExternalDriveLinks links={target.node.links} />
          </>
        )}

        {target.kind === "board-node" && (
          <>
            <DialogHeader>
              <DialogTitle>{target.node.title}</DialogTitle>
              <DialogDescription className="text-slate-400">Spatial board card</DialogDescription>
            </DialogHeader>
            {target.node.body && <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-300">{target.node.body}</p>}
            <LinkedEntityPreview item={lookup(target.node.resource)} data={data} />
            <ExternalDriveLinks links={target.node.links} />
          </>
        )}

        {target.kind === "graph-node" && (
          <>
            <DialogHeader>
              <DialogTitle>{target.node.label}</DialogTitle>
              <DialogDescription className="text-slate-400">{categoryMeta(target.node.category).label}</DialogDescription>
            </DialogHeader>
            {target.node.catalog ? (
              <LinkedEntityPreview item={target.node.catalog} data={data} />
            ) : (
              target.node.summary && <p className="text-sm text-slate-300">{target.node.summary}</p>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
