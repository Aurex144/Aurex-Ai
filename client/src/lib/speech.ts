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

const preloadedAudioMap = new Map<string, { audio: HTMLAudioElement; objectUrl: string }>();
let activeAudio: HTMLAudioElement | null = null;
let speakSessionId = 0;
let ttsCooldownUntilMs = 0;
let ttsCooldownMessage = 'Gemini voice quota reached. Please try again later.';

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
): Promise<{ audio: HTMLAudioElement | null; error?: string }> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return { audio: null, error: 'Audio playback is unavailable in this browser.' };
  }
  const key = `${lang}:${text}`;
  const existing = preloadedAudioMap.get(key);
  if (existing) return { audio: existing.audio };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { audio: null, error: 'Internet connection required for Gemini voice.' };
  }

  if (Date.now() < ttsCooldownUntilMs) {
    return { audio: null, error: ttsCooldownMessage };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), TTS_FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(
      `/api/tts?text=${encodeURIComponent(text)}&lang=${encodeURIComponent(lang)}`,
      { signal: controller.signal },
    );
    if (res.status !== 200) {
      let serverMsg = 'Gemini voice is temporarily unavailable.';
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
      return { audio: null, error: serverMsg };
    }
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType && !contentType.includes('audio')) {
      return { audio: null, error: 'Gemini voice returned an unexpected response.' };
    }
    const blob = await res.blob();
    if (!blob || blob.size < 100) {
      return { audio: null, error: 'Gemini voice returned empty audio.' };
    }

    const objectUrl = URL.createObjectURL(blob);
    const audio = new Audio(objectUrl);
    audio.preload = 'auto';
    audio.load();
    preloadedAudioMap.set(key, { audio, objectUrl });
    pruneAudioCache();
    return { audio };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Gemini voice timed out.'
        : 'Gemini voice is temporarily unavailable.';
    return { audio: null, error: msg };
  } finally {
    window.clearTimeout(timeout);
  }
}

/**
 * Strictly Gemini-only TTS voice layer backed by `/api/tts` (gemini-3.8-flash-lite-tts).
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

    const playAudioElement = (audio: HTMLAudioElement): boolean => {
      if (currentSession !== speakSessionId) return false;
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
          options?.onError?.('Could not play Gemini voice audio.');
        }
      };
      activeAudio = audio;
      options?.onStart?.();
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (currentSession === speakSessionId) {
            activeAudio = null;
            options?.onError?.('Tap play to allow Gemini voice audio.');
          }
        });
      }
      return true;
    };

    const key = `${lang}:${cleaned}`;
    const preloaded = preloadedAudioMap.get(key);
    if (preloaded) {
      try {
        return playAudioElement(preloaded.audio);
      } catch {
        activeAudio = null;
        options?.onError?.('Could not play Gemini voice audio.');
        return false;
      }
    }

    void fetchGeminiAudio(cleaned, lang).then(({ audio, error }) => {
      if (currentSession !== speakSessionId) return;
      if (!audio) {
        options?.onError?.(error ?? 'Gemini voice is temporarily unavailable.');
        return;
      }
      try {
        playAudioElement(audio);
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
