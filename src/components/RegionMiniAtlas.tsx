import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Compass, FolderKanban, MapPin, Newspaper, Radio } from "lucide-react";
import { apiRequest, getApiBaseUrl } from "@/services/restClient";
import { Chart } from "@/pages/atlas/Chart";
import { surveyMap } from "@/pages/atlas/mapData";
import {
  COMPACT_LABELS,
  EMPTY_ATLAS_CONTEXT,
  emptyRegionDossier,
  number,
  readAtlasContext,
  readFile,
  type Atlas,
  type AtlasContextPayload,
  type Pulse,
} from "@/pages/atlas/model";
import "@/pages/atlas/atlas.css";

export function RegionLinkBadges({
  regionId,
  regionIds,
  compactId,
}: {
  regionId?: string;
  regionIds?: string[];
  compactId?: string;
}) {
  const unique = Array.from(new Set([regionId, ...(regionIds ?? [])].filter((x): x is string => Boolean(x))));
  if (!unique.length && !compactId) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {compactId && (
        <span className="inline-flex items-center gap-1 rounded-sm border border-secondary/40 bg-secondary/10 px-2 py-1 text-[10px] font-display uppercase tracking-wider text-secondary">
          <Compass className="h-3 w-3" /> {COMPACT_LABELS[compactId] ?? compactId}
        </span>
      )}
      {unique.map((rid) => (
        <Link
          key={rid}
          to={`/map?site=${encodeURIComponent(rid)}`}
          className="inline-flex items-center gap-1 rounded-sm border border-primary/40 bg-primary/10 px-2 py-1 text-[10px] font-display uppercase tracking-wider text-primary hover:bg-primary/20 transition-colors"
        >
          <MapPin className="h-3 w-3" /> {rid} <ArrowUpRight className="h-3 w-3" />
        </Link>
      ))}
    </div>
  );
}

export function RegionMiniAtlas({ regionId }: { regionId: string }) {
  const [atlas, setAtlas] = useState<Atlas | null>(null);
  const [land, setLand] = useState<string[]>([]);
  const [context, setContext] = useState<AtlasContextPayload>(EMPTY_ATLAS_CONTEXT);
  const [pulse, setPulse] = useState<Pulse | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    Promise.all([
      readFile<Atlas>("atlas", ac.signal),
      readFile<string[]>("land", ac.signal),
      readAtlasContext(getApiBaseUrl(), ac.signal),
    ])
      .then(([a, l, c]) => {
        if (!ac.signal.aborted) {
          setAtlas(a);
          setLand(l);
          setContext(c);
        }
      })
      .catch(() => {});

    apiRequest<Pulse>("/map/pulse", { signal: ac.signal, timeoutMs: 4500 })
      .then((data) => {
        if (!ac.signal.aborted && data?.regions) setPulse(data);
      })
      .catch(() => {});

    return () => ac.abort();
  }, [regionId]);

  if (!atlas) {
    return (
      <div className="hud-border bg-card p-6 text-xs font-body text-muted-foreground">
        Loading interactive Gemora map for {regionId}...
      </div>
    );
  }

  const site = atlas.sites.find((s) => s.id === regionId) ?? atlas.sites[0];
  const mapData = surveyMap(atlas, land);
  const liveRegion = pulse?.regions.find((r) => r.id === site.id);
  const dossier = context.regions[site.id] ?? emptyRegionDossier();

  return (
    <div className="space-y-4">
      <div className="hud-border bg-[#091726] overflow-hidden h-[340px] relative">
        <Chart
          map={mapData}
          site={site}
          onPick={() => {}}
          layer="all"
          closed={pulse ? pulse.routes.filter((r) => !r.active).map((r) => r.id) : []}
          focus={1}
        />
        <Link
          to={`/map?site=${encodeURIComponent(site.id)}`}
          className="absolute top-3 right-3 z-20 inline-flex items-center gap-1 rounded-sm border border-primary/50 bg-[#0d192aed] px-2.5 py-1.5 text-[10px] font-display uppercase tracking-wider text-primary hover:bg-primary hover:text-primary-foreground transition-colors"
        >
          Full Atlas <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>

      {liveRegion && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="hud-border-sm bg-card p-3">
            <p className="flex items-center gap-1 text-[10px] font-display uppercase tracking-wider text-muted-foreground">
              <Radio className="h-3 w-3 text-success" /> Population
            </p>
            <p className="font-display text-base text-foreground">{number(liveRegion.population)}</p>
          </div>
          <div className="hud-border-sm bg-card p-3">
            <p className="text-[10px] font-display uppercase tracking-wider text-muted-foreground">Weather</p>
            <p className="font-display text-base text-foreground">{liveRegion.temp_c.toFixed(1)}°C</p>
            <p className="text-[10px] text-muted-foreground">{liveRegion.weather}</p>
          </div>
          <div className="hud-border-sm bg-card p-3">
            <p className="text-[10px] font-display uppercase tracking-wider text-muted-foreground">Food coverage</p>
            <p className="font-display text-base text-foreground">{Math.round(liveRegion.food_security * 100)}%</p>
          </div>
          <div className="hud-border-sm bg-card p-3">
            <p className="text-[10px] font-display uppercase tracking-wider text-muted-foreground">Sentiment</p>
            <p className="font-display text-base text-foreground">{liveRegion.sentiment.toFixed(1)}</p>
          </div>
        </div>
      )}

      {(dossier.projects.length > 0 || dossier.events.length > 0 || dossier.news.length > 0) && (
        <div className="grid gap-3 md:grid-cols-2">
          {dossier.projects.length > 0 && (
            <div className="hud-border-sm bg-card p-4 space-y-2">
              <h3 className="flex items-center gap-1.5 font-heading text-xs uppercase tracking-wider text-accent-orange">
                <FolderKanban className="h-3.5 w-3.5" /> Regional Redevelopment Projects
              </h3>
              <ul className="space-y-1.5">
                {dossier.projects.map((p) => (
                  <li key={p.id}>
                    <Link to={p.url} className="flex items-center justify-between gap-2 text-xs text-foreground hover:text-primary">
                      <span className="truncate">{p.name}</span>
                      {p.status && <span className="text-[10px] font-display uppercase text-muted-foreground flex-shrink-0">{p.status}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(dossier.events.length > 0 || dossier.news.length > 0) && (
            <div className="hud-border-sm bg-card p-4 space-y-2">
              <h3 className="flex items-center gap-1.5 font-heading text-xs uppercase tracking-wider text-accent-orange">
                <Newspaper className="h-3.5 w-3.5" /> Chronicle & Regional News
              </h3>
              <ul className="space-y-1.5">
                {dossier.events.slice(0, 4).map((e) => (
                  <li key={e.id}>
                    <Link to={e.url} className="text-xs text-primary hover:underline block truncate">{e.name}</Link>
                  </li>
                ))}
                {dossier.news.slice(0, 3).map((n) => (
                  <li key={n.id}>
                    <Link to={n.url} className="text-xs text-foreground/80 hover:text-primary block truncate">{n.name}</Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
