export interface SpeechOptions {
  rate?: number;
  pitch?: number;
  volume?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason?: string) => void;
}

export interface VoiceLayer {
  isSupported(): boolean;
  speak(text: string, lang?: string, options?: SpeechOptions): boolean;
  stop(): void;
}

const VISITED_KEY = 'opex_visited';
const VOICE_MUTED_KEY = 'opex_voice_muted';
const MAX_CACHED_CLIPS = 24;
const TTS_FETCH_TIMEOUT_MS = 20_000;

const preloadedAudioMap = new Map<string, { objectUrl: string; wavBytes: ArrayBuffer }>();
let activeAudio: HTMLAudioElement | null = null;
let activeBufferSource: AudioBufferSourceNode | null = null;
let activeGainNode: GainNode | null = null;
let unlockedAudioCtx: AudioContext | null = null;
let sharedAudioEl: HTMLAudioElement | null = null;
let speakSessionId = 0;
let ttsCooldownUntilMs = 0;
let ttsCooldownMessage = 'Gemini voice quota reached. Please try again later.';

function ensureUnlockedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!unlockedAudioCtx || unlockedAudioCtx.state === 'closed') {
      unlockedAudioCtx = new Ctor();
    }
    if (unlockedAudioCtx.state === 'suspended') {
      void unlockedAudioCtx.resume().catch(() => {
        // ignore resume refusal outside user gesture
      });
    }
    return unlockedAudioCtx;
  } catch {
    return null;
  }
}

function getSharedAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!sharedAudioEl) {
    sharedAudioEl = new Audio();
    sharedAudioEl.preload = 'auto';
  }
  return sharedAudioEl;
}

/**
 * Removes accidental standalone or leading status words ("Listening", "Speaking",
 * "Thinking", "Searching") so the voice engine never speaks status announcements aloud.
 */
export function stripStatusAnnouncements(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (/^(listening|speaking|thinking|searching)[.…!\s]*$/i.test(trimmed)) {
    return '';
  }
  return trimmed
    .replace(/^(?:listening|speaking|thinking|searching)\s*(?:\.\.\.|…|:|-|—|\.)\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function plainTextForSpeech(markdown: string): string {
  const cleaned = markdown
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 750);
  return stripStatusAnnouncements(cleaned);
}

function pruneAudioCache(): void {
  while (preloadedAudioMap.size > MAX_CACHED_CLIPS) {
    const oldestKey = preloadedAudioMap.keys().next().value;
    if (!oldestKey) break;
    const entry = preloadedAudioMap.get(oldestKey);
    preloadedAudioMap.delete(oldestKey);
    if (entry?.objectUrl) {
      try {
        URL.revokeObjectURL(entry.objectUrl);
      } catch {
        // ignore
      }
    }
  }
}

async function fetchGeminiAudio(
  text: string,
  lang = 'en-US',
): Promise<{ clip: { objectUrl: string; wavBytes: ArrayBuffer } | null; error?: string }> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return { clip: null, error: 'Audio playback is unavailable in this browser.' };
  }
  const key = `${lang}:${text}`;
  const existing = preloadedAudioMap.get(key);
  if (existing) return { clip: existing };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { clip: null, error: 'Internet connection required for Gemini voice.' };
  }

  if (Date.now() < ttsCooldownUntilMs) {
    return { clip: null, error: ttsCooldownMessage };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), TTS_FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(
      `/api/tts?text=${encodeURIComponent(text)}&lang=${encodeURIComponent(lang)}`,
      { signal: controller.signal },
    );
    if (res.status !== 200) {
      let serverMsg =
        res.status === 404
          ? 'Gemini voice endpoint (/api/tts) was not found on this host.'
          : 'Gemini voice is temporarily unavailable.';
      let retryAfterMs = 0;
      try {
        const body = (await res.json()) as { error?: string; retryAfterMs?: number };
        if (body?.error) serverMsg = body.error;
        if (typeof body?.retryAfterMs === 'number' && body.retryAfterMs > 0) {
          retryAfterMs = body.retryAfterMs;
        }
      } catch {
        // ignore JSON parse failure
      }
      if (res.status === 429) {
        const waitMs = retryAfterMs > 0 ? retryAfterMs : 60_000;
        ttsCooldownUntilMs = Date.now() + waitMs;
        ttsCooldownMessage = serverMsg;
      }
      return { clip: null, error: serverMsg };
    }
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType && !contentType.includes('audio')) {
      return { clip: null, error: 'Gemini voice returned an unexpected response.' };
    }
    const wavBytes = await res.arrayBuffer();
    if (!wavBytes || wavBytes.byteLength < 100) {
      return { clip: null, error: 'Gemini voice returned empty audio.' };
    }

    const blob = new Blob([wavBytes], { type: 'audio/wav' });
    const objectUrl = URL.createObjectURL(blob);
    const clip = { objectUrl, wavBytes };
    preloadedAudioMap.set(key, clip);
    pruneAudioCache();
    return { clip };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Gemini voice timed out.'
        : 'Gemini voice is temporarily unavailable.';
    return { clip: null, error: msg };
  } finally {
    window.clearTimeout(timeout);
  }
}

