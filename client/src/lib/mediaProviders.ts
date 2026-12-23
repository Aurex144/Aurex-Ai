import { captureError } from './errorReporter';
import { getPuter, isPuterSignedIn, type PuterTxt2VidOptions } from './puter';
import {
  buildNegativeImagePrompt,
  buildSilentImagePrompt,
  checkImagePromptSafety,
  generatePuterImage,
  isOutOfCreditsError,
} from '../features/image/puterImage';
import type { ImageAspect, ImageStyle } from '../features/image/types';

/** Hugging Face Space ID for browser-side FLUX.1-schnell generation (no token by default). */
export const HF_FLUX_SPACE_ID = 'black-forest-labs/FLUX.1-schnell';

/** Verified endpoint name from /gradio_api/info for FLUX.1-schnell. */
export const HF_FLUX_ENDPOINT = '/infer';

/** Minimum inference steps required so FLUX.1-schnell does not return noise. */
export const HF_FLUX_MIN_STEPS = 5;

/** Nearest supported sizes (multiples of 64, within 256..2048) for FLUX.1-schnell. */
export const HF_FLUX_ASPECT_DIMENSIONS: Record<ImageAspect, { width: number; height: number }> = {
  '1:1': { width: 1024, height: 1024 },
  '9:16': { width: 768, height: 1344 },
  '16:9': { width: 1344, height: 768 },
  '4:3': { width: 1152, height: 896 },
};

/** AI Horde v2 async image endpoint (free anonymous key by default). */
export const AI_HORDE_API_BASE = 'https://aihorde.net/api/v2';
export const AI_HORDE_ANON_KEY = '0000000000';
export const OPTIONAL_IMAGE_KEY_STORAGE = 'aurex_optional_image_key';
const AI_HORDE_CLIENT_AGENT = 'AUREX:1.0:web';
export const AI_HORDE_POLL_INTERVAL_MS = 3000;
export const AI_HORDE_TIMEOUT_MS = 180_000;

/** Size tiers for AI Horde: try 1024 first, then 768, then 512 if size is rejected. */
export const AI_HORDE_SIZE_TIERS: ReadonlyArray<Record<ImageAspect, { width: number; height: number }>> = [
  {
    '1:1': { width: 1024, height: 1024 },
    '9:16': { width: 768, height: 1344 },
    '16:9': { width: 1344, height: 768 },
    '4:3': { width: 1152, height: 896 },
  },
  {
    '1:1': { width: 768, height: 768 },
    '9:16': { width: 576, height: 1024 },
    '16:9': { width: 1024, height: 576 },
    '4:3': { width: 896, height: 640 },
  },
  {
    '1:1': { width: 512, height: 512 },
    '9:16': { width: 320, height: 576 },
    '16:9': { width: 576, height: 320 },
    '4:3': { width: 576, height: 448 },
  },
];

/** Student-facing status and error copy (never mentions provider names). */
export const IMAGE_CREATING_MESSAGE = 'AUREX is creating...';
export const IMAGE_TIMEOUT_MS = 90_000;
export const IMAGE_TIMEOUT_MESSAGE = 'Taking too long right now. Please try again.';
export const IMAGE_ALL_FAILED_MESSAGE =
  'AUREX could not make this image right now. Try again in a minute.';

/** Cap Hugging Face attempt so fallback gets a fair window without hanging forever. */
const HF_PROVIDER_TIMEOUT_CAP_MS = 60_000;

export interface AiHordeModelInfo {
  name?: string;
  count?: number;
  eta?: number;
  type?: string;
  performance?: number;
}

export interface HfFluxInferParams {
  prompt: string;
  seed: number;
  randomize_seed: boolean;
  width: number;
  height: number;
  num_inference_steps: number;
}

export interface GradioJobLike {
  [Symbol.asyncIterator](): AsyncIterator<{ type?: string; data?: unknown; stage?: string; message?: string }>;
  cancel?: () => Promise<void> | void;
}

export interface GradioClientLike {
  submit: (endpoint: string, data: Record<string, unknown>) => GradioJobLike;
  close?: () => void;
}

