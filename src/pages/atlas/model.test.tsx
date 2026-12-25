import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import MapPage from "../MapPage";
import { activity, localDate, DAY, describe } from "./model";
import { noEdits } from "./mapData";
import atlas from "../../../public/gemora/atlas.json";
import chronicle from "../../../public/gemora/chronicle.json";

const request = vi.hoisted(() => vi.fn());
vi.mock("@/services/restClient", () => ({
  getApiBaseUrl: () => "/api",
  apiRequest: request,
}));
const site = atlas.sites.find((s) => s.id === "lira")!;
const tick = chronicle.tick;

it("honours the 26-hour day across both sides of midnight", () => {
  expect(localDate(tick, DAY - 1, 0)).toMatchObject({
    hour: 25,
    minute: 59,
    day: 16,
  });
  expect(localDate(tick, DAY, 0)).toMatchObject({
    hour: 0,
    minute: 0,
    day: 17,
  });
  expect(localDate(tick, 0, -1)).toMatchObject({ hour: 25, day: 15 });
  expect(localDate(65 * 364 - 1, DAY, 0)).toMatchObject({
    year: 65,
    month: 0,
    day: 1,
    weekday: 0,
  });
  expect(tick).toBe(64 * 364 + 295);
  expect(chronicle.years).toHaveLength(51);
  expect(atlas.sites.filter((s) => s.wild)).toHaveLength(9);
  expect(describe(site, 14)).not.toContain("vault");
  const byId = (id: string) => atlas.sites.find((s) => s.id === id)!;
  expect(describe(byId("opal"), 14)).not.toContain("Tidal mills");
  expect(describe(byId("lumen"), 14)).not.toContain("Lirang");
  expect(describe(byId("south"), 14)).not.toContain("storm beacons");
  expect(describe(byId("dune"), 14)).not.toContain("listen for fractures");
  expect(describe(byId("opal"), 25)).toContain("Tidal mills");
  expect(describe(byId("dune"), 45)).toContain("listen for fractures");
});

it("holds a single minute by local time and preserves the first vigil", () => {
  const at = (minutes: number, year = 64) =>
    activity(
      chronicle.calendar,
      localDate(tick + (year - 64) * 364, minutes * 60000, site.offset),
      site,
    );
  const silence = 60 * (14 - site.offset);
  expect(at(silence - 1)).not.toContain("One minute");
  expect(at(silence)).toContain("One minute");
  expect(at(silence + 1)).not.toContain("One minute");
  expect(at(silence + 300)).toContain("Violet-dusk");
  expect(at(silence, 14)).toBeNull();
  expect(at(silence + 300, 15)).not.toContain("procession");
});

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () =>
        url.endsWith("/atlas.json")
          ? atlas
          : url.endsWith("/chronicle.json")
            ? chronicle
            : [],
    })),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  request.mockReset();
});

it("keeps the last survey when disconnected, then catches up from the server", async () => {
  const now = Date.now();
  const live = {
    server_ms: now,
    anchor_ms: now - 6 * 3600000,
    tick,
    calendar: chronicle.calendar,
    routes: [],
    events: [],
    regions: [
      {
        id: "lira",
        population: 12345,
        food_security: 1,
        sentiment: 70,
        temp_c: 28,
        weather: "Clear",
      },
    ],
  };
  const pulse = vi
    .fn()
    .mockResolvedValueOnce(live)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ ...live, server_ms: now + DAY, tick: tick + 1 });
  request.mockImplementation((path: string) =>
    path === "/map/pulse" ? pulse() : Promise.reject(new Error("no published map")),
  );
  render(
    <MemoryRouter>
      <MapPage />
    </MemoryRouter>,
  );
  await screen.findByText("Live pulse");
  expect(screen.getByText("12,345")).toBeTruthy();
  expect(screen.getByText(/One minute of silence/)).toBeTruthy();
  document.dispatchEvent(new Event("visibilitychange"));
  await screen.findByText(/Offline ·/);
  expect(screen.getByText("12,345")).toBeTruthy();
  document.dispatchEvent(new Event("visibilitychange"));
  await waitFor(() => expect(screen.getByText(/17 Halwen/)).toBeTruthy());
  expect(screen.queryByText(/One minute of silence/)).toBeNull();
});

it("opens on the author's published map", async () => {
  const edits = noEdits();
  edits.sites = { set: [{ ...site, name: "Lirang Harbor", x: 100 }], del: ["iron"] };
  request.mockImplementation((path: string) =>
    path === "/map/atlas"
      ? Promise.resolve({ revision: 3, updatedAt: null, edits })
      : Promise.reject(new Error("offline")),
  );
  render(
    <MemoryRouter>
      <MapPage />
    </MemoryRouter>,
  );
  expect(await screen.findByRole("heading", { name: "Lirang Harbor" })).toBeTruthy();
  expect(screen.getByText(/100\.000° E/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "The Iron Citadel" })).toBeNull();
  expect(screen.queryByText("Edit map")).toBeNull();
});
