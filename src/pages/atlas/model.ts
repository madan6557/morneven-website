export interface Site {
  id: string;
  name: string;
  x: number;
  y: number;
  biome: string;
  zone: string;
  danger: number;
  desc: string;
  root: string;
  offset: number;
  wild?: boolean;
  goods?: string;
  council?: string;
}
export interface Route {
  id: string;
  a: string;
  b: string;
  mode: string;
}
export interface RegionStats {
  population: number;
  food: number;
  mood: number;
  temp: number;
  weather: string;
  dispatch?: string;
  storms: number;
  shortfalls: number;
}
export interface Annual {
  year: number;
  place: string;
  title: string;
  story: string;
  population: number;
  cpi: number;
  idr_per_krm?: number;
  regions: Record<string, RegionStats>;
  closed: string[];
  events: number;
}
export interface Rite {
  id: string;
  name: string;
  day: number;
  since: number;
  interval: number;
  hour: number;
  rite: string;
}
export interface Archive {
  years: Annual[];
  calendar: Rite[];
  tick: number;
  seed: number;
}
export interface Atlas {
  changes: {
    year: number;
    title: string;
    description: string;
    shape: string;
  }[];
  lost: string[];
  sites: Site[];
  zones: {
    id: string;
    name: string;
    description: string;
    monthly_temp_c: number[];
    monthly_rainfall: number[];
  }[];
  months: Record<string, string>;
  days: Record<string, string>;
  routes: Route[];
}
export interface Pulse {
  tick: number;
  server_ms: number;
  anchor_ms: number;
  currency?: {
    code: "KRM";
    reference_fiat: "IDR";
    base_idr_per_krm: number;
    idr_per_krm: number;
    krm_per_idr: number;
    global_cpi: number;
    global_purchasing_power: number;
  };
  markets?: { region_id: string; commodity_id: string; price_krm: number }[];
  factions?: { id: string; name: string; local_cpi: number; at_war: boolean }[];
  calendar: Rite[];
  regions: {
    id: string;
    faction_id?: string;
    temp_c: number;
    weather: string;
    population: number;
    food_security: number;
    sentiment: number;
  }[];
  events: { target: string; message: string; date: string }[];
  routes: { id: string; active: boolean; status: string }[];
}
export interface AtlasContextRef {
  id: string;
  name: string;
  kind: string;
  subtitle?: string;
  status?: string;
  dangerLevel?: number;
  url: string;
}

export interface AtlasRegionDossier {
  place: AtlasContextRef | null;
  facilities: AtlasContextRef[];
  projects: AtlasContextRef[];
  characters: AtlasContextRef[];
  creatures: AtlasContextRef[];
  technology: AtlasContextRef[];
  events: AtlasContextRef[];
  news: AtlasContextRef[];
}

export interface AtlasContextMarker {
  id: string;
  name: string;
  status: "safe" | "caution" | "danger" | "restricted" | "mission";
  x: number;
  y: number;
  description: string;
  loreLink?: string | null;
}

export interface AtlasContextPayload {
  regions: Record<string, AtlasRegionDossier>;
  markers: AtlasContextMarker[];
  sync?: {
    lastSyncAt: string | null;
    lastTick: number | null;
    lastError: string | null;
    syncedNewsCount: number;
    syncedEventsCount: number;
    pulseConfigured: boolean;
    adminWriteEnabled: boolean;
  };
}

export const EMPTY_ATLAS_CONTEXT: AtlasContextPayload = {
  regions: {},
  markers: [],
};

export const COMPACT_LABELS: Record<string, string> = {
  central: "Charter Settlements",
  tide: "Tideway Compact",
  grove: "Canopy Councils",
  relay: "Long Relay",
  kiln: "Kiln Assemblies",
};

export function emptyRegionDossier(): AtlasRegionDossier {
  return {
    place: null,
    facilities: [],
    projects: [],
    characters: [],
    creatures: [],
    technology: [],
    events: [],
    news: [],
  };
}

export function normalizeAtlasContext(raw: unknown): AtlasContextPayload {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return EMPTY_ATLAS_CONTEXT;
  const unwrapped =
    "data" in raw && (raw as { data?: unknown }).data && typeof (raw as { data?: unknown }).data === "object"
      ? (raw as { data: Record<string, unknown> }).data
      : (raw as Record<string, unknown>);
  if (!unwrapped || typeof unwrapped !== "object" || Array.isArray(unwrapped)) return EMPTY_ATLAS_CONTEXT;
  const regions =
    unwrapped.regions && typeof unwrapped.regions === "object" && !Array.isArray(unwrapped.regions)
      ? (unwrapped.regions as Record<string, AtlasRegionDossier>)
      : {};
  const markers = Array.isArray(unwrapped.markers) ? (unwrapped.markers as AtlasContextMarker[]) : [];
  const sync =
    unwrapped.sync && typeof unwrapped.sync === "object"
      ? (unwrapped.sync as AtlasContextPayload["sync"])
      : undefined;
  return { regions, markers, sync };
}

