export type ThemePreference = 'system' | 'light' | 'dark';
export type AccentColor = 'ocean' | 'emerald' | 'violet' | 'amber' | 'rose';

export const ACCENT_COLORS: readonly AccentColor[] = [
  'ocean',
  'emerald',
  'violet',
  'amber',
  'rose',
] as const;

export const DEFAULT_ACCENT: AccentColor = 'ocean';

const THEME_STORAGE_KEY = 'opex_theme';
const ACCENT_STORAGE_KEY = 'opex_accent';

export function normalizeAccentColor(val: unknown): AccentColor {
  if (typeof val === 'string') {
    const found = ACCENT_COLORS.find((c) => c === val);
    if (found) return found;
  }
  return DEFAULT_ACCENT;
}

export function getStoredTheme(): ThemePreference {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'system' || val === 'light' || val === 'dark') {
      return val;
    }
  } catch {
    // ignore
  }
  return 'dark';
}

export function setStoredTheme(theme: ThemePreference): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore
  }
}

export function getStoredAccent(): AccentColor {
  try {
    return normalizeAccentColor(localStorage.getItem(ACCENT_STORAGE_KEY));
  } catch {
    return DEFAULT_ACCENT;
  }
}

export function setStoredAccent(accent: AccentColor): void {
  try {
    localStorage.setItem(ACCENT_STORAGE_KEY, accent);
  } catch {
    // ignore
  }
}

export function clearStoredAccent(): void {
  try {
    localStorage.removeItem(ACCENT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function applyAccent(accent: AccentColor): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-accent', normalizeAccentColor(accent));
  }
}

export function resolveIsDark(theme: ThemePreference): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return true;
}

export function applyTheme(theme: ThemePreference): boolean {
  const isDark = resolveIsDark(theme);
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', isDark);
  }
  return isDark;
}

export function subscribeSystemTheme(onChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return () => {};
  }
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const handler = () => onChange();
  mq.addEventListener('change', handler);
  return () => mq.removeEventListener('change', handler);
}
