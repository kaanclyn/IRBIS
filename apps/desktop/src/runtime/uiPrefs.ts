export type UiTheme = "light" | "dark";

export type UiPrefs = {
  theme: UiTheme;
  textScale: number;
};

const STORAGE_KEY = "irbis.ui.prefs";
export const TEXT_SCALE_MIN = 80;
export const TEXT_SCALE_MAX = 140;
export const TEXT_SCALE_STEP = 5;

export function clampTextScale(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 100;
  const stepped = Math.round(n / TEXT_SCALE_STEP) * TEXT_SCALE_STEP;
  return Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, stepped));
}

export function loadUiPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { theme: "dark", textScale: 100 };
    const parsed = JSON.parse(raw) as Partial<UiPrefs> & { text?: string };
    const migrated = parsed.textScale ?? (parsed.text === "large" ? 115 : 100);
    return {
      theme: parsed.theme === "light" ? "light" : "dark",
      textScale: clampTextScale(migrated),
    };
  } catch {
    return { theme: "dark", textScale: 100 };
  }
}

export function saveUiPrefs(prefs: UiPrefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

export function applyUiPrefs(prefs: UiPrefs) {
  const root = document.documentElement;
  const scale = clampTextScale(prefs.textScale);
  root.dataset.theme = prefs.theme;
  root.dataset.ui = prefs.theme;
  root.dataset.text = scale >= 115 ? "large" : "standard";
  root.style.setProperty("--text-scale", String(scale / 100));
}
