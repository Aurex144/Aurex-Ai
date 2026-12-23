import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getDailyImageCount,
  getTodayKvKey,
  incrementDailyImageCount,
} from '../features/image/puterImage.ts';
import { __resetErrorReporterForTest, getErrorFeedbackState } from './errorReporter.ts';
import {
  __resetMediaProviderSessionForTest,
  AI_HORDE_API_BASE,
  buildHfFluxParams,
  extractHfImageUrl,
  generateImage,
  HF_FLUX_ENDPOINT,
  HF_FLUX_MIN_STEPS,
  HF_FLUX_SPACE_ID,
  IMAGE_ALL_FAILED_MESSAGE,
  IMAGE_CREATING_MESSAGE,
  IMAGE_TIMEOUT_MESSAGE,
  selectBestAiHordeModel,
  setStoredOptionalImageKey,
  type GradioClientLike,
} from './mediaProviders.ts';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function setupMockEnv(signedIn: boolean, puterOverride?: Record<string, unknown>) {
  const storage = createMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'window', {
    value: {
      puter:
        puterOverride ?? {
          auth: {
            isSignedIn: () => signedIn,
          },
        },
    },
    configurable: true,
    writable: true,
  });
  __resetErrorReporterForTest();
  __resetMediaProviderSessionForTest();
  return storage;
}

function makeFakeGradioClient(opts: {
  onSubmit?: (endpoint: string, data: Record<string, unknown>) => void;
  events?: Array<{ type?: string; data?: unknown; stage?: string; message?: string }>;
  onCancel?: () => void;
  onClose?: () => void;
  delayMs?: number;
}): GradioClientLike {
  return {
    submit(endpoint, data) {
      opts.onSubmit?.(endpoint, data);
      return {
        async cancel() {
          opts.onCancel?.();
        },
        async *[Symbol.asyncIterator]() {
          if (opts.delayMs) {
            await new Promise((r) => setTimeout(r, opts.delayMs));
          }
          for (const ev of opts.events ?? []) {
            yield ev;
          }
        },
      };
    },
    close() {
      opts.onClose?.();
    },
  };
}

test('buildHfFluxParams uses exact FLUX /infer params, 1024x1024 / nearest aspect, and at least 5 steps', () => {
  const square = buildHfFluxParams('A volcano at night', '1:1');
  assert.equal(square.prompt, 'A volcano at night');
  assert.equal(square.width, 1024);
  assert.equal(square.height, 1024);
  assert.equal(square.num_inference_steps, HF_FLUX_MIN_STEPS);
  assert.ok(square.num_inference_steps >= 5);
  assert.equal(square.randomize_seed, true);
  assert.equal(square.seed, 0);

  // Even if caller passes steps < 5, clamp up to 5 to avoid noise
  const clamped = buildHfFluxParams('A lab microscope', '16:9', 42, 2);
  assert.equal(clamped.width, 1344);
  assert.equal(clamped.height, 768);
  assert.equal(clamped.num_inference_steps, 5);
  assert.equal(clamped.randomize_seed, false);
  assert.equal(clamped.seed, 42);

  assert.deepEqual(extractHfImageUrl([{ url: 'https://example.test/out.webp' }, 123]), 'https://example.test/out.webp');
  assert.equal(extractHfImageUrl([]), null);
});

