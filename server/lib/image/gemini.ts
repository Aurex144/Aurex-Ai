import type { GoogleGenAI } from '@google/genai';
import { IMAGE_MODEL_NAME } from '../../../config/limits.ts';
import type { ImageAspect } from '../../prompts/image-prompt.ts';

export interface GeneratedProviderImage {
  mime: string;
  data: string; // base64 without data: prefix
}

function extractImageFromInteraction(interaction: unknown): GeneratedProviderImage | null {
  if (!interaction || typeof interaction !== 'object') return null;
  const obj = interaction as {
    output_image?: { data?: string; mime_type?: string } | null;
    outputs?: Array<{ type?: string; data?: string; mime_type?: string }>;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; data?: string; mime_type?: string }>;
    }>;
  };

  if (obj.output_image?.data) {
    return {
      mime: obj.output_image.mime_type || 'image/png',
      data: obj.output_image.data,
    };
  }

  if (Array.isArray(obj.outputs)) {
    for (const item of obj.outputs) {
      if (item?.type === 'image' && typeof item.data === 'string' && item.data.length > 0) {
        return {
          mime: item.mime_type || 'image/png',
          data: item.data,
        };
      }
    }
  }

  if (Array.isArray(obj.steps)) {
    for (const step of obj.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block?.type === 'image' && typeof block.data === 'string' && block.data.length > 0) {
            return {
              mime: block.mime_type || 'image/png',
              data: block.data,
            };
          }
        }
      }
    }
  }

  return null;
}

export async function generateWithGeminiImage(params: {
  ai: GoogleGenAI;
  prompt: string;
  aspect: ImageAspect;
  signal: AbortSignal;
}): Promise<GeneratedProviderImage> {
  const interaction = await params.ai.interactions.create(
    {
      model: IMAGE_MODEL_NAME,
      input: params.prompt,
      response_format: {
        type: 'image',
        aspect_ratio: params.aspect,
      },
      store: false,
    } as unknown as Parameters<typeof params.ai.interactions.create>[0],
    {
      signal: params.signal,
      retries: { strategy: 'none' },
    } as Parameters<typeof params.ai.interactions.create>[1],
  );

  const img = extractImageFromInteraction(interaction);
  if (!img?.data) {
    throw new Error('Gemini image model returned no image data.');
  }
  return img;
}
