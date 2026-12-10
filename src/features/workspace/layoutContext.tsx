import DocumentationViewer from "@/components/DocumentationViewer";
import LoreMetaPanel from "@/components/LoreMetaPanel";
import type { DocItem, LoreMeta } from "@/types";
import type { LayoutContext } from "./LayoutRenderer";

export type ContextItem = {
  docs?: DocItem[];
  attachments?: Array<{ type: "image" | "video" | "link"; url: string; caption?: string }>;
  meta?: LoreMeta;
  contributor?: string;
};
export function collectionContext(entry: ContextItem): LayoutContext {
  return {
    documents: <DocumentationViewer docs={entry.docs ?? entry.attachments?.map((item) => ({ ...item, type: item.type === "link" ? "file" : item.type, caption: item.caption ?? "" }))} showEmpty />,
    metadata: <LoreMetaPanel meta={entry.meta} fallbackCreator={entry.contributor} />,
  };
}
