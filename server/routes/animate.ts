import { GoogleGenAI } from '@google/genai';
import { Router, type Response } from 'express';
import {
  ANIMATION_LIBRARIES,
  buildAnimationDirectorInstruction,
  computeScenePlan,
  MAX_ANIMATION_DURATION_SEC,
  MIN_ANIMATION_DURATION_SEC,
  parseRequestedDurationSec,
} from '../lib/animationDirector.ts';

export const animateRouter = Router();

const MODEL_ID = 'gemini-3.5-flash-lite';
const DIRECTOR_MODEL_ID = 'gemini-helium';

let cachedClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const status = Number((err as { status?: unknown }).status);
  const code = String((err as { code?: unknown }).code ?? '');
  const msg = String((err as { message?: unknown }).message ?? '');
  return (
    status === 429 ||
    code === 'RESOURCE_EXHAUSTED' ||
    /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)
  );
}

function sendError(res: Response, err: unknown, fallbackMessage: string): void {
  if (isRateLimitError(err)) {
    res.status(429).json({
      error: 'AUREX is taking a short breather because usage is busy right now. Please try again in a minute.',
    });
    return;
  }
  const msg = err instanceof Error ? err.message : fallbackMessage;
  console.error('[animate-route]', msg);
  res.status(500).json({ error: fallbackMessage });
}

function parseJsonSafe<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

/** POST /api/animate/generate — Generate initial cinematic 2D scene spec JSON (10s–600s). */
animateRouter.post('/generate', async (req, res) => {
  try {
    const prompt = String(req.body?.prompt ?? '').trim();
    const classLevel = String(req.body?.classLevel ?? '9-10');
    const quality = String(req.body?.quality ?? 'max_ultra');
    const requested = Number(req.body?.targetDurationSec);
    const targetDurationSec = Number.isFinite(requested)
      ? Math.max(MIN_ANIMATION_DURATION_SEC, Math.min(MAX_ANIMATION_DURATION_SEC, Math.round(requested)))
      : parseRequestedDurationSec(prompt);
    const plan = computeScenePlan(targetDurationSec);
    const motionKnowledge = String(req.body?.motionKnowledge ?? '');
    const lessons = Array.isArray(req.body?.lessons)
      ? req.body.lessons.slice(0, 10).map((l: unknown) => String(l))
      : [];

    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const ai = getAiClient();
    const lessonsBlock = lessons.length
      ? `\n\nSaved style lessons to apply:\n${lessons.map((l: string) => `- ${l}`).join('\n')}`
      : '';

    const systemInstruction = [
      `You are the Premium 2D Animation Engine of AUREX (Quality: ${quality === 'fast' ? 'Fast' : 'Max Ultra'}) creating cinematic, illustrated 2D animated storytelling scenes on a 960x540 logical canvas.`,
      `Class level: ${classLevel}. Target total duration: EXACTLY ${plan.totalDurationSec} seconds across ${plan.sceneCount} seamless scenes.`,
      `Real libraries referenced in production architecture: ${ANIMATION_LIBRARIES.join(', ')}.`,
      `Motion design principles: ${motionKnowledge}`,
      'CRITICAL: NEVER create subtitle-only or plain text-on-background slides. Every scene MUST include `sceneTheme` (one of: "nature", "water_cycle", "space", "science", "ocean", "city", "story") matching the topic visually, `cameraMotion` (one of: "push_in", "pan_right", "pan_left", "pull_out"), a short punchy `title` (3-6 words), concise `narration` (under 14 words), `durationSec`, `backgroundColor`, `accentColor`, and `elements` (compact headline/badge/shape entries).',
      'Strict rules: max 5 hex colours across palette + all scenes + elements; text-to-background contrast >= 4.5:1; never use "linear" easing (use "spring", "easeOutCubic", "easeInOutCubic", "easeOutBack", or "easeOutQuart"); set anticipation:true when move distance >= 120px.',
      'Return ONLY valid JSON matching the AnimateSpec schema: { title, classLevel, targetDurationSec, palette, scenes: [{ id, title, sceneTheme, cameraMotion, durationSec, backgroundColor, accentColor, narration, elements }] }.',
    ].join(' ');

    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      system_instruction: systemInstruction,
      input: `Create a ${plan.totalDurationSec}-second ${plan.sceneCount}-scene cinematic illustrated 2D animation spec for: "${prompt}".${lessonsBlock}`,
      response_format: { type: 'text', mime_type: 'application/json' },
      generation_config: {
        thinking_level: 'low',
        max_output_tokens: 2048,
      },
      store: false,
    });

    const spec = parseJsonSafe<Record<string, unknown> | null>(interaction.output_text, null);
    if (!spec || !Array.isArray(spec.scenes) || spec.scenes.length === 0) {
      res.status(502).json({ error: 'Could not generate a valid animation spec.' });
      return;
    }
    res.json({ spec, plan, libraries: ANIMATION_LIBRARIES, quality: quality === 'fast' ? 'fast' : 'max_ultra' });
  } catch (err) {
    sendError(res, err, 'Could not design the animation right now.');
  }
});

