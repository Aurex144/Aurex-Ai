import { Router } from 'express';
import { synthesizeSpeechWav } from '../lib/gemini.ts';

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
  } catch {
    // Signal client voice layer to fall back immediately to browser speechSynthesis without network errors
    res.setHeader('X-TTS-Fallback', 'browser');
    res.status(204).end();
  }
});
