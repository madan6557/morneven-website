import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Image } from "lucide-react";
import { Link } from "react-router-dom";
import { AuthenticatedImage } from "@/components/AuthenticatedImage";
import { AuthenticatedVideo } from "@/components/AuthenticatedVideo";
import { Button, buttonVariants } from "@/components/ui/button";
import { isSafeFileUrl } from "@/services/fileProxyService";
import { safeNavigationUrl } from "@/lib/safeUrl";
import type { Asset, Block, Layout } from "./types";
import "./layout.css";

export type LayoutContext = { documents?: ReactNode; metadata?: ReactNode; percent?: number };
export const surface = "rounded-lg border border-border bg-card p-4 sm:p-5";
export const input = "min-h-11 min-w-0 w-full max-w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground placeholder:text-muted-foreground sm:min-h-10 sm:text-sm dark:[color-scheme:dark] [&:is(select)]:text-ellipsis [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:text-base";
export const label = "grid min-w-0 max-w-full gap-1.5 text-sm font-medium";

function Carousel({ items }: { items: Asset[] }) {
  const [index, setIndex] = useState(0);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  if (!items.length) return <p className="text-sm text-muted-foreground">Add slides</p>;
  const selected = index % items.length;
  const item = items[selected];
  const url = isSafeFileUrl(item.url) ? item.url : null;
  function shift(by: number) {
    setIndex((selected + by + items.length) % items.length);
  }
  return (
    <figure className="space-y-3"
      onTouchStart={(event) => setTouchStart(event.touches[0].clientX)}
      onTouchEnd={(event) => {
        if (touchStart === null) return;
        const delta = event.changedTouches[0].clientX - touchStart;
        if (Math.abs(delta) > 45) shift(delta < 0 ? 1 : -1);
        setTouchStart(null);
      }}>
      <div className="flex aspect-video items-center justify-center overflow-hidden rounded-md bg-muted">
        {url ? <AuthenticatedImage src={url} alt={item.label} className="h-full w-full object-contain" /> : <Image className="size-6 text-muted-foreground" aria-label="Image unavailable" />}
      </div>
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>{item.label}</span>
        {items.length > 1 && <div className="flex items-center gap-2">
          <Button type="button" size="icon" variant="outline" aria-label="Previous slide" onClick={() => shift(-1)}><ChevronLeft /></Button>
          <span className="tabular-nums text-muted-foreground" aria-live="polite">{selected + 1} / {items.length}</span>
          <Button type="button" size="icon" variant="outline" aria-label="Next slide" onClick={() => shift(1)}><ChevronRight /></Button>
        </div>}
      </figcaption>
    </figure>
  );
}

function RenderBlock({ block, context }: { block: Block; context?: LayoutContext }) {
  switch (block.type) {
    case "text":
    case "callout":
      return <div className={block.type === "callout" ? "space-y-2 border-l-2 border-primary pl-4" : "space-y-2"}>
        {block.title && <h2 className="font-heading text-xl font-semibold">{block.title}</h2>}
        {block.body && <p className="max-w-prose whitespace-pre-wrap leading-7 text-foreground">{block.body}</p>}
      </div>;
    case "image":
    case "video": {
      const url = isSafeFileUrl(block.url) ? block.url : null;
      if (!url) return null;
      return <figure className="space-y-2">
        {block.type === "image"
          ? <AuthenticatedImage src={url} alt={block.label} loading="lazy" className="max-h-[70dvh] w-full rounded-md bg-muted object-contain" />
          : <AuthenticatedVideo src={url} title={block.label} controls preload="metadata" className="aspect-video w-full rounded-md bg-black" />}
        {block.caption && <figcaption className="text-sm text-muted-foreground">{block.caption}</figcaption>}
      </figure>;
    }
    case "carousel":
      return <Carousel items={block.items} />;
    case "button": {
      const url = safeNavigationUrl(block.url);
      if (!url || !block.label.trim()) return null;
      const classes = buttonVariants({ className: "h-auto min-h-11 max-w-full whitespace-normal text-center" });
      return url.startsWith("/") ? <Link className={classes} to={url}>{block.label}</Link> : <a className={classes} href={url}>{block.label}</a>;
    }
    case "progress": {
      const value = block.source === "project" ? context?.percent ?? 0 : block.value;
      return <div className="space-y-2">
        <div className="flex items-start justify-between gap-2 text-sm font-medium"><span>{block.label || "Progress"}</span><span className="tabular-nums">{value}%</span></div>
        <progress className="workspace-progress" value={value} max={100} aria-label={block.label || "Progress"} />
      </div>;
    }
    case "documents": return context?.documents ?? null;
    case "metadata": return context?.metadata ?? null;
  }
}

export function LayoutRenderer({ document, context }: { document: Layout; context?: LayoutContext }) {
  return <div className="builder-layout space-y-4" data-testid="page-layout">
    {document.sections.filter((section) => section.blocks.length > 0).map((section) => (
      <section key={section.id} className="builder-section" data-columns={section.columns}>
        {section.blocks.filter((block) => {
          if (block.type === "documents") return Boolean(context?.documents);
          if (block.type === "metadata") return Boolean(context?.metadata);
          if (block.type === "image" || block.type === "video" || block.type === "button") return Boolean(block.url);
          return true;
        }).map((block) => (
          <div key={block.id} className={`${surface} ${block.wide ? "builder-block-wide" : ""}`}>
            <RenderBlock block={block} context={context} />
          </div>
        ))}
      </section>
    ))}
  </div>;
}
