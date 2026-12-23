export type EffectsLevel = 'full' | 'light' | 'off';

const EFFECTS_STORAGE_KEY = 'opex_effects';

export interface HardwareHints {
  deviceMemory?: number;
  hardwareConcurrency?: number;
}

export function getDefaultEffectsForHardware(hints?: HardwareHints): EffectsLevel {
  const mem = hints
    ? hints.deviceMemory
    : typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
      : undefined;
  const cores = hints
    ? hints.hardwareConcurrency
    : typeof navigator !== 'undefined'
      ? navigator.hardwareConcurrency
      : undefined;

  if (typeof mem === 'number' && mem > 0 && mem <= 3) {
    return 'light';
  }
  if (typeof cores === 'number' && cores > 0 && cores <= 4) {
    return 'light';
  }
  return 'full';
}

export function parseEffectsLevel(raw: unknown): EffectsLevel | null {
  if (raw === 'full' || raw === 'light' || raw === 'off') {
    return raw;
  }
  return null;
}

export function getStoredEffects(): EffectsLevel {
  try {
    const saved = localStorage.getItem(EFFECTS_STORAGE_KEY);
    const parsed = parseEffectsLevel(saved);
    if (parsed) return parsed;
  } catch {
    // ignore storage access issues
  }
  return getDefaultEffectsForHardware();
}

export function setStoredEffects(level: EffectsLevel): void {
  try {
    localStorage.setItem(EFFECTS_STORAGE_KEY, level);
  } catch {
    // ignore
  }
}

export function clearStoredEffects(): void {
  try {
    localStorage.removeItem(EFFECTS_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function applyEffectsLevel(level: EffectsLevel): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-effects', level);
}

export function shouldDowngradeEffectsFromFps(frameCount: number, elapsedMs: number): boolean {
  if (elapsedMs < 1500 || frameCount <= 0) return false;
  const fps = (frameCount * 1000) / elapsedMs;
  return fps < 40;
}
