import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearBlobUrlCache,
  getAuthenticatedFileUrl,
  getProxyUrl,
  isPublicStorageUrl,
} from "@/services/fileProxyService";

afterEach(() => {
  clearBlobUrlCache();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("file proxy URL normalization", () => {
  it("uses the public handler only for explicitly public object namespaces", () => {
    expect(getProxyUrl("gallery/image.png")).toMatch(
      /\/storage\/gallery\/image\.png$/,
    );
    expect(getProxyUrl("/storage/gallery/image.png")).toMatch(
      /\/storage\/gallery\/image\.png$/,
    );
    expect(getProxyUrl("https://backend.example/storage/gallery/image.png")).toMatch(
      /\/storage\/gallery\/image\.png$/,
    );
    expect(getProxyUrl("bot-manager/profiles/id/avatar.png")).toMatch(
      /\/storage\/bot-manager\/profiles\/id\/avatar\.png$/,
    );
    expect(isPublicStorageUrl(getProxyUrl("gallery/image.png"))).toBe(true);
  });

  it("keeps private namespaces behind the authenticated object proxy", () => {
    expect(getProxyUrl("/storage/chat/conversation/private.png")).toMatch(
      /\/api\/files\/object\?path=chat%2Fconversation%2Fprivate\.png$/,
    );
    expect(getProxyUrl("uploads/report.txt")).toMatch(
      /\/api\/files\/object\?path=uploads%2Freport\.txt$/,
    );
    expect(getProxyUrl("bot-manager/workspace/personality/SOUL.md")).toMatch(
      /\/api\/files\/object\?path=bot-manager%2Fworkspace%2Fpersonality%2FSOUL\.md$/,
    );
    expect(isPublicStorageUrl(getProxyUrl("uploads/report.txt"))).toBe(false);
  });

  it("loads public assets for guests without sending an authorization header", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      blob: async () => new Blob(["image"], { type: "image/png" }),
    } as Response);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:public-image");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    await expect(getAuthenticatedFileUrl("gallery/image.png", "image/*")).resolves.toBe(
      "blob:public-image",
    );
    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(fetchSpy.mock.calls[0]?.[1]?.headers).toEqual({ Accept: "image/*" });
  });

  it("does not request private assets when no bearer token is available", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await expect(getAuthenticatedFileUrl("chat/private.png", "image/*")).resolves.toBe("");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("includes credentials and refreshes token once when a private asset returns 401", async () => {
    window.localStorage.setItem("morneven_api_token", "expired-access");
    window.localStorage.setItem("morneven_api_refresh_token", "refresh-1");

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({ ok: false, status: 401 } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({ success: true, data: { token: "fresh-access", refreshToken: "refresh-2" } }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        blob: async () => new Blob(["image"], { type: "image/jpeg" }),
      } as Response);

    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:refreshed-private-image");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    await expect(getAuthenticatedFileUrl("chat/private.jpg", "image/*")).resolves.toBe(
      "blob:refreshed-private-image",
    );
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(fetchSpy.mock.calls[0]?.[1]).toMatchObject({
      credentials: "include",
      headers: { Accept: "image/*", Authorization: "Bearer expired-access" },
    });
    expect(fetchSpy.mock.calls[2]?.[1]).toMatchObject({
      credentials: "include",
      headers: { Accept: "image/*", Authorization: "Bearer fresh-access" },
    });
  });

  it("fetches private assets with cookies when auth_state is authenticated without a local bearer token", async () => {
    window.localStorage.setItem("auth_state", JSON.stringify({ isAuthenticated: true, role: "author" }));
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      blob: async () => new Blob(["image"], { type: "image/png" }),
    } as Response);

    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:cookie-private-image");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    await expect(getAuthenticatedFileUrl("chat/cookie.png", "image/*")).resolves.toBe(
      "blob:cookie-private-image",
    );
    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(fetchSpy.mock.calls[0]?.[1]).toMatchObject({
      credentials: "include",
      headers: { Accept: "image/*" },
    });
  });

  it("retries once after a transient 429 response", async () => {
    window.localStorage.setItem("morneven_api_token", "valid-access");
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: new Headers({ "Retry-After": "0.01" }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        blob: async () => new Blob(["image"], { type: "image/png" }),
      } as Response);

    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:retried-image");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    await expect(getAuthenticatedFileUrl("chat/retry.png", "image/*")).resolves.toBe(
      "blob:retried-image",
    );
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});
