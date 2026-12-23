export const FRIENDLY_QUOTA_MESSAGE =
  'AUREX is taking a short breather because usage is busy right now. Please try again in a minute.';

export class RateLimitError extends Error {
  readonly status = 429;
  constructor(message: string = FRIENDLY_QUOTA_MESSAGE) {
    super(message);
    this.name = 'RateLimitError';
  }
}

export interface BackoffOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Exponential backoff wrapper for HTTP 429 quota/rate-limit errors.
 */
export async function withBackoff429<T>(
  operation: (attempt: number) => Promise<T>,
  options: BackoffOptions = {},
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 600;
  const maxDelayMs = options.maxDelayMs ?? 8000;
  const sleep = options.sleep ?? defaultSleep;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation(attempt);
    } catch (err) {
      lastError = err;
      const is429 =
        err instanceof RateLimitError ||
        (typeof err === 'object' &&
          err !== null &&
          (('status' in err && Number((err as { status?: unknown }).status) === 429) ||
            ('message' in err && /429|RESOURCE_EXHAUSTED|rate limit|quota/i.test(String((err as { message?: unknown }).message)))));

      if (!is429 || attempt >= maxRetries) {
        if (is429) {
          throw new RateLimitError(FRIENDLY_QUOTA_MESSAGE);
        }
        throw err;
      }

      const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt));
      await sleep(expDelay);
    }
  }

  throw lastError instanceof Error ? lastError : new Error(FRIENDLY_QUOTA_MESSAGE);
}

export async function fetchJsonWithBackoff<T>(
  url: string,
  body: unknown,
  signal?: AbortSignal,
  backoffOptions?: BackoffOptions,
): Promise<T> {
  return withBackoff429(async () => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    if (res.status === 429) {
      throw new RateLimitError(FRIENDLY_QUOTA_MESSAGE);
    }
    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try {
        const data = (await res.json()) as { error?: string };
        if (data?.error) msg = data.error;
      } catch {
        // ignore JSON parse error
      }
      throw new Error(msg);
    }
    return (await res.json()) as T;
  }, backoffOptions);
}
