import { ArrowUp, Mic, MicOff, Smartphone, Volume2, X } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  plainTextForSpeech,
  setActiveSpeechVolume,
  speak as speakGemini,
  stopSpeaking as stopGeminiSpeaking,
  stripStatusAnnouncements,
} from '../lib/speech';
import {
  computeOrbDragOffset,
  computeTranscriptOpacity,
  resolveOrbRelease,
} from '../lib/voiceCallDrag';
import {
  computeNormalizedLevel,
  computeRms,
  INITIAL_VAD_STATE,
  stepVad,
  type VadState,
} from '../lib/voiceVad';

interface VoiceCallMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

export type VoiceCallPhase = 'listening' | 'thinking' | 'searching' | 'speaking' | 'muted';
export type AudioOutputMode = 'speaker' | 'earpiece';

const SPEAKER_VOLUME = 1.0;
const EARPIECE_VOLUME = 0.28;

interface VoiceCallModalProps {
  open: boolean;
  lang: 'en' | 'hi' | 'ne';
  initialMessages?: Array<{ id: string; role: 'user' | 'assistant'; text: string }>;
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

function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'audio/webm';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // ignore
    }
  }
  return 'audio/webm';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read audio'));
    reader.readAsDataURL(blob);
  });
}

export const VoiceCallModal: React.FC<VoiceCallModalProps> = ({
  open,
  lang,
  initialMessages = [],
  onClose,
  onPhaseChange,
  onSendTurn,
}) => {
  const [messages, setMessages] = useState<VoiceCallMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [phase, setPhase] = useState<VoiceCallPhase>('listening');
  const [micMuted, setMicMuted] = useState(false);
  const [audioOutput, setAudioOutput] = useState<AudioOutputMode>('speaker');
  const [streamingReply, setStreamingReply] = useState('');
  const [errorNote, setErrorNote] = useState<string | null>(null);
  const [voiceActivePulse, setVoiceActivePulse] = useState(false);
  const [micLevel, setMicLevel] = useState(0);

  const [micPermission, setMicPermission] = useState<
    'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported'
  >('unknown');
  const [micRequesting, setMicRequesting] = useState(false);

  // Persistent dock state: dragging orb downward docks it compactly above the input bar!
  const [docked, setDocked] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDraggingOrb, setIsDraggingOrb] = useState(false);

  const dragStartYRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  // Persistent silent mic + VAD refs (ZERO Android SpeechRecognition beep!)
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const vadRafRef = useRef<number | null>(null);
  const vadStateRef = useRef<VadState>(INITIAL_VAD_STATE);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const discardRecordingRef = useRef(false);
  const transcribeAbortRef = useRef<AbortController | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const activeRef = useRef(false);
  const isSubmittingRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const micMutedRef = useRef(false);
  const messagesRef = useRef<VoiceCallMessage[]>([]);
  const initialMessagesRef = useRef(initialMessages);
  const audioOutputRef = useRef<AudioOutputMode>('speaker');
  const langRef = useRef(lang);
  const lastMicLevelUpdateRef = useRef(0);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  messagesRef.current = messages;
  initialMessagesRef.current = initialMessages;
  audioOutputRef.current = audioOutput;
  micMutedRef.current = micMuted;
  langRef.current = lang;

  useEffect(() => {
    onPhaseChange?.(phase);
  }, [onPhaseChange, phase]);

  useEffect(() => {
    if (docked) {
      transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [docked, messages.length, streamingReply]);

  const stopSpeech = useCallback(() => {
    isSpeakingRef.current = false;
    stopGeminiSpeaking();
  }, []);

  const stopActiveRecorder = useCallback((discard: boolean) => {
    discardRecordingRef.current = discard;
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    vadStateRef.current = INITIAL_VAD_STATE;
    setVoiceActivePulse(false);
  }, []);

  const teardownMicPipeline = useCallback(() => {
    if (vadRafRef.current !== null) {
      cancelAnimationFrame(vadRafRef.current);
      vadRafRef.current = null;
    }
    transcribeAbortRef.current?.abort();
    transcribeAbortRef.current = null;
    stopActiveRecorder(true);
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
  }, [stopActiveRecorder]);

  const speakText = useCallback(
    (text: string) => {
      if (!activeRef.current) return;

      const spoken = plainTextForSpeech(text);
      if (!spoken) {
        isSpeakingRef.current = false;
        setPhase(micMutedRef.current ? 'muted' : 'listening');
        return;
      }

      stopActiveRecorder(true);
      stopGeminiSpeaking();
      isSpeakingRef.current = true;
      setPhase('speaking');

      const targetVolume =
        audioOutputRef.current === 'earpiece' ? EARPIECE_VOLUME : SPEAKER_VOLUME;

      const started = speakGemini(spoken, LOCALE_MAP[langRef.current] ?? 'en-US', {
        rate: 1.0,
        volume: targetVolume,
        onStart: () => {
          if (activeRef.current) {
            isSpeakingRef.current = true;
            setPhase('speaking');
          }
        },
        onEnd: () => {
          isSpeakingRef.current = false;
          if (!activeRef.current) return;
          setPhase(micMutedRef.current ? 'muted' : 'listening');
        },
        onError: (reason) => {
          isSpeakingRef.current = false;
          if (!activeRef.current) return;
          // Auto-dock so the user always sees the AI reply even when Gemini TTS daily quota is exhausted.
          setDocked(true);
          if (reason) {
            const isQuota = /quota|rate limit|429|10 requests/i.test(reason);
            setErrorNote(
              isQuota
                ? 'Gemini voice quota reached for today — reply shown above.'
                : reason,
            );
          }
          setPhase(micMutedRef.current ? 'muted' : 'listening');
        },
      });

      if (!started && activeRef.current) {
        isSpeakingRef.current = false;
        setDocked(true);
        setPhase(micMutedRef.current ? 'muted' : 'listening');
      }
    },
    [stopActiveRecorder],
  );

  const submitTurn = useCallback(
    async (rawText: string) => {
      const cleaned = rawText.trim();
      if (!cleaned || !activeRef.current) return;

      stopSpeech();
      stopActiveRecorder(true);
      isSubmittingRef.current = true;
      setErrorNote(null);
      setDraft('');
      setStreamingReply('');

      const userMsg: VoiceCallMessage = {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
            if (activeRef.current && !controller.signal.aborted) {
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

        const cleanedReply = stripStatusAnnouncements(reply.trim());
        const finalText = cleanedReply || "I'm right here with you. Tell me how I can help.";
        setStreamingReply('');
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role: 'assistant',
            text: finalText,
          },
        ]);
        isSubmittingRef.current = false;
        speakText(finalText);
      } catch (err) {
        if (!activeRef.current || controller.signal.aborted) return;
        isSubmittingRef.current = false;
        const msg = err instanceof Error ? err.message : 'Connection hiccup—please try again.';
        setStreamingReply('');
        setErrorNote(msg);
        setPhase(micMutedRef.current ? 'muted' : 'listening');
      }
    },
    [onSendTurn, speakText, stopActiveRecorder, stopSpeech],
  );

  const transcribeAndSubmit = useCallback(
    async (audioBlob: Blob, mimeType: string) => {
      if (!activeRef.current || audioBlob.size < 350) return;

      isSubmittingRef.current = true;
      setPhase('thinking');

      transcribeAbortRef.current?.abort();
      const controller = new AbortController();
      transcribeAbortRef.current = controller;

      try {
        const audioBase64 = await blobToBase64(audioBlob);
        if (!activeRef.current || controller.signal.aborted) return;

        const res = await fetch('/api/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            mimeType,
            lang: LOCALE_MAP[langRef.current] ?? 'en-US',
          }),
          signal: controller.signal,
        });

        const payload = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
        if (!activeRef.current || controller.signal.aborted) return;

        if (!res.ok) {
          isSubmittingRef.current = false;
          setErrorNote(payload.error || 'Could not hear that clearly. Try again or type below.');
          setPhase(micMutedRef.current ? 'muted' : 'listening');
          return;
        }

        const transcript = (payload.text ?? '').trim();
        if (!transcript) {
          // Pure silence/noise — silently resume listening with ZERO beep!
          isSubmittingRef.current = false;
          setPhase(micMutedRef.current ? 'muted' : 'listening');
          return;
        }

        isSubmittingRef.current = false;
        await submitTurn(transcript);
      } catch (err) {
        if (!activeRef.current || controller.signal.aborted) return;
        isSubmittingRef.current = false;
        const msg = err instanceof Error ? err.message : '';
        if (msg) {
          setErrorNote('Could not hear that clearly — please speak again or type below.');
        }
        setPhase(micMutedRef.current ? 'muted' : 'listening');
      }
    },
    [submitTurn],
  );

  const startUtteranceRecording = useCallback(() => {
    const stream = micStreamRef.current;
    if (!stream || recorderRef.current || typeof MediaRecorder === 'undefined') return;

    const preferredMime = pickRecorderMimeType();
    let rec: MediaRecorder;
    let activeMime = preferredMime;
    try {
      rec = new MediaRecorder(stream, { mimeType: preferredMime });
    } catch {
      try {
        rec = new MediaRecorder(stream);
        activeMime = rec.mimeType || 'audio/webm';
      } catch {
        recorderRef.current = null;
        return;
      }
    }

    try {
      recordedChunksRef.current = [];
      discardRecordingRef.current = false;

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      rec.onstop = () => {
        const chunks = recordedChunksRef.current;
        recordedChunksRef.current = [];
        if (recorderRef.current === rec) {
          recorderRef.current = null;
        }
        setVoiceActivePulse(false);
        if (discardRecordingRef.current || !activeRef.current || chunks.length === 0) {
          return;
        }
        const resolvedMime = rec.mimeType || activeMime || 'audio/webm';
        const blob = new Blob(chunks, { type: resolvedMime });
        void transcribeAndSubmit(blob, resolvedMime);
      };

      recorderRef.current = rec;
      rec.start();
      setVoiceActivePulse(true);
    } catch {
      recorderRef.current = null;
    }
  }, [transcribeAndSubmit]);

  const startSilentMicPipeline = useCallback(async (isManualRetry = false) => {
    if (!activeRef.current) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setMicPermission('unsupported');
      setMicMuted(true);
      setPhase('muted');
      return;
    }

    setMicRequesting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!activeRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      micStreamRef.current = stream;
      setMicPermission('granted');
      setMicMuted(false);
      setPhase('listening');
      setErrorNote(null);

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.25;
      source.connect(analyser);
      analyserRef.current = analyser;

      const buffer = new Float32Array(analyser.fftSize);
      vadStateRef.current = INITIAL_VAD_STATE;

      const loop = () => {
        if (!activeRef.current) return;

        const paused =
          micMutedRef.current || isSubmittingRef.current || isSpeakingRef.current;

        if (paused) {
          if (recorderRef.current) {
            stopActiveRecorder(true);
          } else {
            vadStateRef.current = {
              ...INITIAL_VAD_STATE,
              noiseFloorRms: vadStateRef.current.noiseFloorRms,
            };
          }
          const now = performance.now();
          if (now - lastMicLevelUpdateRef.current > 90) {
            lastMicLevelUpdateRef.current = now;
            setMicLevel(0);
          }
        } else if (analyserRef.current) {
          if (audioCtxRef.current?.state === 'suspended') {
            void audioCtxRef.current.resume().catch(() => undefined);
          }
          analyserRef.current.getFloatTimeDomainData(buffer);
          const rms = computeRms(buffer);
          const now = performance.now();
          if (now - lastMicLevelUpdateRef.current > 65) {
            lastMicLevelUpdateRef.current = now;
            setMicLevel(computeNormalizedLevel(rms));
          }
          const next = stepVad(vadStateRef.current, rms, now);
          vadStateRef.current = next.state;

          if (next.event === 'speech_start') {
            startUtteranceRecording();
          } else if (next.event === 'speech_end') {
            stopActiveRecorder(false);
          } else if (next.event === 'discard_short') {
            stopActiveRecorder(true);
          }
        }

        vadRafRef.current = requestAnimationFrame(loop);
      };

      vadRafRef.current = requestAnimationFrame(loop);
    } catch (err) {
      if (!activeRef.current) return;
      const errName = (err as { name?: string })?.name ?? '';
      const errMsg = (err as { message?: string })?.message ?? '';
      setMicPermission('denied');
      setMicMuted(true);
      setPhase('muted');
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setErrorNote('No microphone was found on this device.');
      } else if (errName === 'NotReadableError' || errName === 'AbortError') {
        setErrorNote('Microphone is busy in another app. Close other voice apps and tap Allow.');
      } else if (errName === 'SecurityError') {
        setErrorNote('Microphone access is blocked by browser security policy.');
      } else if (isManualRetry || /denied|permission/i.test(errMsg)) {
        setErrorNote(
          'Allow Microphone in Chrome site settings or Phone Settings → Apps → AUREX → Permissions, then tap Allow.',
        );
      }
    } finally {
      setMicRequesting(false);
    }
  }, [startUtteranceRecording, stopActiveRecorder]);

  useEffect(() => {
    if (!open) {
      activeRef.current = false;
      isSubmittingRef.current = false;
      isSpeakingRef.current = false;
      abortRef.current?.abort();
      teardownMicPipeline();
      stopSpeech();
      setDocked(false);
      setDragOffsetY(0);
      setIsDraggingOrb(false);
      dragStartYRef.current = null;
      activePointerIdRef.current = null;
      return undefined;
    }

    activeRef.current = true;
    isSubmittingRef.current = false;
    isSpeakingRef.current = false;
    setMessages(initialMessagesRef.current.slice(-20));
    setDraft('');
    setStreamingReply('');
    setErrorNote(null);
    setMicPermission('unknown');
    setMicMuted(false);
    setAudioOutput('speaker');
    setDocked(false);
    setDragOffsetY(0);
    setIsDraggingOrb(false);
    setPhase('listening');

    void startSilentMicPipeline(false);

    return () => {
      activeRef.current = false;
      isSubmittingRef.current = false;
      isSpeakingRef.current = false;
      abortRef.current?.abort();
      teardownMicPipeline();
      stopSpeech();
    };
  }, [open, startSilentMicPipeline, stopSpeech, teardownMicPipeline]);

  if (!open) return null;

  const isSpeaking = phase === 'speaking';
  const isThinking = phase === 'thinking';
  const isSearching = phase === 'searching';
  const isActiveVoice = phase === 'listening' && !micMuted;
  const isEnergetic = isSpeaking || isSearching || isThinking || voiceActivePulse;

  const handleToggleAudioOutput = () => {
    const next: AudioOutputMode = audioOutput === 'speaker' ? 'earpiece' : 'speaker';
    setAudioOutput(next);
    setActiveSpeechVolume(next === 'earpiece' ? EARPIECE_VOLUME : SPEAKER_VOLUME);
  };

  const handleToggleMic = () => {
    if (micPermission === 'denied' || (!micStreamRef.current && micPermission !== 'unsupported')) {
      void startSilentMicPipeline(true);
      return;
    }
    if (micMuted) {
      setMicMuted(false);
      micMutedRef.current = false;
      setErrorNote(null);
      setPhase('listening');
      if (audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => undefined);
      }
    } else {
      setMicMuted(true);
      micMutedRef.current = true;
      stopActiveRecorder(true);
      setPhase('muted');
    }
  };

  const handleOrbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    activePointerIdRef.current = e.pointerId;
    dragStartYRef.current = e.clientY;
    setIsDraggingOrb(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
  };

  const handleOrbPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    const rawDeltaY = e.clientY - dragStartYRef.current;
    setDragOffsetY(computeOrbDragOffset(rawDeltaY, docked));
  };

  const handleOrbPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    const rawDeltaY = e.clientY - dragStartYRef.current;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    activePointerIdRef.current = null;
    dragStartYRef.current = null;
    setIsDraggingOrb(false);

    const result = resolveOrbRelease(rawDeltaY, docked);
    setDragOffsetY(result.offsetY);
    if (result.shouldToggleDock) {
      setDocked(result.nextDocked);
    }
  };

  const transcriptOpacity = computeTranscriptOpacity(dragOffsetY, docked);
  const orbSizeClass = docked ? 'h-[78px] w-[78px]' : 'h-[212px] w-[212px]';
  const orbWrapSizeClass = docked ? 'h-[92px] w-[92px]' : 'h-[240px] w-[240px]';
  const visibleTurns = messages.slice(-16);

  return (
    <div
      onPointerDown={() => {
        if (audioCtxRef.current?.state === 'suspended') {
          void audioCtxRef.current.resume().catch(() => undefined);
        }
      }}
      className="fixed inset-0 z-[80] flex flex-col bg-black text-white select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Voice Call"
      data-testid="voice-call-modal"
      data-docked={docked ? 'true' : 'false'}
      data-mic-mode="silent-vad"
    >
      {/* Top-right corner: small Speaker / Earpiece toggle */}
      <div
        className="pointer-events-none fixed left-0 right-0 top-0 z-20 flex items-center justify-end px-4"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 14px)' }}
      >
        <button
          type="button"
          onClick={handleToggleAudioOutput}
          aria-label={audioOutput === 'speaker' ? 'Switch to earpiece' : 'Switch to speaker'}
          title={audioOutput === 'speaker' ? 'Speaker' : 'Earpiece'}
          data-testid="voice-call-speaker-btn"
          data-audio-output={audioOutput}
          className={`pointer-events-auto flex h-[38px] w-[38px] items-center justify-center rounded-full border transition-colors ${
            audioOutput === 'speaker'
              ? 'border-white/20 bg-white/[0.10] text-white hover:bg-white/[0.16]'
              : 'border-white/12 bg-white/[0.04] text-white/65 hover:bg-white/[0.10]'
          }`}
        >
          {audioOutput === 'speaker' ? (
            <Volume2 className="h-[17px] w-[17px]" />
          ) : (
            <Smartphone className="h-[17px] w-[17px]" />
          )}
        </button>
      </div>

      {/* Main stage: Expanded glowing orb OR Docked chat view with compact orb */}
      <div
        className={`relative flex min-h-0 flex-1 flex-col transition-all duration-300 ${
          docked ? 'justify-end px-4 pb-2' : 'items-center justify-center px-6'
        }`}
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 56px)' }}
      >
        <div
          data-testid="voice-call-transcript"
          data-visible={transcriptOpacity > 0.05 ? 'true' : 'false'}
          aria-hidden={transcriptOpacity <= 0.05}
          className={
            docked
              ? 'mx-auto mb-3 flex min-h-0 w-full max-w-[600px] flex-1 flex-col justify-end overflow-y-auto px-2 pb-1'
              : 'pointer-events-none absolute bottom-[calc(50%+126px)] left-1/2 w-[min(86vw,360px)] -translate-x-1/2 text-center'
          }
          style={{
            opacity: transcriptOpacity,
            transition: isDraggingOrb
              ? 'opacity 80ms linear'
              : 'opacity 260ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {docked ? (
            <div className="flex flex-col gap-3 select-text">
              {visibleTurns.length === 0 && !streamingReply ? (
                <div className="py-6 text-center text-[14px] text-white/40">
                  Say hello or type a message below
                </div>
              ) : (
                <>
                  {visibleTurns.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex w-full ${
                        msg.role === 'user' ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <div
                        className={`max-w-[85%] rounded-[18px] px-3.5 py-2.5 text-[14.5px] leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-white/[0.14] text-white'
                            : 'bg-transparent px-1 text-white/90'
                        }`}
                      >
                        {stripStatusAnnouncements(msg.text)}
                      </div>
                    </div>
                  ))}
                  {streamingReply && (
                    <div className="flex w-full justify-start">
                      <div
                        data-testid="voice-call-live-reply"
                        className="max-w-[88%] px-1 py-1 text-[14.5px] leading-relaxed text-white"
                      >
                        {stripStatusAnnouncements(streamingReply)}
                      </div>
                    </div>
                  )}
                </>
              )}
              <div ref={transcriptEndRef} />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              {(streamingReply || [...visibleTurns].reverse().find((m) => m.role === 'assistant')?.text) && (
                <p
                  data-testid="voice-call-live-reply"
                  className="line-clamp-3 text-[13.5px] leading-relaxed text-white/88"
                >
                  {stripStatusAnnouncements(
                    streamingReply ||
                      [...visibleTurns].reverse().find((m) => m.role === 'assistant')?.text ||
                      '',
                  )}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Draggable soft glowing cloudy orb */}
        <div
          className={`flex shrink-0 items-center justify-center ${
            docked ? 'self-center pb-1' : ''
          }`}
          style={{
            transform: docked ? 'translateY(0)' : 'translateY(18px)',
            transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <div
            data-testid="voice-call-orb"
            data-phase={phase}
            data-docked={docked ? 'true' : 'false'}
            data-drag-y={dragOffsetY}
            role="button"
            tabIndex={0}
            aria-label={docked ? 'Expand voice orb' : 'Drag down to show chat'}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setDocked((prev) => !prev);
              }
            }}
            onPointerDown={handleOrbPointerDown}
            onPointerMove={handleOrbPointerMove}
            onPointerUp={handleOrbPointerEnd}
            onPointerCancel={handleOrbPointerEnd}
            className={`relative flex ${orbWrapSizeClass} cursor-grab touch-none items-center justify-center active:cursor-grabbing`}
            style={{
              transform: `translate3d(0, ${dragOffsetY}px, 0)`,
              transition: isDraggingOrb
                ? 'none'
                : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), width 320ms cubic-bezier(0.22, 1, 0.36, 1), height 320ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute ${
                docked ? '-inset-3' : '-inset-8'
              } rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.20)_0%,rgba(255,255,255,0.06)_44%,rgba(0,0,0,0)_74%)] transition-all duration-500 ${
                phase === 'muted'
                  ? 'opacity-25'
                  : voiceActivePulse || isSpeaking
                    ? 'opacity-100 scale-105'
                    : 'opacity-75'
              }`}
            />

            <div
              className={`relative ${orbSizeClass} overflow-hidden rounded-full bg-[#1a1a1c] shadow-[0_0_60px_rgba(255,255,255,0.16),inset_0_0_28px_rgba(255,255,255,0.24)] transition-[width,height,opacity,transform] duration-150 ease-out ${
                isSpeaking
                  ? 'voice-orb-speak'
                  : isSearching
                    ? 'voice-orb-search'
                    : isThinking
                      ? 'voice-orb-think'
                      : isActiveVoice
                        ? voiceActivePulse
                          ? ''
                          : 'voice-orb-listen'
                        : 'opacity-45'
              }`}
              style={{
                isolation: 'isolate',
                clipPath: 'circle(50% at 50% 50%)',
                WebkitMaskImage: 'radial-gradient(circle, white 100%, transparent 100%)',
                ...(isActiveVoice && micLevel > 0.02
                  ? {
                      transform: `scale(${(1 + micLevel * 0.14).toFixed(3)})`,
                      boxShadow: `0 0 ${Math.round(58 + micLevel * 56)}px rgba(255,255,255,${(0.18 + micLevel * 0.28).toFixed(2)}), inset 0 0 ${Math.round(28 + micLevel * 18)}px rgba(255,255,255,${(0.24 + micLevel * 0.22).toFixed(2)})`,
                    }
                  : {}),
              }}
            >
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[radial-gradient(circle_at_38%_30%,rgba(255,255,255,0.92)_0%,rgba(216,216,220,0.68)_36%,rgba(118,118,124,0.44)_68%,rgba(22,22,26,0.96)_100%)]"
              />
              <div
                aria-hidden="true"
                className={`voice-cloud-a pointer-events-none absolute -inset-16 rounded-full bg-[radial-gradient(circle_at_35%_40%,rgba(255,255,255,0.82)_0%,rgba(230,230,234,0.34)_34%,rgba(255,255,255,0)_64%)] blur-[14px] mix-blend-screen ${
                  isEnergetic ? 'voice-cloud-fast' : ''
                }`}
              />
              <div
                aria-hidden="true"
                className={`voice-cloud-b pointer-events-none absolute -inset-16 rounded-full bg-[radial-gradient(circle_at_68%_58%,rgba(170,170,176,0.58)_0%,rgba(40,40,44,0.38)_36%,rgba(0,0,0,0)_66%)] blur-[18px] ${
                  isEnergetic ? 'voice-cloud-fast' : ''
                }`}
              />
              <div
                aria-hidden="true"
                className={`voice-cloud-c pointer-events-none absolute -inset-16 rounded-full bg-[radial-gradient(circle_at_52%_24%,rgba(255,255,255,0.72)_0%,rgba(200,200,205,0.22)_36%,rgba(255,255,255,0)_64%)] blur-[14px] mix-blend-overlay ${
                  isEnergetic ? 'voice-cloud-fast' : ''
                }`}
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full border border-white/25"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Minimal unobtrusive permission / error pill only when actually needed */}
      {(micPermission === 'denied' || errorNote) && (
        <div className="mx-auto mb-2 flex w-full max-w-[440px] flex-col items-center gap-1.5 px-4">
          {micPermission === 'denied' && (
            <div
              data-testid="voice-call-mic-blocked-card"
              className="flex items-center gap-3 rounded-full border border-white/15 bg-white/[0.06] py-1.5 pl-4 pr-1.5"
            >
              <span className="text-[12.5px] text-white/80">Microphone blocked</span>
              <button
                type="button"
                onClick={() => void startSilentMicPipeline(true)}
                disabled={micRequesting}
                data-testid="voice-call-allow-mic-btn"
                className="flex min-h-[30px] items-center justify-center rounded-full bg-white px-3.5 text-[12px] font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {micRequesting ? 'Allowing…' : 'Allow'}
              </button>
            </div>
          )}
          {errorNote && (
            <p className="max-w-[340px] text-center text-[12px] text-white/55">{errorNote}</p>
          )}
        </div>
      )}

      {/* Bottom bar: Full-width chat input + Mute + End Call (X) together on the right */}
      <div
        className="w-full shrink-0 bg-black px-3.5 pt-2"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 14px)' }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) void submitTurn(draft);
          }}
          data-testid="voice-call-bottom-bar"
          className="mx-auto flex w-full max-w-[640px] items-center gap-2"
        >
          <div className="relative flex min-w-0 flex-1 items-center rounded-full border border-white/15 bg-white/[0.08] pr-1.5 focus-within:border-white/35">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Message..."
              aria-label="Type message during voice call"
              data-testid="voice-call-chat-input"
              className="min-h-[46px] min-w-0 flex-1 bg-transparent pl-4 pr-2 text-[15px] text-white placeholder:text-white/40 focus:outline-none select-text"
            />
            {draft.trim().length > 0 && (
              <button
                type="submit"
                aria-label="Send message"
                data-testid="voice-call-send-btn"
                className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-white text-black transition-opacity hover:opacity-90"
              >
                <ArrowUp className="h-4 w-4 stroke-[2.4]" />
              </button>
            )}
          </div>

          <div data-testid="voice-call-controls" className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
              data-testid="voice-call-mic-btn"
              className={`flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border transition-colors ${
                micMuted
                  ? 'border-white/15 bg-white/[0.14] text-white'
                  : 'border-white/20 bg-white/[0.09] text-white hover:bg-white/[0.15]'
              }`}
            >
              {micMuted ? (
                <MicOff className="h-[19px] w-[19px]" />
              ) : (
                <Mic className="h-[19px] w-[19px]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                abortRef.current?.abort();
                teardownMicPipeline();
                stopSpeech();
                onClose();
              }}
              aria-label="End voice call"
              data-testid="voice-call-end-btn"
              className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full bg-white text-black transition-opacity hover:opacity-90"
            >
              <X className="h-[20px] w-[20px] stroke-[2.2]" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
