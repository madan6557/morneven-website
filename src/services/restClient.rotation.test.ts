import { afterEach, expect, it, vi } from "vitest";
import { apiRequest, apiUploadForm, clearAuthTokens, getAccessToken, getRefreshToken, setAuthTokens } from "./restClient";

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });
const json = (status: number, value: object = {}) => Response.json(value, { status });
it("rotates only once across a burst of requests and a late 401", async () => {
  setAuthTokens("old", "once");
  let count = 0;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/auth/refresh")) {
      count++;
      return json(200, { token: "fresh", refreshToken: "next" });
    }
    if (new Headers(init.headers).get("Authorization") === "Bearer fresh") return json(200, { ok: true });
    if (url.endsWith("/9")) await new Promise(resolve => setTimeout(resolve, 25));
    return json(401);
  });
  const results = await Promise.all(Array.from({ length: 10 }, (_, i) => apiRequest("/" + i)));
  expect(results).toEqual(Array(10).fill({ ok: true }));
  expect(count).toBe(1);
  expect(getRefreshToken()).toBe("next");
});
it.each([429, 503, 401])("only clears on definitive rejection %i", async status => {
  setAuthTokens("old", "once");
  vi.stubGlobal("fetch", async (url: string) => json(url.endsWith("/auth/refresh") ? status : 401));
  await expect(apiRequest("/me")).rejects.toMatchObject({status});
  expect(getAccessToken()).toBe(status === 401 ? null : "old");
});
it("never restores a logged out session or replays an action under a new account", async () => {
  setAuthTokens("old", "once");
  const fetch = vi.fn(async (url: string) => {
    if (!url.endsWith("/auth/refresh")) return json(401);
    clearAuthTokens();
    setAuthTokens("other", "other-token");
    return json(200, {token: "fresh", refreshToken: "next"});
  });
  vi.stubGlobal("fetch", fetch);
  await expect(apiRequest("/change", {method:"POST"})).rejects.toMatchObject({status:401});
  expect(getAccessToken()).toBe("other");
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("coordinates two independent tabs through the origin lock", async () => {
  setAuthTokens("old", "once");
  let tail = Promise.resolve();
  let rotations = 0;
  const request = vi.fn((_key: string, callback: () => Promise<boolean>) => {
    const result = tail.then(callback);
    tail = result.then(() => undefined);
    return result;
  });
  vi.stubGlobal("navigator", { locks: { request } });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/auth/refresh")) {
      rotations++;
      return json(200, { token: "fresh", refreshToken: "next" });
    }
    return json(new Headers(init.headers).get("Authorization") === "Bearer fresh" ? 200 : 401);
  });
  vi.resetModules();
  const second = await import("./restClient");
  await Promise.all([apiRequest("/a"), second.apiRequest("/b")]);
  expect(request).toHaveBeenCalledTimes(2);
  expect(rotations).toBe(1);
});

it("shares rotation with a concurrent XMLHttpRequest upload", async () => {
  setAuthTokens("old", "once");
  let count = 0;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/auth/refresh")) {
      count++;
      await new Promise(resolve => setTimeout(resolve, 15));
      return json(200, { token: "fresh", refreshToken: "next" });
    }
    return json(new Headers(init.headers).get("Authorization") === "Bearer fresh" ? 200 : 401);
  });
  vi.stubGlobal("XMLHttpRequest", class {
    upload = {};
    status = 401;
    responseText = "{}";
    onload!: () => void;
    open() {}
    getResponseHeader() { return "application/json"; }
    setRequestHeader(key: string, value: string) {
      if (key === "Authorization" && value === "Bearer fresh") this.status = 200;
    }
    send() { queueMicrotask(() => this.onload()); }
  });
  await Promise.all([apiRequest("/me"), apiUploadForm("/upload", new FormData())]);
  expect(count).toBe(1);
  expect(getAccessToken()).toBe("fresh");
});