export async function readAtlasContext(apiBaseUrl: string, signal: AbortSignal): Promise<AtlasContextPayload> {
  try {
    const r = await fetch(`${apiBaseUrl}/map/context`, {
      signal,
      credentials: "include",
    });
    if (!r.ok) return EMPTY_ATLAS_CONTEXT;
    return normalizeAtlasContext(await r.json());
  } catch {
    return EMPTY_ATLAS_CONTEXT;
  }
}

export const DAY = 26 * 3600000;
export const pad = (n: number) => String(n).padStart(2, "0");
export const number = (n: number) => Math.round(n).toLocaleString("en-US");
export function localDate(
  baseTick: number,
  elapsed: number,
  hoursEast: number,
) {
  const total = elapsed + hoursEast * 3600000;
  const tick = baseTick + Math.floor(total / DAY);
  const time = ((total % DAY) + DAY) % DAY;
  const year = Math.floor(tick / 364);
  const doy = tick - year * 364;
  return {
    year,
    day: (doy % 28) + 1,
    doy: doy + 1,
    month: Math.floor(doy / 28),
    weekday: doy % 7,
    hour: Math.floor(time / 3600000),
    minute: Math.floor(time / 60000) % 60,
  };
}
export function activity(
  rites: Rite[],
  date: ReturnType<typeof localDate>,
  site: Site,
) {
  if (site.wild) return null;
  const today = rites.filter(
    (r) =>
      date.doy === r.day &&
      date.year >= r.since &&
      (date.year - r.since) % r.interval === 0 &&
      (r.id !== "tide" || site.id === "lira") &&
      (r.id !== "drifters" || site.id === "hollows"),
  );
  if (!today.length) return null;
  const light = today.find((r) => r.id === "light");
  if (light) {
    if (date.hour === 14 && date.minute === 0)
      return "Day of Light · One minute of silence";
    if (date.year >= 16 && date.hour >= 19 && date.hour < 21)
      return "Day of Light · Violet-dusk procession";
  }
  const rite = today.filter((r) => r.hour <= date.hour).pop() || today[0];
  if (rite.id === "light") {
    if (date.year < 16) return "Day of Light · Vigil at 14:00";
    return "Day of Light · Silence at 14:00 / procession at 19:00";
  }
  return rite.name + " · " + pad(rite.hour) + ":00";
}
export async function readFile<T>(
  name: string,
  signal: AbortSignal,
): Promise<T> {
  const r = await fetch(import.meta.env.BASE_URL + "gemora/" + name + ".json", {
    signal,
  });
  if (!r.ok) throw new Error(name);
  return r.json();
}

// A survey may predate the feature described by the current gazetteer.
export function describe(site: Site, year: number) {
  if (site.id === "lira" && year < 19)
    return "Displaced families plant on the ridge above the salt line. Ferry crews keep seed bags in the rafters of the landing hut.";
  if (site.id === "hollows" && year < 17)
    return "Fae elders keep the forest paths quiet. Surveyors have yet to begin the herd ledger.";
  if (site.id === "lumen" && year < 18)
    return "Terrace guilds repair the upper sluices and sort seed lines for the first post-war harvests.";
  if (site.id === "lantern" && year < 24)
    return "The old river mouth filled with salt water when the basin subsided. Boat crews sound their way across the flooded delta.";
  if (site.id === "opal" && year < 25)
    return "Seagrass beds feed shellfish farms along the flooded salt basin. Ferrymen cross on sail and oar.";
  if (site.id === "nine" && year < 38)
    return "Nine salvaged gates regulate the flooded basin. Grain lifts supply the northern coast.";
  if (site.id === "rose" && year < 39)
    return "Desert roses root near the cinder vents. Survey crews camp at the western edge of the Scorched Wastes.";
  if (site.id === "quetzal" && year < 40)
    return "Ridge settlements tend shared cloud-forest terraces along the old strait road.";
  if (site.id === "alto" && year < 41)
    return "Orchid collectors follow the retreating cloud line where the old high road meets the flooded bay.";
  if (site.id === "pampa" && year < 42)
    return "Runners track burrowing grazers across the wind grassland. Couriers carry hand lanterns between camps.";
  if (site.id === "south" && year < 44)
    return "Ash lilies flower after a burn. Coastal kilns recycle metal lifted from the drowned railbeds.";
  if (site.id === "dune" && year < 45)
    return "Shade wells protect date palms along the perforated levee stones. Keepers inspect the sea wall each dry season.";
  if (site.id === "tideglass" && year < 47)
    return "Watch crews sometimes hear a second pulse under their keels. The edge of the migration corridor has yet to be charted.";
  if (site.id === "isle" && year < 48)
    return "A shallow reef has taken root on drowned towers. Beacon keepers count the schools returning at dawn.";
  return site.desc;
}
