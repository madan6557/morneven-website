import { apiRequest } from "@/services/restClient";
import type { MapEdits, MapRevision, PublishedMap } from "./mapData";

export const getPublishedMap = (signal?: AbortSignal) =>
  apiRequest<PublishedMap>("/map/atlas", { signal, timeoutMs: 8000 });

export const publishMap = (baseRevision: number, edits: MapEdits, note: string) =>
  apiRequest<PublishedMap>("/map/atlas", { method: "PUT", body: { baseRevision, edits, note }, timeoutMs: 30000 });

export const getMapHistory = () => apiRequest<MapRevision[]>("/map/atlas/history");

export const getMapRevision = (revision: number) =>
  apiRequest<PublishedMap>(`/map/atlas/history/${revision}`);