export type GradioConnector = (spaceId: string) => Promise<GradioClientLike>;

export interface MediaGenerateImageOptions {
  aspect: ImageAspect;
  style: ImageStyle;
  onStatus?: (message: string) => void;
  isAborted?: () => boolean;
  seed?: number;
  steps?: number;
  /** Optional override for unit tests; defaults to HF 90s / AI Horde 180s. */
  timeoutMs?: number;
  /** Optional poll interval override for unit tests; defaults to 3000ms. */
  hordePollIntervalMs?: number;
  /** Optional connector override for unit tests; defaults to @gradio/client Client.connect. */
  hfConnector?: GradioConnector;
}

export type MediaImageResult =
  | {
      kind: 'success';
      blob: Blob;
      mime: string;
      fullPrompt: string;
      provider: 'puter' | 'fallback';
    }
  | {
      kind: 'refused';
      message: string;
      suggestion?: string;
    }
  | {
      kind: 'aborted';
    }
  | {
      kind: 'error';
      message: string;
      timedOut?: boolean;
      retryable?: boolean;
    };

const ABORT_SENTINEL = '__ABORTED__';
const TIMEOUT_SENTINEL = '__TIMEOUT__';

let sessionHordeModelLoaded = false;
let sessionHordeModelName: string | null = null;

/** Optional student-supplied image queue key stored only on this device. */
export function getStoredOptionalImageKey(): string {
  try {
    if (typeof localStorage === 'undefined') return '';
    return (localStorage.getItem(OPTIONAL_IMAGE_KEY_STORAGE) ?? '').trim();
  } catch {
    return '';
  }
}

