import { redactSecrets } from './security.ts';
import type {
  DiagnosticRecord,
  ErrorCategory,
  IntelligenceMode,
  ModelHealthSnapshot,
  ProviderId,
} from './types.ts';

/**
 * Parallel Execution Engine (System 07).
 * Executes independent async tasks with a strict concurrency cap and partial failure handling.
 */
export async function runWithConcurrency<T>(
  tasks: Array<() => Promise<T>>,
  maxConcurrency: number,
): Promise<Array<{ ok: true; value: T } | { ok: false; error: unknown }>> {
  const limit = Math.max(1, Math.min(maxConcurrency, 6));
  const results: Array<{ ok: true; value: T } | { ok: false; error: unknown }> = new Array(
    tasks.length,
  );
  let nextIdx = 0;

  const worker = async () => {
    while (nextIdx < tasks.length) {
      const idx = nextIdx++;
      try {
        results[idx] = { ok: true, value: await tasks[idx]() };
      } catch (error) {
        results[idx] = { ok: false, error };
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

/**
 * Error classifier for Adaptive Retry Controller & Failover (System 09 & Additional #9).
 */
export function classifyUpstreamError(err: unknown): {
  category: ErrorCategory;
  retryable: boolean;
  shouldFailover: boolean;
} {
  if (!err || typeof err !== 'object') {
    return { category: 'unknown', retryable: false, shouldFailover: true };
  }
  const e = err as { status?: number; statusCode?: number; code?: string | number; message?: string; name?: string };
  const status = Number(e.status ?? e.statusCode ?? 0);
  const msg = String(e.message ?? '');
  const name = String(e.name ?? '');

  if (name === 'AbortError' || /aborted/i.test(msg)) {
    return { category: 'aborted', retryable: false, shouldFailover: false };
  }
  if (/timeout|timed out/i.test(msg)) {
    return { category: 'timeout', retryable: true, shouldFailover: true };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)) {
    const isQuota = /quota|exceeded|insufficient/i.test(msg);
    return {
      category: isQuota ? 'quota_exhausted' : 'rate_limit',
      retryable: !isQuota,
      shouldFailover: true,
    };
  }
  if (status === 401 || status === 403 || /permission|forbidden|api key|unauthorized/i.test(msg)) {
    return { category: 'auth_failure', retryable: false, shouldFailover: true };
  }
  if (status === 404 || /model.*not found|invalid model/i.test(msg)) {
    return { category: 'invalid_model', retryable: false, shouldFailover: true };
  }
  if (status === 400 && /context|token|too long/i.test(msg)) {
    return { category: 'context_overflow', retryable: false, shouldFailover: false };
  }
  if (
    status >= 500 ||
    /service_unavailable|overloaded|high demand|temporarily unavailable|capacity|busy|try again shortly|\bhdd\b/i.test(
      msg,
    )
  ) {
    return { category: 'provider_outage', retryable: true, shouldFailover: true };
  }
  if (/ECONNRESET|ENOTFOUND|fetch failed|network/i.test(msg)) {
    return { category: 'network_error', retryable: true, shouldFailover: true };
  }
  return { category: 'unknown', retryable: false, shouldFailover: true };
}

export async function waitBackoff(attempt: number, signal?: AbortSignal): Promise<void> {
  const baseMs = Math.min(2600, 320 * Math.pow(2, attempt));
  const jitter = Math.floor(Math.random() * 180);
  const delayMs = baseMs + jitter;
  await new Promise<void>((resolve) => {
    const t = setTimeout(resolve, delayMs);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        resolve();
      },
      { once: true },
    );
  });
}

/**
 * Smart Performance Engine Cache (System 08).
 * Strictly isolated by user key, mode, model, and prompt hash.
 * Never caches time-sensitive/current-information responses.
 */
interface CachedResponse {
  text: string;
  modelId: string;
  providerId: ProviderId;
  createdAt: number;
  ttlMs: number;
}

export class ResponseCache {
  private readonly store = new Map<string, CachedResponse>();
  private readonly inFlight = new Map<string, Promise<string>>();
  private readonly maxEntries = 200;
  public hits = 0;
  public misses = 0;
  public deduplicated = 0;

  buildKey(params: {
    userKey: string;
    mode: IntelligenceMode;
    modelId: string;
    prompt: string;
    contextSignature: string;
  }): string {
    const normPrompt = params.prompt.trim().toLowerCase().replace(/\s+/g, ' ');
    return `${params.userKey}|${params.mode}|${params.modelId}|${params.contextSignature}|${normPrompt}`;
  }

  get(key: string, now = Date.now()): CachedResponse | null {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses++;
      return null;
    }
    if (now - entry.createdAt > entry.ttlMs) {
      this.store.delete(key);
      this.misses++;
      return null;
    }
    // LRU touch
    this.store.delete(key);
    this.store.set(key, entry);
    this.hits++;
    return entry;
  }

  set(key: string, entry: Omit<CachedResponse, 'createdAt'>, now = Date.now()): void {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }
    this.store.set(key, { ...entry, createdAt: now });
  }

  getInFlight(key: string): Promise<string> | undefined {
    const p = this.inFlight.get(key);
    if (p) this.deduplicated++;
    return p;
  }

  trackInFlight(key: string, promise: Promise<string>): void {
    this.inFlight.set(key, promise);
    void promise.finally(() => {
      if (this.inFlight.get(key) === promise) {
        this.inFlight.delete(key);
      }
    });
  }

  clear(): void {
    this.store.clear();
    this.inFlight.clear();
  }
}

/**
 * Model Health Monitor & Circuit Breaker (Additional #15).
 */
