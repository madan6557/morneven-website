import { useCallback, useEffect, useRef, useState } from "react";
import {
  connectRealtime,
  getRealtimeStatus,
  sendRealtimeEvent,
  subscribeRealtimeEvent,
  subscribeRealtimeStatus,
  type RealtimeStatus,
} from "@/services/realtime";
import type { PeerCursor } from "./CanvasEngine";

export type WorkspacePeer = PeerCursor & {
  role: string;
  updatedAt?: string;
};

export function useWorkspaceCollaboration({
  projectId,
  enabled,
  currentUsername,
  view,
  diagramId,
  selectedId,
  onRemoteUpdate,
}: {
  projectId: string;
  enabled: boolean;
  currentUsername?: string;
  view: string;
  diagramId?: string;
  selectedId?: string;
  onRemoteUpdate: (payload: { projectId: string; revision: number; actor: string; action: string }) => void;
}) {
  const [rtStatus, setRtStatus] = useState<RealtimeStatus>(() => getRealtimeStatus());
  const [peers, setPeers] = useState<WorkspacePeer[]>([]);
  const remoteCb = useRef(onRemoteUpdate);
  remoteCb.current = onRemoteUpdate;
  const viewRef = useRef({ view, diagramId, selectedId });
  viewRef.current = { view, diagramId, selectedId };

  useEffect(() => {
    if (!enabled || !projectId) return;
    connectRealtime();
    const unsubStatus = subscribeRealtimeStatus((next) => {
      setRtStatus(next);
      if (next === "open") {
        sendRealtimeEvent("workspace.join", {
          projectId,
          view: viewRef.current.view,
          diagramId: viewRef.current.diagramId,
          selectedId: viewRef.current.selectedId,
        });
      }
    });

    const unsubState = subscribeRealtimeEvent<{ projectId: string; peers: WorkspacePeer[] }>("workspace.presence.state", (payload) => {
      if (payload.projectId !== projectId) return;
      setPeers((payload.peers ?? []).filter((peer) => peer.username !== currentUsername));
    });

    const unsubUpdate = subscribeRealtimeEvent<{ projectId: string; peer: WorkspacePeer }>("workspace.presence.update", (payload) => {
      if (payload.projectId !== projectId || !payload.peer || payload.peer.username === currentUsername) return;
      setPeers((prev) => {
        const idx = prev.findIndex((p) => p.username === payload.peer.username);
        if (idx === -1) return [...prev, payload.peer];
        const copy = [...prev];
        copy[idx] = payload.peer;
        return copy;
      });
    });

    const unsubSaved = subscribeRealtimeEvent<{ projectId: string; revision: number; actor: string; action: string }>("workspace.updated", (payload) => {
      if (payload.projectId !== projectId) return;
      remoteCb.current(payload);
    });

    if (getRealtimeStatus() === "open") {
      sendRealtimeEvent("workspace.join", {
        projectId,
        view: viewRef.current.view,
        diagramId: viewRef.current.diagramId,
        selectedId: viewRef.current.selectedId,
      });
    }

    return () => {
      sendRealtimeEvent("workspace.leave", { projectId });
      unsubStatus();
      unsubState();
      unsubUpdate();
      unsubSaved();
    };
  }, [currentUsername, enabled, projectId]);

  useEffect(() => {
    if (!enabled || !projectId || rtStatus !== "open") return;
    sendRealtimeEvent("workspace.presence", {
      projectId,
      view,
      diagramId: diagramId ?? null,
      selectedId: selectedId ?? null,
    });
  }, [diagramId, enabled, projectId, rtStatus, selectedId, view]);

  const sendCursor = useCallback((x: number, y: number) => {
    if (!enabled || !projectId || getRealtimeStatus() !== "open") return;
    sendRealtimeEvent("workspace.presence", {
      projectId,
      view: viewRef.current.view,
      diagramId: viewRef.current.diagramId ?? null,
      selectedId: viewRef.current.selectedId ?? null,
      cursor: { x, y },
    });
  }, [enabled, projectId]);

  return { rtStatus, peers, sendCursor };
}
