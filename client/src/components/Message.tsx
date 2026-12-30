import { Check, Copy, FileText, Film, MessageSquare, RotateCcw, Square, Volume2 } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { ImageCard, type ActiveImageJobInfo } from '../features/image/ImageCard';
import type { ImageRecord, MessageRecord } from '../lib/db';
import { containsMathExpression, splitAnswerBlocks } from '../lib/homework';
import { formatMessage, type Translations } from '../lib/i18n';
import { getLoadedKatex, loadKatex, type KatexRenderer } from '../lib/katexLoader';
import { renderSafeMarkdown } from '../lib/markdown';
import { formatNewsAgeKathmandu } from '../lib/newsRegion';
import { LogoMark } from './LogoMark';

interface MessageProps {
  message: MessageRecord;
  isStreamingThis: boolean;
  isAnyStreaming: boolean;
  isLastAssistant: boolean;
  isPlayingAudio: boolean;
  streamingToolStatus?: string | null;
  generatingImageJob?: ActiveImageJobInfo | null;
  t: Translations;
  onCopy: (text: string) => void;
  onRegenerate: () => void;
  onToggleAudio: () => void;
  onSwitchToChat?: () => void;
  onStopImageGen?: () => void;
  onRegenerateImage?: (record: ImageRecord) => void;
  showFullPrompt?: boolean;
}

