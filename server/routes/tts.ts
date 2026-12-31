import { Router } from 'express';
import {
  isInvalidGeminiKeyError,
  isMissingGeminiKeyError,
  synthesizeSpeechWav,
} from '../lib/gemini.ts';

export const ttsRouter = Router();

ttsRouter.get('/', async (req, res) => {
  const rawText = typeof req.query.text === 'string' ? req.query.text.trim() : '';
  const rawLang = typeof req.query.lang === 'string' ? req.query.lang.trim() : 'en-US';

  if (!rawText || rawText.length > 750) {
    res.status(400).json({ error: 'Invalid TTS text.' });
    return;
  }

  try {
    const wavBuffer = await synthesizeSpeechWav(rawText, rawLang || 'en-US');
    res.status(200);
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Length', String(wavBuffer.length));
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(wavBuffer);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const typed = err as { status?: number; retryAfterMs?: number };
    const isRateLimit = typed?.status === 429 || /429|rate limit|quota/i.test(msg);
    if (isRateLimit) {
      const retryAfterMs =
        typeof typed.retryAfterMs === 'number' && typed.retryAfterMs > 0
          ? typed.retryAfterMs
          : 60_000;
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil(retryAfterMs / 1000))));
      res.status(429).json({
        error: msg || 'Gemini voice quota reached right now. Please try again later.',
        retryAfterMs,
      });
      return;
    }
    if (isMissingGeminiKeyError(err)) {
      res.status(503).json({
        error: 'Gemini voice is unavailable until GEMINI_API_KEY is set on the server.',
        code: 'SERVER_KEY_MISSING',
      });
      return;
    }
    if (isInvalidGeminiKeyError(err)) {
      res.status(502).json({
        error: 'Gemini voice key was rejected by Google. Check GEMINI_API_KEY in hosting settings.',
        code: 'INVALID_API_KEY',
      });
      return;
    }
    console.error('[tts] Gemini TTS failed:', msg);
    res.status(502).json({ error: 'Gemini voice is temporarily unavailable.' });
  }
});