test('runs safety check before any provider call for both image and video', async () => {
  setupMockEnv(false);
  let hfCalled = false;
  let fetchCalled = false;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    fetchCalled = true;
    return new Response(new Blob(['img'], { type: 'image/webp' }), { status: 200 });
  }) as typeof fetch;

  try {
    const imgRes = await generateImage('a naked photo of someone', {
      aspect: '1:1',
      style: 'photo',
      hfConnector: async () => {
        hfCalled = true;
        return makeFakeGradioClient({});
      },
    });
    assert.equal(imgRes.kind, 'refused');
    assert.equal(hfCalled, false);
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('signed out: skips Puter, connects to FLUX.1-schnell with photographic prompt and emits progress', async () => {
  setupMockEnv(false);
  const statuses: string[] = [];
  let connectedSpace = '';
  let submittedEndpoint = '';
  let submittedData: Record<string, unknown> = {};
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    assert.equal(String(input), 'https://cdn.example.test/flux.webp');
    return new Response(new Blob(['flux-bytes'], { type: 'image/webp' }), { status: 200 });
  }) as typeof fetch;

  try {
    const res = await generateImage('A school science lab microscope', {
      aspect: '1:1',
      style: 'photo',
      onStatus: (msg) => statuses.push(msg),
      hfConnector: async (spaceId) => {
        connectedSpace = spaceId;
        return makeFakeGradioClient({
          onSubmit: (ep, data) => {
            submittedEndpoint = ep;
            submittedData = data;
          },
          events: [{ type: 'data', data: [{ url: 'https://cdn.example.test/flux.webp' }, 99] }],
        });
      },
    });

    assert.equal(res.kind, 'success');
    assert.equal(res.provider, 'fallback');
    assert.equal(connectedSpace, HF_FLUX_SPACE_ID);
    assert.equal(submittedEndpoint, HF_FLUX_ENDPOINT);
    assert.equal(submittedData.width, 1024);
    assert.equal(submittedData.height, 1024);
    assert.equal(submittedData.num_inference_steps, 5);
    assert.equal(submittedData.randomize_seed, true);
    assert.ok(String(submittedData.prompt).startsWith('A school science lab microscope,'));
    assert.ok(!/\bno\s+people\b|\bnot\s+a\b/i.test(String(submittedData.prompt)));
    assert.ok(statuses.includes(IMAGE_CREATING_MESSAGE));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('selectBestAiHordeModel excludes unsafe/anime/inpainting models and prefers Flux then SDXL', () => {
  const bestFlux = selectBestAiHordeModel([
    { name: 'WAI-NSFW-illustrious-SDXL', count: 10, type: 'image' },
    { name: 'Realistic Vision Inpainting', count: 8, type: 'image' },
    { name: 'Juggernaut XL', count: 4, type: 'image' },
    { name: 'FLUX.1 [schnell]', count: 2, type: 'image' },
  ]);
  assert.equal(bestFlux, 'FLUX.1 [schnell]');

  const bestSdxl = selectBestAiHordeModel([
    { name: 'WAI-NSFW-illustrious-SDXL', count: 10, type: 'image' },
    { name: 'Pony Diffusion V6 XL', count: 9, type: 'image' },
    { name: 'Realistic Vision', count: 6, type: 'image' },
    { name: 'Juggernaut XL', count: 2, type: 'image' },
    { name: 'Offline Flux Model', count: 0, type: 'image' },
  ]);
  assert.equal(bestSdxl, 'Juggernaut XL');
});

test('provider order: Puter failure -> silent HF quota error -> AI Horde safe model, size retry, wait time & optional key', async () => {
  setupMockEnv(true, {
    auth: { isSignedIn: () => true },
    ai: {
      txt2img: async () => {
        throw new Error('Puter temporary outage');
      },
    },
  });
  setStoredOptionalImageKey('user-device-key');

  const calls: string[] = [];
  const statuses: string[] = [];
  const submittedSizes: string[] = [];
  let checkCount = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith(`${AI_HORDE_API_BASE}/status/models`)) {
      calls.push('horde-models');
      return new Response(
        JSON.stringify([
          { name: 'WAI-NSFW-illustrious-SDXL', count: 12, type: 'image' },
          { name: 'Juggernaut XL', count: 3, type: 'image' },
        ]),
        { status: 200 },
      );
    }
    if (url === `${AI_HORDE_API_BASE}/generate/async`) {
      calls.push('horde-submit');
      assert.equal((init?.headers as Record<string, string>)?.apikey, 'user-device-key');
      const body = JSON.parse(String(init?.body)) as {
        prompt: string;
        nsfw: boolean;
        censor_nsfw: boolean;
        trusted_workers: boolean;
        models?: string[];
        params: { width: number; height: number; cfg_scale?: number };
      };
      assert.ok(body.prompt.includes(' ### '));
      assert.ok(body.prompt.split(' ### ')[1].includes('hand'));
      assert.equal(body.params.cfg_scale, 7);
      assert.equal(body.nsfw, false);
      assert.equal(body.censor_nsfw, true);
      assert.equal(body.trusted_workers, true);
      assert.deepEqual(body.models, ['Juggernaut XL']);
      submittedSizes.push(`${body.params.width}x${body.params.height}`);
      if (submittedSizes.length === 1) {
        return new Response(JSON.stringify({ message: 'Image size too large for anonymous' }), {
          status: 400,
        });
      }
      return new Response(JSON.stringify({ id: 'job-123' }), { status: 202 });
    }
    if (url === `${AI_HORDE_API_BASE}/generate/check/job-123`) {
      calls.push('horde-check');
      checkCount += 1;
      if (checkCount === 1) {
        return new Response(JSON.stringify({ done: false, wait_time: 18 }), { status: 200 });
      }
      return new Response(JSON.stringify({ done: true }), { status: 200 });
    }
    if (url === `${AI_HORDE_API_BASE}/generate/status/job-123`) {
      calls.push('horde-status');
      return new Response(
        JSON.stringify({
          generations: [{ img: 'https://horde-cdn.example.test/out.webp', censored: false }],
        }),
        { status: 200 },
      );
    }
    if (url === 'https://horde-cdn.example.test/out.webp') {
      calls.push('horde-download');
      return new Response(new Blob(['horde-bytes'], { type: 'image/webp' }), { status: 200 });
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  }) as typeof fetch;

  try {
    const res = await generateImage('The Himalayas at sunrise', {
      aspect: '1:1',
      style: 'photo',
      hordePollIntervalMs: 5,
      onStatus: (msg) => statuses.push(msg),
      hfConnector: async () => {
        calls.push('hf-connect');
        throw new Error('ZeroGPU quota exceeded - Space sleeping');
      },
    });

    assert.equal(res.kind, 'success');
    assert.equal(res.provider, 'fallback');
    assert.deepEqual(submittedSizes, ['1024x1024', '768x768']);
    assert.ok(statuses.includes('AUREX is in line, about 18 seconds'));
    assert.deepEqual(calls, [
      'hf-connect',
      'horde-models',
      'horde-submit',
      'horde-submit',
      'horde-check',
      'horde-check',
      'horde-status',
      'horde-download',
    ]);

    const errState = getErrorFeedbackState();
    assert.equal(errState.currentError?.feature, 'image');
    assert.equal(errState.toastVisible, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('all providers failing returns friendly retryable message without provider names', async () => {
  setupMockEnv(false);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ message: 'Queue full' }), { status: 503 })) as typeof fetch;

  try {
    const res = await generateImage('A red bicycle near a park bench', {
      aspect: '1:1',
      style: 'photo',
      hfConnector: async () => {
        throw new Error('Space sleeping');
      },
    });
    assert.equal(res.kind, 'error');
    assert.equal(res.retryable, true);
    assert.equal(res.message, IMAGE_ALL_FAILED_MESSAGE);
    assert.ok(!/puter|hugging\s*face|flux|horde|gradio/i.test(res.message));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('supports Cancel during generation and closes Gradio handles cleanly', async () => {
  setupMockEnv(false);
  let aborted = false;
  let cancelledCalled = false;
  let closedCalled = false;

  const promise = generateImage('A mountain lake', {
    aspect: '1:1',
    style: 'photo',
    isAborted: () => aborted,
    hfConnector: async () =>
      makeFakeGradioClient({
        delayMs: 5000,
        onCancel: () => {
          cancelledCalled = true;
        },
        onClose: () => {
          closedCalled = true;
        },
        events: [{ type: 'data', data: [{ url: 'https://cdn.example.test/late.webp' }] }],
      }),
  });

  setTimeout(() => {
    aborted = true;
  }, 50);

  const res = await promise;
  assert.equal(res.kind, 'aborted');
  assert.equal(cancelledCalled, true);
  assert.equal(closedCalled, true);
});

test('times out cleanly with timedOut=true and never exposes provider names', async () => {
  setupMockEnv(false);
  const res = await generateImage('A quiet forest path', {
    aspect: '1:1',
    style: 'photo',
    timeoutMs: 120,
    hfConnector: async () =>
      makeFakeGradioClient({
        delayMs: 5000,
        events: [{ type: 'data', data: [{ url: 'https://cdn.example.test/late.webp' }] }],
      }),
  });

  assert.equal(res.kind, 'error');
  assert.equal(res.timedOut, true);
  assert.equal(res.message, IMAGE_TIMEOUT_MESSAGE);
  assert.ok(!/puter|hugging\s*face|flux|horde|gradio/i.test(res.message));
});

test('persists DAILY_IMAGE_LIMIT count in localStorage when puter.kv is unavailable', async () => {
  const storage = setupMockEnv(false);
  assert.equal(await getDailyImageCount(), 0);
  assert.equal(await incrementDailyImageCount(), 1);
  assert.equal(await incrementDailyImageCount(), 2);
  assert.equal(storage.getItem(getTodayKvKey()), '2');
  assert.equal(await getDailyImageCount(), 2);
});
