import { Router } from 'express';
import type { ConnectorCredentials, ConnectorId } from '../../client/src/lib/connectors.ts';
import { REQUEST_TIMEOUT_MS } from '../../config/limits.ts';
import { orchestrateChatTurn } from '../intelligence/orchestrator.ts';
import { getModePolicy, normalizeIntelligenceMode } from '../intelligence/modes.ts';
import { isAnimationRequest } from '../lib/animationDirector.ts';
import {
  isInvalidGeminiKeyError,
  isMissingGeminiKeyError,
  type IntelligenceContextInput,
  type LiveMode,
} from '../lib/gemini.ts';
import {
  getFriendlyServerError,
  rateLimiter,
  sanitizeAttachments,
  sanitizeMessages,
  type SupportedLang,
} from '../lib/limits.ts';
import { normalizeNewsRegion } from '../lib/news.ts';
import {
  validateHomeworkLevel,
  validateHomeworkMode,
  validateHomeworkStyle,
  validateHomeworkSubject,
} from '../prompts/homework.ts';

export const chatRouter = Router();

function normalizeLang(raw: unknown): SupportedLang {
  if (raw === 'hi' || raw === 'ne' || raw === 'en') {
    return raw;
  }
  return 'en';
}

function normalizeDeviceId(raw: unknown): string {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().slice(0, 128);
    if (cleaned.length >= 4) {
      return cleaned;
    }
  }
  return 'anonymous-device';
}

function getClientIp(req: { ip?: string; socket?: { remoteAddress?: string } }): string {
  return req.ip || req.socket?.remoteAddress || 'unknown-ip';
}

function isQuotaOrRateError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { status?: number; code?: number | string; message?: string };
  if (e.status === 429 || e.code === 429) return true;
  const msg = String(e.message || '');
  return /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg);
}

const VALID_CONNECTORS = new Set<ConnectorId>([
  'web_search',
  'url_reader',
  'github',
  'weather',
  'wikipedia',
  'hackernews',
  'huggingface',
  'notion',
  'linear',
  'slack',
  'custom_api',
]);

function normalizeConnectors(raw: unknown): ConnectorId[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (id): id is ConnectorId => typeof id === 'string' && VALID_CONNECTORS.has(id as ConnectorId),
  );
}

function normalizeSkills(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((id): id is string => typeof id === 'string').slice(0, 10);
}

function normalizeCreds(raw: unknown): Partial<Record<ConnectorId, ConnectorCredentials>> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Partial<Record<ConnectorId, ConnectorCredentials>> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!VALID_CONNECTORS.has(k as ConnectorId) || !v || typeof v !== 'object') continue;
    const item = v as { token?: unknown; url?: unknown; accountLabel?: unknown };
    out[k as ConnectorId] = {
      token: typeof item.token === 'string' ? item.token.slice(0, 512) : undefined,
      url: typeof item.url === 'string' ? item.url.slice(0, 1024) : undefined,
      accountLabel: typeof item.accountLabel === 'string' ? item.accountLabel.slice(0, 120) : undefined,
    };
  }
  return out;
}

function normalizeLiveMode(raw: unknown): LiveMode | undefined {
  if (raw === 'camera' || raw === 'screen') return raw;
  return undefined;
}

function normalizeIntelligence(raw: unknown): IntelligenceContextInput | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const pick = (key: string, maxLen: number): string | undefined => {
    const val = obj[key];
    if (typeof val !== 'string') return undefined;
    const trimmed = val.trim().slice(0, maxLen);
    return trimmed ? trimmed : undefined;
  };
  const moodGuidance = pick('moodGuidance', 400);
  const memoryContext = pick('memoryContext', 1200);
  const silentIntentHint = pick('silentIntentHint', 400);
  const contradictionHint = pick('contradictionHint', 400);
  const voiceCall = obj.voiceCall === true;
  if (!moodGuidance && !memoryContext && !silentIntentHint && !contradictionHint && !voiceCall) {
    return undefined;
  }
  return { moodGuidance, memoryContext, silentIntentHint, contradictionHint, voiceCall };
}