export function setStoredOptionalImageKey(value: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const trimmed = value.trim();
    if (!trimmed) {
      localStorage.removeItem(OPTIONAL_IMAGE_KEY_STORAGE);
    } else {
      localStorage.setItem(OPTIONAL_IMAGE_KEY_STORAGE, trimmed);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearStoredOptionalImageKey(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(OPTIONAL_IMAGE_KEY_STORAGE);
    }
  } catch {
    // ignore
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isAbortSentinel(err: unknown): boolean {
  return err instanceof Error && err.message === ABORT_SENTINEL;
}

function isTimeoutSentinel(err: unknown): boolean {
  return err instanceof Error && err.message === TIMEOUT_SENTINEL;
}

function isAuthError(err: unknown): boolean {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null
        ? JSON.stringify(err)
        : String(err ?? '');
  return /\b(auth|sign[- ]?in|unauthorized|401|forbidden|session|token|account)\b/i.test(raw);
}

function isSizeRejectedError(status: number, bodyText: string): boolean {
  if (status !== 400 && status !== 403 && status !== 422) return false;
  return /width|height|size|dimension|resolution|pixel|kudos|limit|large|too big|max/i.test(bodyText);
}

/**
 * Reports media provider failures to the global error handler with tag 'image' or 'auth'.
 * Pass showToast=false during silent fallback so students aren't interrupted when fallback succeeds.
 */
export function reportMediaProviderFailure(
  err: unknown,
  feature: 'image' | 'auth',
  showToast = false,
): void {
  try {
    captureError(err, { feature, source: 'manual', showToast });
  } catch {
    // Never let reporting break generation
  }
}

/**
 * Builds exact /infer parameters matching black-forest-labs/FLUX.1-schnell's OpenAPI spec.
 * Always uses 1024x1024 (or nearest supported aspect size) and at least 5 inference steps.
 */
export function buildHfFluxParams(
  fullPrompt: string,
  aspect: ImageAspect,
  seed?: number,
  steps?: number,
): HfFluxInferParams {
  const dims = HF_FLUX_ASPECT_DIMENSIONS[aspect] ?? HF_FLUX_ASPECT_DIMENSIONS['1:1'];
  const hasSeed = typeof seed === 'number' && Number.isFinite(seed);
  const safeSeed = hasSeed ? Math.max(0, Math.min(2_147_483_647, Math.floor(seed))) : 0;
  const safeSteps =
    typeof steps === 'number' && Number.isFinite(steps)
      ? Math.max(HF_FLUX_MIN_STEPS, Math.min(50, Math.floor(steps)))
      : HF_FLUX_MIN_STEPS;

  return {
    prompt: fullPrompt,
    seed: safeSeed,
    randomize_seed: !hasSeed,
    width: dims.width,
    height: dims.height,
    num_inference_steps: safeSteps,
  };
}

/**
 * Extracts a usable image URL from the Gradio /infer response array `[ImageData, seed]`.
 */
export function extractHfImageUrl(data: unknown): string | null {
  if (!Array.isArray(data) || data.length === 0) return null;
  const first = data[0];
  if (typeof first === 'string' && /^(https?:|data:image\/|blob:)/i.test(first)) {
    return first;
  }
  if (first && typeof first === 'object') {
    const obj = first as { url?: unknown };
    if (typeof obj.url === 'string' && obj.url.trim()) {
      return obj.url.trim();
    }
  }
  return null;
}

/**
 * Picks the best currently online safe photorealistic model from /v2/status/models.
 * Excludes NSFW/anime/inpainting models and prefers Flux, then SDXL-based models.
 */
export function selectBestAiHordeModel(models: AiHordeModelInfo[]): string | null {
  const online = models.filter((m) => {
    const name = (m.name ?? '').trim();
    if (!name) return false;
    if (m.type && m.type !== 'image') return false;
    if ((m.count ?? 0) <= 0) return false;
    if (/\b(nsfw|hentai|porn|erotic|xxx|inpaint|inpainting|anime|pony|illustrious|cartoon|comic|furry|depth|controlnet|upscal|lora)\b/i.test(name)) {
      return false;
    }
    return true;
  });

  if (online.length === 0) return null;

  const scoreModel = (m: AiHordeModelInfo): number => {
    const name = (m.name ?? '').toLowerCase();
    const count = Math.max(1, m.count ?? 1);
    const isFlux = name.includes('flux');
    const isSdxl = /\b(sdxl|xl)\b/.test(name);
    const isPhoto = /\b(juggernaut|albedo|real|photo|icbinp|edge of realism|analog|epic|cyberreal|leosam|zavy|crystal|deliberate|photon)\b/.test(name);

    let tier = 0;
    if (isFlux) tier = 400;
    else if (isSdxl && isPhoto) tier = 300;
    else if (isSdxl) tier = 220;
    else if (isPhoto) tier = 150;
    else tier = 50;

    return tier + Math.min(50, count * 5) - Math.min(20, (m.eta ?? 0) / 120);
  };

  online.sort((a, b) => scoreModel(b) - scoreModel(a));
  return online[0]?.name?.trim() || null;
}

async function getSessionAiHordeModel(
  deadlineAt: number,
  isAborted?: () => boolean,
): Promise<string | null> {
  if (sessionHordeModelLoaded) {
    return sessionHordeModelName;
  }
  try {
    const res = await fetchWithDeadline(
      `${AI_HORDE_API_BASE}/status/models?type=image&model_state=known`,
      { method: 'GET', headers: { 'Client-Agent': AI_HORDE_CLIENT_AGENT } },
      Math.min(deadlineAt, Date.now() + 8000),
      isAborted,
    );
    if (res.ok) {
      const list = (await res.json()) as AiHordeModelInfo[];
      if (Array.isArray(list)) {
        sessionHordeModelName = selectBestAiHordeModel(list);
      }
    }
  } catch (err) {
    if (isAbortSentinel(err)) throw err;
    sessionHordeModelName = null;
  } finally {
    sessionHordeModelLoaded = true;
  }
  return sessionHordeModelName;
}

async function fetchWithDeadline(
  url: string,
  init: RequestInit,
  deadlineAt: number,
  isAborted?: () => boolean,
): Promise<Response> {
  if (isAborted?.()) throw new Error(ABORT_SENTINEL);
  const remaining = deadlineAt - Date.now();
  if (remaining <= 0) throw new Error(TIMEOUT_SENTINEL);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), remaining);
  const abortPoll = setInterval(() => {
    if (isAborted?.()) {
      controller.abort();
    }
  }, 200);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (isAborted?.()) throw new Error(ABORT_SENTINEL);
    if (Date.now() >= deadlineAt) throw new Error(TIMEOUT_SENTINEL);
    throw err;
  } finally {
    clearTimeout(timer);
    clearInterval(abortPoll);
  }
}

