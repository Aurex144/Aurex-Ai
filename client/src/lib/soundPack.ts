const SFX_MUTED_KEY = 'aurex_sfx_muted';

/**
 * UI sound effects (tick-tick / chimes) are completely disabled per product requirement.
 * All exports remain safe no-ops so existing callers stay cleanly typed with zero audio artifacts.
 */
export function isSoundEffectsMuted(): boolean {
  try {
    const saved = localStorage.getItem(SFX_MUTED_KEY);
    if (saved === null) return true;
    return saved !== '0';
  } catch {
    return true;
  }
}

export function setSoundEffectsMuted(muted: boolean): void {
  try {
    localStorage.setItem(SFX_MUTED_KEY, muted ? '1' : '0');
  } catch {
    // ignore
  }
}

export async function unlockSoundPack(): Promise<boolean> {
  return false;
}

export async function playStartupSoundPack(): Promise<void> {
  // Completely silent.
}

export function playTapTick(): void {
  // Completely silent (tick-tick sound permanently removed).
}

export function playSendPulse(): void {
  // Completely silent.
}

export function playReplyCompleteChime(): void {
  // Completely silent.
}

export function playConnectChime(): void {
  // Completely silent.
}
