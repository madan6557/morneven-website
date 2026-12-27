import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CloudRain, Compass, Landmark, Radio, Route, ShieldAlert } from "lucide-react";
import { apiRequest, getApiBaseUrl } from "@/services/restClient";
import { atlasLink } from "@/lib/atlasLink";
import { localDate, number, pad, type Pulse } from "@/pages/atlas/model";

const MONTHS = [
  "Viorel", "Kithra", "Serrin", "Neravel", "Orith", "Caelune", "Solenne",
  "Ildara", "Vaelith", "Marein", "Halwen", "Rhudra", "Evendel",
];

export function WorldPulseWidget() {
  const [pulse, setPulse] = useState<Pulse | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    let pending = false;

    const load = async () => {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const data = await apiRequest<Pulse>("/map/pulse", {
          signal: ac.signal,
          timeoutMs: 4500,
        });
        if (!ac.signal.aborted && data?.regions) {
          setPulse(data);
          setOffline(false);
        }
      } catch {
        if (!ac.signal.aborted) setOffline(true);
      } finally {
        pending = false;
      }
    };

    void load();
    const stream =
      typeof EventSource === "undefined"
        ? null
        : new EventSource(getApiBaseUrl() + "/map/pulse/stream");
    if (stream) stream.onmessage = () => void load();
    const timer = window.setInterval(() => void load(), 120_000);
    return () => {
      stream?.close();
      window.clearInterval(timer);
      ac.abort();
    };
  }, []);

  const lira = pulse?.regions.find((r) => r.id === "lira");
  const iron = pulse?.regions.find((r) => r.id === "iron");
  const openRoutes = pulse?.routes.filter((r) => r.active).length ?? 0;
  const totalRoutes = pulse?.routes.length ?? 42;
  const stormCount = pulse?.regions.filter((r) => r.weather === "Storm" || r.weather === "GemosphereSurge").length ?? 0;
  const dateInfo = pulse
    ? localDate(pulse.tick, Math.max(0, pulse.server_ms - pulse.anchor_ms), 8)
    : null;
  const bulletins = pulse?.events.slice(-3).reverse() ?? [];

  return (
    <section aria-label="Gemora World Pulse" className="hud-border bg-card p-4 sm:p-5 space-y-4 glow-primary">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radio className={`h-4 w-4 ${pulse && !offline ? "text-success" : "text-muted-foreground"}`} />
          <h2 className="font-heading text-xs sm:text-sm tracking-[0.15em] text-accent-orange uppercase">
            Gemora World Pulse
          </h2>
          <span className={`rounded-sm border px-1.5 py-0.5 text-[9px] font-display uppercase tracking-wider ${pulse && !offline ? "border-success/40 bg-success/10 text-success" : "border-border text-muted-foreground"}`}>
            {pulse && !offline ? "Live" : "Archive Baseline · 64 YAR"}
          </span>
        </div>
        <Link to={atlasLink("lira")} className="inline-flex items-center gap-1 text-xs font-heading text-primary hover:underline">
          Open World Atlas <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
      <div className="mecha-line" />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-sm border border-border bg-background/50 p-3">
          <p className="text-[10px] font-display uppercase tracking-wider text-muted-foreground">Lirang Watch</p>
          <p className="mt-1 font-display text-sm sm:text-base text-foreground">
            {dateInfo ? `${pad(dateInfo.hour)}:${pad(dateInfo.minute)} · ${dateInfo.day} ${MONTHS[dateInfo.month]}` : "16 Halwen"}
          </p>
          <p className="text-[10px] font-mono text-muted-foreground">
            {dateInfo ? `${dateInfo.year} YAR · 26h cycle` : "64 YAR · Survey baseline"}
          </p>
        </div>

        <div className="rounded-sm border border-border bg-background/50 p-3">
          <p className="text-[10px] font-display uppercase tracking-wider text-muted-foreground">Gemora Kron (KRM)</p>
          <p className="mt-1 font-display text-sm sm:text-base text-foreground">
            {pulse?.currency ? `Rp ${number(pulse.currency.idr_per_krm)}` : "Rp 1,020"}
          </p>
          <p className="text-[10px] font-mono text-muted-foreground">
            {pulse?.currency ? `CPI ${pulse.currency.global_cpi.toFixed(2)}` : "CPI 117.63 ref"}
          </p>
        </div>

        <div className="rounded-sm border border-border bg-background/50 p-3">
          <p className="flex items-center gap-1 text-[10px] font-display uppercase tracking-wider text-muted-foreground">
            <Route className="h-3 w-3" /> Trade Corridors
          </p>
          <p className="mt-1 font-display text-sm sm:text-base text-foreground">
            {pulse ? `${openRoutes} / ${totalRoutes} open` : "41 / 42 open"}
          </p>
          <p className="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
            <CloudRain className="h-3 w-3" /> {stormCount} storm {stormCount === 1 ? "alert" : "alerts"}
          </p>
        </div>

        <div className="rounded-sm border border-border bg-background/50 p-3 space-y-1">
          <Link to={atlasLink("lira")} className="flex items-center justify-between text-[11px] text-foreground hover:text-primary">
            <span className="inline-flex items-center gap-1 truncate"><Landmark className="h-3 w-3 text-primary" /> Lirang HQ</span>
            <span className="font-mono text-[10px] text-muted-foreground">{lira ? `${lira.temp_c.toFixed(0)}°C · ${Math.round(lira.food_security * 100)}%` : "HQ"}</span>
          </Link>
          <Link to={atlasLink("iron")} className="flex items-center justify-between text-[11px] text-foreground hover:text-primary">
            <span className="inline-flex items-center gap-1 truncate"><ShieldAlert className="h-3 w-3 text-accent-orange" /> Iron Citadel</span>
            <span className="font-mono text-[10px] text-muted-foreground">{iron ? `${iron.temp_c.toFixed(0)}°C · ${Math.round(iron.food_security * 100)}%` : "DL-3"}</span>
          </Link>
        </div>
      </div>

      {bulletins.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <p className="text-[10px] font-display uppercase tracking-wider text-muted-foreground flex items-center gap-1">
            <Compass className="h-3 w-3" /> Live Regional Dispatches
          </p>
          <div className="grid gap-1.5 sm:grid-cols-3">
            {bulletins.map((ev, idx) => (
              <Link
                key={`${ev.target}-${idx}`}
                to={atlasLink(ev.target)}
                className="rounded-sm border border-border/70 bg-background/40 px-2.5 py-2 text-[11px] text-foreground/85 hover:border-primary/50 hover:text-foreground transition-colors"
              >
                <span className="block text-[9px] font-mono uppercase text-primary">{ev.target} · {ev.date}</span>
                <span className="line-clamp-2">{ev.message}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
