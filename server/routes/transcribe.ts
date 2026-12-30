import { Router } from 'express';
import { transcribeAudioText } from '../lib/gemini.ts';

export const transcribeRouter = Router();

const MAX_AUDIO_BASE64_CHARS = 8_000_000; // ~6 MB binary audio

transcribeRouter.post('/', async (req, res) => {
  const body = (req.body ?? {}) as {
    audioBase64?: unknown;
    mimeType?: unknown;
    lang?: unknown;
  };

  const rawAudio = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
  const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim() : 'audio/webm';
  const rawLang = typeof body.lang === 'string' ? body.lang.trim() : 'en-US';

  if (!rawAudio || rawAudio.length < 200 || rawAudio.length > MAX_AUDIO_BASE64_CHARS) {
    res.status(400).json({ error: 'Invalid audio payload.' });
    return;
  }

  // Strip optional data URL prefix
  const commaIdx = rawAudio.indexOf(',');
  const base64Data = rawAudio.startsWith('data:') && commaIdx >= 0 ? rawAudio.slice(commaIdx + 1) : rawAudio;

  try {
    const text = await transcribeAudioText(base64Data, rawMime, rawLang || 'en-US');
    res.status(200).json({ text });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = Number((err as { status?: unknown })?.status);
    if (status === 429 || /429|rate limit|quota/i.test(msg)) {
      res.status(429).json({
        error: 'Voice recognition quota reached temporarily. You can type below anytime.',
      });
      return;
    }
    console.error('[transcribe] Gemini transcription failed:', msg);
    res.status(502).json({ error: 'Could not transcribe audio right now.' });
  }
});
