import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import BotManagerPage from "@/pages/BotManagerPage";
import { getBotManagerSummary, getBotRuntimeStatus, syncBotManagerRuntime, type BotSummary } from "@/services/botManagerApi";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ isAuthenticated: true, personnelLevel: 7, role: "author" }),
}));

vi.mock("@/services/botManagerApi", async importOriginal => ({
  ...await importOriginal<typeof import("@/services/botManagerApi")>(),
  getBotManagerSummary: vi.fn(),
  getBotRuntimeStatus: vi.fn(),
  syncBotManagerRuntime: vi.fn(),
}));

const summary: BotSummary = {
  credentials: [],
  generalConfig: {},
  identities: [],
  runtimeSync: { runtimeDirty: false, runtimeDirtySince: null, runtimeDirtyReason: null, lastRuntimeSyncAt: null, lastRuntimeSyncError: null },
  runtimeStatus: { runtimeConfigured: true, singleActivePersonality: false, activeIdentityId: null },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getBotManagerSummary).mockResolvedValue(summary);
  vi.mocked(getBotRuntimeStatus).mockResolvedValue({ ok: true });
  vi.mocked(syncBotManagerRuntime).mockResolvedValue({ synced: true, runtime: { ok: true } } as unknown as Awaited<ReturnType<typeof syncBotManagerRuntime>>);
});

it("renders the operator Bot Manager and opens its pairing link", async () => {
  render(<MemoryRouter initialEntries={["/bot-manager"]}>
    <Routes>
      <Route path="/bot-manager" element={<BotManagerPage />} />
      <Route path="/bot-manager/runtimes" element={<h1>Runtime pairing</h1>} />
    </Routes>
  </MemoryRouter>);

  expect(screen.getByRole("heading", { name: "Bot Manager" })).toBeInTheDocument();
  await waitFor(() => expect(getBotManagerSummary).toHaveBeenCalled());
  const pairRuntime = screen.getByRole("link", { name: "Pair Runtime" });
  expect(pairRuntime).toHaveAttribute("href", "/bot-manager/runtimes");
  fireEvent.click(pairRuntime);
  expect(await screen.findByRole("heading", { name: "Runtime pairing" })).toBeInTheDocument();
});

it("loads summary only once before initial runtime sync", async () => {
  let resolveSync: ((value: Awaited<ReturnType<typeof syncBotManagerRuntime>>) => void) | undefined;
  vi.mocked(syncBotManagerRuntime).mockImplementation(
    () =>
      new Promise((resolve) => {
        resolveSync = resolve;
      }),
  );

  render(<MemoryRouter initialEntries={["/bot-manager"]}>
    <Routes>
      <Route path="/bot-manager" element={<BotManagerPage />} />
    </Routes>
  </MemoryRouter>);

  await waitFor(() => expect(syncBotManagerRuntime).toHaveBeenCalledTimes(1));
  expect(getBotManagerSummary).toHaveBeenCalledTimes(1);
  expect(getBotRuntimeStatus).toHaveBeenCalledTimes(1);

  resolveSync?.({ synced: true, runtime: { ok: true } } as unknown as Awaited<ReturnType<typeof syncBotManagerRuntime>>);
  await waitFor(() => expect(getBotManagerSummary).toHaveBeenCalledTimes(2));
});

it("does not mislabel Failed to fetch runtime errors as ZeroClaw unavailable", async () => {
  vi.mocked(getBotRuntimeStatus).mockRejectedValue(new TypeError("Failed to fetch"));

  render(<MemoryRouter initialEntries={["/bot-manager"]}>
    <Routes>
      <Route path="/bot-manager" element={<BotManagerPage />} />
    </Routes>
  </MemoryRouter>);

  await waitFor(() => expect(screen.getAllByText("Connection error").length).toBeGreaterThan(0));
  expect(screen.queryByText("ZeroClaw unavailable")).not.toBeInTheDocument();
});
