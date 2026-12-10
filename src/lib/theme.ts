export const THEME_KEY = "theme";
export const THEME_PREFERENCE_KEY = "theme-preference";
export const APP_THEME_EVENT = "morneven-theme-change";

export const APP_THEMES = [
  {
    value: "light",
    label: "Light",
    description: "Light gray with red accents.",
    tone: "light",
  },
  {
    value: "dark",
    label: "Dark",
    description: "Charcoal with red accents.",
    tone: "dark",
  },
  {
    value: "dawn",
    label: "Dawn",
    description: "Peach with gold and blue accents.",
    tone: "light",
  },
  {
    value: "noon",
    label: "Noon",
    description: "Amber and sky blue.",
    tone: "light",
  },
  {
    value: "foggy",
    label: "Foggy",
    description: "Pale gray.",
    tone: "light",
  },
  {
    value: "aurora",
    label: "Aurora",
    description: "Cyan and violet.",
    tone: "dark",
  },
  {
    value: "midnight",
    label: "Midnight",
    description: "Deep navy.",
    tone: "dark",
  },
  {
    value: "supermoon",
    label: "Supermoon",
    description: "Dark blue with silver accents.",
    tone: "dark",
  },
  {
    value: "storm",
    label: "Storm",
    description: "Slate with cyan accents.",
    tone: "dark",
  },
  {
    value: "sunset",
    label: "Sunset",
    description: "Rose and orange.",
    tone: "dark",
  },
  {
    value: "rainy",
    label: "Rainy",
    description: "Cool blue-gray.",
    tone: "dark",
  },
  {
    value: "blizzard",
    label: "Blizzard",
    description: "Dark gray with ice-blue accents.",
    tone: "dark",
  },
  {
    value: "starfall",
    label: "Starfall",
    description: "Indigo and violet.",
    tone: "dark",
  },
  {
    value: "tornado",
    label: "Tornado",
    description: "Steel gray with teal accents.",
    tone: "dark",
  },
  {
    value: "eclipse",
    label: "Eclipse",
    description: "Black with silver accents.",
    tone: "dark",
  },
  {
    value: "redmoon",
    label: "Redmoon",
    description: "Charcoal and crimson.",
    tone: "dark",
  },
] as const;

export type AppTheme = (typeof APP_THEMES)[number]["value"];

function isAppTheme(value: string | null | undefined): value is AppTheme {
  return APP_THEMES.some((theme) => theme.value === value);
}

export function isDarkTheme(theme: AppTheme) {
  return APP_THEMES.find((item) => item.value === theme)?.tone === "dark";
}

export function isDefaultTheme(theme: AppTheme) {
  return theme === "light" || theme === "dark";
}

export function getStoredTheme(): AppTheme | null {
  if (typeof window === "undefined") return null;
  const stored = window.localStorage.getItem(THEME_KEY);
  return isAppTheme(stored) ? stored : null;
}

export function getStoredThemePreference(): AppTheme | null {
  if (typeof window === "undefined") return null;
  const stored = window.localStorage.getItem(THEME_PREFERENCE_KEY);
  if (!isAppTheme(stored) || isDefaultTheme(stored)) return null;
  return stored;
}

export function resolveInitialTheme(): AppTheme {
  const stored = getStoredTheme();
  if (stored) return stored;
  if (typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

export function applyTheme(theme: AppTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle("dark", isDarkTheme(theme));
}

export function setAppTheme(theme: AppTheme, options?: { preservePreference?: boolean }) {
  if (typeof window === "undefined") return;
  applyTheme(theme);
  window.localStorage.setItem(THEME_KEY, theme);
  if (!options?.preservePreference) {
    if (isDefaultTheme(theme)) window.localStorage.removeItem(THEME_PREFERENCE_KEY);
    else window.localStorage.setItem(THEME_PREFERENCE_KEY, theme);
  }
  window.dispatchEvent(new CustomEvent<AppTheme>(APP_THEME_EVENT, { detail: theme }));
}

export function getActiveTheme(): AppTheme {
  if (typeof document !== "undefined") {
    const applied = document.documentElement.dataset.theme;
    if (isAppTheme(applied)) return applied;
  }
  return resolveInitialTheme();
}

export function getCompactThemeSequence(theme: AppTheme) {
  const preference = getStoredThemePreference();
  const sequence: AppTheme[] = ["light", "dark"];
  if (preference && !sequence.includes(preference)) sequence.push(preference);
  if (!isDefaultTheme(theme) && !sequence.includes(theme)) sequence.push(theme);
  return sequence;
}

export function getNextCompactTheme(theme: AppTheme): AppTheme {
  const sequence = getCompactThemeSequence(theme);
  const index = sequence.indexOf(theme);
  if (index === -1) return sequence[0];
  return sequence[(index + 1) % sequence.length];
}

export function subscribeThemeChange(callback: (theme: AppTheme) => void) {
  if (typeof window === "undefined") return () => undefined;

  const handleThemeEvent = (event: Event) => {
    const next = (event as CustomEvent<AppTheme>).detail;
    if (isAppTheme(next)) callback(next);
  };

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== THEME_KEY) return;
    if (isAppTheme(event.newValue)) callback(event.newValue);
  };

  window.addEventListener(APP_THEME_EVENT, handleThemeEvent as EventListener);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(APP_THEME_EVENT, handleThemeEvent as EventListener);
    window.removeEventListener("storage", handleStorage);
  };
}
