import type { GoogleGenAI } from '@google/genai';
import { MODEL_NAME } from '../../../config/limits.ts';
import type { ImageAspect, ImageStyle } from '../../prompts/image-prompt.ts';
import { ASPECT_VIEWBOX_MAP, buildSvgArtistSystemPrompt } from '../../prompts/svg-artist.ts';
import type { GeneratedProviderImage } from './gemini.ts';
import { sanitizeSvg } from './sanitize.ts';

function extractTextFromInteraction(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';
  const obj = interaction as {
    outputs?: Array<{ type?: string; text?: string }>;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };

  if (Array.isArray(obj.outputs)) {
    const texts = obj.outputs
      .filter((o) => o?.type === 'text' && typeof o.text === 'string')
      .map((o) => o.text!);
    if (texts.length > 0) return texts.join('\n').trim();
  }

  if (Array.isArray(obj.steps)) {
    const chunks: string[] = [];
    for (const step of obj.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block?.type === 'text' && typeof block.text === 'string') {
            chunks.push(block.text);
          }
        }
      }
    }
    if (chunks.length > 0) return chunks.join('\n').trim();
  }

  return '';
}

export async function generateWithSvgArtist(params: {
  ai: GoogleGenAI;
  prompt: string;
  aspect: ImageAspect;
  style: ImageStyle;
  signal: AbortSignal;
}): Promise<GeneratedProviderImage> {
  const systemInstruction = buildSvgArtistSystemPrompt(params.aspect, params.style);
  const viewBox = ASPECT_VIEWBOX_MAP[params.aspect] ?? ASPECT_VIEWBOX_MAP['16:9'];

  const callTextModel = async (
    input: string | Array<Record<string, unknown>>,
  ): Promise<string> => {
    const interaction = await params.ai.interactions.create(
      {
        model: MODEL_NAME,
        input,
        system_instruction: systemInstruction,
        generation_config: {
          max_output_tokens: 4096,
          temperature: 0.45,
        },
        store: false,
      } as unknown as Parameters<typeof params.ai.interactions.create>[0],
      {
        signal: params.signal,
        retries: { strategy: 'none' },
      } as Parameters<typeof params.ai.interactions.create>[1],
    );
    return extractTextFromInteraction(interaction);
  };

  const firstRaw = await callTextModel(`Draw: ${params.prompt}`);
  try {
    const cleanSvg = sanitizeSvg(firstRaw, params.aspect);
    return {
      mime: 'image/svg+xml',
      data: Buffer.from(cleanSvg, 'utf8').toString('base64'),
    };
  } catch {
    if (params.signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    // Retry once asking Gemini to fix the SVG so it is valid XML under 25KB
    const retryRaw = await callTextModel([
      { type: 'user_input', content: [{ type: 'text', text: `Draw: ${params.prompt}` }] },
      { type: 'model_output', content: [{ type: 'text', text: firstRaw.slice(0, 8000) }] },
      {
        type: 'user_input',
        content: [
          {
            type: 'text',
            text: `Fix the SVG so it is valid XML with viewBox="${viewBox}", strictly under 25KB, uses only standard vector elements (<g>, <defs>, <linearGradient>, <path>, <rect>, <circle>, <ellipse>, <polygon>), and outputs ONLY the raw <svg>...</svg> element.`,
          },
        ],
      },
    ]);
    const cleanSvg = sanitizeSvg(retryRaw, params.aspect);
    return {
      mime: 'image/svg+xml',
      data: Buffer.from(cleanSvg, 'utf8').toString('base64'),
    };
  }
}