chatRouter.post('/', async (req, res) => {
  const body = (req.body ?? {}) as {
    deviceId?: unknown;
    lang?: unknown;
    newsRegion?: unknown;
    liveMode?: unknown;
    mode?: unknown;
    level?: unknown;
    style?: unknown;
    subject?: unknown;
    messages?: unknown;
    attachments?: unknown;
    enabledConnectors?: unknown;
    connectorCreds?: unknown;
    enabledSkills?: unknown;
    intelligence?: unknown;
    intelligenceMode?: unknown;
  };

  const lang = normalizeLang(body.lang);
  const newsRegion = normalizeNewsRegion(body.newsRegion);
  const liveMode = normalizeLiveMode(body.liveMode);
  const mode = validateHomeworkMode(body.mode);
  const homeworkLevel = validateHomeworkLevel(body.level);
  const homeworkStyle = validateHomeworkStyle(body.style);
  const homeworkSubject = validateHomeworkSubject(body.subject);
  const deviceId = normalizeDeviceId(body.deviceId);
  const ip = getClientIp(req);
  const attachments = sanitizeAttachments(body.attachments);
  const enabledConnectors = normalizeConnectors(body.enabledConnectors);
  const connectorCreds = normalizeCreds(body.connectorCreds);
  const enabledSkills = normalizeSkills(body.enabledSkills);
  const intelligence = normalizeIntelligence(body.intelligence);

  // If user attached files or live frames with empty last prompt text, inject a concise context-aware prompt
  let rawMessages = body.messages;
  if (Array.isArray(rawMessages) && rawMessages.length > 0 && attachments.length > 0) {
    const defaultPrompt =
      liveMode === 'camera'
        ? 'Look at my current live camera view and tell me what you observe or the next clear step.'
        : liveMode === 'screen'
          ? 'Look at my current shared screen and tell me what you observe or how to proceed.'
          : 'Please analyze the attached files.';
    rawMessages = rawMessages.map((m, idx) => {
      if (
        idx === (rawMessages as unknown[]).length - 1 &&
        m &&
        typeof m === 'object' &&
        (m as { role?: unknown }).role === 'user' &&
        typeof (m as { content?: unknown }).content === 'string' &&
        !(m as { content: string }).content.trim()
      ) {
        return { ...(m as object), content: defaultPrompt };
      }
      return m;
    });
  }

  const validation = sanitizeMessages(rawMessages);
  if (!validation.ok) {
    res.status(400).json({
      error: getFriendlyServerError(lang, validation.code),
      code: validation.code,
    });
    return;
  }

  const limitCheck = rateLimiter.checkAndConsume(deviceId, ip);
  if (!limitCheck.allowed) {
    res.status(429).json({
      error: getFriendlyServerError(lang, 'RATE_LIMIT'),
      code: 'RATE_LIMIT',
      used: limitCheck.used,
      limit: limitCheck.limit,
    });
    return;
  }

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const lastUserText =
    [...validation.messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  const isAnimTurn = mode === 'chat' && !intelligence?.voiceCall && isAnimationRequest(lastUserText);
  const effectiveIntelligenceMode = isAnimTurn ? 'ultra' : body.intelligenceMode;

  const modePolicy = getModePolicy(normalizeIntelligenceMode(effectiveIntelligenceMode));
  const effectiveTimeoutMs = Math.max(REQUEST_TIMEOUT_MS, modePolicy.timeoutMs);

  const abortController = new AbortController();
  let timedOut = false;

  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    abortController.abort();
  }, effectiveTimeoutMs);

  const handleClose = () => {
    if (!res.writableFinished) {
      abortController.abort();
    }
  };
  res.on('close', handleClose);

  let anyDeltaEmitted = false;
  let emittedToolLabel = false;

  try {
    if (normalizeIntelligenceMode(effectiveIntelligenceMode) === 'ultra' && !res.writableEnded) {
      emittedToolLabel = true;
      res.write(`event: tool\ndata: ${JSON.stringify({ label: 'Deep reasoning…' })}\n\n`);
    }

    await orchestrateChatTurn({
      userKey: `${deviceId}:${ip}`,
      intelligenceMode: effectiveIntelligenceMode,
      messages: validation.messages,
      attachments,
      lang,
      newsRegion,
      liveMode,
      mode,
      homeworkLevel,
      homeworkStyle,
      homeworkSubject,
      enabledConnectors,
      connectorCreds,
      enabledSkills,
      intelligence,
      signal: abortController.signal,
      onDelta: (delta) => {
        if (!res.writableEnded && !abortController.signal.aborted) {
          if (delta) anyDeltaEmitted = true;
          res.write(`data: ${JSON.stringify({ delta })}\n\n`);
        }
      },
      onToolUse: (label) => {
        if (!res.writableEnded && !abortController.signal.aborted) {
          emittedToolLabel = true;
          res.write(`event: tool\ndata: ${JSON.stringify({ label })}\n\n`);
        }
      },
      onSources: (sources) => {
        if (!res.writableEnded && !abortController.signal.aborted) {
          res.write(`event: sources\ndata: ${JSON.stringify({ sources })}\n\n`);
        }
      },
      onMeta: (meta) => {
        if (!res.writableEnded && !abortController.signal.aborted) {
          res.write(`event: meta\ndata: ${JSON.stringify(meta)}\n\n`);
        }
      },
    });

    if (!res.writableEnded) {
      if (timedOut) {
        res.write(
          `event: error\ndata: ${JSON.stringify({
            error: getFriendlyServerError(lang, 'TIMEOUT'),
            code: 'TIMEOUT',
          })}\n\n`,
        );
      } else if (!abortController.signal.aborted) {
        res.write('data: [DONE]\n\n');
      }
      res.end();
    }
  } catch (err) {
    if (abortController.signal.aborted && !timedOut) {
      if (!res.writableEnded) {
        res.end();
      }
      return;
    }

    // Skip pointless recovery retries when the server Gemini API key is missing or rejected.
    const isKeyConfigError = isMissingGeminiKeyError(err) || isInvalidGeminiKeyError(err);

    // Automatic lightweight recovery pass if a heavy/Max Ultra call failed before emitting any tokens
    if (!isKeyConfigError && !anyDeltaEmitted && !timedOut && !abortController.signal.aborted && !res.writableEnded) {
      try {
        if (!emittedToolLabel || effectiveIntelligenceMode !== 'fast') {
          res.write(
            `event: tool\ndata: ${JSON.stringify({ label: 'Retrying on a faster lane…' })}\n\n`,
          );
        }
        await orchestrateChatTurn({
          userKey: `${deviceId}:${ip}`,
          intelligenceMode: 'fast',
          messages: validation.messages.slice(-6),
          attachments: [],
          lang,
          newsRegion,
          liveMode,
          mode,
          homeworkLevel,
          homeworkStyle,
          homeworkSubject,
          enabledConnectors: ['web_search'],
          connectorCreds: {},
          enabledSkills: [],
          intelligence,
          signal: abortController.signal,
          onDelta: (delta) => {
            if (!res.writableEnded && !abortController.signal.aborted) {
              if (delta) anyDeltaEmitted = true;
              res.write(`data: ${JSON.stringify({ delta })}\n\n`);
            }
          },
          onToolUse: (label) => {
            if (!res.writableEnded && !abortController.signal.aborted) {
              res.write(`event: tool\ndata: ${JSON.stringify({ label })}\n\n`);
            }
          },
          onSources: (sources) => {
            if (!res.writableEnded && !abortController.signal.aborted) {
              res.write(`event: sources\ndata: ${JSON.stringify({ sources })}\n\n`);
            }
          },
          onMeta: (meta) => {
            if (!res.writableEnded && !abortController.signal.aborted) {
              res.write(`event: meta\ndata: ${JSON.stringify(meta)}\n\n`);
            }
          },
        });
        if (anyDeltaEmitted && !res.writableEnded) {
          res.write('data: [DONE]\n\n');
          res.end();
          return;
        }
      } catch (recoveryErr) {
        console.error('[chat] Recovery pass failed:', recoveryErr);
      }
    }

    const code = timedOut
      ? 'TIMEOUT'
      : isMissingGeminiKeyError(err)
        ? 'SERVER_KEY_MISSING'
        : isInvalidGeminiKeyError(err)
          ? 'INVALID_API_KEY'
          : isQuotaOrRateError(err)
            ? 'QUOTA'
            : 'UPSTREAM_ERROR';

    console.error('[chat] Stream error:', err);
    if (!res.writableEnded) {
      if (!anyDeltaEmitted) {
        const calmFallback = getFriendlyServerError(lang, code);
        res.write(`data: ${JSON.stringify({ delta: calmFallback })}\n\n`);
        res.write('data: [DONE]\n\n');
      } else {
        res.write(
          `event: error\ndata: ${JSON.stringify({
            error: getFriendlyServerError(lang, code),
            code,
          })}\n\n`,
        );
      }
      res.end();
    }
  } finally {
    clearTimeout(timeoutHandle);
    res.off('close', handleClose);
  }
});
