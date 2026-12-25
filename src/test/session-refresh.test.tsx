import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ApiError, apiRequest, clearAuthTokens, getAccessToken, getRefreshToken, setAuthTokens } from "@/services/restClient";

vi.mock("@/components/DesktopWorkspaceGate", () => ({ useDesktopWorkspace: () => ({ unlocked: false, meta: null, lock: () => {} }) }));
vi.mock("@/services/realtime", () => ({ connectRealtime: () => {}, disconnectRealtime: () => {} }));
vi.mock("@/services/personnelApi", () => ({ sendPresenceHeartbeat: async () => {} }));

const reply = (status: number, data?: unknown) =>
  new Response(JSON.stringify(status < 400 ? { success: true, data } : { success: false, message: "failed" }), {
    status,
    headers: { "content-type": "application/json" },
  });

let refreshes = 0;
let onRefresh: () => Promise<Response>;
let onRequest: (token: string | null) => Promise<Response>;

beforeEach(() => {
  localStorage.clear();
  refreshes = 0;
  setAuthTokens("expired", "refresh-1");
  onRefresh = async () => reply(200, { token: "fresh", refreshToken: "refresh-2" });
  onRequest = async (token) => (token === "Bearer fresh" ? reply(200, "done") : reply(401));
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (!url.endsWith("/auth/refresh")) return onRequest(new Headers(init.headers).get("authorization"));
    refreshes += 1;
    return onRefresh();
  });
});
afterEach(() => vi.unstubAllGlobals());

test("requests that expire together share one refresh", async () => {
  const results = await Promise.all(Array.from({ length: 8 }, () => apiRequest("/news")));
  expect(results).toEqual(Array(8).fill("done"));
  expect(refreshes).toBe(1);
  expect(getRefreshToken()).toBe("refresh-2");
});

test("a request that fails after the refresh finished uses the new token", async () => {
  onRequest = async (token) => {
    if (token === "Bearer fresh") return reply(200, "done");
    await new Promise((resolve) => setTimeout(resolve, 30));
    return reply(401);
  };
  const slow = apiRequest("/slow");
  setTimeout(() => setAuthTokens("fresh", "refresh-2"), 10);
  expect(await slow).toBe("done");
  expect(refreshes).toBe(0);
});

test("only a rejected refresh ends the session", async () => {
  onRefresh = async () => reply(503);
  await expect(apiRequest("/news")).rejects.toMatchObject({ status: 503 });
  onRefresh = async () => { throw new TypeError("network"); };
  await expect(apiRequest("/news")).rejects.toThrow("network");
  expect(getRefreshToken()).toBe("refresh-1");

  onRefresh = async () => reply(401);
  await expect(apiRequest("/news")).rejects.toBeInstanceOf(ApiError);
  expect(getAccessToken()).toBeNull();
});

test("signing out during a refresh stays signed out", async () => {
  onRefresh = async () => { clearAuthTokens(); return reply(200, { token: "fresh", refreshToken: "refresh-2" }); };
  await expect(apiRequest("/news")).rejects.toMatchObject({ status: 401 });
  expect(getAccessToken()).toBeNull();
});

const Who = () => <p>{useAuth().isAuthenticated ? "signed in" : "signed out"}</p>;
const open = () => {
  localStorage.setItem("auth_state", JSON.stringify({ isAuthenticated: true, username: "ann", role: "personel", passwordSnapshot: "hunter2" }));
  render(<AuthProvider><Who /></AuthProvider>);
};

test("an outage at page load keeps the user signed in and drops the stored password", async () => {
  const answered = vi.fn();
  onRequest = async () => { answered(); return reply(503); };
  open();
  await waitFor(() => expect(answered).toHaveBeenCalled());
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(screen.getByText("signed in")).toBeInTheDocument();
  expect(getRefreshToken()).toBe("refresh-1");
  expect(localStorage.getItem("auth_state")).not.toContain("hunter2");
});

test("a rejected session at page load signs the user out", async () => {
  onRefresh = async () => reply(401);
  open();
  expect(await screen.findByText("signed out")).toBeInTheDocument();
  expect(getRefreshToken()).toBeNull();
});
