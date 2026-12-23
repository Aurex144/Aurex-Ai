export interface SpeechOptions {
  rate?: number;
  pitch?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export interface VoiceLayer {
  isSupported(): boolean;
  speak(text: string, lang?: string, options?: SpeechOptions): boolean;
  stop(): void;
}

const VISITED_KEY = 'opex_visited';
const VOICE_MUTED_KEY = 'opex_voice_muted';

const preloadedAudioMap = new Map<string, { audio: HTMLAudioElement; objectUrl: string }>();
let activeAudio: HTMLAudioElement | null = null;
let speakSessionId = 0;

export function plainTextForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 750);
}

function fallbackBrowserSpeak(
  text: string,
  lang = 'en-US',
  options?: SpeechOptions,
  session?: number,
): boolean {
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    options?.onError?.();
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = options?.rate ?? 0.96;
    utterance.pitch = options?.pitch ?? 1;
    utterance.onstart = () => {
      if (session === undefined || session === speakSessionId) {
        options?.onStart?.();
      }
    };
    utterance.onend = () => {
      if (session === undefined || session === speakSessionId) {
        options?.onEnd?.();
      }
    };
    utterance.onerror = () => {
      if (session === undefined || session === speakSessionId) {
        options?.onError?.();
      }
    };
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    options?.onError?.();
    return false;
  }
}

async function fetchAndPreloadGeminiAudio(text: string, lang = 'en-US'): Promise<HTMLAudioElement | null> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  const key = `${lang}:${text}`;
  const existing = preloadedAudioMap.get(key);
  if (existing) return existing.audio;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return null;
  }

  try {
    const res = await fetch(
      `/api/tts?text=${encodeURIComponent(text)}&lang=${encodeURIComponent(lang)}`,
    );
    if (res.status !== 200) return null;
    const blob = await res.blob();
    if (!blob || blob.size < 100) return null;

    const objectUrl = URL.createObjectURL(blob);
    const audio = new Audio(objectUrl);
    audio.preload = 'auto';
    audio.load();
    preloadedAudioMap.set(key, { audio, objectUrl });
    return audio;
  } catch {
    return null;
  }
}

class GeminiHybridVoiceLayer implements VoiceLayer {
  isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      (typeof Audio !== 'undefined' ||
        ('speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'))
    );
  }

  speak(text: string, lang = 'en-US', options?: SpeechOptions): boolean {
    if (!this.isSupported() || !text.trim()) {
      options?.onError?.();
      return false;
    }
    this.stop();
    const currentSession = ++speakSessionId;

    const playAudioElement = (audio: HTMLAudioElement) => {
      if (currentSession !== speakSessionId) return false;
      audio.currentTime = 0;
      audio.onended = () => {
        if (currentSession === speakSessionId) options?.onEnd?.();
      };
      audio.onerror = () => {
        if (currentSession === speakSessionId) {
          fallbackBrowserSpeak(text, lang, options, currentSession);
        }
      };
      activeAudio = audio;
      options?.onStart?.();
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (currentSession === speakSessionId) {
            fallbackBrowserSpeak(text, lang, options, currentSession);
          }
        });
      }
      return true;
    };

    const key = `${lang}:${text}`;
    const preloaded = preloadedAudioMap.get(key);
    if (preloaded) {
      try {
        return playAudioElement(preloaded.audio);
      } catch {
        return fallbackBrowserSpeak(text, lang, options, currentSession);
      }
    }

    options?.onStart?.();
    void fetchAndPreloadGeminiAudio(text, lang).then((audio) => {
      if (currentSession !== speakSessionId) return;
      if (audio) {
        try {
          if (playAudioElement(audio)) return;
        } catch {
          // fall through to browser speech
        }
      }
      fallbackBrowserSpeak(text, lang, options, currentSession);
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
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }
}

export const voiceLayer: VoiceLayer = new GeminiHybridVoiceLayer();

export function speak(text: string, lang = 'en-US', options?: SpeechOptions): boolean {
  return voiceLayer.speak(text, lang, options);
}

export function stopSpeaking(): void {
  voiceLayer.stop();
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

export function prefetchStartupGreeting(appName: string): void {
  if (isGreetingVoiceMuted()) return;
  const phrase = getGreetingPhrase(appName);
  void fetchAndPreloadGeminiAudio(phrase, 'en-US');
}

export function playStartupGreeting(appName: string): string {
  const phrase = getGreetingPhrase(appName);
  try {
    localStorage.setItem(VISITED_KEY, '1');
  } catch {
    // ignore
  }

  if (!isGreetingVoiceMuted()) {
    speak(phrase, 'en-US', { rate: 0.95 });
  }
  return phrase;
}