export class ModelHealthMonitor {
  private readonly health = new Map<string, ModelHealthSnapshot>();
  private readonly failureThreshold = 3;
  private readonly cooldownMs = 60_000;

  private ensure(providerId: ProviderId, modelId: string): ModelHealthSnapshot {
    const key = `${providerId}:${modelId}`;
    let snap = this.health.get(key);
    if (!snap) {
      snap = {
        providerId,
        modelId,
        requests: 0,
        successes: 0,
        failures: 0,
        consecutiveFailures: 0,
        circuitOpenUntil: null,
        avgLatencyMs: 0,
        avgFirstTokenMs: 0,
      };
      this.health.set(key, snap);
    }
    return snap;
  }

  isHealthy(providerId: ProviderId, modelId: string, now = Date.now()): boolean {
    const snap = this.health.get(`${providerId}:${modelId}`);
    if (!snap) return true;
    if (snap.circuitOpenUntil && now < snap.circuitOpenUntil) return false;
    return true;
  }

  recordSuccess(
    providerId: ProviderId,
    modelId: string,
    totalLatencyMs: number,
    firstTokenMs: number | null,
    now = Date.now(),
  ): void {
    const snap = this.ensure(providerId, modelId);
    snap.requests++;
    snap.successes++;
    snap.consecutiveFailures = 0;
    snap.circuitOpenUntil = null;
    snap.lastSuccessAt = now;
    snap.avgLatencyMs =
      snap.successes === 1
        ? totalLatencyMs
        : Math.round(snap.avgLatencyMs * 0.8 + totalLatencyMs * 0.2);
    if (firstTokenMs !== null) {
      snap.avgFirstTokenMs =
        snap.avgFirstTokenMs === 0
          ? firstTokenMs
          : Math.round(snap.avgFirstTokenMs * 0.8 + firstTokenMs * 0.2);
    }
  }

  recordFailure(
    providerId: ProviderId,
    modelId: string,
    category: ErrorCategory,
    now = Date.now(),
    isPaidTierBlock?: boolean,
  ): void {
    const snap = this.ensure(providerId, modelId);
    snap.requests++;
    snap.failures++;
    snap.consecutiveFailures++;
    snap.lastErrorCategory = category;
    snap.lastErrorAt = now;
    if (category === 'auth_failure' || (category === 'quota_exhausted' && isPaidTierBlock)) {
      snap.circuitOpenUntil = now + 10 * 60_000;
    } else if (category === 'quota_exhausted') {
      snap.circuitOpenUntil = now + 30_000;
    } else if (snap.consecutiveFailures >= this.failureThreshold) {
      snap.circuitOpenUntil = now + this.cooldownMs;
    }
  }

  getSnapshots(): ModelHealthSnapshot[] {
    return Array.from(this.health.values()).map((s) => ({ ...s }));
  }
}

/**
 * Continuous Quality Controller & Non-PII Diagnostics Ring Buffer (System 10 & Section 12).
 * Never stores API keys, passwords, credentials, or raw personal message contents.
 */
export class DiagnosticsStore {
  private readonly records: DiagnosticRecord[] = [];
  private readonly maxRecords = 200;

  record(entry: DiagnosticRecord): void {
    const sanitized: DiagnosticRecord = {
      ...entry,
      routingRationale: redactSecrets(entry.routingRationale).slice(0, 240),
      fallbackReason: entry.fallbackReason
        ? redactSecrets(entry.fallbackReason).slice(0, 200)
        : undefined,
    };
    this.records.push(sanitized);
    if (this.records.length > this.maxRecords) {
      this.records.shift();
    }
  }

  getRecent(limit = 50): DiagnosticRecord[] {
    return this.records.slice(-Math.max(1, Math.min(limit, this.maxRecords)));
  }

  getSummary() {
    const total = this.records.length;
    if (total === 0) {
      return {
        totalRequests: 0,
        localHandledCount: 0,
        cacheHitCount: 0,
        searchExecutedCount: 0,
        fallbackCount: 0,
        verificationFailureCount: 0,
        avgLatencyMs: 0,
        avgFirstTokenLatencyMs: 0,
        byMode: {},
        byModel: {},
      };
    }

    let localHandled = 0;
    let cacheHits = 0;
    let searches = 0;
    let fallbacks = 0;
    let verifyFailures = 0;
    let sumLatency = 0;
    let sumTtft = 0;
    let ttftCount = 0;
    const byMode: Record<string, number> = {};
    const byModel: Record<string, number> = {};

    for (const r of this.records) {
      if (r.localProcessingUsed) localHandled++;
      if (r.cacheHit) cacheHits++;
      if (r.searchExecuted) searches++;
      if (r.fallbackOccurred) fallbacks++;
      if (r.verificationExecuted && !r.verificationPassed) verifyFailures++;
      sumLatency += r.totalLatencyMs;
      if (r.firstTokenLatencyMs !== null) {
        sumTtft += r.firstTokenLatencyMs;
        ttftCount++;
      }
      byMode[r.mode] = (byMode[r.mode] ?? 0) + 1;
      byModel[r.actualModelId] = (byModel[r.actualModelId] ?? 0) + 1;
    }

    return {
      totalRequests: total,
      localHandledCount: localHandled,
      cacheHitCount: cacheHits,
      searchExecutedCount: searches,
      fallbackCount: fallbacks,
      verificationFailureCount: verifyFailures,
      avgLatencyMs: Math.round(sumLatency / total),
      avgFirstTokenLatencyMs: ttftCount > 0 ? Math.round(sumTtft / ttftCount) : 0,
      byMode,
      byModel,
    };
  }
}

export const responseCache = new ResponseCache();
export const modelHealthMonitor = new ModelHealthMonitor();
export const diagnosticsStore = new DiagnosticsStore();
