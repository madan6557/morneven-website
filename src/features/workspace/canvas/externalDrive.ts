import type { ExternalLinkKind, ExternalLinkProvider } from "../types";

export const DRIVE_PROVIDER_META: Record<ExternalLinkProvider, { label: string; short: string; color: string; bg: string }> = {
  "google-drive": { label: "Google Drive", short: "GDrive", color: "#34d399", bg: "rgba(52, 211, 153, 0.14)" },
  onedrive: { label: "OneDrive", short: "OneDrive", color: "#38bdf8", bg: "rgba(56, 189, 248, 0.14)" },
  dropbox: { label: "Dropbox", short: "Dropbox", color: "#818cf8", bg: "rgba(129, 140, 248, 0.14)" },
  mega: { label: "Mega", short: "MEGA", color: "#fb7185", bg: "rgba(251, 113, 133, 0.14)" },
  webdav: { label: "WebDAV", short: "WebDAV", color: "#fbbf24", bg: "rgba(251, 191, 36, 0.14)" },
  other: { label: "External Link", short: "Link", color: "#94a3b8", bg: "rgba(148, 163, 184, 0.14)" },
};

export function detectDriveProvider(rawUrl: string): ExternalLinkProvider {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    if (host === "drive.google.com" || host === "docs.google.com" || host.endsWith(".drive.google.com")) return "google-drive";
    if (host === "onedrive.live.com" || host === "1drv.ms" || host === "sharepoint.com" || host.endsWith(".sharepoint.com")) return "onedrive";
    if (host === "dropbox.com" || host === "www.dropbox.com" || host === "dl.dropboxusercontent.com") return "dropbox";
    if (host === "mega.nz" || host === "mega.co.nz") return "mega";
    if (host.includes("webdav") || host.includes("nextcloud") || host.includes("owncloud") || path.includes("/webdav") || path.includes("/remote.php/dav")) return "webdav";
    return "other";
  } catch {
    return "other";
  }
}

export function detectLinkKind(rawUrl: string): ExternalLinkKind {
  try {
    const parsed = new URL(rawUrl.trim());
    const path = parsed.pathname.toLowerCase();
    if (path.includes("/folders/") || path.endsWith("/")) return "folder";
    if (/\.(mp4|webm|mov|mkv)$/.test(path)) return "video";
    if (parsed.hostname.includes("docs.google.com") || /\.(pdf|docx?|md|txt|xlsx?|pptx?)$/.test(path)) return "doc";
    if (/\.(png|jpe?g|webp|gif|psd|blend|zip|rar)$/.test(path)) return "file";
    return "other";
  } catch {
    return "other";
  }
}

export function safeExternalHref(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function toDriveEmbedUrl(rawUrl?: string): string | null {
  const safe = safeExternalHref(rawUrl);
  if (!safe) return null;
  const parsed = new URL(safe);
  const host = parsed.hostname.toLowerCase();
  if (host === "drive.google.com") {
    const match = parsed.pathname.match(/\/file\/d\/([^/]+)/);
    if (match?.[1]) return `https://drive.google.com/file/d/${encodeURIComponent(match[1])}/preview`;
    const idParam = parsed.searchParams.get("id");
    if (idParam && parsed.pathname.includes("/open")) {
      return `https://drive.google.com/file/d/${encodeURIComponent(idParam)}/preview`;
    }
  }
  if (host === "onedrive.live.com" && parsed.pathname.includes("/embed")) return safe;
  return null;
}

export function isImageUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  if (rawUrl.startsWith("/")) return /\.(png|jpe?g|webp|gif|avif|svg)(\?|$)/i.test(rawUrl);
  const safe = safeExternalHref(rawUrl);
  if (!safe) return false;
  return /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(new URL(safe).pathname);
}
