const SFX_MUTED_KEY = 'aurex_sfx_muted';

let audioCtx: AudioContext | null = null;
let startupPlayedThisSession = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function isSoundEffectsMuted(): boolean {
  try {
    return localStorage.getItem(SFX_MUTED_KEY) === '1';
  } catch {
    return false;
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
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  return ctx.state === 'running';
}

function playBellTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  peakGain: number,
  type: OscillatorType = 'sine',
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(3200, now);
  filter.frequency.exponentialRampToValueAtTime(900, now + duration);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.03);
}

export async function playStartupSoundPack(): Promise<void> {
  if (isSoundEffectsMuted() || startupPlayedThisSession) return;
  const ok = await unlockSoundPack();
  const ctx = getAudioContext();
  if (!ok || !ctx) return;

  startupPlayedThisSession = true;
  // Warm Obsidian sub-swell + crystalline fifth-chord shimmer
  playBellTone(ctx, 130.81, 0.0, 1.5, 0.06, 'triangle'); // C3 warm base
  playBellTone(ctx, 261.63, 0.06, 1.35, 0.045, 'sine'); // C4
  playBellTone(ctx, 392.0, 0.22, 1.3, 0.04, 'sine'); // G4
  playBellTone(ctx, 587.33, 0.42, 1.45, 0.035, 'sine'); // D5
  playBellTone(ctx, 987.77, 0.65, 1.2, 0.018, 'sine'); // B5 glass sparkle
}

export function playTapTick(): void {
  if (isSoundEffectsMuted()) return;
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(760, now);
  osc.frequency.exponentialRampToValueAtTime(420, now + 0.022);
  gain.gain.setValueAtTime(0.025, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.03);
}

export function playSendPulse(): void {
  if (isSoundEffectsMuted()) return;
  void unlockSoundPack().then((ok) => {
    const ctx = getAudioContext();
    if (!ok || !ctx) return;
    playBellTone(ctx, 440, 0, 0.14, 0.03, 'sine');
    playBellTone(ctx, 659.25, 0.05, 0.18, 0.026, 'sine');
  });
}

export function playReplyCompleteChime(): void {
  if (isSoundEffectsMuted()) return;
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return;
  playBellTone(ctx, 523.25, 0, 0.38, 0.024, 'sine');
  playBellTone(ctx, 783.99, 0.09, 0.5, 0.022, 'sine');
}

export function playConnectChime(): void {
  if (isSoundEffectsMuted()) return;
  void unlockSoundPack().then((ok) => {
    const ctx = getAudioContext();
    if (!ok || !ctx) return;
    playBellTone(ctx, 587.33, 0, 0.24, 0.03, 'sine');
    playBellTone(ctx, 880.0, 0.07, 0.34, 0.028, 'sine');
  });
}