async function defaultHfConnector(spaceId: string): Promise<GradioClientLike> {
  const { Client } = await import('@gradio/client');
  // No token by default so each student's own browser uses its own free GPU quota.
  return (await Client.connect(spaceId)) as unknown as GradioClientLike;
}

/**
 * Generates an image via Hugging Face FLUX.1-schnell from the student's browser.
 */
async function generateHuggingFaceFluxImage(params: {
  fullPrompt: string;
  aspect: ImageAspect;
  seed?: number;
  steps?: number;
  deadlineAt: number;
  isAborted?: () => boolean;
  connector?: GradioConnector;
}): Promise<Blob> {
  const providerDeadline = Math.min(params.deadlineAt, Date.now() + HF_PROVIDER_TIMEOUT_CAP_MS);
  if (params.isAborted?.()) throw new Error(ABORT_SENTINEL);
  if (Date.now() >= providerDeadline) throw new Error(TIMEOUT_SENTINEL);

  const connect = params.connector ?? defaultHfConnector;
  const inferParams = buildHfFluxParams(params.fullPrompt, params.aspect, params.seed, params.steps);

  let client: GradioClientLike | null = null;
  let job: GradioJobLike | null = null;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let abortPollId: ReturnType<typeof setInterval> | null = null;

  const cleanupHandles = () => {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    if (abortPollId !== null) {
      clearInterval(abortPollId);
      abortPollId = null;
    }
    try {
      if (job?.cancel) void Promise.resolve(job.cancel()).catch(() => {});
    } catch {
      // ignore cancel errors
    }
    try {
      client?.close?.();
    } catch {
      // ignore close errors
    }
    job = null;
    client = null;
  };

  try {
    const cancelRace = new Promise<never>((_, reject) => {
      const remaining = Math.max(0, providerDeadline - Date.now());
      timeoutId = setTimeout(() => {
        cleanupHandles();
        reject(new Error(TIMEOUT_SENTINEL));
      }, remaining);
      abortPollId = setInterval(() => {
        if (params.isAborted?.()) {
          cleanupHandles();
          reject(new Error(ABORT_SENTINEL));
        }
      }, 200);
    });

    const work = (async (): Promise<Blob> => {
      client = await connect(HF_FLUX_SPACE_ID);
      if (params.isAborted?.()) throw new Error(ABORT_SENTINEL);

      job = client.submit(HF_FLUX_ENDPOINT, inferParams as unknown as Record<string, unknown>);
      let outputData: unknown = null;

      for await (const event of job) {
        if (params.isAborted?.()) throw new Error(ABORT_SENTINEL);
        if (event?.type === 'status' && event.stage === 'error') {
          throw new Error(event.message || 'Image generation space returned an error.');
        }
        if (event?.type === 'data') {
          outputData = event.data;
          break;
        }
      }

      const imageUrl = extractHfImageUrl(outputData);
      if (!imageUrl) {
        throw new Error('Image space returned no usable image URL.');
      }

      const res = await fetchWithDeadline(imageUrl, { method: 'GET' }, providerDeadline, params.isAborted);
      if (!res.ok) {
        throw new Error(`Could not download generated image (HTTP ${res.status}).`);
      }
      const blob = await res.blob();
      if (!blob || blob.size === 0) {
        throw new Error('Received an empty image.');
      }
      return blob;
    })();

    return await Promise.race([work, cancelRace]);
  } finally {
    cleanupHandles();
  }
}

async function base64ToBlob(base64: string, mime = 'image/webp'): Promise<Blob> {
  const cleaned = base64.replace(/^data:[^;]+;base64,/, '');
  if (typeof atob === 'function') {
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }
  const buf = Buffer.from(cleaned, 'base64');
  return new Blob([buf], { type: mime });
}

