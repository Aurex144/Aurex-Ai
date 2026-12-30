export const MIN_TTS_COOLDOWN_MS = 10_000;
export const MAX_TTS_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_RPM_COOLDOWN_MS = 60_000;
export const DEFAULT_DAILY_COOLDOWN_MS = 30 * 60 * 1000;

export function isTtsRateLimitError(err: unknown): boolean {
  const status = Number((err as { status?: unknown })?.status);
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return status === 429 || /429|rate limit|resource_exhausted|quota/i.test(msg);
}

/**
 * Parse Gemini 429 retry hints like "Please retry in 17h24m51s", "17h24m", or "49s".
 */
export function parseTtsRetryDelayMs(message: string): number {
  const match = message.match(/retry\s+in\s+(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+)s)?/i);
  if (match && (match[1] || match[2] || match[3])) {
    const hours = Number(match[1] ?? 0);
    const minutes = Number(match[2] ?? 0);
    const seconds = Number(match[3] ?? 0);
    const totalMs = (hours * 3600 + minutes * 60 + seconds) * 1000;
    if (Number.isFinite(totalMs) && totalMs > 0) {
      return Math.min(MAX_TTS_COOLDOWN_MS, Math.max(MIN_TTS_COOLDOWN_MS, totalMs));
    }
  }
  if (/per\s+day|daily/i.test(message)) {
    return DEFAULT_DAILY_COOLDOWN_MS;
  }
  return DEFAULT_RPM_COOLDOWN_MS;
}

/**
 * Return Gemini TTS models that are not currently in a 429 cooldown window.
 */
export function pickAvailableTtsModels<T extends string>(
  models: readonly T[],
  cooldownUntil: ReadonlyMap<string, number>,
  nowMs = Date.now(),
): T[] {
  return models.filter((m) => (cooldownUntil.get(m) ?? 0) <= nowMs);
}

/**
 * Compute remaining wait time (ms) until the earliest cooled-down model can be retried.
 */
export function getNextTtsRetryAfterMs(
  models: readonly string[],
  cooldownUntil: ReadonlyMap<string, number>,
  nowMs = Date.now(),
): number {
  let earliest = Number.POSITIVE_INFINITY;
  for (const m of models) {
    const until = cooldownUntil.get(m) ?? 0;
    if (until > nowMs && until < earliest) {
      earliest = until;
    }
  }
  return Number.isFinite(earliest) ? Math.max(1000, earliest - nowMs) : DEFAULT_RPM_COOLDOWN_MS;
}

export function formatShortRetryWindow(ms: number): string {
  const totalSec = Math.max(1, Math.ceil(ms / 1000));
  if (totalSec >= 3600) {
    const h = Math.floor(totalSec / 3600);
    const m = Math.ceil((totalSec % 3600) / 60);
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  if (totalSec >= 60) {
    return `${Math.ceil(totalSec / 60)}m`;
  }
  return `${totalSec}s`;
}
