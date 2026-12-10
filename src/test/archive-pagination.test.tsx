import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useArchivePage } from "@/hooks/useArchivePage";
import type { PaginatedResponse } from "@/services/pagination";

function page(pageNumber: number, item: string): PaginatedResponse<string> {
  return {
    items: [item],
    pageInfo: { page: pageNumber, pageSize: 1, total: 2, totalPages: 2, hasNextPage: pageNumber === 1 },
  };
}

describe("archive pagination", () => {
  it("ignores a previous filter response that arrives late", async () => {
    let resolvePrevious!: (result: PaginatedResponse<string>) => void;
    const previousRequest = new Promise<PaginatedResponse<string>>((resolve) => {
      resolvePrevious = resolve;
    });
    const previousFilter = () => previousRequest;
    const nextFilter = async () => page(1, "Current result");
    const { result, rerender } = renderHook((fetchPage) => useArchivePage(fetchPage), {
      initialProps: previousFilter,
    });

    rerender(nextFilter);
    await waitFor(() => expect(result.current.items).toEqual(["Current result"]));
    await act(async () => { resolvePrevious(page(1, "Stale result")); });
    expect(result.current.items).toEqual(["Current result"]);
  });

  it("keeps loaded items and retries the same page after a failure", async () => {
    const fetchPage = vi.fn<(pageNumber: number) => Promise<PaginatedResponse<string>>>()
      .mockResolvedValueOnce(page(1, "First"))
      .mockRejectedValueOnce(new Error("Service unavailable"))
      .mockResolvedValueOnce(page(2, "Second"));
    const { result } = renderHook(() => useArchivePage(fetchPage));
    await waitFor(() => expect(result.current.items).toEqual(["First"]));

    await act(() => result.current.loadNext());
    expect(result.current.error).toBe("Service unavailable");
    expect(result.current.items).toEqual(["First"]);

    await act(() => result.current.loadNext());
    expect(fetchPage.mock.calls).toEqual([[1], [2], [2]]);
    expect(result.current.items).toEqual(["First", "Second"]);
    expect(result.current.error).toBe("");
  });
});