/**
 * Generates an image via AI Horde v2 async API as the final fallback.
 * - Uses anonymous key 0000000000 unless student entered an optional key in Settings > Advanced.
 * - Picks the best online safe photorealistic model (Flux -> SDXL -> photorealistic).
 * - Enforces nsfw: false, censor_nsfw: true, trusted_workers: true.
 * - Tries 1024 tier first, retrying at 768 then 512 if size is rejected.
 * - Polls /v2/generate/check/{id} every 3s, emits 'AUREX is in line, about N seconds',
 *   supports Cancel, and times out after 3 minutes.
 */
async function generateAiHordeImage(params: {
  fullPrompt: string;
  negativePrompt?: string;
  aspect: ImageAspect;
  seed?: number;
  deadlineAt: number;
  pollIntervalMs: number;
  onStatus?: (message: string) => void;
  isAborted?: () => boolean;
}): Promise<Blob> {
  if (params.isAborted?.()) throw new Error(ABORT_SENTINEL);
  if (Date.now() >= params.deadlineAt) throw new Error(TIMEOUT_SENTINEL);

  const apiKey = getStoredOptionalImageKey() || AI_HORDE_ANON_KEY;
  const chosenModel = await getSessionAiHordeModel(params.deadlineAt, params.isAborted);

  const headers = {
    'Content-Type': 'application/json',
    apikey: apiKey,
    'Client-Agent': AI_HORDE_CLIENT_AGENT,
  };

  const hordePrompt = params.negativePrompt
    ? `${params.fullPrompt} ### ${params.negativePrompt}`
    : params.fullPrompt;

  let requestId: string | null = null;
  let lastSubmitError: Error | null = null;

  for (let tierIdx = 0; tierIdx < AI_HORDE_SIZE_TIERS.length; tierIdx++) {
    const dims = AI_HORDE_SIZE_TIERS[tierIdx][params.aspect] ?? AI_HORDE_SIZE_TIERS[tierIdx]['1:1'];
    const payload = {
      prompt: hordePrompt,
      nsfw: false,
      censor_nsfw: true,
      trusted_workers: true,
      r2: true,
      ...(chosenModel ? { models: [chosenModel] } : {}),
      params: {
        width: dims.width,
        height: dims.height,
        steps: 20,
        cfg_scale: 7,
        n: 1,
        sampler_name: 'k_euler_a',
        ...(typeof params.seed === 'number' && Number.isFinite(params.seed)
          ? { seed: String(Math.max(0, Math.floor(params.seed))) }
          : {}),
      },
    };

    const submitRes = await fetchWithDeadline(
      `${AI_HORDE_API_BASE}/generate/async`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      },
      params.deadlineAt,
      params.isAborted,
    );

    if (submitRes.ok) {
      const submitJson = (await submitRes.json()) as { id?: string };
      if (submitJson?.id) {
        requestId = submitJson.id;
        break;
      }
      lastSubmitError = new Error('Fallback queue did not return a request ID.');
      break;
    }

    const bodyText = await submitRes.text().catch(() => '');
    lastSubmitError = new Error(`Fallback queue unavailable (HTTP ${submitRes.status}).`);
    if (tierIdx < AI_HORDE_SIZE_TIERS.length - 1 && isSizeRejectedError(submitRes.status, bodyText)) {
      continue;
    }
    break;
  }

  if (!requestId) {
    throw lastSubmitError ?? new Error('Fallback queue unavailable.');
  }

  const cancelRemoteJob = () => {
    void fetch(`${AI_HORDE_API_BASE}/generate/status/${encodeURIComponent(requestId)}`, {
      method: 'DELETE',
      headers: { apikey: apiKey, 'Client-Agent': AI_HORDE_CLIENT_AGENT },
    }).catch(() => {});
  };

  try {
    while (true) {
      if (params.isAborted?.()) {
        cancelRemoteJob();
        throw new Error(ABORT_SENTINEL);
      }
      const remaining = params.deadlineAt - Date.now();
      if (remaining <= 0) {
        cancelRemoteJob();
        throw new Error(TIMEOUT_SENTINEL);
      }

      await sleep(Math.min(params.pollIntervalMs, remaining));

      if (params.isAborted?.()) {
        cancelRemoteJob();
        throw new Error(ABORT_SENTINEL);
      }
      if (Date.now() >= params.deadlineAt) {
        cancelRemoteJob();
        throw new Error(TIMEOUT_SENTINEL);
      }

      const checkRes = await fetchWithDeadline(
        `${AI_HORDE_API_BASE}/generate/check/${encodeURIComponent(requestId)}`,
        { method: 'GET', headers: { apikey: apiKey, 'Client-Agent': AI_HORDE_CLIENT_AGENT } },
        params.deadlineAt,
        params.isAborted,
      );
      if (!checkRes.ok) {
        throw new Error(`Fallback status check failed (HTTP ${checkRes.status}).`);
      }

      const checkJson = (await checkRes.json()) as {
        done?: boolean;
        faulted?: boolean;
        is_possible?: boolean;
        wait_time?: number;
      };
      if (checkJson.faulted || checkJson.is_possible === false) {
        throw new Error('Fallback generation could not be completed.');
      }
      if (checkJson.done) {
        break;
      }
      if (typeof checkJson.wait_time === 'number' && Number.isFinite(checkJson.wait_time)) {
        const secs = Math.max(1, Math.round(checkJson.wait_time));
        params.onStatus?.(`AUREX is in line, about ${secs} seconds`);
      }
    }

    const statusRes = await fetchWithDeadline(
      `${AI_HORDE_API_BASE}/generate/status/${encodeURIComponent(requestId)}`,
      { method: 'GET', headers: { apikey: apiKey, 'Client-Agent': AI_HORDE_CLIENT_AGENT } },
      params.deadlineAt,
      params.isAborted,
    );
    if (!statusRes.ok) {
      throw new Error(`Fallback result fetch failed (HTTP ${statusRes.status}).`);
    }

    const statusJson = (await statusRes.json()) as {
      generations?: Array<{ img?: string; censored?: boolean }>;
    };
    const firstGen = statusJson.generations?.[0];
    if (!firstGen?.img || firstGen.censored) {
      throw new Error('Fallback did not return a usable image.');
    }

    if (/^https?:\/\//i.test(firstGen.img)) {
      const imgRes = await fetchWithDeadline(firstGen.img, { method: 'GET' }, params.deadlineAt, params.isAborted);
      if (!imgRes.ok) {
        throw new Error(`Fallback image download failed (HTTP ${imgRes.status}).`);
      }
      const blob = await imgRes.blob();
      if (!blob || blob.size === 0) {
        throw new Error('Fallback returned an empty image.');
      }
      return blob;
    }

    return await base64ToBlob(firstGen.img, 'image/webp');
  } catch (err) {
    if (isAbortSentinel(err) || isTimeoutSentinel(err)) {
      cancelRemoteJob();
    }
    throw err;
  }
}

