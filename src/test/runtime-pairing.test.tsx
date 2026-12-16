import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import OwnedBotManagerPage from "@/pages/OwnedBotManagerPage";
import { BotContentApiTokens } from "@/components/BotContentApiTokens";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("@/services/restClient", () => ({ apiRequest: request, getApiBaseUrl: () => "https://backend.example.test/api" }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ isAuthenticated: true, personnelLevel: 3, role: "personel", userId: "owner" }),
}));

it("pairs an existing runtime before showing bot management", async () => {
  const bots: Record<string, unknown>[] = [];
  request.mockImplementation(async (url: string) => {
    if (url.endsWith("/overview")) return { limit: 1, bots: [...bots] };
    if (url.endsWith("/runtime-pairing")) return { code: "test-runtime-code", expiresAt: "2099-01-01T00:00:00Z" };
    return [];
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(<QueryClientProvider client={queryClient}><OwnedBotManagerPage /></QueryClientProvider>);
  try {
    fireEvent.change(await screen.findByRole("combobox", { name: "Jenis runtime" }), { target: { value: "openclaw" } });
    expect(screen.queryByRole("button", { name: "Buat bot" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Simpan" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Buat kode pairing" }));
    expect(await screen.findByLabelText("Kode pairing")).toHaveValue("test-runtime-code");
    expect(request).toHaveBeenCalledWith("/bot-manager/owned/runtime-pairing", { method: "POST", body: { runtime: "openclaw" } });
    expect(request.mock.calls.some(([path]) => path === "/bot-manager/owned")).toBe(false);

    bots.push({
      id: "paired", runtime: "openclaw", name: "OpenClaw", active: false, paired: true, online: true,
      description: "", loreCharacterId: null, telegramOwnerUserId: null, allowMemberChat: false,
      allowContent: false, config: { files: [], schedules: [] },
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Perbarui status" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Perbarui status" }));
    fireEvent.click(await within(screen.getByRole("navigation", { name: "Bot milikku" })).findByText("OpenClaw"));
    expect(screen.getByRole("button", { name: "Simpan" })).toBeInTheDocument();
  } finally {
    view.unmount();
    queryClient.clear();
  }
});

it("shows a new API secret only until the token panel is dismissed", async () => {
  request.mockImplementation(async (_url: string, options?: { method: string }) =>
    options?.method === "POST" ? { id: "key", token: "fixture-content-token" } : []);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(<QueryClientProvider client={queryClient}>
    <BotContentApiTokens ownerKey="owner" botId="paired" allowContent />
  </QueryClientProvider>);
  try {
    fireEvent.change(screen.getByRole("textbox", { name: "Nama token" }), { target: { value: "Automation" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Izin token" }), { target: { value: "manage" } });
    fireEvent.click(screen.getByRole("button", { name: "Buat token" }));
    expect(await screen.findByRole("textbox", { name: "Token API baru" })).toHaveValue("fixture-content-token");
    expect(request).toHaveBeenCalledWith("/bot-manager/owned/paired/api-tokens", {
      method: "POST", body: { name: "Automation", scope: "manage", expiresInDays: 30 },
    });
    fireEvent.click(screen.getByRole("button", { name: "Tutup" }));
    expect(screen.queryByRole("textbox", { name: "Token API baru" })).toBeNull();
  } finally {
    view.unmount();
    queryClient.clear();
  }
});
