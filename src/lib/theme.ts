export type ThemeMode = "system" | "light" | "dark";

const THEME_STORAGE_KEY = "buddyclass-theme-mode";
const LEGACY_THEME_STORAGE_KEY = "buddyclass-theme";

let currentMode: ThemeMode = "system";
let initialized = false;
let systemPreference: MediaQueryList | null = null;
const subscribers = new Set<(mode: ThemeMode) => void>();

export function readThemeMode(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "system" || stored === "light" || stored === "dark") return stored;
    if (window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY) === "dark") return "dark";
  } catch {
    // Storage may be unavailable in private browsing; system preference is the safe fallback.
  }
  return "system";
}

function applyResolvedTheme(): void {
  if (typeof document === "undefined") return;
  const prefersDark = systemPreference?.matches ?? false;
  document.documentElement.dataset.theme =
    currentMode === "system" ? (prefersDark ? "dark" : "light") : currentMode;
}

function handleSystemPreferenceChange(): void {
  if (currentMode === "system") applyResolvedTheme();
}

/** Call once before React renders so the first screen uses the saved/system theme. */
export function initializeTheme(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  currentMode = readThemeMode();
  if (!systemPreference) {
    systemPreference = window.matchMedia("(prefers-color-scheme: dark)");
    systemPreference.addEventListener("change", handleSystemPreferenceChange);
  }
  initialized = true;
  applyResolvedTheme();
}

export function getThemeMode(): ThemeMode {
  if (!initialized) initializeTheme();
  return currentMode;
}

export function setThemeMode(nextMode: ThemeMode): void {
  if (!initialized) initializeTheme();

  currentMode = nextMode;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, nextMode);
    window.localStorage.removeItem(LEGACY_THEME_STORAGE_KEY);
  } catch {
    // The current page still receives the selected theme if persistent storage is unavailable.
  }
  applyResolvedTheme();
  subscribers.forEach((subscriber) => subscriber(currentMode));
}

export function subscribeThemeMode(subscriber: (mode: ThemeMode) => void): () => void {
  subscribers.add(subscriber);
  return () => subscribers.delete(subscriber);
}