/**
 * Single entry point for image generation across AUREX.
 * 1. Safety check before any provider call.
 * 2. Shared silent prompt builder (subject-type wording, skin/hands only for people).
 * 3. Provider order: Puter (if signed in) -> Hugging Face FLUX.1-schnell -> AI Horde.
 * 4. Reports failures silently under feature 'image', never exposes provider names.
 */
export async function generateImage(
  prompt: string,
  options: MediaGenerateImageOptions,
): Promise<MediaImageResult> {
  const safety = await checkImagePromptSafety(prompt);
  if (options.isAborted?.()) {
    return { kind: 'aborted' };
  }
  if (!safety.allowed) {
    return {
      kind: 'refused',
      message: safety.message || "I can't create that kind of image.",
      suggestion: safety.suggestion,
    };
  }

  const fullPrompt = buildSilentImagePrompt(prompt, options.style);
  if (!fullPrompt) {
    return {
      kind: 'refused',
      message: 'Please describe the picture you want to create.',
      suggestion: 'Try: A photo of the Himalayas at sunrise.',
    };
  }

  const hfTimeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0
      ? options.timeoutMs
      : IMAGE_TIMEOUT_MS;
  const hordeTimeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0
      ? options.timeoutMs
      : AI_HORDE_TIMEOUT_MS;
  const hordePollIntervalMs =
    typeof options.hordePollIntervalMs === 'number' && options.hordePollIntervalMs >= 0
      ? options.hordePollIntervalMs
      : AI_HORDE_POLL_INTERVAL_MS;

  options.onStatus?.(IMAGE_CREATING_MESSAGE);

  // 1. Primary path when signed in to Puter
  if (isPuterSignedIn()) {
    try {
      const generated = await generatePuterImage({
        idea: prompt,
        aspect: options.aspect,
        style: options.style,
      });
      if (options.isAborted?.()) {
        return { kind: 'aborted' };
      }
      return {
        kind: 'success',
        blob: generated.blob,
        mime: generated.mime,
        fullPrompt: generated.fullPrompt,
        provider: 'puter',
      };
    } catch (puterErr) {
      if (options.isAborted?.()) {
        return { kind: 'aborted' };
      }
      const tag: 'auth' | 'image' = isAuthError(puterErr) ? 'auth' : 'image';
      reportMediaProviderFailure(puterErr, tag, false);
      // Silently fall through to Hugging Face FLUX below
    }
  }

  if (options.isAborted?.()) {
    return { kind: 'aborted' };
  }

  // 2. Hugging Face FLUX.1-schnell (browser-side, no token)
  const hfDeadlineAt = Date.now() + hfTimeoutMs;
  try {
    const blob = await generateHuggingFaceFluxImage({
      fullPrompt,
      aspect: options.aspect,
      seed: options.seed,
      steps: options.steps,
      deadlineAt: hfDeadlineAt,
      isAborted: options.isAborted,
      connector: options.hfConnector,
    });
    if (options.isAborted?.()) {
      return { kind: 'aborted' };
    }
    return {
      kind: 'success',
      blob,
      mime: blob.type || 'image/webp',
      fullPrompt,
      provider: 'fallback',
    };
  } catch (hfErr) {
    if (options.isAborted?.() || isAbortSentinel(hfErr)) {
      return { kind: 'aborted' };
    }
    reportMediaProviderFailure(hfErr, 'image', false);
    // Space asleep, busy, timed out, or GPU quota hit: silently move to AI Horde below
  }

  if (options.isAborted?.()) {
    return { kind: 'aborted' };
  }

  // 3. Final fallback: AI Horde v2 async API (up to 3 minutes with queue wait updates)
  const negativePrompt = buildNegativeImagePrompt(prompt, options.style);
  const hordeDeadlineAt = Date.now() + hordeTimeoutMs;
  try {
    const blob = await generateAiHordeImage({
      fullPrompt,
      negativePrompt,
      aspect: options.aspect,
      seed: options.seed,
      deadlineAt: hordeDeadlineAt,
      pollIntervalMs: hordePollIntervalMs,
      onStatus: options.onStatus,
      isAborted: options.isAborted,
    });
    if (options.isAborted?.()) {
      return { kind: 'aborted' };
    }
    return {
      kind: 'success',
      blob,
      mime: blob.type || 'image/webp',
      fullPrompt,
      provider: 'fallback',
    };
  } catch (hordeErr) {
    if (options.isAborted?.() || isAbortSentinel(hordeErr)) {
      return { kind: 'aborted' };
    }
    reportMediaProviderFailure(hordeErr, 'image', false);
    if (isTimeoutSentinel(hordeErr) || Date.now() >= hordeDeadlineAt) {
      return {
        kind: 'error',
        message: IMAGE_TIMEOUT_MESSAGE,
        timedOut: true,
        retryable: true,
      };
    }
    return {
      kind: 'error',
      message: IMAGE_ALL_FAILED_MESSAGE,
      retryable: true,
    };
  }
}

/** Reset session model cache for unit tests. */
export function __resetMediaProviderSessionForTest(): void {
  sessionHordeModelLoaded = false;
  sessionHordeModelName = null;
}
