export type IntelligenceMode = 'default' | 'fast' | 'max' | 'ultra';

export interface IntelligenceModeOption {
  id: IntelligenceMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const INTELLIGENCE_MODE_STORAGE_KEY = 'aurex_intelligence_mode_v1';

export const DEFAULT_INTELLIGENCE_MODE: IntelligenceMode = 'default';

export const INTELLIGENCE_MODES: readonly IntelligenceModeOption[] = [
  {
    id: 'default',
    label: 'Default',
    shortLabel: 'Default',
    description: 'Balanced speed and quality.',
  },
  {
    id: 'fast',
    label: 'Fast',
    shortLabel: 'Fast',
    description: 'Maximum speed, slightly lower quality.',
  },
  {
    id: 'max',
    label: 'Max',
    shortLabel: 'Max',
    description: 'Higher quality and deeper reasoning.',
  },
  {
    id: 'ultra',
    label: 'Ultra',
    shortLabel: 'Ultra',
    description: 'Highest quality, deepest reasoning, slower.',
  },
] as const;

export function normalizeClientIntelligenceMode(raw: unknown): IntelligenceMode {
  if (raw === 'default' || raw === 'fast' || raw === 'max' || raw === 'ultra') {
    return raw;
  }
  if (raw === 'max_ultra') {
    return 'ultra';
  }
  return DEFAULT_INTELLIGENCE_MODE;
}

export function getIntelligenceModeOption(mode: IntelligenceMode): IntelligenceModeOption {
  return (
    INTELLIGENCE_MODES.find((item) => item.id === mode) ??
    INTELLIGENCE_MODES[0]
  );
}

export function getStoredIntelligenceMode(
  storage?: Pick<Storage, 'getItem'>,
): IntelligenceMode {
  try {
    const target =
      storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!target) return DEFAULT_INTELLIGENCE_MODE;
    return normalizeClientIntelligenceMode(target.getItem(INTELLIGENCE_MODE_STORAGE_KEY));
  } catch {
    return DEFAULT_INTELLIGENCE_MODE;
  }
}

export function setStoredIntelligenceMode(
  mode: IntelligenceMode,
  storage?: Pick<Storage, 'setItem'>,
): void {
  try {
    const target =
      storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!target) return;
    target.setItem(INTELLIGENCE_MODE_STORAGE_KEY, normalizeClientIntelligenceMode(mode));
  } catch {
    // ignore storage quota/privacy errors
  }
}
