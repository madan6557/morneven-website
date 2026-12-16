import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, it, vi } from "vitest";
import BotManagerPage from "@/pages/BotManagerPage";
import { getBotManagerSummary, type BotSummary } from "@/services/botManagerApi";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ isAuthenticated: true, personnelLevel: 7, role: "author" }),
}));

vi.mock("@/services/botManagerApi", async importOriginal => ({
  ...await importOriginal<typeof import("@/services/botManagerApi")>(),
  getBotManagerSummary: vi.fn(),
  getBotRuntimeStatus: vi.fn().mockResolvedValue({ ok: true }),
}));

const summary: BotSummary = {
  credentials: [],
  generalConfig: {},
  identities: [],
  runtimeSync: { runtimeDirty: false, runtimeDirtySince: null, runtimeDirtyReason: null, lastRuntimeSyncAt: null, lastRuntimeSyncError: null },
  runtimeStatus: { runtimeConfigured: true, singleActivePersonality: false, activeIdentityId: null },
};

it("renders the operator Bot Manager and opens its pairing link", async () => {
  vi.mocked(getBotManagerSummary).mockResolvedValue(summary);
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
