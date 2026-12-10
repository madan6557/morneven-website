import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, ExternalLink, FileText, Image as ImageIcon, Play } from "lucide-react";
import type { DocItem } from "@/types";
import { AuthenticatedImage } from "@/components/AuthenticatedImage";
import { AuthenticatedVideo } from "@/components/AuthenticatedVideo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { downloadAuthenticatedFile, openAuthenticatedFile } from "@/services/fileProxyService";
import { cn } from "@/lib/utils";
import { ContentState } from "@/components/ContentState";
import { sortDocsByDateDesc } from "@/lib/documentation";

type DocumentationViewerProps = {
  docs?: DocItem[];
  title?: string;
  emptyText?: string;
  itemLabel?: string;
  accentColor?: string;
  className?: string;
  showEmpty?: boolean;
};

const typeIcon = {
  image: ImageIcon,
  video: Play,
  file: FileText,
} satisfies Record<DocItem["type"], typeof FileText>;

function docFallbackName(doc: DocItem, index: number, itemLabel: string) {
  return doc.caption?.trim() || `${itemLabel} document ${index + 1}`;
}

export default function DocumentationViewer({
  docs = [],
  title = "Documentation",
  emptyText,
  itemLabel = "content",
  accentColor,
  className,
  showEmpty = false,
}: DocumentationViewerProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const sortedDocs = useMemo(() => sortDocsByDateDesc(docs), [docs]);
  const activeDoc = activeIndex === null ? null : sortedDocs[activeIndex] ?? null;
  const activeFileUrl = activeDoc
    ? activeDoc.url || (activeDoc.type === "image" ? activeDoc.thumbnail : "") || activeDoc.thumbnail || ""
    : "";
  const activePreviewUrl = activeDoc
    ? activeDoc.thumbnail || (activeDoc.type === "image" ? activeDoc.url : "") || ""
    : "";
  const canPreviewImage = activeDoc?.type === "image" && Boolean(activeFileUrl || activePreviewUrl);
  const canPreviewVideo = activeDoc?.type === "video" && Boolean(activeFileUrl);
  const hasDocs = sortedDocs.length > 0;
  const sectionStyle = useMemo(
    () => (accentColor ? { borderColor: `${accentColor}30` } : undefined),
    [accentColor],
  );
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const closeDoc = () => setActiveIndex(null);
  const goPrevious = useCallback(
    () => setActiveIndex((current) => (current === null ? current : (current - 1 + sortedDocs.length) % sortedDocs.length)),
    [sortedDocs.length],
  );
  const goNext = useCallback(
    () => setActiveIndex((current) => (current === null ? current : (current + 1) % sortedDocs.length)),
    [sortedDocs.length],
  );

  useEffect(() => {
    if (activeIndex === null) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") goPrevious();
      if (event.key === "ArrowRight") goNext();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeIndex, goNext, goPrevious]);

  if (!hasDocs && !showEmpty) return null;

  return (
    <section className={cn("space-y-4", className)}>
      <div className="flex items-center justify-between gap-3 border-b pb-2" style={sectionStyle}>
        <h2 className="font-heading text-lg tracking-wider text-foreground uppercase">{title}</h2>
        {hasDocs && (
          <span className="rounded-sm border border-border bg-muted px-2 py-1 text-[10px] font-heading tracking-wider text-muted-foreground uppercase">
            {sortedDocs.length} item{sortedDocs.length === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {!hasDocs ? (
        <ContentState
          kind="empty"
          title={emptyText || "No documentation attached"}
          className="bg-card/55"
        />
      ) : (
        <div className="rounded-sm border border-border/70 bg-card/55 p-3">
          <div className="max-h-[420px] overflow-y-auto pr-1">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {sortedDocs.map((doc, index) => {
                const Icon = typeIcon[doc.type] ?? FileText;
                const label = docFallbackName(doc, index, itemLabel);
                const previewUrl = doc.thumbnail || (doc.type === "image" ? doc.url : "");
                return (
                  <button
                    key={`${doc.type}-${doc.url || doc.thumbnail || index}-${index}`}
                    type="button"
                    onClick={(event) => {
                      openerRef.current = event.currentTarget;
                      setActiveIndex(index);
                    }}
                    className="group overflow-hidden rounded-sm border border-border bg-background text-left transition-colors hover:border-primary/70 hover:bg-muted/40 focus:outline-none focus:ring-2 focus:ring-primary/45"
                    style={accentColor ? { borderColor: `${accentColor}24` } : undefined}
                  >
                    <div className="relative aspect-video bg-muted">
                      {previewUrl ? (
                        <AuthenticatedImage
                          src={previewUrl}
                          alt={label}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Icon className="h-8 w-8 text-muted-foreground" />
                        </div>
                      )}
                      <span className="absolute left-2 top-2 rounded-sm border border-border/80 bg-background/90 px-2 py-1 text-[10px] font-heading tracking-wider text-foreground uppercase">
                        {doc.type}
                      </span>
                    </div>
                    <div className="space-y-1 p-3">
                      <p className="line-clamp-2 text-sm font-body text-foreground">{label}</p>
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <p className="text-[10px] font-heading tracking-wider text-muted-foreground uppercase">Open preview</p>
                        <span className="text-[10px] font-heading tracking-wider text-foreground/70 uppercase">
                          {doc.date}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <Dialog open={activeDoc !== null} onOpenChange={(open) => { if (!open) closeDoc(); }}>
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            openerRef.current?.focus();
          }}
          className="max-h-[92dvh] w-[min(1120px,calc(100vw-24px))] max-w-none gap-0 overflow-y-auto border-border bg-background p-0 sm:rounded-sm sm:p-0"
        >
          {activeDoc && activeIndex !== null && (
            <div className="min-w-0">
              <div className="border-b border-border bg-card px-4 py-3 pr-12">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <DialogTitle className="font-heading text-sm tracking-wider text-foreground uppercase">
                      {docFallbackName(activeDoc, activeIndex, itemLabel)}
                    </DialogTitle>
                    <DialogDescription className="font-body text-xs text-muted-foreground">
                      {activeDoc.type.toUpperCase()} {activeIndex + 1} of {sortedDocs.length}
                    </DialogDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activeFileUrl && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void openAuthenticatedFile(activeFileUrl)}
                      >
                        <ExternalLink className="h-4 w-4" /> Open
                      </Button>
                    )}
                    {activeFileUrl && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void downloadAuthenticatedFile(activeFileUrl, docFallbackName(activeDoc, activeIndex, itemLabel))}
                      >
                        <Download className="h-4 w-4" /> Download
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="relative min-h-0 bg-muted/35 p-3 md:p-5">
                <div className="flex min-h-[min(16rem,35dvh)] items-center justify-center overflow-hidden rounded-sm border border-border bg-background">
                  {canPreviewImage ? (
                    <AuthenticatedImage
                      src={activeFileUrl || activePreviewUrl}
                      alt={docFallbackName(activeDoc, activeIndex, itemLabel)}
                      className="max-h-[58dvh] w-full object-contain"
                    />
                  ) : canPreviewVideo ? (
                    <AuthenticatedVideo
                      src={activeFileUrl}
                      className="aspect-video h-full max-h-[58dvh] w-full"
                      title={docFallbackName(activeDoc, activeIndex, itemLabel)}
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-4 p-8 text-center">
                      {activePreviewUrl ? (
                        <div className="max-h-[45vh] max-w-md overflow-hidden rounded-sm border border-border bg-background shadow-sm">
                          <AuthenticatedImage
                            src={activePreviewUrl}
                            alt={docFallbackName(activeDoc, activeIndex, itemLabel)}
                            className="h-full w-full object-contain"
                          />
                        </div>
                      ) : (
                        <FileText className="h-12 w-12 text-muted-foreground" />
                      )}
                      <p className="text-sm text-muted-foreground">
                        {activeFileUrl ? "Preview unavailable for this file." : "No file attached."}
                      </p>
                    </div>
                  )}
                </div>

              </div>

              {sortedDocs.length > 1 && (
                <div className="flex flex-wrap justify-end gap-2 border-t border-border bg-card px-4 py-3">
                  <Button type="button" variant="outline" size="sm" onClick={goPrevious}>Previous</Button>
                  <Button type="button" variant="outline" size="sm" onClick={goNext}>Next</Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