/** POST /api/animate/blueprint — Generate a full 6-section Max Ultra cinematic animation direction plan. */
animateRouter.post('/blueprint', async (req, res) => {
  try {
    const prompt = String(req.body?.prompt ?? '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }
    const requested = Number(req.body?.targetDurationSec);
    const durationSec = Number.isFinite(requested)
      ? Math.max(MIN_ANIMATION_DURATION_SEC, Math.min(MAX_ANIMATION_DURATION_SEC, Math.round(requested)))
      : parseRequestedDurationSec(prompt);
    const plan = computeScenePlan(durationSec);
    const ai = getAiClient();

    const interaction = await ai.interactions.create({
      model: DIRECTOR_MODEL_ID,
      system_instruction: buildAnimationDirectorInstruction(`${prompt} (${durationSec} seconds)`),
      input: prompt,
      generation_config: { thinking_level: 'high', max_output_tokens: 6144 },
      store: false,
    });

    const blueprint = (interaction.output_text ?? '').trim();
    if (!blueprint) {
      res.status(502).json({ error: 'Could not generate the animation blueprint.' });
      return;
    }
    res.json({ blueprint, plan, libraries: ANIMATION_LIBRARIES, quality: 'max_ultra' });
  } catch (err) {
    sendError(res, err, 'Could not generate the animation blueprint right now.');
  }
});

/** POST /api/animate/review — Vision rubric critique on 3 preview frames. */
animateRouter.post('/review', async (req, res) => {
  try {
    const frames = Array.isArray(req.body?.frames) ? req.body.frames.slice(0, 3) : [];
    const prompt = String(req.body?.prompt ?? '').trim();
    const classLevel = String(req.body?.classLevel ?? '9-10');

    const imageBlocks = frames
      .filter((f: unknown): f is string => typeof f === 'string' && f.startsWith('data:image/'))
      .map((dataUrl: string) => {
        const commaIdx = dataUrl.indexOf(',');
        const mimeMatch = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
        return {
          type: 'image' as const,
          mime_type: mimeMatch?.[1] ?? 'image/png',
          data: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '',
        };
      })
      .filter((b: { data: string }) => b.data.length > 0);

    if (imageBlocks.length === 0) {
      res.status(400).json({ error: 'Preview frames are required.' });
      return;
    }

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      system_instruction:
        'You are a strict motion-design reviewer. Inspect the 3 animation preview frames (opening, middle, closing) on this rubric: composition, colour harmony, readability, spacing, polish. Return JSON with: score (1-10 overall), scores ({ composition, colourHarmony, readability, spacing, polish }), fixes (array of EXACTLY 3 short concrete fixes), lessons (array of up to 2 short reusable style lessons WITHOUT any names or personal info).',
      input: [
        ...imageBlocks,
        {
          type: 'text' as const,
          text: `Topic: "${prompt}". Class level: ${classLevel}. Score these 3 frames from 1 to 10 and list 3 short fixes + up to 2 reusable style lessons.`,
        },
      ],
      response_format: { type: 'text', mime_type: 'application/json' },
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const parsed = parseJsonSafe<{
      score?: number;
      scores?: Record<string, number>;
      fixes?: string[];
      lessons?: string[];
    }>(interaction.output_text, {});

    const clampScore = (v: unknown, fallback: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(1, Math.min(10, Math.round(n * 10) / 10)) : fallback;
    };

    res.json({
      review: {
        score: clampScore(parsed.score, 7),
        scores: {
          composition: clampScore(parsed.scores?.composition, 7),
          colourHarmony: clampScore(parsed.scores?.colourHarmony, 7),
          readability: clampScore(parsed.scores?.readability, 7),
          spacing: clampScore(parsed.scores?.spacing, 7),
          polish: clampScore(parsed.scores?.polish, 7),
        },
        fixes: Array.isArray(parsed.fixes)
          ? parsed.fixes.slice(0, 3).map((x) => String(x))
          : [],
        lessons: Array.isArray(parsed.lessons)
          ? parsed.lessons.slice(0, 2).map((x) => String(x))
          : [],
      },
    });
  } catch (err) {
    sendError(res, err, 'Visual review is temporarily unavailable.');
  }
});

/** POST /api/animate/factcheck — Verify lesson facts for chosen class level. */
animateRouter.post('/factcheck', async (req, res) => {
  try {
    const classLevel = String(req.body?.classLevel ?? '9-10');
    const scenes = Array.isArray(req.body?.scenes) ? req.body.scenes : [];
    const summaryText = scenes
      .map(
        (s: { narration?: string; elements?: Array<{ text?: string }> }, idx: number) =>
          `Scene ${idx + 1}: Narration="${String(s?.narration ?? '')}" OnScreen="${(s?.elements ?? [])
            .map((e) => e?.text ?? '')
            .filter(Boolean)
            .join(' | ')}"`,
      )
      .join('\n');

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      system_instruction: `You are a careful school curriculum fact checker for class level ${classLevel}. Verify every factual claim. Flag anything inaccurate, overly certain, or misleading for this class level. Return ONLY JSON: { ok: boolean, flaggedClaims: [{ sceneIndex: number, claim: string, suggestion: string }], revisedNarrations: [{ sceneIndex: number, narration: string }] }. Use 0-based sceneIndex.`,
      input: `Check these lesson animation scenes for accuracy:\n${summaryText}`,
      response_format: { type: 'text', mime_type: 'application/json' },
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const parsed = parseJsonSafe<{
      ok?: boolean;
      flaggedClaims?: Array<{ sceneIndex: number; claim: string; suggestion: string }>;
      revisedNarrations?: Array<{ sceneIndex: number; narration: string }>;
    }>(interaction.output_text, { ok: true, flaggedClaims: [], revisedNarrations: [] });

    res.json({
      factCheck: {
        ok: Boolean(parsed.ok ?? (parsed.flaggedClaims?.length ?? 0) === 0),
        flaggedClaims: Array.isArray(parsed.flaggedClaims) ? parsed.flaggedClaims : [],
        revisedNarrations: Array.isArray(parsed.revisedNarrations) ? parsed.revisedNarrations : [],
      },
    });
  } catch (err) {
    sendError(res, err, 'Fact check is temporarily unavailable.');
  }
});

/** POST /api/animate/revise — Revise scene spec based on code checks, vision fixes, and facts. */
animateRouter.post('/revise', async (req, res) => {
  try {
    const spec = req.body?.spec;
    const issues = Array.isArray(req.body?.issues) ? req.body.issues : [];
    const fixes = Array.isArray(req.body?.fixes) ? req.body.fixes : [];
    const factFlags = Array.isArray(req.body?.factFlags) ? req.body.factFlags : [];
    const motionKnowledge = String(req.body?.motionKnowledge ?? '');

    if (!spec) {
      res.status(400).json({ error: 'Spec is required.' });
      return;
    }

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      system_instruction: [
        'You are AUREX Motion Director refining an existing 960x540 AnimateSpec JSON.',
        'Fix every listed code check issue, apply the 3 visual fixes, and soften/correct every flagged factual claim.',
        'Keep max 5 hex colours, contrast >= 4.5:1, zero linear easing, anticipation:true on large moves, concise narration matching scene duration.',
        `Motion craft reminders: ${motionKnowledge}`,
        'Return ONLY valid JSON for the updated AnimateSpec.',
      ].join(' '),
      input: JSON.stringify({ currentSpec: spec, codeIssues: issues, visualFixes: fixes, factFlags }),
      response_format: { type: 'text', mime_type: 'application/json' },
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const revised = parseJsonSafe<Record<string, unknown> | null>(interaction.output_text, null);
    if (!revised || !Array.isArray(revised.scenes) || revised.scenes.length === 0) {
      res.status(502).json({ error: 'Could not revise animation spec.' });
      return;
    }
    res.json({ spec: revised });
  } catch (err) {
    sendError(res, err, 'Could not refine the animation right now.');
  }
});

/**
 * POST /api/animate/web-lessons — Optional Google Search grounded summary of
 * 3 trending motion-design style lessons (text only; never fetches/runs code).
 */
animateRouter.post('/web-lessons', async (_req, res) => {
  try {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      system_instruction:
        'Summarize exactly 3 short, practical, modern 2D educational motion-design style lessons (one crisp sentence each, under 140 chars). Plain text only, zero code, zero URLs, zero personal names.',
      input:
        'What are 3 trending modern motion-design style techniques in educational explainer animations right now (e.g., kinetic typography, easing curves, color rhythm, visual pacing)? Return 3 short bullet lines.',
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const text = interaction.output_text ?? '';
    const bullets = text
      .split('\n')
      .map((line) => line.replace(/^[\s\-*•\d.)]+/, '').trim())
      .filter((line) => line.length >= 12)
      .slice(0, 3);

    const sources: Array<{ url: string; title?: string }> = [];
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url) {
                sources.push({ url: ann.url, title: ann.title });
              }
            }
          }
        }
      }
    }

    res.json({ lessons: bullets, sources: sources.slice(0, 5) });
  } catch (err) {
    sendError(res, err, 'Could not refresh motion style notes right now.');
  }
});
