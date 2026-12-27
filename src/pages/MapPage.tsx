import { useState, useEffect, useMemo, lazy, Suspense } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Compass,
  Map as MapIcon,
  Search,
  LocateFixed,
  Radio,
  Route,
  Layers,
  Landmark,
  PencilRuler,
} from "lucide-react";
import { apiRequest, getApiBaseUrl } from "@/services/restClient";
import { getPublishedMap } from "./atlas/api";
import { Chart } from "./atlas/Chart";
import { applyEdits, noEdits, surveyMap } from "./atlas/mapData";
import type { MapEdits } from "./atlas/mapData";
import {
  activity,
  describe,
  localDate,
  number,
  pad,
  readAtlasContext,
  readFile,
  EMPTY_ATLAS_CONTEXT,
  emptyRegionDossier,
} from "./atlas/model";
import type { Atlas, Archive, AtlasContextPayload, Pulse, Site } from "./atlas/model";
import "./atlas/atlas.css";
const SurveyMap = lazy(() => import("./SurveyMap"));
const tabs = [
  ["Atlas", MapIcon],
  ["Chronicle", BookOpen],
  ["Calendar", CalendarDays],
  ["Field map", Layers],
] as const;
type Bundle = [Atlas, Archive, string[]];
/** How long the map waits for the author's edits before it opens on the survey files. */
const EDITS_WAIT = 1500;
const wiki: Record<string, string> = {
  iron: "places/place-001",
  hollows: "places/place-003",
  wastes: "places/place-002",
  sector: "places/place-004",
  lira: "places/place-008",
  lumen: "places/place-009",
  briar: "places/place-010",
  nine: "places/place-011",
  meratus: "places/place-012",
  kaia: "places/place-013",
  mara: "places/place-014",
  quetzal: "places/place-015",
  alto: "places/place-016",
  sambas: "places/place-017",
  isle: "places/place-018",
  opal: "places/place-019",
  reed: "places/place-020",
  volga: "places/place-021",
  kuro: "places/place-022",
  bayan: "places/place-023",
  weft: "places/place-024",
  rime: "places/place-025",
  sable: "places/place-026",
  aurora: "places/place-027",
  south: "places/place-028",
  dune: "places/place-029",
  rose: "places/place-030",
  pampa: "places/place-031",
  nacre: "places/place-033",
  serein: "places/place-034",
  hush: "places/place-035",
  lantern: "places/place-036",
  rift: "places/place-037",
  ice: "places/place-038",
  tideglass: "places/place-032",
};
export default function MapPage({
  archiveFiles,
  canEdit = false,
}: { archiveFiles?: Bundle; canEdit?: boolean } = {}) {
  const [searchParams] = useSearchParams();
  const [bundle, load] = useState<Bundle>(archiveFiles);
  const [context, setContext] = useState<AtlasContextPayload>(EMPTY_ATLAS_CONTEXT);
  const [edits, setEdits] = useState<MapEdits>(noEdits);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [tab, setTab] = useState<string>("Atlas");
  const [live, setLive] = useState<{ data: Pulse; received: number }>();
  const [offline, setOffline] = useState(false);
  const [now, clock] = useState(Date.now);
  const [index, chooseYear] = useState(50);
  const [history, archiveMode] = useState(false);
  const [selected, pick] = useState(() => searchParams.get("site") || "lira");
  const [focus, locate] = useState(() => (searchParams.get("site") ? 1 : 0));
  const [layer, filter] = useState(() => searchParams.get("layer") || "all");
  const [query, search] = useState("");
  const [open, expand] = useState(false);
  const [month, selectMonth] = useState(10);
  useEffect(() => {
    if (archiveFiles) return;
    const ac = new AbortController();
    const loadCtx = () => {
      void readAtlasContext(getApiBaseUrl(), ac.signal).then((ctx) => {
        if (!ac.signal.aborted) setContext(ctx);
      });
    };
    loadCtx();
    window.addEventListener("morneven:map-changed", loadCtx);
    return () => {
      window.removeEventListener("morneven:map-changed", loadCtx);
      ac.abort();
    };
  }, [attempt, archiveFiles]);
  useEffect(() => {
    if (archiveFiles) return;
    const ac = new AbortController();
    setFailed(false);
    const published = getPublishedMap(ac.signal)
      .then((data) => {
        if (!ac.signal.aborted && data?.edits) setEdits(data.edits);
      })
      .catch(() => undefined);
    const waited = new Promise((resolve) => window.setTimeout(resolve, EDITS_WAIT));
    Promise.all([
      readFile<Atlas>("atlas", ac.signal),
      readFile<Archive>("chronicle", ac.signal),
      readFile<string[]>("land", ac.signal),
    ])
      .then(async (data) => {
        await Promise.race([published, waited]);
        if (!ac.signal.aborted) load(data);
      })
      .catch(() => {
        if (!ac.signal.aborted) setFailed(true);
      });
    return () => ac.abort();
  }, [attempt, archiveFiles]);
  useEffect(() => {
    if (archiveFiles) return;
    const ac = new AbortController();
    let pending = false;
    const refresh = async () => {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const data = await apiRequest<Pulse>("/map/pulse", {
          signal: ac.signal,
          timeoutMs: 5500,
        });
        if (!ac.signal.aborted && data?.regions) {
          const received = Date.now();
          setLive({ data, received });
          setOffline(false);
          clock(received);
        } else if (!ac.signal.aborted) setOffline(true);
      } catch {
        if (!ac.signal.aborted) setOffline(true);
      } finally {
        pending = false;
      }
    };
    void refresh();
    const stream =
      typeof EventSource === "undefined"
        ? null
        : new EventSource(getApiBaseUrl() + "/map/pulse/stream");
    if (stream) stream.onmessage = () => void refresh();
    let minute = 0;
    const poll = window.setInterval(() => {
      if (stream?.readyState !== 1 || ++minute % 5 === 0) void refresh();
    }, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stream?.close();
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", refresh);
      ac.abort();
    };
  }, [attempt, archiveFiles]);
  useEffect(() => {
    if (!live || history || offline) return;
    const elapsed =
      live.data.server_ms - live.data.anchor_ms + Date.now() - live.received;
    const id = window.setTimeout(
      () => clock(Date.now()),
      60000 - (elapsed % 60000),
    );
    return () => window.clearTimeout(id);
  }, [live, history, offline, now]);
  const survey = useMemo(() => bundle && surveyMap(bundle[0], bundle[2]), [bundle]);
  const map = useMemo(() => survey && applyEdits(survey, edits), [survey, edits]);
  if (!bundle || !map)
    return (
      <div className="p-10 text-center font-body text-sm text-muted-foreground">
        {failed ? (
          <button onClick={() => retry((v) => v + 1)}>
            Map unavailable · Retry
          </button>
        ) : (
          "Opening the Gemora atlas…"
        )}
      </div>
    );
  const [atlas, archive] = bundle;
  const year = archive.years[index];
  const branch = map.sites.find((s) => s.id === "lira");
  const site = map.sites.find((s) => s.id === selected) ?? map.sites[0];
  const zone = atlas.zones.find((z) => z.id === site.zone) ?? atlas.zones[0];
  const pulse = history ? undefined : live?.data;
  const active = pulse?.regions.find((r) => r.id === site.id);
  const faction = pulse?.factions?.find((f) => f.id === active?.faction_id);
  const last = year.regions[site.id];
  const stats = active
    ? {
        population: active.population,
        food: active.food_security,
        mood: active.sentiment,
        temp: active.temp_c,
        weather: active.weather,
      }
    : last;
  const elapsed = pulse
    ? pulse.server_ms -
      pulse.anchor_ms +
      (offline ? 0 : Math.max(0, now - live!.received))
    : 0;
  const local = pulse
    ? localDate(archive.tick, elapsed, site.offset)
    : localDate(archive.tick - (64 - year.year) * 364, 0, 0);
  const shoal = map.bank
    .filter((c) => c.year <= local.year)
    .sort((a, b) => a.year - b.year)
    .pop();
  const shoalPanel = shoal && site.id === "lira" && (
    <article>
      <small>Western bank · {shoal.year} YAR</small>
      <h3>{shoal.title}</h3>
      <p>{shoal.description}</p>
      <button className="gem-jump" onClick={() => changeSite(site, true)}>
        <LocateFixed /> Inspect island
      </button>
    </article>
  );
  const chronicled = map.sites.find((s) => s.id === year.place);
  const months = Object.keys(atlas.months),
    days = Object.keys(atlas.days);
  const closed = pulse
    ? pulse.routes.filter((r) => !r.active).map((r) => r.id)
    : year.closed;
  const paths = map.routes.filter((r) => r.a === site.id || r.b === site.id);
  const reports = pulse?.events
    .filter((e) => e.target === site.id)
    .slice(-2)
    .reverse();
  const calendar = (pulse?.calendar || archive.calendar).filter(
    (r) => local.year >= r.since && (local.year - r.since) % r.interval === 0,
  );
  const rite = activity(calendar, local, site);
  const results = map.sites.filter((s) =>
    [
      s.name,
      s.biome,
      s.id === "lira" ? "Morneven Institute HQ Headquarters Banjarbaru Kalimantan" : "",
      s.id === "iron" ? "Morneven HQ" : "",
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
  );
  function changeSite(s: Site, move = false) {
    pick(s.id);
    search("");
    expand(false);
    if ((layer === "wild" && !s.wild) || (layer === "cities" && s.wild))
      filter("all");
    if (move) locate((v) => v + 1);
  }
  function byYear(i: number) {
    chooseYear(i);
    archiveMode(true);
    if (tab !== "Calendar") setTab("Chronicle");
  }
  function present() {
    archiveMode(false);
    chooseYear(50);
    setTab("Atlas");
  }
  const timeLabel = pulse
    ? pad(local.hour) + ":" + pad(local.minute)
    : "16 Halwen";
  const dateLabel = pulse
    ? days[local.weekday] +
      ", " +
      local.day +
      " " +
      months[local.month] +
      " · " +
      local.year +
      " YAR"
    : year.year + " YAR";
  return (
    <section className="gem">
      <header className="gem-mast">
        <div className="gem-mark">
          <Compass size={33} strokeWidth={1.3} />
          <div>
            <h1>Gemora</h1>
            <small>World atlas</small>
          </div>
        </div>
        <nav>
          {tabs
            .filter(([n]) => !archiveFiles || n !== "Field map")
            .map(([name, Icon]) => (
              <button
                key={name}
                aria-pressed={tab === name}
                onClick={() => {
                  setTab(name);
                  if (name === "Chronicle") archiveMode(true);
                  if (name === "Calendar") selectMonth(local.month);
                }}
              >
                <Icon />
                {name}
              </button>
            ))}
        </nav>
        <div className="gem-date">
          <b>{timeLabel}</b>
          <small>{dateLabel}</small>
        </div>
      </header>
      {tab === "Field map" ? (
        <div className="gem-legacy">
          <Suspense fallback="Loading field map…">
            <SurveyMap />
          </Suspense>
        </div>
      ) : (
        <>
          <div className="gem-tools">
            <div
              className="gem-search"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node))
                  expand(false);
              }}
            >
              <Search />
              <input
                aria-label="Find a region"
                value={query}
                placeholder="Find a region or biome"
                onFocus={() => expand(true)}
                onChange={(e) => {
                  search(e.target.value);
                  expand(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") expand(false);
                  if (e.key === "Enter" && results.length)
                    changeSite(results[0], true);
                }}
              />
              {open && (
                <div className="gem-results">
                  {results.map((s) => (
                    <button key={s.id} onClick={() => changeSite(s, true)}>
                      {s.name}
                      <small>DL-{s.danger}</small>
                    </button>
                  ))}
                  {!results.length && <p>No matching region</p>}
                </div>
              )}
            </div>
            <select
              aria-label="Map layer"
              value={layer}
              onChange={(e) => {
                const v = e.target.value;
                filter(v);
                if ((v === "wild" && !site.wild) || (v === "cities" && site.wild)) {
                  const other = map.sites.find((s) => !s.wild !== !site.wild);
                  if (other) pick(other.id);
                }
              }}
            >
              <option value="all">All regions</option>
              <option value="cities">Settlements</option>
              <option value="wild">Wild zones</option>
              <option value="routes">Trade routes</option>
              <option value="coasts">Lost coastlines</option>
              <option value="risk">Danger levels</option>
            </select>
            {branch && (
              <button
                className="gem-branch"
                onClick={() => {
                  filter("all");
                  changeSite(branch, true);
                  setTab("Atlas");
                }}
              >
                <LocateFixed />
                Morneven HQ
              </button>
            )}
            {canEdit && (
              <Link className="gem-branch" to="/author?tab=map">
                <PencilRuler />
                Edit map
              </Link>
            )}
            <button
              disabled={!!archiveFiles && !history}
              className={"gem-status " + (pulse && !offline ? "online" : "")}
              onClick={() => {
                present();
                retry((v) => v + 1);
              }}
              title="Return to the latest survey and retry connection"
            >
              <Radio />
              {history
                ? "Return to present"
                : offline
                  ? pulse
                    ? "Offline · " +
                      new Date(live!.received).toLocaleTimeString()
                    : "Archive · Retry"
                  : pulse
                    ? "Live pulse"
                    : archiveFiles
                      ? "Survey · 64 YAR"
                      : "Connecting"}
            </button>
          </div>
          <div className="gem-body">
            <div className="gem-main">
              <Chart
                map={map}
                site={site}
                onPick={(s) => {
                  changeSite(s);
                  setTab("Atlas");
                }}
                layer={layer}
                bank={shoal}
                closed={closed}
                focus={focus}
              />
              <section className="gem-time">
                <div className="gem-year">
                  <small>{pulse ? "Present" : "Archive"}</small>
                  <b>{pulse ? local.year : year.year} YAR</b>
                </div>
                <button
                  aria-label="Previous year"
                  disabled={index === 0}
                  onClick={() => byYear(index - 1)}
                >
                  <ChevronLeft />
                </button>
                <div className="gem-scale">
                  <input
                    aria-label="Chronicle year"
                    type="range"
                    min={14}
                    max={64}
                    value={year.year}
                    onChange={(e) => byYear(Number(e.target.value) - 14)}
                  />
                  <div>
                    {[14, 24, 34, 44, 54, 64].map((y) => (
                      <button key={y} onClick={() => byYear(y - 14)}>
                        {y}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  aria-label="Next year"
                  disabled={index === 50}
                  onClick={() => byYear(index + 1)}
                >
                  <ChevronRight />
                </button>
              </section>
            </div>
            <aside key={tab + site.id} className="gem-panel">
              {tab === "Calendar" ? (
                <>
                  <small>Civil calendar · {local.year} YAR</small>
                  <div className="gem-title">
                    <button
                      aria-label="Previous month"
                      onClick={() => selectMonth((month + 12) % 13)}
                    >
                      <ChevronLeft />
                    </button>
                    <h2>{months[month]}</h2>
                    <button
                      aria-label="Next month"
                      onClick={() => selectMonth((month + 1) % 13)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                  <p>{atlas.months[months[month]]}</p>
                  <div className="gem-days">
                    {days.map((day) => (
                      <span key={day} title={day}>
                        {day.slice(0, 2)}
                      </span>
                    ))}
                    {Array.from({ length: 28 }, (_, i) => {
                      const event = calendar.filter(
                        (o) => o.day === month * 28 + i + 1,
                      );
                      return (
                        <span
                          key={i}
                          className={
                            (event.length ? "observed " : "") +
                            (month === local.month && local.day === i + 1
                              ? "today"
                              : "")
                          }
                          title={event.map((o) => o.name).join(" / ")}
                        >
                          {i + 1}
                        </span>
                      );
                    })}
                  </div>
                  {calendar
                    .filter((o) => Math.floor((o.day - 1) / 28) === month)
                    .sort((a, b) => a.day - b.day)
                    .map((o) => (
                      <article key={o.id}>
                        <strong>
                          {((o.day - 1) % 28) + 1} · {o.name}
                        </strong>
                        <p>
                          {pad(o.hour)}:00 local ·{" "}
                          {o.id === "light" && local.year < 16
                            ? "Crews fall silent for a minute."
                            : o.rite}
                        </p>
                      </article>
                    ))}
                  <details>
                    <summary>Seven days of the watch</summary>
                    {days.map((d) => (
                      <p key={d}>
                        <strong>{d}</strong> · {atlas.days[d]}
                      </p>
                    ))}
                  </details>
                  <details>
                    <summary>All thirteen months</summary>
                    {months.map((m, i) => (
                      <button key={m} onClick={() => selectMonth(i)}>
                        {pad(i + 1)} · {m}
                      </button>
                    ))}
                  </details>
                  <p className="gem-note">
                    26 hours per day · 364 days per year. The modern register
                    uses today’s names for earlier dates. Year 0 marks Earth
                    year 6557.
                  </p>
                </>
              ) : tab === "Chronicle" ? (
                <>
                  <small>Anniversary record · {year.year} YAR</small>
                  <h2>{year.title}</h2>
                  <p>{year.story}</p>
                  {chronicled && (
                    <button
                      className="gem-jump"
                      onClick={() => {
                        changeSite(chronicled, true);
                        setTab("Atlas");
                      }}
                    >
                      <LocateFixed />
                      {chronicled.name}
                      <ArrowUpRight />
                    </button>
                  )}
                  <article>
                    <small>World survey · 16 Halwen</small>
                    <dl>
                      <dt>Population</dt>
                      <dd>{number(year.population)}</dd>
                      <dt>Price index</dt>
                      <dd>
                        {(pulse && live?.data.currency && !history
                          ? live.data.currency.global_cpi
                          : year.cpi
                        ).toFixed(2)}
                      </dd>
                      {typeof (pulse && live?.data.currency && !history
                        ? live.data.currency.idr_per_krm
                        : year.idr_per_krm) === "number" && (
                        <>
                          <dt>
                            {pulse && live?.data.currency && !history
                              ? "Kron live (IDR)"
                              : "Kron ref (IDR)"}
                          </dt>
                          <dd>
                            Rp{" "}
                            {(pulse && live?.data.currency && !history
                              ? live.data.currency.idr_per_krm
                              : year.idr_per_krm!
                            ).toLocaleString("id-ID", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </dd>
                        </>
                      )}
                      <dt>Recorded events</dt>
                      <dd>{year.events}</dd>
                      <dt>Closed routes</dt>
                      <dd>{year.closed.length}</dd>
                    </dl>
                  </article>
                  {shoalPanel}
                  <article>
                    <small>History of {site.name}</small>
                    {last ? (
                      <>
                        <h3>{number(last.population)} residents</h3>
                        <p>
                          {last.storms} storm days · {last.shortfalls} supply
                          alerts
                        </p>
                        <p>
                          {last.dispatch ||
                            "No significant local dispatch recorded."}
                        </p>
                      </>
                    ) : (
                      <p>{describe(site, local.year)}</p>
                    )}
                  </article>
                  <details>
                    <summary>Historical milestones</summary>
                    <p>
                      0 YAR · The Final Resonance
                      <br />2 YAR · Pact of Sharing
                      <br />5 YAR · Morneven Institute founded
                      <br />
                      14 YAR · War of Light
                      <br />
                      16 YAR · Founding Charter
                    </p>
                  </details>
                  <p className="gem-note">
                    Annual accounts combine established milestones with
                    reconstructed local history. Figures come from the
                    simulation. Move the year slider to compare surveys.
                  </p>
                </>
              ) : (
                <>
                  <div className="gem-kicker">
                    <small>{site.wild ? "Wild zone" : "Regional survey"}</small>
                    <span>DL-{site.danger}</span>
                  </div>
                  <h2>{site.name}</h2>
                  <div className="gem-coords">
                    {Math.abs(site.y).toFixed(3)}° {site.y < 0 ? "S" : "N"}
                    &nbsp;
                    {Math.abs(site.x).toFixed(3)}° {site.x < 0 ? "W" : "E"}
                  </div>
                  {site.id === "lira" && (
                    <h3 className="gem-institute">
                      <Landmark />
                      Morneven · Headquarters
                    </h3>
                  )}
                  {describe(site, local.year) && <p>{describe(site, local.year)}</p>}
                  {rite && (
                    <button
                      className="gem-rite"
                      onClick={() => {
                        selectMonth(local.month);
                        setTab("Calendar");
                      }}
                    >
                      <CalendarDays />
                      {rite}
                    </button>
                  )}
                  {stats && (
                    <article className="gem-grid">
                      <div>
                        <small>Residents</small>
                        <b>{number(stats.population)}</b>
                      </div>
                      <div>
                        <small>
                          {stats.weather.replace(/([a-z])([A-Z])/g, "$1 $2")}
                        </small>
                        <b>{stats.temp.toFixed(1)}°C</b>
                      </div>
                      <div>
                        <small>Food coverage</small>
                        <b>{Math.round(stats.food * 100)}%</b>
                      </div>
                      <div>
                        <small>Sentiment</small>
                        <b>{stats.mood.toFixed(1)}</b>
                      </div>
                    </article>
                  )}
                  {pulse?.currency && (
                    <article>
                      <small>Gemora Kron · KRM</small>
                      <dl>
                        <dt>Global CPI</dt>
                        <dd>{pulse.currency.global_cpi.toFixed(2)}</dd>
                        <dt>Purchasing power</dt>
                        <dd>
                          {pulse.currency.global_purchasing_power.toFixed(3)}×
                        </dd>
                        <dt>1 KRM</dt>
                        <dd>Rp {number(pulse.currency.idr_per_krm)}</dd>
                      </dl>
                      {faction && (
                        <p>
                          {faction.name} ·{" "}
                          {faction.at_war ? "At war" : "No active war"} · CPI{" "}
                          {faction.local_cpi.toFixed(2)}
                        </p>
                      )}
                      {active && pulse.markets && (
                        <details>
                          <summary>Market prices · KRM</summary>
                          {pulse.markets
                            .filter((m) => m.region_id === site.id)
                            .map((m) => (
                              <dl key={m.commodity_id}>
                                <dt>{m.commodity_id.replace(/_/g, " ")}</dt>
                                <dd>{m.price_krm.toFixed(2)}</dd>
                              </dl>
                            ))}
                        </details>
                      )}
                    </article>
                  )}
                  {shoalPanel}
                  <article>
                    <small>{site.biome}</small>
                    <h3>{zone.name}</h3>
                    <p>{zone.description}</p>
                    <div
                      className="gem-rain"
                      aria-label="Monthly rainfall pattern"
                    >
                      {zone.monthly_rainfall.map((val, i) => (
                        <span
                          className={i === local.month ? "current" : ""}
                          key={i}
                          title={
                            months[i] + " · " + zone.monthly_temp_c[i] + "°C"
                          }
                          style={{ height: val * 100 + "%" }}
                        />
                      ))}
                    </div>
                    <div className="gem-caption">
                      Seasonal rainfall · 13 months
                    </div>
                  </article>
                  {site.council && (
                    <p>
                      {site.council}
                      <br />
                      {site.goods}
                    </p>
                  )}
                  {!!paths.length && (
                    <details open={layer === "routes"}>
                      <summary>
                        <Route />
                        Connections · {paths.length}
                      </summary>
                      {paths.map((r) => {
                        const to = map.sites.find(
                          (p) => p.id === (r.a === site.id ? r.b : r.a),
                        )!;
                        return (
                          <button
                            key={r.id}
                            onClick={() => changeSite(to, true)}
                          >
                            {to.name}
                            <small>
                              {closed.includes(r.id)
                                ? "Closed"
                                : pulse?.routes.find((p) => p.id === r.id)
                                      ?.status === "detour:migration"
                                  ? "Detour"
                                  : r.mode}
                            </small>
                          </button>
                        );
                      })}
                    </details>
                  )}
                  {site.root && (
                    <details>
                      <summary>Origin of the name</summary>
                      <p>{site.root}</p>
                    </details>
                  )}
                  {(pulse ? reports?.length : !!last?.dispatch) ? (
                    <article>
                      <small>Dispatches</small>
                      {pulse ? (
                        reports?.map((e, i) => (
                          <p key={i}>
                            {e.date} · {e.message}
                          </p>
                        ))
                      ) : (
                        <p>{last.dispatch}</p>
                      )}
                    </article>
                  ) : null}
                  {(() => {
                    if (archiveFiles) return null;
                    const dossier = context.regions[site.id] ?? emptyRegionDossier();
                    const totalLinked =
                      dossier.facilities.length +
                      dossier.projects.length +
                      dossier.characters.length +
                      dossier.creatures.length +
                      dossier.technology.length +
                      dossier.events.length +
                      dossier.news.length;
                    if (totalLinked === 0) return null;
                    return (
                      <details open>
                        <summary>Morneven Regional Dossier · {totalLinked}</summary>
                        {dossier.facilities.length > 0 && (
                          <div className="space-y-1 py-1">
                            <small>Sub-facilities ({dossier.facilities.length})</small>
                            {dossier.facilities.map((f) => (
                              <Link key={f.id} className="gem-jump" to={f.url}>
                                {f.name} <ArrowUpRight />
                              </Link>
                            ))}
                          </div>
                        )}
                        {dossier.projects.length > 0 && (
                          <div className="space-y-1 py-1">
                            <small>Redevelopment Projects ({dossier.projects.length})</small>
                            {dossier.projects.map((p) => (
                              <Link key={p.id} className="gem-jump" to={p.url}>
                                {p.name} <ArrowUpRight />
                              </Link>
                            ))}
                          </div>
                        )}
                        {dossier.characters.length > 0 && (
                          <div className="space-y-1 py-1">
                            <small>Personnel &amp; Figures ({dossier.characters.length})</small>
                            {dossier.characters.map((c) => (
                              <Link key={c.id} className="gem-jump" to={c.url}>
                                {c.name} <ArrowUpRight />
                              </Link>
                            ))}
                          </div>
                        )}
                        {dossier.creatures.length > 0 && (
                          <div className="space-y-1 py-1">
                            <small>Fauna &amp; Anomalies ({dossier.creatures.length})</small>
                            {dossier.creatures.map((c) => (
                              <Link key={c.id} className="gem-jump" to={c.url}>
                                {c.name} <ArrowUpRight />
                              </Link>
                            ))}
                          </div>
                        )}
                        {dossier.technology.length > 0 && (
                          <div className="space-y-1 py-1">
                            <small>Deployed Technology ({dossier.technology.length})</small>
                            {dossier.technology.map((t) => (
                              <Link key={t.id} className="gem-jump" to={t.url}>
                                {t.name} <ArrowUpRight />
                              </Link>
                            ))}
                          </div>
                        )}
                        {dossier.events.length > 0 && (
                          <div className="space-y-1 py-1">
                            <small>Chronicle Events ({dossier.events.length})</small>
                            {dossier.events.slice(0, 6).map((ev) => (
                              <Link key={ev.id} className="gem-jump" to={ev.url}>
                                {ev.name} <ArrowUpRight />
                              </Link>
                            ))}
                          </div>
                        )}
                        {dossier.news.length > 0 && (
                          <div className="space-y-1 py-1">
                            <small>Regional Briefings ({dossier.news.length})</small>
                            {dossier.news.slice(0, 5).map((n) => (
                              <Link key={n.id} className="gem-jump" to={n.url}>
                                {n.name} <ArrowUpRight />
                              </Link>
                            ))}
                          </div>
                        )}
                      </details>
                    );
                  })()}
                  {!archiveFiles && wiki[site.id] && (
                    <Link className="gem-jump" to={"/lore/" + wiki[site.id]}>
                      Open lore entry <ArrowUpRight />
                    </Link>
                  )}
                  <p className="gem-note">
                    Earth 6557 · Reconstructed coastlines based on Natural
                    Earth. Survey points represent regions. Routes show
                    connections, not navigational tracks.
                  </p>
                </>
              )}
            </aside>
          </div>
        </>
      )}
    </section>
  );
}
