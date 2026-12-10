import { useCallback, useEffect, useRef, useState } from "react";
import type { PaginatedResponse, PageInfo } from "@/services/pagination";

export function useArchivePage<T>(fetchPage: (page: number) => Promise<PaginatedResponse<T>>) {
  const [items, setItems] = useState<T[]>([]);
  const [pageInfo, setPageInfo] = useState<PageInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const load = useCallback(async (page: number) => {
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    if (page === 1) {
      setItems([]);
      setPageInfo(null);
    }
    try {
      const result = await fetchPage(page);
      if (id !== requestId.current) return;
      setItems((previous) => page === 1 ? result.items : [...previous, ...result.items]);
      setPageInfo(result.pageInfo);
    } catch (err) {
      if (id === requestId.current) setError(err instanceof Error ? err.message : "Check your connection and try again.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [fetchPage]);

  useEffect(() => {
    void load(1);
    return () => { requestId.current += 1; };
  }, [load]);

  return { items, pageInfo, loading, error, loadNext: () => load((pageInfo?.page ?? 0) + 1) };
}