async function playViaWebAudio(
  wavBytes: ArrayBuffer,
  currentSession: number,
  options?: SpeechOptions,
): Promise<boolean> {
  const ctx = ensureUnlockedAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const buffer = await ctx.decodeAudioData(wavBytes.slice(0));
    if (currentSession !== speakSessionId) return false;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = options?.rate ?? 1;
    const gainNode = ctx.createGain();
    const vol =
      typeof options?.volume === 'number' && Number.isFinite(options.volume)
        ? Math.max(0, Math.min(1, options.volume))
        : 1;
    gainNode.gain.value = vol;
    source.connect(gainNode);
    gainNode.connect(ctx.destination);
    source.onended = () => {
      if (currentSession === speakSessionId) {
        activeBufferSource = null;
        activeGainNode = null;
        options?.onEnd?.();
      }
    };
    activeBufferSource = source;
    activeGainNode = gainNode;
    source.start(0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Strictly Gemini-only TTS voice layer backed by `/api/tts`.
 * Never uses local device voices or browser speech synthesis under any condition.
 */
class GeminiOnlyVoiceLayer implements VoiceLayer {
  isSupported(): boolean {
    return typeof window !== 'undefined' && typeof Audio !== 'undefined';
  }

  speak(text: string, lang = 'en-US', options?: SpeechOptions): boolean {
    const cleaned = stripStatusAnnouncements(text).slice(0, 750);
    if (!this.isSupported() || !cleaned) {
      if (!cleaned) {
        options?.onEnd?.();
        return false;
      }
      options?.onError?.('Gemini voice is unavailable.');
      return false;
    }

    this.stop();
    const currentSession = ++speakSessionId;

    // Synchronously unlock Web Audio inside the user tap gesture so Android PWAs
    // can play the Gemini WAV even after the network fetch completes.
    ensureUnlockedAudioContext();

    const playClip = (clip: { objectUrl: string; wavBytes: ArrayBuffer }): boolean => {
      if (currentSession !== speakSessionId) return false;
      const audio = getSharedAudioElement();
      if (!audio) {
        options?.onStart?.();
        void playViaWebAudio(clip.wavBytes, currentSession, options).then((ok) => {
          if (!ok && currentSession === speakSessionId) {
            options?.onError?.('Tap Listen again to allow Gemini voice audio.');
          }
        });
        return true;
      }

      audio.src = clip.objectUrl;
      audio.currentTime = 0;
      audio.playbackRate = options?.rate ?? 1;
      if (typeof options?.volume === 'number' && Number.isFinite(options.volume)) {
        audio.volume = Math.max(0, Math.min(1, options.volume));
      } else {
        audio.volume = 1;
      }
      audio.onended = () => {
        if (currentSession === speakSessionId) {
          activeAudio = null;
          options?.onEnd?.();
        }
      };
      audio.onerror = () => {
        if (currentSession === speakSessionId) {
          activeAudio = null;
          void playViaWebAudio(clip.wavBytes, currentSession, options).then((ok) => {
            if (!ok && currentSession === speakSessionId) {
              options?.onError?.('Could not play Gemini voice audio.');
            }
          });
        }
      };
      activeAudio = audio;
      options?.onStart?.();
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (currentSession !== speakSessionId) return;
          activeAudio = null;
          void playViaWebAudio(clip.wavBytes, currentSession, options).then((ok) => {
            if (!ok && currentSession === speakSessionId) {
              options?.onError?.('Tap Listen again to allow Gemini voice audio.');
            }
          });
        });
      }
      return true;
    };

    const key = `${lang}:${cleaned}`;
    const preloaded = preloadedAudioMap.get(key);
    if (preloaded) {
      try {
        return playClip(preloaded);
      } catch {
        activeAudio = null;
        options?.onError?.('Could not play Gemini voice audio.');
        return false;
      }
    }

    void fetchGeminiAudio(cleaned, lang).then(({ clip, error }) => {
      if (currentSession !== speakSessionId) return;
      if (!clip) {
        options?.onError?.(error ?? 'Gemini voice is temporarily unavailable.');
        return;
      }
      try {
        playClip(clip);
      } catch {
        activeAudio = null;
        options?.onError?.('Could not play Gemini voice audio.');
      }
    });
    return true;
  }

  stop(): void {
    speakSessionId++;
    if (activeAudio) {
      try {
        activeAudio.onended = null;
        activeAudio.onerror = null;
        activeAudio.pause();
        activeAudio.currentTime = 0;
      } catch {
        // ignore
      }
      activeAudio = null;
    }
    if (activeBufferSource) {
      try {
        activeBufferSource.onended = null;
        activeBufferSource.stop();
        activeBufferSource.disconnect();
      } catch {
        // ignore
      }
      activeBufferSource = null;
    }
    if (activeGainNode) {
      try {
        activeGainNode.disconnect();
      } catch {
        // ignore
      }
      activeGainNode = null;
    }
  }
}

