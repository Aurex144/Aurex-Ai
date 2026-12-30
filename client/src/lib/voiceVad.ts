/**
 * Pure adaptive Voice Activity Detection (VAD) helpers for beep-free continuous
 * microphone capture on mobile and desktop browsers.
 */

export const SPEECH_START_RMS = 0.011;
export const SPEECH_CONTINUE_RMS = 0.0065;
export const MIN_SPEECH_MS = 140;
export const END_SILENCE_MS = 700;
export const MAX_UTTERANCE_MS = 14_000;
export const DEFAULT_NOISE_FLOOR_RMS = 0.0035;

export interface VadState {
  isSpeaking: boolean;
  speechStartedAt: number | null;
  lastVoiceAt: number | null;
  noiseFloorRms: number;
}

export type VadEvent = 'none' | 'speech_start' | 'speech_end' | 'discard_short';

export const INITIAL_VAD_STATE: VadState = {
  isSpeaking: false,
  speechStartedAt: null,
  lastVoiceAt: null,
  noiseFloorRms: DEFAULT_NOISE_FLOOR_RMS,
};

/**
 * Compute normalized RMS energy (0..1) from PCM float samples (-1..1).
 */
export function computeRms(samples: ArrayLike<number>): number {
  const len = samples.length;
  if (len === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < len; i++) {
    const v = Number(samples[i]) || 0;
    sumSq += v * v;
  }
  return Math.sqrt(sumSq / len);
}

/**
 * Map raw RMS amplitude to a smooth 0..1 visual meter value for real-time orb glow.
 */
export function computeNormalizedLevel(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0.002) return 0;
  const scaled = (rms - 0.002) / 0.055;
  return Math.max(0, Math.min(1, scaled));
}

/**
 * Compute dynamic speech thresholds from the tracked room noise floor.
 * Stays sensitive to normal/soft phone microphones while filtering steady hum.
 */
export function computeAdaptiveThresholds(noiseFloorRms: number): {
  startThreshold: number;
  continueThreshold: number;
} {
  const safeFloor = Math.max(0.002, Math.min(0.025, noiseFloorRms || DEFAULT_NOISE_FLOOR_RMS));
  return {
    startThreshold: Math.max(0.0085, Math.min(0.032, safeFloor * 2.5)),
    continueThreshold: Math.max(0.0052, Math.min(0.02, safeFloor * 1.65)),
  };
}

/**
 * Advance adaptive VAD state machine by one audio frame.
 */
export function stepVad(
  prev: VadState,
  rms: number,
  nowMs: number,
): { state: VadState; event: VadEvent } {
  const safeRms = Number.isFinite(rms) && rms > 0 ? rms : 0;
  const { startThreshold, continueThreshold } = computeAdaptiveThresholds(prev.noiseFloorRms);

  if (!prev.isSpeaking) {
    if (safeRms >= startThreshold) {
      return {
        state: {
          isSpeaking: true,
          speechStartedAt: nowMs,
          lastVoiceAt: nowMs,
          noiseFloorRms: prev.noiseFloorRms,
        },
        event: 'speech_start',
      };
    }

    // Track quiet ambient floor slowly during silence so noisy rooms self-calibrate
    const alpha = safeRms < prev.noiseFloorRms ? 0.12 : 0.03;
    const nextFloor = Math.max(
      0.002,
      Math.min(0.025, prev.noiseFloorRms * (1 - alpha) + safeRms * alpha),
    );
    return {
      state: { ...prev, noiseFloorRms: nextFloor },
      event: 'none',
    };
  }

  const startedAt = prev.speechStartedAt ?? nowMs;
  const elapsedMs = nowMs - startedAt;

  if (elapsedMs >= MAX_UTTERANCE_MS) {
    return {
      state: { ...INITIAL_VAD_STATE, noiseFloorRms: prev.noiseFloorRms },
      event: 'speech_end',
    };
  }

  if (safeRms >= continueThreshold) {
    return {
      state: {
        isSpeaking: true,
        speechStartedAt: startedAt,
        lastVoiceAt: nowMs,
        noiseFloorRms: prev.noiseFloorRms,
      },
      event: 'none',
    };
  }

  const lastVoiceAt = prev.lastVoiceAt ?? startedAt;
  const silenceMs = nowMs - lastVoiceAt;
  if (silenceMs >= END_SILENCE_MS) {
    const voicedMs = lastVoiceAt - startedAt;
    if (voicedMs < MIN_SPEECH_MS) {
      return {
        state: { ...INITIAL_VAD_STATE, noiseFloorRms: prev.noiseFloorRms },
        event: 'discard_short',
      };
    }
    return {
      state: { ...INITIAL_VAD_STATE, noiseFloorRms: prev.noiseFloorRms },
      event: 'speech_end',
    };
  }

  return { state: prev, event: 'none' };
}
