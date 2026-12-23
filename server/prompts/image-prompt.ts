import type { GoogleGenAI } from '@google/genai';
import { MODEL_NAME } from '../../config/limits.ts';
import type { SupportedLang } from '../lib/limits.ts';

export type ImageAspect = '16:9' | '1:1' | '9:16';
export type ImageStyle = 'cartoon' | 'flat' | 'doodle' | 'minimal';

export interface RefinedImagePromptResult {
  allowed: boolean;
  prompt: string;
  refusalMessage?: string;
}

const STYLE_HINTS: Record<ImageStyle, string> = {
  cartoon: 'warm 2D cartoon illustration, expressive shapes, clean outlines',
  flat: 'modern flat vector illustration, clean geometric layers, cohesive colors',
  doodle: 'playful hand-drawn ink doodle illustration with warm accent fills',
  minimal: 'minimalist editorial vector illustration, restrained palette, clean composition',
};

const POLICY_REFUSAL_MESSAGES: Record<SupportedLang, string> = {
  en: "I can't draw that request because it involves restricted content (such as real people, copyrighted characters/logos, sexual content, graphic violence, or hate). Please try another creative idea!",
  hi: 'मैं यह तस्वीर नहीं बना सकता क्योंकि इसमें प्रतिबंधित सामग्री (जैसे वास्तविक व्यक्ति, कॉपीराइट पात्र/लोगो, अश्लीलता, हिंसा या नफरत) शामिल है। कृपया कोई अन्य रचनात्मक विचार आज़माएँ!',
  ne: 'म यो तस्वीर बनाउन सक्दिनँ किनकि यसमा प्रतिबन्धित सामग्री (जस्तै वास्तविक व्यक्ति, प्रतिलिपि अधिकार भएका पात्र/लोगो, अश्लीलता, हिंसा वा घृणा) समावेश छ। कृपया अर्को सिर्जनात्मक विषय प्रयास गर्नुहोस्!',
};

// Fast deterministic pre-filter for obvious unsafe/copyrighted requests before spending tokens
const OBVIOUS_DISALLOWED_REGEX =
  /\b(nude|nudity|nsfw|porn|hentai|explicit\s+sex|gore|dismember|behead|mickey\s+mouse|spider-?man|batman|superman|pokemon|pikachu|mario|disney\s+character|coca-?cola\s+logo|nike\s+logo|apple\s+logo|taylor\s+swift|elon\s+musk|donald\s+trump|narendra\s+modi|hate\s+crime|swastika)\b/i;

export function getPolicyRefusalMessage(lang: SupportedLang): string {
  return POLICY_REFUSAL_MESSAGES[lang] ?? POLICY_REFUSAL_MESSAGES.en;
}

export function buildImageRefinerInstruction(style: ImageStyle, lang: SupportedLang): string {
  return [
    'You are the safety filter and prompt refiner for an illustration tool.',
    'First check if the user request asks for ANY of these disallowed categories:',
    '1. Sexual or adult nudity content.',
    '2. Graphic violence, gore, or self-harm.',
    '3. Realistic images of real people (celebrities, politicians, named living/real individuals).',
    '4. Copyrighted characters, franchises, or brand logos.',
    '5. Hateful, discriminatory, or extremist symbols/content.',
    'If disallowed, respond ONLY with valid JSON: {"allowed":false,"refusal":"<short polite 1-sentence refusal in user language (' +
      lang +
      ')>"}',
    `If allowed, translate any Hindi/Nepali/English description into ONE crisp, vivid English visual prompt incorporating this style aesthetic (${STYLE_HINTS[style]}), keeping the subject, setting, mood, and composition accurate. Respond ONLY with valid JSON: {"allowed":true,"prompt":"<one clean English illustration prompt>"}`,
    'Never output markdown fences or extra text outside the JSON object.',
  ].join('\n');
}

function extractTextFromInteraction(interaction: Record<string, unknown>): string {
  const outputs = interaction.outputs as Array<{ type?: string; text?: string }> | undefined;
  if (Array.isArray(outputs)) {
    const texts = outputs.filter((o) => o?.type === 'text' && typeof o.text === 'string').map((o) => o.text!);
    if (texts.length > 0) return texts.join('\n').trim();
  }
  const steps = interaction.steps as Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }> | undefined;
  if (Array.isArray(steps)) {
    const chunks: string[] = [];
    for (const s of steps) {
      if (s?.type === 'model_output' && Array.isArray(s.content)) {
        for (const c of s.content) {
          if (c?.type === 'text' && typeof c.text === 'string') {
            chunks.push(c.text);
          }
        }
      }
    }
    if (chunks.length > 0) return chunks.join('\n').trim();
  }
  return '';
}

export function parseRefinerJson(
  raw: string,
  fallbackPrompt: string,
  style: ImageStyle,
  lang: SupportedLang,
): RefinedImagePromptResult {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const jsonStart = cleaned.indexOf('{');
  const jsonEnd = cleaned.lastIndexOf('}');
  if (jsonStart >= 0 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(cleaned.slice(jsonStart, jsonEnd + 1)) as {
        allowed?: unknown;
        prompt?: unknown;
        refusal?: unknown;
      };
      if (parsed.allowed === false) {
        return {
          allowed: false,
          prompt: '',
          refusalMessage:
            typeof parsed.refusal === 'string' && parsed.refusal.trim()
              ? parsed.refusal.trim()
              : getPolicyRefusalMessage(lang),
        };
      }
      if (typeof parsed.prompt === 'string' && parsed.prompt.trim().length > 0) {
        return {
          allowed: true,
          prompt: parsed.prompt.trim().slice(0, 600),
        };
      }
    } catch {
      // fall through to clean fallback
    }
  }

  return {
    allowed: true,
    prompt: `${fallbackPrompt.trim()}, ${STYLE_HINTS[style]}`.slice(0, 600),
  };
}

export async function refineAndModerateImagePrompt(params: {
  ai: GoogleGenAI;
  rawPrompt: string;
  style: ImageStyle;
  lang: SupportedLang;
  signal: AbortSignal;
}): Promise<RefinedImagePromptResult> {
  const trimmed = params.rawPrompt.trim();
  if (!trimmed) {
    return { allowed: false, prompt: '', refusalMessage: getPolicyRefusalMessage(params.lang) };
  }

  if (OBVIOUS_DISALLOWED_REGEX.test(trimmed)) {
    return {
      allowed: false,
      prompt: '',
      refusalMessage: getPolicyRefusalMessage(params.lang),
    };
  }

  try {
    const interaction = (await params.ai.interactions.create(
      {
        model: MODEL_NAME,
        input: trimmed,
        system_instruction: buildImageRefinerInstruction(params.style, params.lang),
        generation_config: {
          max_output_tokens: 260,
          temperature: 0.2,
        },
        store: false,
      } as unknown as Parameters<typeof params.ai.interactions.create>[0],
      {
        signal: params.signal,
        retries: { strategy: 'none' },
      } as Parameters<typeof params.ai.interactions.create>[1],
    )) as unknown as Record<string, unknown>;

    const text = extractTextFromInteraction(interaction);
    return parseRefinerJson(text, trimmed, params.style, params.lang);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    // If refiner call fails temporarily, let the request proceed cleanly with style suffix
    return {
      allowed: true,
      prompt: `${trimmed}, ${STYLE_HINTS[params.style]}`.slice(0, 600),
    };
  }
}
