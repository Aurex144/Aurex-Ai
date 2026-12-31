import { ArrowDown } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { ActiveImageJobInfo } from '../features/image/ImageCard';
import type { ImageRecord, MessageRecord } from '../lib/db';
import { shouldDowngradeEffectsFromFps, type EffectsLevel } from '../lib/effects';
import type { Lang, Translations } from '../lib/i18n';
import { playTapTick } from '../lib/soundPack';
import { plainTextForSpeech, speak, stopSpeaking } from '../lib/speech';
import { Message } from './Message';

interface MessageListProps {
  messages: MessageRecord[];
  streamingMessageId: string | null;
  streamingToolStatus?: string | null;
  activeImageJob?: ActiveImageJobInfo | null;
  isStreaming: boolean;
  hasContextIsland: boolean;
  sidebarOpen: boolean;
  composerHeight: number;
  effects: EffectsLevel;
  lang: Lang;
  t: Translations;
  onCopy: (text: string) => void;
  onRegenerate: () => void;
  onSwitchToChat: () => void;
  onAutoSmoothMode: () => void;
  onStopImageGen?: () => void;
  onRegenerateImage?: (record: ImageRecord) => void;
  onAudioError?: (reason: string) => void;
  showFullPrompt?: boolean;
}

const SPEECH_LANG_MAP: Record<Lang, string> = {
  en: 'en-US',
  hi: 'hi-IN',
  ne: 'ne-NP',
};

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  streamingMessageId,
  streamingToolStatus,
  activeImageJob,
  isStreaming,
  hasContextIsland,
  sidebarOpen,
  composerHeight,
  effects,
  lang,
  t,
  onCopy,
  onRegenerate,
  onSwitchToChat,
  onAutoSmoothMode,
  onStopImageGen,
  onRegenerateImage,
  onAudioError,
  showFullPrompt = false,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const nearBottomRef = useRef<boolean>(true);
  const fpsCheckedRef = useRef<boolean>(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  // Measure first 2 seconds of active scrolling FPS via rAF; auto-switch to Light if < 40 fps
  useEffect(() => {
    if (effects !== 'full' || fpsCheckedRef.current) return;
    const el = scrollRef.current;
    if (!el) return;

    let rafId = 0;
    let started = false;
    let startTime = 0;
    let frameCount = 0;

    const tick = (now: number) => {
      if (!started) return;
      frameCount += 1;
      const elapsed = now - startTime;
      if (elapsed >= 2000) {
        fpsCheckedRef.current = true;
        if (shouldDowngradeEffectsFromFps(frameCount, elapsed)) {
          onAutoSmoothMode();
        }
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const onFirstScroll = () => {
      if (started || fpsCheckedRef.current) return;
      started = true;
      startTime = performance.now();
      frameCount = 0;
      rafId = window.requestAnimationFrame(tick);
    };

    el.addEventListener('scroll', onFirstScroll, { passive: true, once: true });
    return () => {
      el.removeEventListener('scroll', onFirstScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [effects, onAutoSmoothMode]);

  const handleToggleAudio = useCallback(
    (msg: MessageRecord) => {
      playTapTick();
      if (playingMessageId === msg.id) {
        stopSpeaking();
        setPlayingMessageId(null);
        return;
      }

      const speechText = plainTextForSpeech(msg.content);
      if (!speechText) return;

      const started = speak(speechText, SPEECH_LANG_MAP[lang] ?? 'en-US', {
        onStart: () => setPlayingMessageId(msg.id),
        onEnd: () => setPlayingMessageId((curr) => (curr === msg.id ? null : curr)),
        onError: (reason) => {
          setPlayingMessageId((curr) => (curr === msg.id ? null : curr));
          if (reason) onAudioError?.(reason);
        },
      });

      if (started) {
        setPlayingMessageId(msg.id);
      }
    },
    [lang, onAudioError, playingMessageId],
  );

  const checkScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    nearBottomRef.current = distanceFromBottom <= 96;
    setShowScrollBottom(distanceFromBottom > 120);
  }, []);

  const scrollToBottom = useCallback((smooth = true) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
    nearBottomRef.current = true;
    setShowScrollBottom(false);
  }, []);

  useEffect(() => {
    if (nearBottomRef.current) {
      scrollToBottom(false);
    }
  }, [messages, scrollToBottom]);

  useEffect(() => {
    checkScroll();
  }, [messages.length, checkScroll]);

  let lastAssistantId: string | null = null;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant') {
      lastAssistantId = messages[i].id;
      break;
    }
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Scrolls cleanly underneath the floating top islands; zero backdrop-filter on message list */}
      <div
        ref={scrollRef}
        onScroll={checkScroll}
        className="flex-1 overflow-y-auto scroll-smooth"
        style={{
          paddingTop: hasContextIsland
            ? 'calc(env(safe-area-inset-top) + 114px)'
            : 'calc(env(safe-area-inset-top) + 64px)',
          paddingBottom: `${composerHeight + 28}px`,
        }}
      >
        <div className="mx-auto flex w-full max-w-[720px] flex-col gap-[20px] px-4 pt-2">
          {messages.map((msg) => (
            <Message
              key={msg.id}
              message={msg}
              isStreamingThis={isStreaming && msg.id === streamingMessageId}
              isAnyStreaming={isStreaming}
              isLastAssistant={msg.id === lastAssistantId}
              isPlayingAudio={playingMessageId === msg.id}
              streamingToolStatus={msg.id === streamingMessageId ? streamingToolStatus : null}
              generatingImageJob={
                activeImageJob && activeImageJob.messageId === msg.id ? activeImageJob : null
              }
              t={t}
              onCopy={onCopy}
              onRegenerate={onRegenerate}
              onToggleAudio={() => handleToggleAudio(msg)}
              onSwitchToChat={msg.offTopic ? onSwitchToChat : undefined}
              onStopImageGen={onStopImageGen}
              onRegenerateImage={onRegenerateImage}
              showFullPrompt={showFullPrompt}
            />
          ))}
        </div>
      </div>

      {/* Scroll-to-bottom floating glass island */}
      {showScrollBottom && (
        <div
          className={`pointer-events-none fixed left-0 right-0 z-20 flex justify-center transition-[padding] duration-[250ms] ease-out ${
            sidebarOpen ? 'lg:pl-[308px]' : ''
          }`}
          style={{ bottom: `${composerHeight + 28}px` }}
        >
          <div className="island-bob pointer-events-auto" data-float-seed="10">
            <button
              type="button"
              onClick={() => {
                playTapTick();
                scrollToBottom(true);
              }}
              aria-label={t.scrollToBottom}
              title={t.scrollToBottom}
              className="glass glass-1 island-interactive flex h-[44px] w-[44px] items-center justify-center rounded-full text-[var(--text)]"
            >
              <ArrowDown className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