export const Message: React.FC<MessageProps> = ({
  message,
  isStreamingThis,
  isAnyStreaming,
  isLastAssistant,
  isPlayingAudio,
  streamingToolStatus,
  generatingImageJob,
  t,
  onCopy,
  onRegenerate,
  onToggleAudio,
  onSwitchToChat,
  onStopImageGen,
  onRegenerateImage,
  showFullPrompt = false,
}) => {
  const [copiedReply, setCopiedReply] = useState(false);
  const [katexRenderer, setKatexRenderer] = useState<KatexRenderer | null>(() => getLoadedKatex());
  const [thinkingElapsedMs, setThinkingElapsedMs] = useState(0);

  const hasMath = message.role === 'assistant' && containsMathExpression(message.content);

  useEffect(() => {
    if (!hasMath || katexRenderer) return;
    let cancelled = false;
    void loadKatex().then((renderer) => {
      if (!cancelled && renderer) {
        setKatexRenderer(renderer);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [hasMath, katexRenderer]);

  const segments = useMemo(() => {
    if (message.role === 'user') return [];
    const parts = splitAnswerBlocks(message.content);
    return parts.map((seg) => ({
      ...seg,
      html: renderSafeMarkdown(seg.text, t.copyCode, katexRenderer),
    }));
  }, [katexRenderer, message.content, message.role, t.copyCode]);

  const hasImageBlock = Boolean(message.imageId || generatingImageJob);
  const isWaitingForFirstToken =
    message.role === 'assistant' &&
    isStreamingThis &&
    message.content.trim().length === 0 &&
    !hasImageBlock;

  useEffect(() => {
    if (!isWaitingForFirstToken) {
      setThinkingElapsedMs(0);
      return undefined;
    }
    const start = Date.now();
    setThinkingElapsedMs(0);
    const id = window.setInterval(() => {
      setThinkingElapsedMs(Date.now() - start);
    }, 100);
    return () => window.clearInterval(id);
  }, [isWaitingForFirstToken]);

  const formatTime = (ts?: number) => {
    if (!ts) return '';
    try {
      return new Intl.DateTimeFormat(undefined, {
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(ts));
    } catch {
      return '';
    }
  };
  const timestamp = formatTime(message.createdAt);

  if (message.role === 'user') {
    const attachments = message.attachments ?? [];
    return (
      <div className="message-enter flex w-full flex-col items-end gap-1.5">
        {attachments.length > 0 && (
          <div className="flex max-w-[85%] flex-wrap justify-end gap-2">
            {attachments.map((att, idx) =>
              att.kind === 'image' && att.previewUrl ? (
                <img
                  key={`${att.name}-${idx}`}
                  src={att.previewUrl}
                  alt={att.name}
                  className="glass-surface h-28 w-28 rounded-[14px] object-cover"
                />
              ) : (
                <div
                  key={`${att.name}-${idx}`}
                  className="glass-surface flex items-center gap-2 rounded-[12px] px-3 py-2 text-[12px] text-[var(--text)]"
                >
                  {att.kind === 'video' ? (
                    <Film className="h-4 w-4 text-[var(--muted)]" />
                  ) : (
                    <FileText className="h-4 w-4 text-[var(--muted)]" />
                  )}
                  <span className="max-w-[160px] truncate font-medium">{att.name}</span>
                </div>
              ),
            )}
          </div>
        )}

        {/* User bubble: right-aligned soft dark gray */}
        <div className="user-message-bubble max-w-[84%] whitespace-pre-wrap break-words px-4 py-2.5 text-[15px] leading-[1.52] text-[var(--text)]">
          {message.content}
        </div>
        {timestamp && (
          <span className="pr-1 text-[11px] font-medium tabular-nums text-[var(--muted)]/80">
            {timestamp}
          </span>
        )}
      </div>
    );
  }

  const handleProseClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    const target = (e.target as HTMLElement).closest('[data-copy-code]') as HTMLButtonElement | null;
    if (!target) return;
    const block = target.closest('.opex-code-block');
    const codeText = block?.querySelector('pre code')?.textContent ?? '';
    if (!codeText) return;
    try {
      await navigator.clipboard.writeText(codeText);
      const original = target.textContent;
      target.textContent = t.copied;
      setTimeout(() => {
        target.textContent = original || t.copyCode;
      }, 1500);
    } catch {
      onCopy(codeText);
    }
  };

  const showActions =
    !isStreamingThis &&
    !isAnyStreaming &&
    !hasImageBlock &&
    message.content.trim().length > 0;
  const sources = message.sources ?? [];

  const isSearchingStatus = Boolean(
    streamingToolStatus && /search|research|news|wiki|web|url/i.test(streamingToolStatus),
  );
  const thinkingSecondsText = (thinkingElapsedMs / 1000).toFixed(1);
  const liveStatusText = isSearchingStatus
    ? 'Searching the web…'
    : streamingToolStatus
      ? formatMessage(t.usingTool, { tool: streamingToolStatus })
      : `Thinking… ${thinkingSecondsText}s`;

  return (
    <div className="message-enter flex w-full flex-col items-start gap-1.5">
      {isWaitingForFirstToken ? (
        <div
          aria-live="polite"
          aria-label={liveStatusText}
          data-testid="live-thinking-status"
          className="assistant-message-bubble inline-flex items-center gap-2.5 px-4 py-2.5 text-[var(--muted)]"
        >
          <span className="auric-spinner inline-flex items-center justify-center">
            <LogoMark size={15} color="var(--text)" />
          </span>
          <span className="text-[13.5px] font-medium tabular-nums text-[var(--text)]/85">
            {liveStatusText}
          </span>
        </div>
      ) : (
        /* Assistant bubble: slightly lifted dark surface, comfortable reading measure */
        <div
          className="assistant-message-bubble flex w-full max-w-[94%] flex-col gap-3 px-4 py-3 sm:max-w-[88%]"
          onClick={handleProseClick}
        >
          {message.content.trim().length > 0 &&
            segments.map((seg, idx) =>
              seg.type === 'answer' ? (
                <div
                  key={`ans-${idx}`}
                  data-testid="homework-answer-card"
                  className="homework-answer-card"
                >
                  <div className="mb-1 text-[12px] font-medium uppercase tracking-wider text-[var(--muted)]">
                    {t.homeworkAnswerLabel}
                  </div>
                  <div
                    className="opex-prose text-[15px] font-semibold leading-[1.45]"
                    dangerouslySetInnerHTML={{
                      __html: seg.html || '...',
                    }}
                  />
                </div>
              ) : (
                <div
                  key={`md-${idx}`}
                  className="opex-prose w-full"
                  dangerouslySetInnerHTML={{ __html: seg.html }}
                />
              ),
            )}

          {hasImageBlock && (
            <ImageCard
              imageId={message.imageId}
              generatingJob={generatingImageJob}
              disabledActions={isAnyStreaming}
              showFullPrompt={showFullPrompt}
              t={t}
              onStopGenerating={onStopImageGen}
              onCopyPrompt={onCopy}
              onRegenerateImage={onRegenerateImage}
            />
          )}
        </div>
      )}

      {isStreamingThis && !isWaitingForFirstToken && (
        <div className="mt-1.5 flex items-center gap-2">
          <span
            aria-hidden="true"
            className="streaming-cursor-pearl inline-block h-4 w-[3px] rounded-full"
          />
          {streamingToolStatus && (
            <span className="text-[12px] font-medium text-[var(--primary)]">
              {formatMessage(t.usingTool, { tool: streamingToolStatus })}
            </span>
          )}
        </div>
      )}

      {/* Off-topic Switch to Chat island button */}
      {showActions && message.offTopic && onSwitchToChat && (
        <div className="island-bob mt-3" data-float-seed="8">
          <button
            type="button"
            onClick={onSwitchToChat}
            className="glass-lite island-interactive inline-flex h-[36px] items-center gap-2 rounded-full px-4 text-[13px] font-semibold text-[var(--primary)]"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>{t.switchToChat}</span>
          </button>
        </div>
      )}

      {/* Stage 2 News Sources Row: 28px pills, radius 999, 12px text, horizontally scrollable */}
      {showActions && sources.length > 0 && (
        <div data-testid="sources-row" className="mt-3 w-full">
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            {t.sourcesLabel}
          </div>
          <div className="flex w-full items-center gap-2 overflow-x-auto pb-1">
            {sources.slice(0, 12).map((src, i) => {
              let fallbackLabel = src.title?.trim();
              if (!fallbackLabel) {
                try {
                  fallbackLabel = new URL(src.url).hostname.replace(/^www\./, '');
                } catch {
                  fallbackLabel = src.url;
                }
              }
              const age = src.publishedAt
                ? formatNewsAgeKathmandu(src.publishedAt)
                : src.ageLabel;
              const pillLabel = src.sourceName
                ? age
                  ? `${src.sourceName} · ${age}`
                  : src.sourceName
                : fallbackLabel;

              const isPuterLink = (() => {
                try {
                  const host = new URL(src.url).hostname.toLowerCase();
                  return host === 'puter.com' || host.endsWith('.puter.com');
                } catch {
                  return false;
                }
              })();

              return (
                <div
                  key={`${src.url}-${i}`}
                  className="island-bob shrink-0"
                  data-float-seed={String((i + 1) % 12)}
                >
                  {isPuterLink ? (
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={src.title || pillLabel}
                      className="glass-lite island-interactive inline-flex h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-medium leading-tight text-[var(--text)]"
                    >
                      <span className="max-w-[200px] truncate">{pillLabel}</span>
                    </a>
                  ) : (
                    <span
                      title={src.title || pillLabel}
                      className="glass-lite inline-flex h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-medium leading-tight text-[var(--muted)]"
                    >
                      <span className="max-w-[200px] truncate">{pillLabel}</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showActions && (
        <div className="message-enter mt-2.5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleAudio}
            data-playing={isPlayingAudio ? 'true' : 'false'}
            aria-label={isPlayingAudio ? t.stopAudio : t.listenMessage}
            title={isPlayingAudio ? t.stopAudio : t.listenMessage}
            className="glass-lite island-interactive flex min-h-[44px] items-center gap-2 rounded-full px-3.5 text-[12px] font-medium text-[var(--text)]"
          >
            {isPlayingAudio ? (
              <>
                <Square className="h-3 w-3 fill-current text-[var(--primary)]" />
                <span className="flex h-3.5 items-end gap-[2.5px]" aria-hidden="true">
                  <span className="audio-wave-bar audio-wave-bar-1" />
                  <span className="audio-wave-bar audio-wave-bar-2" />
                  <span className="audio-wave-bar audio-wave-bar-3" />
                  <span className="audio-wave-bar audio-wave-bar-4" />
                </span>
                <span>{t.stopAudio}</span>
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>{t.listenMessage}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onCopy(message.content);
              setCopiedReply(true);
              setTimeout(() => setCopiedReply(false), 1500);
            }}
            aria-label={t.copy}
            title={t.copy}
            className="island-interactive flex h-[44px] w-[44px] items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--text)]"
          >
            <span
              className={`flex h-[34px] w-[34px] items-center justify-center rounded-full ${
                copiedReply ? 'bg-[var(--primary-soft)] text-[var(--primary)]' : ''
              }`}
            >
              {copiedReply ? (
                <Check className="h-[18px] w-[18px]" />
              ) : (
                <Copy className="h-[18px] w-[18px]" />
              )}
            </span>
          </button>

          {isLastAssistant && (
            <button
              type="button"
              onClick={onRegenerate}
              aria-label={t.regenerate}
              title={t.regenerate}
              className="island-interactive flex h-[40px] w-[40px] items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--text)]"
            >
              <span className="flex h-[32px] w-[32px] items-center justify-center rounded-full">
                <RotateCcw className="h-[16px] w-[16px]" />
              </span>
            </button>
          )}

          {timestamp && (
            <span className="ml-1 text-[11px] font-medium tabular-nums text-[var(--muted)]/80">
              {timestamp}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
