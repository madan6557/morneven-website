/**
 * File Proxy Service - converts direct storage URLs to backend proxy endpoints.
 * Private storage files are fetched with the current Bearer token and exposed as blob URLs.
 */

import { getApiBaseUrl, getAccessToken, refreshAccessToken } from "./restClient";
import { isDesktopApp } from "@/services/desktop/runtime";
import { resolveDesktopMediaUrl } from "@/services/desktop/media";
import { getSyncToken } from "@/services/desktop/sync";

const blobUrlCache = new Map<string, string>();
const pendingBlobUrlCache = new Map<string, Promise<string>>();
const allowedObjectFolders = new Set(["gallery", "lore", "projects", "news", "map", "chat", "bot-manager", "exports", "uploads"]);
const publicObjectPrefixes = ["gallery/", "lore/", "projects/", "news/", "map/", "bot-manager/profiles/"];
const publicStorageBasePath = "/storage";
const safeDataUrlPattern =
  /^data:(?:image\/(?:png|jpeg|webp|gif)|video\/(?:mp4|webm|ogg|quicktime)|application\/pdf|text\/plain|text\/markdown)(?:;charset=[a-z0-9_-]+)?;base64,/i;

function normalizeObjectPathCandidate(value: string): string | null {
  const trimmed = value.trim().replace(/^\/+/, "");
  if (!trimmed || trimmed.length > 2048 || trimmed.includes("\\") || !/^[a-zA-Z0-9._/-]+$/.test(trimmed)) return null;
  const segments = trimmed.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) return null;
  const [folder] = segments;
  return allowedObjectFolders.has(folder) ? trimmed : null;
}

function isPublicObjectPath(objectPath: string): boolean {
  const normalized = objectPath.toLowerCase();
  return publicObjectPrefixes.some((prefix) => normalized.startsWith(prefix));
}

function getBackendOrigin(): string {
  const currentOrigin = globalThis.location?.origin ?? "http://localhost";
  return new URL(getApiBaseUrl(), currentOrigin).origin;
}

function getExplicitStoragePath(value: string): string | null {
  try {
    const currentOrigin = globalThis.location?.origin ?? "http://localhost";
    const parsed = new URL(value, currentOrigin);
    if (!parsed.pathname.startsWith(`${publicStorageBasePath}/`)) return null;
    return normalizeObjectPathCandidate(
      decodeURIComponent(parsed.pathname.slice(publicStorageBasePath.length + 1)),
    );
  } catch {
    return null;
  }
}

function buildBackendFileUrl(objectPath: string): string {
  if (isPublicObjectPath(objectPath)) {
    return `${getBackendOrigin()}${publicStorageBasePath}/${objectPath}`;
  }
  return `${getApiBaseUrl()}/files/object?path=${encodeURIComponent(objectPath)}`;
}

export function isSafeFileUrl(url: string): boolean {
  const value = url.trim();
  if (!value) return false;
  if (value.startsWith("local-media://")) return true;
  if (value.startsWith("//")) return false;
  if (value.startsWith("blob:")) return true;
  if (value.startsWith("data:")) return safeDataUrlPattern.test(value);
  if (normalizeObjectPathCandidate(value)) return true;
  if (isProxyUrl(value)) return true;

  try {
    const origin = globalThis.location?.origin ?? "http://localhost";
    const parsed = new URL(value, origin);
    return parsed.protocol === "http:" || parsed.protocol === "https:" || parsed.protocol === "s3:";
  } catch {
    return false;
  }
}

/**
 * Extract storage path/key from S3-compatible URLs.
 */
export function extractStoragePath(url: string): string | null {
  const value = url.trim();
  if (!value || value.startsWith("data:") || value.startsWith("blob:")) return null;

  const explicitStoragePath = getExplicitStoragePath(value);
  if (explicitStoragePath) return explicitStoragePath;

  try {
    const storageMatch = value.match(/https?:\/\/(?:[^/]+\.)?storageapi\.dev\/[^/]+\/(.+)/);
    if (storageMatch?.[1]) return storageMatch[1];

    const s3Match = value.match(/https?:\/\/[^/]+\.s3\.(?:amazonaws\.com|[^/]+)\/(.+)/);
    if (s3Match?.[1]) return s3Match[1];

    const s3ProtocolMatch = value.match(/s3:\/\/[^/]+\/(.+)/);
    if (s3ProtocolMatch?.[1]) return s3ProtocolMatch[1];

    return null;
  } catch {
    return null;
  }
}

export function getProxyUrl(url: string): string {
  const value = url.trim();
  if (!value || !isSafeFileUrl(value)) return "";
  if (value.startsWith("data:") || value.startsWith("blob:")) return value;

  const explicitStoragePath = getExplicitStoragePath(value);
  if (explicitStoragePath) return buildBackendFileUrl(explicitStoragePath);

  const objectPath = normalizeObjectPathCandidate(value);
  if (objectPath) return buildBackendFileUrl(objectPath);

  if (!value.startsWith("http://") && !value.startsWith("https://") && !value.startsWith("s3://")) {
    return value;
  }

  const storagePath = extractStoragePath(value);
  if (!storagePath) return value;

  return buildBackendFileUrl(storagePath);
}

export function isProxyUrl(url: string): boolean {
  if (!url) return false;
  return (
    /\/(?:api|v1)\/files\/object(?:\?|$)/.test(url) ||
    /\/files\/object(?:\?|$)/.test(url) ||
    /\/(?:api|v1)\/bot-manager\/identities\/[^/]+\/files\/proxy(?:\?|$)/.test(url) ||
    /\/bot-manager\/identities\/[^/]+\/files\/proxy(?:\?|$)/.test(url)
  );
}

