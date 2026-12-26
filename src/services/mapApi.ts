import type { MapMarker } from "@/types";
import { hasStorage, STORAGE_KEYS } from "@/services/dataStore";
import { apiRequest } from "@/services/restClient";

function normalizeMapImageUrl(url?: string): string {
  if (!url) return "";
  if (/^https?:\/\/placeholder\.local\//i.test(url)) return "";
  return url;
}

export async function getMapMarkers(): Promise<MapMarker[]> {
  return apiRequest<MapMarker[]>("/map/markers");
}

export async function saveMapMarkers(next: MapMarker[]): Promise<MapMarker[]> {
  return apiRequest<MapMarker[]>("/map/markers", { method: "PUT", body: { markers: next } });
}

export function getMapImage(): string {
  if (!hasStorage()) return "";
  try {
    return normalizeMapImageUrl(window.localStorage.getItem(STORAGE_KEYS.mapImage) || "");
  } catch {
    return "";
  }
}

export async function getMapImageRemote(): Promise<string> {
  const data = await apiRequest<string | { url?: string; imageUrl?: string }>("/map/image");
  if (typeof data === "string") return normalizeMapImageUrl(data);
  return normalizeMapImageUrl(data.url ?? data.imageUrl);
}

export function setMapImage(url: string) {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.mapImage, url);
  } catch {
    // ignore
  }
}

export async function setMapImageRemote(url: string): Promise<string> {
  const data = await apiRequest<string | { url?: string; imageUrl?: string }>("/map/image", {
    method: "PUT",
    body: { imageUrl: url },
  });
  if (typeof data === "string") return normalizeMapImageUrl(data);
  return normalizeMapImageUrl(data.url ?? data.imageUrl ?? url);
}

export interface WorldPulseProposal {
  id: string;
  tick: number;
  a: string;
  b: string;
}

export interface WorldPulseAdminStatus {
  pulseConfigured: boolean;
  pulseReachable: boolean;
  adminWriteEnabled: boolean;
  tick: number | null;
  proposals: WorldPulseProposal[];
  sync: {
    lastSyncAt: string | null;
    lastTick: number | null;
    lastError: string | null;
    syncedNewsCount: number;
    syncedEventsCount: number;
  };
}

export interface CanonSyncSummary {
  authorUsername: string;
  projects: number;
  lore: number;
  news: number;
  gallery: number;
  markers: number;
  authorshipVerified: number;
  syncChangesAppended: number;
}

export async function getWorldPulseAdminStatus(): Promise<WorldPulseAdminStatus> {
  return apiRequest<WorldPulseAdminStatus>("/map/pulse/admin/status");
}

export async function triggerWorldPulseShock(payload: {
  type: "drought" | "quake" | "mine_discovery" | "tech_breakthrough" | "gemosphere_bloom" | "embargo";
  target_region?: string;
  duration_days?: number;
  severity?: "info" | "medium" | "high" | "critical";
  createCanonEvent?: boolean;
  relatedProjectId?: string;
}) {
  return apiRequest<{ events: unknown[]; promoted: string[] }>("/map/pulse/admin/shocks", {
    method: "POST",
    body: payload,
  });
}

export async function decideWorldPulseProposal(payload: { id: string; tick: number; approve: boolean }) {
  return apiRequest<Record<string, unknown>>("/map/pulse/admin/proposals", {
    method: "POST",
    body: payload,
  });
}

export async function triggerCanonSync(): Promise<CanonSyncSummary> {
  return apiRequest<CanonSyncSummary>("/map/canon-sync", { method: "POST" });
}