export const voiceLayer: VoiceLayer = new GeminiOnlyVoiceLayer();

export function speak(text: string, lang = 'en-US', options?: SpeechOptions): boolean {
  return voiceLayer.speak(text, lang, options);
}

export function stopSpeaking(): void {
  voiceLayer.stop();
}

export function setActiveSpeechVolume(volume: number): void {
  if (!activeAudio || !Number.isFinite(volume)) return;
  try {
    activeAudio.volume = Math.max(0, Math.min(1, volume));
  } catch {
    // ignore
  }
}

export function isGreetingVoiceMuted(): boolean {
  try {
    return localStorage.getItem(VOICE_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setGreetingVoiceMuted(muted: boolean): void {
  try {
    localStorage.setItem(VOICE_MUTED_KEY, muted ? '1' : '0');
  } catch {
    // ignore
  }
}

export function getGreetingPhrase(appName: string): string {
  let visited = false;
  try {
    visited = localStorage.getItem(VISITED_KEY) === '1';
  } catch {
    // ignore
  }
  return visited ? `Welcome back to ${appName}` : `Welcome to ${appName}`;
}

export function prefetchStartupGreeting(_appName: string): void {
  // Intentionally no-op to preserve Gemini TTS quota for active voice calls and replies.
}

export function playStartupGreeting(appName: string): string {
  const phrase = getGreetingPhrase(appName);
  try {
    localStorage.setItem(VISITED_KEY, '1');
  } catch {
    // ignore
  }

  // Keep startup silent to preserve Gemini TTS quota for real chat replies and Voice Call.
  return phrase;
}