export function isDirectStorageUrl(url: string): boolean {
  if (!url) return false;
  return normalizeObjectPathCandidate(url) !== null || extractStoragePath(url) !== null;
}

export function isPublicStorageUrl(url: string): boolean {
  if (!url) return false;
  const objectPath = getExplicitStoragePath(url);
  if (!objectPath || !isPublicObjectPath(objectPath)) return false;
  try {
    const currentOrigin = globalThis.location?.origin ?? "http://localhost";
    return new URL(url, currentOrigin).origin === getBackendOrigin();
  } catch {
    return false;
  }
}

const AUTH_STATE_KEY = "auth_state";

function hasStoredAuthenticatedSession(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(AUTH_STATE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { isAuthenticated?: unknown; role?: unknown } | null;
    return parsed?.isAuthenticated === true && parsed.role !== "guest";
  } catch {
    return false;
  }
}

export async function getAuthenticatedFileUrl(url: string, accept = "*/*"): Promise<string> {
  if (!url || !isSafeFileUrl(url)) return "";
  if (url.startsWith("local-media://")) return resolveDesktopMediaUrl(url);
  if (isDesktopApp) {
    const cachedUrl = await resolveDesktopMediaUrl(url);
    if (cachedUrl) return cachedUrl;
  }
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;

  const proxyUrl = getProxyUrl(url);
  const publicStorageUrl = isPublicStorageUrl(proxyUrl);
  const proxyRequiresAuth = isProxyUrl(proxyUrl);
  if (!proxyRequiresAuth && !publicStorageUrl && !isDirectStorageUrl(url)) {
    return proxyUrl;
  }

  const cacheKey = `${accept}:${proxyUrl}`;
  const cached = blobUrlCache.get(cacheKey);
  if (cached) return cached;

  const pending = pendingBlobUrlCache.get(cacheKey);
  if (pending) return pending;

  const loadPromise = (async () => {
    let token = isDesktopApp ? (getSyncToken() ?? getAccessToken()) : getAccessToken();
    if (proxyRequiresAuth && !token && !hasStoredAuthenticatedSession()) return "";

    const fetchProxy = (bearer: string | null) =>
      fetch(proxyUrl, {
        method: "GET",
        credentials: proxyRequiresAuth ? "include" : "same-origin",
        headers: {
          Accept: accept,
          ...(proxyRequiresAuth && bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        },
      });

    const parseRetryDelayMs = (resp: Response | null) => {
      const retryAfter = resp?.headers?.get?.("Retry-After");
      const seconds = retryAfter ? Number(retryAfter) : Number.NaN;
      if (Number.isFinite(seconds) && seconds > 0) {
        return Math.min(seconds * 1000, 1500);
      }
      return 500;
    };

    let response: Response | null = null;
    let fetchErr: unknown = null;
    try {
      response = await fetchProxy(token);
    } catch (err) {
      fetchErr = err;
    }

    if (response?.status === 401 && proxyRequiresAuth && !isDesktopApp) {
      const refreshed = await refreshAccessToken(token);
      if (refreshed) {
        token = getAccessToken();
        response = await fetchProxy(token);
      }
    } else if (fetchErr || response?.status === 429 || response?.status === 503) {
      await new Promise((resolve) => globalThis.setTimeout(resolve, parseRetryDelayMs(response)));
      response = await fetchProxy(token);
    }

    if (!response || !response.ok) return "";

    const blobUrl = URL.createObjectURL(await response.blob());
    blobUrlCache.set(cacheKey, blobUrl);
    return blobUrl;
  })();

  pendingBlobUrlCache.set(cacheKey, loadPromise);
  try {
    return await loadPromise;
  } catch {
    return "";
  } finally {
    pendingBlobUrlCache.delete(cacheKey);
  }
}

export async function getAuthenticatedImageUrl(url: string): Promise<string> {
  return getAuthenticatedFileUrl(url, "image/*");
}

export async function downloadAuthenticatedFile(url: string, filename?: string): Promise<void> {
  const fileUrl = await getAuthenticatedFileUrl(url, "*/*");
  if (!fileUrl) return;
  if (isDesktopApp && !url.startsWith("local-media://") && fileUrl.startsWith("blob:")) {
    try {
      const blob = await fetch(fileUrl).then((response) => response.blob());
      const { cacheDesktopMedia } = await import("@/services/desktop/media");
      const folder = url.includes("/gallery/") ? "gallery" : url.includes("/lore/") ? "lore" : "projects";
      await cacheDesktopMedia(url, new File([blob], filename || "offline-media", { type: blob.type || "application/octet-stream" }), folder);
    } catch {
      // The browser download remains available even when the offline copy cannot be saved.
    }
  }
  const link = document.createElement("a");
  link.href = fileUrl;
  link.download = filename || "download";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function openAuthenticatedFile(url: string): Promise<void> {
  const openedWindow = window.open("about:blank", "_blank");
  if (openedWindow) openedWindow.opener = null;
  const fileUrl = await getAuthenticatedFileUrl(url, "*/*");
  if (!fileUrl) {
    openedWindow?.close();
    return;
  }
  if (openedWindow) {
    openedWindow.location.href = fileUrl;
    return;
  }
  window.open(fileUrl, "_blank", "noopener,noreferrer");
}

export function clearBlobUrlCache(): void {
  blobUrlCache.forEach((blobUrl) => {
    URL.revokeObjectURL(blobUrl);
  });
  blobUrlCache.clear();
  pendingBlobUrlCache.clear();
}

export function getSafeImageUrl(url: string | undefined): string {
  if (!url) return "";
  return getProxyUrl(url);
}
