import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Loader2, Radio, RefreshCw, Zap, CheckCircle2, X } from "lucide-react";
import {
  decideWorldPulseProposal,
  getWorldPulseAdminStatus,
  triggerCanonSync,
  triggerWorldPulseShock,
  type CanonSyncSummary,
  type WorldPulseAdminStatus,
} from "@/services/mapApi";
import type { Site } from "@/pages/atlas/model";
import { useToast } from "@/hooks/use-toast";

const inputClass =
  "w-full mt-1 px-3 py-2 bg-background border border-border rounded-sm text-sm font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary";
const labelClass = "font-heading text-xs tracking-wider text-muted-foreground uppercase";

const SHOCK_TYPES = [
  { value: "drought", label: "Drought" },
  { value: "quake", label: "Quake" },
  { value: "mine_discovery", label: "Mine Discovery" },
  { value: "tech_breakthrough", label: "Tech Breakthrough" },
  { value: "gemosphere_bloom", label: "Gemosphere Bloom" },
  { value: "embargo", label: "Embargo" },
] as const;

const SEVERITIES = ["info", "medium", "high", "critical"] as const;

type ShockType = (typeof SHOCK_TYPES)[number]["value"];
type ShockSeverity = (typeof SEVERITIES)[number];

export default function WorldPulseAdminPanel({ sites }: { sites: Site[] }) {
  const { toast } = useToast();
  const [status, setStatus] = useState<WorldPulseAdminStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<CanonSyncSummary | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [triggering, setTriggering] = useState(false);

  const [shockType, setShockType] = useState<ShockType>("drought");
  const [targetRegion, setTargetRegion] = useState("lira");
  const [durationDays, setDurationDays] = useState(7);
  const [severity, setSeverity] = useState<ShockSeverity>("medium");
  const [createCanonEvent, setCreateCanonEvent] = useState(true);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const next = await getWorldPulseAdminStatus();
      setStatus(next);
    } catch (error) {
      toast({
        title: "World Pulse status unavailable",
        description: error instanceof Error ? error.message : "Could not load Pulse admin status.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleCanonSync = async () => {
    setSyncing(true);
    try {
      const result = await triggerCanonSync();
      setSyncResult(result);
      window.dispatchEvent(new CustomEvent("morneven:map-changed"));
      toast({
        title: "Canon sync complete",
        description: `${result.projects} projects, ${result.lore} lore, ${result.news} news, ${result.markers} markers verified.`,
      });
      await loadStatus();
    } catch (error) {
      toast({
        title: "Canon sync failed",
        description: error instanceof Error ? error.message : "Backend rejected canon sync.",
        variant: "destructive",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleProposal = async (id: string, tick: number, approve: boolean) => {
    setDecidingId(id);
    try {
      await decideWorldPulseProposal({ id, tick, approve });
      toast({ title: approve ? "Proposal approved" : "Proposal rejected" });
      await loadStatus();
    } catch (error) {
      toast({
        title: "Proposal update failed",
        description: error instanceof Error ? error.message : "Backend rejected proposal decision.",
        variant: "destructive",
      });
    } finally {
      setDecidingId(null);
    }
  };

  const handleTriggerShock = async (event: FormEvent) => {
    event.preventDefault();
    setTriggering(true);
    try {
      const result = await triggerWorldPulseShock({
        type: shockType,
        target_region: targetRegion || undefined,
        duration_days: Number.isFinite(durationDays) ? Math.max(1, Math.min(90, Math.round(durationDays))) : 7,
        severity,
        createCanonEvent,
      });
      window.dispatchEvent(new CustomEvent("morneven:map-changed"));
      toast({
        title: "World shock dispatched",
        description: `${result.events.length} event(s) emitted${result.promoted.length ? `, ${result.promoted.length} promoted to canon` : ""}.`,
      });
      await loadStatus();
    } catch (error) {
      toast({
        title: "Shock dispatch failed",
        description: error instanceof Error ? error.message : "Backend rejected shock dispatch.",
        variant: "destructive",
      });
    } finally {
      setTriggering(false);
    }
  };

  const adminWriteEnabled = Boolean(status?.adminWriteEnabled);

  return (
    <section className="hud-border bg-card p-4 md:p-6 space-y-5" aria-labelledby="pulse-admin-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 id="pulse-admin-heading" className="font-heading text-sm tracking-wider text-primary uppercase">
            World Pulse &amp; Canon Sync (PL7)
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void loadStatus()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-display tracking-wider uppercase border border-border rounded-sm text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-3 w-3" aria-hidden="true" />}
          Refresh
        </button>
      </div>
      <div className="mecha-line" />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-sm border border-border bg-muted/30 p-3 space-y-1">
          <p className="text-[10px] font-display tracking-wider uppercase text-muted-foreground">Pulse Feed</p>
          <p className="text-sm font-heading text-foreground">
            {!status ? "Checking..." : !status.pulseConfigured ? "Not configured" : status.pulseReachable ? "Connected" : "Offline"}
          </p>
          <p className="text-[11px] font-body text-muted-foreground">
            Tick: {status?.tick ?? "n/a"}
          </p>
        </div>
        <div className="rounded-sm border border-border bg-muted/30 p-3 space-y-1">
          <p className="text-[10px] font-display tracking-wider uppercase text-muted-foreground">Admin Control</p>
          <p className="text-sm font-heading text-foreground">
            {!status ? "Checking..." : adminWriteEnabled ? "Write enabled" : "Read-only"}
          </p>
          <p className="text-[11px] font-body text-muted-foreground">
            {adminWriteEnabled ? "Shocks and proposals unlocked" : "Set WORLDPULSE_ADMIN_KEY on backend"}
          </p>
        </div>
        <div className="rounded-sm border border-border bg-muted/30 p-3 space-y-1">
          <p className="text-[10px] font-display tracking-wider uppercase text-muted-foreground">Synced Dispatches</p>
          <p className="text-sm font-heading text-foreground">
            {status ? `${status.sync.syncedNewsCount} news / ${status.sync.syncedEventsCount} events` : "n/a"}
          </p>
          <p className="text-[11px] font-body text-muted-foreground">
            Last tick: {status?.sync.lastTick ?? "n/a"}
          </p>
        </div>
        <div className="rounded-sm border border-border bg-muted/30 p-3 space-y-1">
          <p className="text-[10px] font-display tracking-wider uppercase text-muted-foreground">Last Sync</p>
          <p className="text-sm font-heading text-foreground">
            {status?.sync.lastSyncAt ? new Date(status.sync.lastSyncAt).toLocaleString() : "Never"}
          </p>
          {status?.sync.lastError ? (
            <p className="text-[11px] font-body text-destructive truncate" title={status.sync.lastError}>
              {status.sync.lastError}
            </p>
          ) : (
            <p className="text-[11px] font-body text-muted-foreground">No sync errors</p>
          )}
        </div>
      </div>

      <div className="rounded-sm border border-border bg-muted/20 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="font-heading text-xs tracking-wider uppercase text-foreground">Canon Seed Synchronization</h4>
            <p className="text-xs font-body text-muted-foreground">
              Upserts 64 YAR canon records and Atlas markers without deleting user content or discussions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCanonSync()}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-display tracking-wider uppercase bg-primary text-primary-foreground rounded-sm hover:opacity-90 disabled:opacity-60"
          >
            {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
            {syncing ? "Syncing..." : "Run Canon Sync"}
          </button>
        </div>
        {syncResult && (
          <p className="text-xs font-body text-muted-foreground border-t border-border/60 pt-2">
            Synced as {syncResult.authorUsername}: {syncResult.projects} projects, {syncResult.lore} lore, {syncResult.news} news, {syncResult.gallery} gallery, {syncResult.markers} markers, {syncResult.authorshipVerified} authorship verified, {syncResult.syncChangesAppended} sync log entries.
          </p>
        )}
      </div>

      <div className="rounded-sm border border-border bg-muted/20 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-heading text-xs tracking-wider uppercase text-foreground">
            Pending Diplomacy Proposals ({status?.proposals.length ?? 0})
          </h4>
        </div>
        {!status?.proposals.length ? (
          <p className="text-xs font-body text-muted-foreground italic">No active proposals reported by World Pulse.</p>
        ) : (
          <div className="space-y-2">
            {status.proposals.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-border bg-background/60 p-3">
                <div className="min-w-0">
                  <p className="text-xs font-heading text-foreground uppercase tracking-wider">
                    {p.a} / {p.b}
                  </p>
                  <p className="text-[11px] font-body text-muted-foreground">
                    ID: {p.id} · Tick {p.tick}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!adminWriteEnabled || decidingId === p.id}
                    onClick={() => void handleProposal(p.id, p.tick, true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-display tracking-wider uppercase border border-primary text-primary rounded-sm hover:bg-primary hover:text-primary-foreground disabled:opacity-50"
                  >
                    {decidingId === p.id ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={!adminWriteEnabled || decidingId === p.id}
                    onClick={() => void handleProposal(p.id, p.tick, false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-display tracking-wider uppercase border border-destructive/60 text-destructive rounded-sm hover:bg-destructive hover:text-destructive-foreground disabled:opacity-50"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={(e) => void handleTriggerShock(e)} className="rounded-sm border border-border bg-muted/20 p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Zap className="h-3.5 w-3.5 text-accent-orange" aria-hidden="true" />
          <h4 className="font-heading text-xs tracking-wider uppercase text-foreground">Dispatch World Shock</h4>
        </div>
        {!adminWriteEnabled && (
          <p className="text-xs font-body text-muted-foreground">
            Read-only mode active. Configure WORLDPULSE_ADMIN_KEY on the backend to enable shock dispatch and proposal decisions.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="pulse-shock-type" className={labelClass}>Shock Type</label>
            <select
              id="pulse-shock-type"
              value={shockType}
              disabled={!adminWriteEnabled}
              onChange={(e) => setShockType(e.target.value as ShockType)}
              className={inputClass}
            >
              {SHOCK_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pulse-shock-region" className={labelClass}>Target Region</label>
            <select
              id="pulse-shock-region"
              value={targetRegion}
              disabled={!adminWriteEnabled}
              onChange={(e) => setTargetRegion(e.target.value)}
              className={inputClass}
            >
              <option value="">Global (all regions)</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.id})</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pulse-shock-duration" className={labelClass}>Duration (days)</label>
            <input
              id="pulse-shock-duration"
              type="number"
              min={1}
              max={90}
              value={durationDays}
              disabled={!adminWriteEnabled}
              onChange={(e) => setDurationDays(Number(e.target.value))}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="pulse-shock-severity" className={labelClass}>Severity</label>
            <select
              id="pulse-shock-severity"
              value={severity}
              disabled={!adminWriteEnabled}
              onChange={(e) => setSeverity(e.target.value as ShockSeverity)}
              className={inputClass}
            >
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs font-body text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={createCanonEvent}
              disabled={!adminWriteEnabled}
              onChange={(e) => setCreateCanonEvent(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Promote emitted shock directly to canonical Lore Event
          </label>
          <button
            type="submit"
            disabled={!adminWriteEnabled || triggering}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-display tracking-wider uppercase bg-accent-orange text-background rounded-sm hover:opacity-90 disabled:opacity-50"
          >
            {triggering ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Zap className="h-3.5 w-3.5" aria-hidden="true" />}
            {triggering ? "Dispatching..." : "Dispatch Shock"}
          </button>
        </div>
      </form>
    </section>
  );
}
