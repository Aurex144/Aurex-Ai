import { ArrowUp, Mic, MicOff, PhoneOff, Volume2, VolumeX } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';

interface VoiceCallMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

export type VoiceCallPhase = 'listening' | 'thinking' | 'searching' | 'speaking' | 'muted';

interface VoiceCallModalProps {
  open: boolean;
  lang: 'en' | 'hi' | 'ne';
  onClose: () => void;
  onPhaseChange?: (phase: VoiceCallPhase) => void;
  onSendTurn: (
    text: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    onDelta: (accumulated: string) => void,
    signal: AbortSignal,
    onToolStatus?: (label: string) => void,
  ) => Promise<string>;
}

const LOCALE_MAP: Record<'en' | 'hi' | 'ne', string> = {
  en: 'en-US',
  hi: 'hi-IN',
  ne: 'ne-NP',
};

function stripMarkdownForSpeech(input: string): string {
  return input
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#*_~>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const VoiceCallModal: React.FC<VoiceCallModalProps> = ({
  open,
  lang,
  onClose,
  onPhaseChange,
  onSendTurn,
}) => {
  const [messages, setMessages] = useState<VoiceCallMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [phase, setPhase] = useState<VoiceCallPhase>('listening');
  const [micMuted, setMicMuted] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [streamingReply, setStreamingReply] = useState('');
  const [errorNote, setErrorNote] = useState<string | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeRef = useRef(false);
  const messagesRef = useRef<VoiceCallMessage[]>([]);
  const endRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef<VoiceCallPhase>('listening');

  messagesRef.current = messages;
  phaseRef.current = phase;

  useEffect(() => {
    onPhaseChange?.(phase);
  }, [onPhaseChange, phase]);

  const stopSpeech = useCallback(() => {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
  }, []);

  const stopRecognition = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
  }, []);

  const startRecognitionRef = useRef<() => void>(() => undefined);

  const speakText = useCallback(
    (text: string) => {
      if (!activeRef.current || voiceMuted) {
        if (activeRef.current) {
          setPhase(micMuted ? 'muted' : 'listening');
          if (!micMuted) startRecognitionRef.current();
        }
        return;
      }

      const spoken = stripMarkdownForSpeech(text).slice(0, 600);
      if (!spoken || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setPhase(micMuted ? 'muted' : 'listening');
        if (!micMuted) startRecognitionRef.current();
        return;
      }

      stopRecognition();
      stopSpeech();
      setPhase('speaking');

      try {
        const utter = new SpeechSynthesisUtterance(spoken);
        utter.lang = LOCALE_MAP[lang] ?? 'en-US';
        utter.rate = 1.02;
        utter.onend = () => {
          if (!activeRef.current) return;
          setPhase(micMuted ? 'muted' : 'listening');
          if (!micMuted) startRecognitionRef.current();
        };
        utter.onerror = () => {
          if (!activeRef.current) return;
          setPhase(micMuted ? 'muted' : 'listening');
          if (!micMuted) startRecognitionRef.current();
        };
        window.speechSynthesis.speak(utter);
      } catch {
        setPhase(micMuted ? 'muted' : 'listening');
        if (!micMuted) startRecognitionRef.current();
      }
    },
    [lang, micMuted, stopRecognition, stopSpeech, voiceMuted],
  );

  const submitTurn = useCallback(
    async (rawText: string) => {
      const cleaned = rawText.trim();
      if (!cleaned || !activeRef.current) return;

      stopSpeech();
      stopRecognition();
      setErrorNote(null);
      setLiveTranscript('');
      setDraft('');
      setStreamingReply('');

      const userMsg: VoiceCallMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: cleaned,
      };
      const nextHistory = [...messagesRef.current, userMsg];
      setMessages(nextHistory);
      setPhase('thinking');

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const reply = await onSendTurn(
          cleaned,
          nextHistory.map((m) => ({ role: m.role, content: m.text })),
          (acc) => {
            if (activeRef.current) {
              setStreamingReply(acc);
              setPhase('speaking');
            }
          },
          controller.signal,
          (label) => {
            if (!activeRef.current || controller.signal.aborted) return;
            if (/search|research|news|wiki|web|url/i.test(label)) {
              setPhase('searching');
            } else {
              setPhase('thinking');
            }
          },
        );

        if (!activeRef.current || controller.signal.aborted) return;

        const finalText = reply.trim() || "I'm right here with you. Tell me a little more.";
        setStreamingReply('');
        setMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, role: 'assistant', text: finalText },
        ]);
        speakText(finalText);
      } catch (err) {
        if (!activeRef.current || controller.signal.aborted) return;
        const msg = err instanceof Error ? err.message : 'Connection hiccup—please try again.';
        setStreamingReply('');
        setErrorNote(msg);
        setPhase(micMuted ? 'muted' : 'listening');
        if (!micMuted) startRecognitionRef.current();
      }
    },
    [micMuted, onSendTurn, speakText, stopRecognition, stopSpeech],
  );

  const startRecognition = useCallback(() => {
    if (!activeRef.current || micMuted) return;
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setErrorNote('Voice input is unavailable in this browser—you can type below anytime.');
      setPhase('muted');
      return;
    }

    stopRecognition();
    try {
      const rec = new Ctor();
      rec.lang = LOCALE_MAP[lang] ?? 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      let latest = '';
      let sawFinal = false;

      rec.onresult = (event) => {
        let joined = '';
        for (let i = 0; i < event.results.length; i++) {
          joined += event.results[i][0]?.transcript ?? '';
          if (event.results[i]?.isFinal) sawFinal = true;
        }
        latest = joined.trim();
        setLiveTranscript(latest);
      };

      rec.onerror = (ev) => {
        if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
          setErrorNote('Microphone blocked. Allow mic permission or type below.');
          setMicMuted(true);
          setPhase('muted');
        }
      };

      rec.onend = () => {
        if (!activeRef.current) return;
        if (sawFinal && latest) {
          void submitTurn(latest);
        } else if (
          !micMuted &&
          phaseRef.current !== 'thinking' &&
          phaseRef.current !== 'searching' &&
          phaseRef.current !== 'speaking'
        ) {
          setLiveTranscript('');
        }
      };

      recognitionRef.current = rec;
      setPhase('listening');
      rec.start();
    } catch {
      setPhase('muted');
    }
  }, [lang, micMuted, stopRecognition, submitTurn]);

  startRecognitionRef.current = startRecognition;

  useEffect(() => {
    if (!open) {
      activeRef.current = false;
      abortRef.current?.abort();
      stopRecognition();
      stopSpeech();
      return undefined;
    }

    activeRef.current = true;
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        text: "I'm listening. Speak naturally or type below anytime.",
      },
    ]);
    setDraft('');
    setLiveTranscript('');
    setStreamingReply('');
    setErrorNote(null);
    setMicMuted(false);
    setPhase('listening');

    const startTimer = window.setTimeout(() => {
      if (activeRef.current) startRecognitionRef.current();
    }, 250);

    return () => {
      window.clearTimeout(startTimer);
      activeRef.current = false;
      abortRef.current?.abort();
      stopRecognition();
      stopSpeech();
    };
  }, [open, stopRecognition, stopSpeech]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingReply, liveTranscript]);

  if (!open) return null;

  const isListening = phase === 'listening' && !micMuted;
  const isSpeaking = phase === 'speaking';
  const isThinking = phase === 'thinking';
  const isSearching = phase === 'searching';

  const statusLabel = isSearching
    ? 'Searching'
    : isThinking
      ? 'Thinking'
      : isSpeaking
        ? 'Speaking'
        : isListening
          ? 'Listening'
          : 'Muted';

  const handleToggleMic = () => {
    if (micMuted) {
      setMicMuted(false);
      setErrorNote(null);
      window.setTimeout(() => startRecognitionRef.current(), 60);
    } else {
      setMicMuted(true);
      stopRecognition();
      setPhase('muted');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col bg-black text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Voice Call"
      data-testid="voice-call-modal"
    >
      {/* Top bar — ultra-minimal monochrome, no brand logo */}
      <div
        className="flex shrink-0 items-center justify-between px-5 pb-2"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 14px)' }}
      >
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full transition-opacity ${
              phase === 'muted' ? 'bg-white/30' : 'bg-white'
            } ${isListening || isSearching || isThinking ? 'animate-pulse' : ''}`}
          />
          <span
            data-testid="voice-call-status"
            className="text-[14px] font-medium tracking-[0.04em] text-white/90"
          >
            {statusLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!voiceMuted) stopSpeech();
            setVoiceMuted((m) => !m);
          }}
          aria-label={voiceMuted ? 'Unmute voice output' : 'Mute voice output'}
          className="flex h-[44px] w-[44px] items-center justify-center rounded-full border border-white/20 bg-white/5 text-white transition-colors hover:bg-white/15"
        >
          {voiceMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
      </div>

      {/* Center pure black & white minimal ring / breathing sphere (ZERO logos or text) */}
      <div className="flex shrink-0 flex-col items-center justify-center py-8">
        <div
          data-testid="voice-call-orb"
          className="relative flex h-[200px] w-[200px] items-center justify-center"
        >
          {/* Outer breathing monochrome rings */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 rounded-full border border-white/20 ${
              isListening || isSpeaking || isSearching || isThinking ? 'voice-ring-pulse' : 'opacity-30'
            }`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-4 rounded-full border border-white/30 ${
              isSpeaking || isSearching ? 'voice-ring-pulse-delay' : isListening || isThinking ? 'voice-ring-pulse-slow' : 'opacity-25'
            }`}
          />

          {/* Central pure monochrome glowing core — no letters, no logo */}
          <div
            className={`relative h-[108px] w-[108px] rounded-full bg-white ${
              isSpeaking
                ? 'voice-orb-speak shadow-[0_0_90px_rgba(255,255,255,0.48)]'
                : isSearching
                  ? 'voice-orb-search shadow-[0_0_72px_rgba(255,255,255,0.34)]'
                  : isThinking
                    ? 'voice-orb-think shadow-[0_0_64px_rgba(255,255,255,0.28)]'
                    : isListening
                      ? 'voice-orb-listen shadow-[0_0_54px_rgba(255,255,255,0.22)]'
                      : 'opacity-40 shadow-[0_0_24px_rgba(255,255,255,0.08)]'
            }`}
          >
            <div
              aria-hidden="true"
              className="h-full w-full rounded-full bg-[radial-gradient(circle_at_35%_32%,rgba(255,255,255,1)_0%,rgba(220,220,220,0.92)_58%,rgba(120,120,120,0.75)_100%)]"
            />
          </div>
        </div>

        {/* Minimal monochrome waveform */}
        <div className="mt-5 flex h-[34px] items-center justify-center gap-1.5" aria-hidden="true">
          {isSpeaking || isListening || isThinking || isSearching ? (
            <>
              <span className={`voice-wave-bw voice-wave-bw-1 ${isThinking || isSearching ? 'opacity-70' : ''}`} />
              <span className={`voice-wave-bw voice-wave-bw-2 ${isThinking || isSearching ? 'opacity-80' : ''}`} />
              <span className={`voice-wave-bw voice-wave-bw-3 ${isThinking || isSearching ? 'opacity-90' : ''}`} />
              <span className={`voice-wave-bw voice-wave-bw-4 ${isThinking || isSearching ? 'opacity-80' : ''}`} />
              <span className={`voice-wave-bw voice-wave-bw-5 ${isThinking || isSearching ? 'opacity-70' : ''}`} />
            </>
          ) : (
            <span className="h-[2px] w-14 rounded-full bg-white/30" />
          )}
        </div>
      </div>

      {/* Live conversation transcript — simultaneous speak & type */}
      <div className="mx-auto min-h-0 w-full max-w-[640px] flex-1 overflow-y-auto px-4 pb-3">
        <div className="flex flex-col gap-2.5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`max-w-[85%] rounded-[18px] px-3.5 py-2 text-[14px] leading-relaxed ${
                msg.role === 'user'
                  ? 'self-end bg-white text-black'
                  : 'self-start border border-white/15 bg-white/10 text-white'
              }`}
            >
              {msg.text}
            </div>
          ))}

          {liveTranscript && (
            <div className="max-w-[85%] self-end rounded-[18px] border border-white/25 bg-white/15 px-3.5 py-2 text-[14px] italic text-white/90">
              {liveTranscript}
            </div>
          )}

          {streamingReply && (
            <div className="max-w-[85%] self-start rounded-[18px] border border-white/15 bg-white/10 px-3.5 py-2 text-[14px] leading-relaxed text-white">
              {streamingReply}
            </div>
          )}

          {errorNote && (
            <div className="self-center rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-center text-[12px] text-white/80">
              {errorNote}
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>

      {/* Bottom simultaneous type/chat bar + Mic + End Call */}
      <div
        className="mx-auto w-full max-w-[640px] shrink-0 border-t border-white/15 bg-black px-3 pt-2.5"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) void submitTurn(draft);
          }}
          className="flex items-center gap-2"
        >
          <button
            type="button"
            onClick={handleToggleMic}
            aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
            data-testid="voice-call-mic-btn"
            className={`flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full border transition-colors ${
              micMuted
                ? 'border-white/25 bg-white/10 text-white'
                : 'border-white bg-white text-black'
            }`}
          >
            {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>

          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type while talking..."
            aria-label="Type message during voice call"
            data-testid="voice-call-chat-input"
            className="min-h-[44px] min-w-0 flex-1 rounded-full border border-white/25 bg-white/10 px-4 text-[14px] text-white placeholder:text-white/45 focus:border-white focus:outline-none"
          />

          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Send message"
            data-testid="voice-call-send-btn"
            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-white text-black transition-opacity disabled:opacity-35"
          >
            <ArrowUp className="h-4 w-4 stroke-[2.5]" />
          </button>

          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              stopRecognition();
              stopSpeech();
              onClose();
            }}
            aria-label="End voice call"
            data-testid="voice-call-end-btn"
            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full border border-white/30 bg-white/15 text-white transition-colors hover:bg-white hover:text-black"
          >
            <PhoneOff className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
