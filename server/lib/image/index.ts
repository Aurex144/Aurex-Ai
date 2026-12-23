import { GoogleGenAI } from '@google/genai';
import {
  IMAGE_PROVIDER_ORDER,
  PROVIDER_COOLDOWN_MINUTES,
} from '../../../config/limits.ts';
import type { ImageAspect, ImageStyle } from '../../prompts/image-prompt.ts';
import { generateWithGeminiImage, type GeneratedProviderImage } from './gemini.ts';
import { generateWithSvgArtist } from './svg.ts';

export type ImageProviderId = (typeof IMAGE_PROVIDER_ORDER)[number];

export interface CascadeImageResult {
  provider: ImageProviderId;
  mime: string;
  data: string;
  prompt: string;
  fallbackFromGemini: boolean;
}

export interface ProviderRunnerDeps {
  gemini: (params: {
    prompt: string;
    aspect: ImageAspect;
    signal: AbortSignal;
  }) => Promise<GeneratedProviderImage>;
  svg: (params: {
    prompt: string;
    aspect: ImageAspect;
    style: ImageStyle;
    signal: AbortSignal;
  }) => Promise<GeneratedProviderImage>;
}

const providerCooldownUntil = new Map<ImageProviderId, number>();
let cachedClient: GoogleGenAI | null = null;

export function getImageGeminiClient(): GoogleGenAI {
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

export function isQuotaOrAvailabilityError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { status?: number; statusCode?: number; code?: number | string; message?: string };
  const status = e.status ?? e.statusCode ?? (typeof e.code === 'number' ? e.code : undefined);
  if (status === 403 || status === 429 || status === 404) return true;
  const msg = String(e.message || '');
  return /403|429|quota|not available|limit:\s*0|resource_exhausted|permission|forbidden|not found|unsupported/i.test(
    msg,
  );
}

export class ProviderCooldownRegistry {
  private readonly cooldowns = new Map<ImageProviderId, number>();
  private readonly durationMs: number;

  constructor(cooldownMinutes = PROVIDER_COOLDOWN_MINUTES) {
    this.durationMs = cooldownMinutes * 60_000;
  }

  isCoolingDown(provider: ImageProviderId, now = Date.now()): boolean {
    const until = this.cooldowns.get(provider);
    if (!until) return false;
    if (now >= until) {
      this.cooldowns.delete(provider);
      return false;
    }
    return true;
  }

  markCooldown(provider: ImageProviderId, now = Date.now()): number {
    const until = now + this.durationMs;
    this.cooldowns.set(provider, until);
    return until;
  }

  clear(): void {
    this.cooldowns.clear();
  }
}

export const defaultProviderCooldowns = new ProviderCooldownRegistry(PROVIDER_COOLDOWN_MINUTES);

// Keep compatibility with module-level map inspection if needed
export function isProviderInCooldown(provider: ImageProviderId, now = Date.now()): boolean {
  const until = providerCooldownUntil.get(provider);
  if (until && now < until) return true;
  if (until && now >= until) providerCooldownUntil.delete(provider);
  return defaultProviderCooldowns.isCoolingDown(provider, now);
}

export function clearProviderCooldowns(): void {
  providerCooldownUntil.clear();
  defaultProviderCooldowns.clear();
}

export async function generateImageWithCascade(params: {
  prompt: string;
  aspect: ImageAspect;
  style: ImageStyle;
  signal: AbortSignal;
  cooldowns?: ProviderCooldownRegistry;
  now?: () => number;
  runners?: Partial<ProviderRunnerDeps>;
}): Promise<CascadeImageResult> {
  const cooldowns = params.cooldowns ?? defaultProviderCooldowns;
  const getNow = params.now ?? (() => Date.now());
  const defaultAi = params.runners?.gemini && params.runners?.svg ? null : getImageGeminiClient();

  const geminiRunner: ProviderRunnerDeps['gemini'] =
    params.runners?.gemini ??
    ((args) => generateWithGeminiImage({ ai: defaultAi!, ...args }));
  const svgRunner: ProviderRunnerDeps['svg'] =
    params.runners?.svg ??
    ((args) => generateWithSvgArtist({ ai: defaultAi!, ...args }));

  let geminiSkippedOrFailed = false;
  let lastError: unknown = null;

  for (const provider of IMAGE_PROVIDER_ORDER) {
    if (params.signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const now = getNow();
    if (cooldowns.isCoolingDown(provider, now)) {
      if (provider === 'gemini') geminiSkippedOrFailed = true;
      continue;
    }

    try {
      const output =
        provider === 'gemini'
          ? await geminiRunner({
              prompt: params.prompt,
              aspect: params.aspect,
              signal: params.signal,
            })
          : await svgRunner({
              prompt: params.prompt,
              aspect: params.aspect,
              style: params.style,
              signal: params.signal,
            });

      return {
        provider,
        mime: output.mime,
        data: output.data,
        prompt: params.prompt,
        fallbackFromGemini: provider === 'svg' && geminiSkippedOrFailed,
      };
    } catch (err) {
      if (
        params.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        throw err;
      }

      lastError = err;
      if (provider === 'gemini') {
        geminiSkippedOrFailed = true;
      }
      if (provider === 'gemini' || isQuotaOrAvailabilityError(err)) {
        cooldowns.markCooldown(provider, getNow());
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('All image providers failed.');
}

/**
 * Shared scene image generator exported for upcoming Story/Video Stage 5.
 * Uses the exact same free-first provider cascade and cooldown state.
 */
export async function generateSceneImage(params: {
  prompt: string;
  aspect: ImageAspect;
  styleBible?: ImageStyle;
  signal: AbortSignal;
}): Promise<CascadeImageResult> {
  return generateImageWithCascade({
    prompt: params.prompt,
    aspect: params.aspect,
    style: params.styleBible ?? 'flat',
    signal: params.signal,
  });
}
