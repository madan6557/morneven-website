import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import atlas from "../../../../public/gemora/atlas.json";
import { canEditWorldMap } from "@/lib/pl";
import { noEdits } from "../mapData";
import AtlasEditor from "./AtlasEditor";

const request = vi.hoisted(() => vi.fn());
vi.mock("@/services/restClient", async (original) => ({
  ...(await original<typeof import("@/services/restClient")>()),
  apiRequest: request,
}));

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (url.endsWith("/atlas.json") ? atlas : ["M100000,60000 140000,60000 140000,90000Z"]),
    })),
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  request.mockReset();
});

const empty = { revision: 4, updatedAt: null, edits: noEdits() };
const publishDialog = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Publish" }));
  const buttons = await screen.findAllByRole("button", { name: "Publish" });
  return buttons[buttons.length - 1];
};

it("belongs to the PL-7 author", () => {
  expect(canEditWorldMap(7, "author")).toBe(true);
  expect(canEditWorldMap(6, "author")).toBe(false);
  expect(canEditWorldMap(7, "admin")).toBe(false);
});

it("publishes only what changed, and undo returns to the published map", async () => {
  request.mockImplementation(async (_path: string, options?: { method?: string; body?: { edits: unknown } }) =>
    options?.method === "PUT" ? { revision: 5, updatedAt: null, edits: options.body!.edits } : empty,
  );
  render(<AtlasEditor />);
  fireEvent.click(await screen.findByRole("button", { name: "Lirang Isle" }));
  fireEvent.change(screen.getByLabelText("Longitude"), { target: { value: "-" } });
  expect(screen.getByRole("status").textContent).toBe("Everything is published");
  fireEvent.change(screen.getByLabelText("Longitude"), { target: { value: "110.5" } });
  expect(screen.getByRole("status").textContent).toBe("1 unpublished change");
  fireEvent.click(screen.getByRole("button", { name: /^Undo/ }));
  expect(screen.getByRole("status").textContent).toBe("Everything is published");
  fireEvent.click(screen.getByRole("button", { name: /^Redo/ }));

  fireEvent.click(await publishDialog());
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Everything is published"));
  const { baseRevision, edits } = request.mock.calls.find(([, options]) => options?.method === "PUT")![1].body;
  expect(baseRevision).toBe(4);
  expect(edits.sites.set).toMatchObject([{ id: "lira", x: 110.5 }]);
  expect(edits.land).toEqual({ set: [], del: [] });
});

it("asks before it replaces a newer map", async () => {
  const { ApiError } = await import("@/services/restClient");
  let live = empty;
  request.mockImplementation(async (_path: string, options?: { method?: string; body?: { baseRevision: number } }) => {
    if (options?.method !== "PUT") return live;
    if (options.body!.baseRevision === 9) return { ...live, revision: 10 };
    live = { ...empty, revision: 9 };
    throw new ApiError(409, null);
  });
  render(<AtlasEditor />);
  fireEvent.click(await screen.findByRole("button", { name: "Lirang Isle" }));
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Lirang" } });
  fireEvent.click(await publishDialog());
  await screen.findByText("A newer version is live");
  fireEvent.click(screen.getByRole("button", { name: "Replace with mine" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const { calls } = request.mock;
  expect(calls[calls.length - 1][1].body.baseRevision).toBe(9);
});

it("won't edit when the published map can't be loaded", async () => {
  request.mockRejectedValue(new Error("Backend is offline"));
  render(<AtlasEditor />);
  expect(await screen.findByText("The map can't be edited right now")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Publish" })).toBeNull();
});
