import assert from 'node:assert/strict';
import test from 'node:test';
import {
  __resetErrorReporterForTest,
  APP_VERSION,
  buildErrorReportPayload,
  captureError,
  checkReportGuard,
  flushQueuedErrorReports,
  FORMSPREE_ENDPOINT,
  formatErrorReportPlainText,
  getQueuedErrorReports,
  MAX_STACK_LENGTH,
  normalizeFeature,
  redactSensitiveText,
  REPORT_COOLDOWN_MS,
  setErrorContext,
  submitErrorReport,
  trimStackTrace,
} from './errorReporter.ts';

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

function setupGlobals() {
  const storage = createMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });
  __resetErrorReporterForTest();
  return storage;
}

test('keeps exact Formspree placeholder constant', () => {
  assert.equal(FORMSPREE_ENDPOINT, 'https://formspree.io/f/YOUR_FORMSPREE_ID');
});

test('normalizes feature tags and defaults unknown values to other', () => {
  assert.equal(normalizeFeature('chat'), 'chat');
  assert.equal(normalizeFeature('homework'), 'homework');
  assert.equal(normalizeFeature('image'), 'image');
  assert.equal(normalizeFeature('video'), 'video');
  assert.equal(normalizeFeature('animate'), 'animate');
  assert.equal(normalizeFeature('tasks'), 'tasks');
  assert.equal(normalizeFeature('auth'), 'auth');
  assert.equal(normalizeFeature('unknown_feature'), 'other');
});

test('redacts sensitive data and trims stack traces to 2000 characters', () => {
  const noisy =
    'Failed for student@example.com call +977 9841-234567 or (555) 123-4567 on 2026-12-20 with Bearer secret_token_123 at https://x.test?token=abc123&ok=1';
  const redacted = redactSensitiveText(noisy);
  assert.ok(!redacted.includes('student@example.com'));
  assert.ok(!redacted.includes('9841-234567'));
  assert.ok(!redacted.includes('(555) 123-4567'));
  assert.ok(redacted.includes('[phone]'));
  assert.ok(redacted.includes('2026-12-20'));
  assert.ok(!redacted.includes('secret_token_123'));
  assert.ok(!redacted.includes('token=abc123'));

  const hugeStack = 'at fn (app.ts:1:1)\n'.repeat(250);
  const trimmed = trimStackTrace(hugeStack);
  assert.ok(trimmed.length <= MAX_STACK_LENGTH);
  assert.ok(trimmed.endsWith('[truncated]'));
});

test('builds required JSON payload without account data and formats clean plain text', () => {
  setupGlobals();
  setErrorContext({ mode: 'video', screen: 'video' });

  const entry = captureError(new Error('Boom happened for alice@school.org'), {
    feature: 'video',
    source: 'manual',
  });
  assert.ok(entry);

  const payload = buildErrorReportPayload(entry, 'I tapped Make video');
  assert.equal(payload.subject, '[AUREX] video - Boom happened for [email]');
  assert.equal(payload.appVersion, APP_VERSION);
  assert.equal(payload.feature, 'video');
  assert.equal(payload.mode, 'video');
  assert.equal(payload.screen, 'video');
  assert.equal(payload.note, 'I tapped Make video');
  assert.ok(payload.timestamp.length > 10);
  assert.ok(!('email' in payload));
  assert.ok(!('username' in payload));
  assert.ok(!('prompts' in payload));

  const plain = formatErrorReportPlainText(payload);
  assert.ok(plain.includes('[AUREX] video - Boom happened for [email]'));
  assert.ok(plain.includes('App Version:'));
  assert.ok(plain.includes('Student Note: I tapped Make video'));
});

test('enforces 30-second cooldown and duplicate error suppression', async () => {
  setupGlobals();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('{}', { status: 200 })) as typeof fetch;

  try {
    const e1 = captureError(new Error('Same error'), { feature: 'chat' });
    const e2 = captureError(new Error('Same error'), { feature: 'chat' });
    const e3 = captureError(new Error('Different error'), { feature: 'image' });
    assert.ok(e1 && e2 && e3);

    const t0 = 1_700_000_000_000;
    assert.equal(await submitErrorReport(e1, '', t0), 'sent');

    // Duplicate blocked even after cooldown
    assert.equal(checkReportGuard(e2.fingerprint, t0 + REPORT_COOLDOWN_MS + 1000), 'duplicate');
    assert.equal(await submitErrorReport(e2, '', t0 + REPORT_COOLDOWN_MS + 1000), 'duplicate');

    // Different error blocked during 30s cooldown
    assert.equal(await submitErrorReport(e3, '', t0 + 10_000), 'rate_limited');

    // Allowed once 30s passed
    assert.equal(await submitErrorReport(e3, '', t0 + REPORT_COOLDOWN_MS + 1000), 'sent');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('queues report locally when POST fails and flushes it on retry', async () => {
  setupGlobals();
  const originalFetch = globalThis.fetch;
  let shouldSucceed = false;
  globalThis.fetch = (async () => {
    if (!shouldSucceed) {
      return new Response('unavailable', { status: 503 });
    }
    return new Response('{}', { status: 200 });
  }) as typeof fetch;

  try {
    const entry = captureError(new Error('Offline crash'), { feature: 'homework' });
    assert.ok(entry);

    const t0 = 1_700_000_100_000;
    const outcome = await submitErrorReport(entry, 'Solving algebra', t0);
    assert.equal(outcome, 'queued');
    assert.equal(getQueuedErrorReports().length, 1);

    shouldSucceed = true;
    const flushed = await flushQueuedErrorReports(t0 + REPORT_COOLDOWN_MS + 5000);
    assert.equal(flushed, 1);
    assert.equal(getQueuedErrorReports().length, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('ignores harmless Vite HMR WebSocket closed errors', () => {
  setupGlobals();
  const err = new Error('WebSocket closed without opened.');
  err.stack = 'Error: WebSocket closed without opened.\n    at WebSocket.<anonymous> (https://example.test/@vite/client:234:30)';
  assert.equal(captureError(err, { source: 'unhandledrejection' }), null);

  const genericWsVite = new Error('WebSocket connection failed');
  genericWsVite.stack = 'at setupWebSocket (https://example.test/@vite/client:180:12)';
  assert.equal(captureError(genericWsVite, { source: 'unhandledrejection' }), null);

  // Real app errors mentioning WebSocket outside @vite/client must still be captured
  const appErr = new Error('WebSocket auth failed');
  appErr.stack = 'at connect (https://example.test/client/src/lib/live.ts:42:9)';
  assert.ok(captureError(appErr, { source: 'manual' }));
});
