import { collectionContext, type ContextItem } from "./layoutContext";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode } from "react";
import { isDesktopApp } from "@/services/desktop/runtime";
import { publishedLayout } from "./api";
import { LayoutRenderer } from "./LayoutRenderer";
import type { ContentKind } from "./types";

export function ArchiveLayout({ kind, id, entry, children }: { kind: ContentKind; id: string; entry: ContextItem; children?: ReactNode }) {
  const { data } = useQuery({
    queryKey: ["published-layout", kind, id],
    queryFn: () => publishedLayout(kind, id),
    enabled: !isDesktopApp,
    staleTime: 0,
    retry: false,
  });
  if (!data?.sections.some((section) => section.blocks.length)) return children;
  return <LayoutRenderer document={data} context={collectionContext(entry)} />;
}
