import { useCallback, useRef, useState } from 'react';
import type { ConnectorCredentials, ConnectorId } from '../lib/connectors';
import type { MessageSourceLink } from '../lib/db';
import type {
  ChatMode,
  HomeworkLevel,
  HomeworkStyle,
  HomeworkSubjectId,
} from '../lib/homework';
import type { Lang } from '../lib/i18n';
import type { IntelligenceMode } from '../lib/intelligenceMode';
import type { NewsRegion } from '../lib/newsRegion';

export interface StreamOrchestrationMeta {
  requestId: string;
  requestedMode: IntelligenceMode;
  category: string;
  complexity: string;
  requestedModelId: string;
  actualProvider: string;
  actualModelId: string;
  reasoningEffort: string;
  routingRationale: string;
  localProcessingUsed: boolean;
  cacheHit: boolean;
  deduplicated: boolean;
  searchExecuted: boolean;
  searchSourceCount: number;
  toolsExecuted: string[];
  fallbackOccurred: boolean;
  fallbackReason?: string;
  silentDowngradePrevented: boolean;
  retryCount: number;
  firstTokenLatencyMs: number | null;
  totalLatencyMs: number;
  verification: {
    executed: boolean;
    intensity: string;
    passed: boolean;
    checksRun: string[];
    issueCount: number;
    uncertaintyNote?: string;
  };
  errorCategory?: string;
}

export interface StreamTurnMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface StreamAttachmentPayload {
  name: string;
  mimeType: string;
  data: string;
  kind: 'image' | 'video' | 'document' | 'text';
}

export interface StreamIntelligencePayload {
  moodGuidance?: string;
  memoryContext?: string;
  silentIntentHint?: string;
  contradictionHint?: string;
  voiceCall?: boolean;
}

export interface StreamOptions {
  deviceId: string;
  lang: Lang;
  newsRegion?: NewsRegion;
  liveMode?: 'camera' | 'screen';
  mode?: ChatMode;
  level?: HomeworkLevel;
  style?: HomeworkStyle;
  subject?: HomeworkSubjectId;
  messages: StreamTurnMessage[];
  attachments?: StreamAttachmentPayload[];
  enabledConnectors?: ConnectorId[];
  connectorCreds?: Partial<Record<ConnectorId, ConnectorCredentials>>;
  enabledSkills?: string[];
  intelligence?: StreamIntelligencePayload;
  intelligenceMode?: IntelligenceMode;
  onDelta: (delta: string, accumulated: string) => void;
  onToolStatus?: (label: string) => void;
  onSources?: (sources: MessageSourceLink[]) => void;
  onMeta?: (meta: StreamOrchestrationMeta) => void;
  onComplete: (fullText: string, sources: MessageSourceLink[]) => void;
  onError: (errorMessage: string) => void;
}

export function useStream() {
  const [isStreaming, setIsStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const stopStream = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsStreaming(false);
  }, []);

  const startStream = useCallback(async (options: StreamOptions) => {
    if (abortRef.current) {
      abortRef.current.abort();
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);

    let accumulated = '';
    let collectedSources: MessageSourceLink[] = [];
    let completedNormally = false;

    try {
      const requestBody = {
        deviceId: options.deviceId,
        lang: options.lang,
        newsRegion: options.newsRegion,
        liveMode: options.liveMode,
        mode: options.mode ?? 'chat',
        level: options.level,
        style: options.style,
        subject: options.subject,
        messages: options.messages,
        attachments: options.attachments,
        enabledConnectors: options.enabledConnectors,
        connectorCreds: options.connectorCreds,
        enabledSkills: options.enabledSkills,
        intelligence: options.intelligence,
        intelligenceMode: options.intelligenceMode ?? 'default',
      };

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      if (!response.ok) {
        let errorMessage =
          response.status === 404
            ? 'Chat server (/api/chat) was not found. Make sure AUREX is deployed as a Node.js web service, not a static site.'
            : `Request failed (${response.status})`;
        try {
          const errJson = (await response.json()) as { error?: string };
          if (errJson.error) errorMessage = errJson.error;
        } catch {
          // ignore non-json body
        }
        options.onError(errorMessage);
        return;
      }

      if (!response.body) {
        options.onError('Empty response stream.');
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const processEventBlock = (block: string): 'continue' | 'done' | 'error' => {
        const lines = block.split(/\r?\n/);
        let eventName = 'message';
        const dataLines: string[] = [];

        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trimStart());
          }
        }

        if (dataLines.length === 0) return 'continue';
        const dataStr = dataLines.join('\n');

        if (dataStr === '[DONE]') {
          completedNormally = true;
          return 'done';
        }

        if (eventName === 'error') {
          try {
            const parsed = JSON.parse(dataStr) as { error?: string };
            options.onError(parsed.error || 'An error occurred while streaming.');
          } catch {
            options.onError('An error occurred while streaming.');
          }
          return 'error';
        }

        if (eventName === 'tool') {
          try {
            const parsed = JSON.parse(dataStr) as { label?: string };
            if (parsed.label) {
              options.onToolStatus?.(parsed.label);
            }
          } catch {
            // ignore
          }
          return 'continue';
        }

        if (eventName === 'sources') {
          try {
            const parsed = JSON.parse(dataStr) as { sources?: MessageSourceLink[] };
            if (Array.isArray(parsed.sources)) {
              collectedSources = parsed.sources;
              options.onSources?.(parsed.sources);
            }
          } catch {
            // ignore
          }
          return 'continue';
        }

        if (eventName === 'meta') {
          try {
            const parsed = JSON.parse(dataStr) as StreamOrchestrationMeta;
            options.onMeta?.(parsed);
          } catch {
            // ignore malformed meta payload
          }
          return 'continue';
        }

        try {
          const parsed = JSON.parse(dataStr) as { delta?: string };
          if (typeof parsed.delta === 'string' && parsed.delta.length > 0) {
            accumulated += parsed.delta;
            options.onDelta(parsed.delta, accumulated);
          }
        } catch {
          // ignore malformed SSE chunk
        }
        return 'continue';
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() ?? '';

        let shouldStop = false;
        for (const block of blocks) {
          if (!block.trim()) continue;
          const status = processEventBlock(block);
          if (status === 'done' || status === 'error') {
            shouldStop = true;
            if (status === 'error') {
              return;
            }
            break;
          }
        }
        if (shouldStop) break;
      }

      if (buffer.trim() && !completedNormally) {
        const status = processEventBlock(buffer);
        if (status === 'error') return;
      }

      options.onComplete(accumulated, collectedSources);
    } catch (err) {
      if (controller.signal.aborted) {
        options.onComplete(accumulated, collectedSources);
        return;
      }
      const message = err instanceof Error ? err.message : 'Network error';
      options.onError(message);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsStreaming(false);
    }
  }, []);

  return {
    isStreaming,
    startStream,
    stopStream,
  };
}
