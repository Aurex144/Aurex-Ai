import { Router } from 'express';
import {
  IMAGE_PROMPT_MAX_CHARS,
  IMAGE_TIMEOUT_MS,
} from '../../config/limits.ts';
import {
  generateImageWithCascade,
  getImageGeminiClient,
} from '../lib/image/index.ts';
import {
  getFriendlyServerError,
  imageRateLimiter,
  type SupportedLang,
} from '../lib/limits.ts';
import {
  refineAndModerateImagePrompt,
  type ImageAspect,
  type ImageStyle,
} from '../prompts/image-prompt.ts';

export const imageRouter = Router();

const VALID_ASPECTS = new Set<ImageAspect>(['16:9', '1:1', '9:16']);
const VALID_STYLES = new Set<ImageStyle>(['cartoon', 'flat', 'doodle', 'minimal']);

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

function normalizeAspect(raw: unknown): ImageAspect | null {
  if (typeof raw === 'string' && VALID_ASPECTS.has(raw as ImageAspect)) {
    return raw as ImageAspect;
  }
  return null;
}

function normalizeStyle(raw: unknown): ImageStyle | null {
  if (typeof raw === 'string' && VALID_STYLES.has(raw as ImageStyle)) {
    return raw as ImageStyle;
  }
  return null;
}

function getClientIp(req: { ip?: string; socket?: { remoteAddress?: string } }): string {
  return req.ip || req.socket?.remoteAddress || 'unknown-ip';
}

imageRouter.post('/', async (req, res) => {
  const body = (req.body ?? {}) as {
    deviceId?: unknown;
    lang?: unknown;
    prompt?: unknown;
    aspect?: unknown;
    style?: unknown;
  };

  const lang = normalizeLang(body.lang);
  const deviceId = normalizeDeviceId(body.deviceId);
  const ip = getClientIp(req);

  if (typeof body.prompt !== 'string') {
    res.status(400).json({
      error: getFriendlyServerError(lang, 'IMAGE_INVALID_REQUEST'),
      code: 'IMAGE_INVALID_REQUEST',
    });
    return;
  }

  const rawPrompt = body.prompt.trim();
  if (!rawPrompt) {
    res.status(400).json({
      error: getFriendlyServerError(lang, 'IMAGE_INVALID_REQUEST'),
      code: 'IMAGE_INVALID_REQUEST',
    });
    return;
  }

  if (rawPrompt.length > IMAGE_PROMPT_MAX_CHARS) {
    res.status(400).json({
      error: getFriendlyServerError(lang, 'IMAGE_PROMPT_TOO_LONG'),
      code: 'IMAGE_PROMPT_TOO_LONG',
    });
    return;
  }

  const aspect = body.aspect === undefined ? '16:9' : normalizeAspect(body.aspect);
  const style = body.style === undefined ? 'cartoon' : normalizeStyle(body.style);
  if (!aspect || !style) {
    res.status(400).json({
      error: getFriendlyServerError(lang, 'IMAGE_INVALID_REQUEST'),
      code: 'IMAGE_INVALID_REQUEST',
    });
    return;
  }

  // Peek rate limit first without consuming so policy refusals are NOT counted
  const preCheck = imageRateLimiter.checkOnly(deviceId, ip);
  if (!preCheck.allowed) {
    res.status(429).json({
      error: getFriendlyServerError(lang, 'IMAGE_RATE_LIMIT'),
      code: 'IMAGE_RATE_LIMIT',
      used: preCheck.used,
      limit: preCheck.limit,
    });
    return;
  }

  const abortController = new AbortController();
  let timedOut = false;
  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    abortController.abort();
  }, IMAGE_TIMEOUT_MS);

  const handleClose = () => {
    if (!res.writableFinished) {
      abortController.abort();
    }
  };
  res.on('close', handleClose);

  try {
    const ai = getImageGeminiClient();
    const refined = await refineAndModerateImagePrompt({
      ai,
      rawPrompt,
      style,
      lang,
      signal: abortController.signal,
    });

    if (!refined.allowed) {
      res.status(200).json({
        refused: true,
        message: refined.refusalMessage,
        used: preCheck.used,
        limit: preCheck.limit,
      });
      return;
    }

    const limitCheck = imageRateLimiter.checkAndConsume(deviceId, ip);
    if (!limitCheck.allowed) {
      res.status(429).json({
        error: getFriendlyServerError(lang, 'IMAGE_RATE_LIMIT'),
        code: 'IMAGE_RATE_LIMIT',
        used: limitCheck.used,
        limit: limitCheck.limit,
      });
      return;
    }

    const result = await generateImageWithCascade({
      prompt: refined.prompt,
      aspect,
      style,
      signal: abortController.signal,
    });

    if (!res.writableEnded && !abortController.signal.aborted) {
      res.status(200).json({
        refused: false,
        provider: result.provider,
        mime: result.mime,
        data: result.data,
        prompt: result.prompt,
        aspect,
        style,
        fallbackFromGemini: result.fallbackFromGemini,
        used: limitCheck.used,
        limit: limitCheck.limit,
      });
    }
  } catch (err) {
    if (abortController.signal.aborted && !timedOut) {
      return;
    }
    console.error('[image] Generation failed:', err);
    if (!res.writableEnded) {
      const code = timedOut ? 'TIMEOUT' : 'IMAGE_FAILED';
      res.status(timedOut ? 504 : 502).json({
        error: getFriendlyServerError(lang, code),
        code,
      });
    }
  } finally {
    clearTimeout(timeoutHandle);
    res.off('close', handleClose);
  }
});
