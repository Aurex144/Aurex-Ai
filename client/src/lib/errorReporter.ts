/**
 * AUREX Global Error & Feedback Reporter.
 *
 * Replace YOUR_FORMSPREE_ID below with your real Formspree form ID
 * (for example: https://formspree.io/f/abcdwxyz).
 */
export const FORMSPREE_ENDPOINT = 'https://formspree.io/f/YOUR_FORMSPREE_ID';

export const APP_VERSION = '1.0.0';
export const MAX_STACK_LENGTH = 2000;
export const REPORT_COOLDOWN_MS = 30_000;
export const MAX_QUEUED_REPORTS = 10;

const LAST_SENT_AT_KEY = 'aurex_error_last_sent_at';
const LAST_FINGERPRINT_KEY = 'aurex_error_last_fingerprint';
const QUEUE_KEY = 'aurex_error_report_queue';

export type ErrorFeature =
  | 'chat'
  | 'homework'
  | 'image'
  | 'video'
  | 'animate'
  | 'tasks'
  | 'auth'
  | 'other';

const VALID_FEATURES = new Set<ErrorFeature>([
  'chat',
  'homework',
  'image',
  'video',
  'animate',
  'tasks',
  'auth',
  'other',
]);

export interface CapturedError {
  id: string;
  feature: ErrorFeature;
  mode: string;
  screen: string;
  message: string;
  stack: string;
  timestamp: string;
  fingerprint: string;
  browserDevice: string;
  source: 'onerror' | 'unhandledrejection' | 'error-boundary' | 'manual';
}

export interface ErrorReportPayload {
  subject: string;
  appVersion: string;
  timestamp: string;
  feature: ErrorFeature;
  mode: string;
  screen: string;
  errorMessage: string;
  stackTrace: string;
  browserDevice: string;
  note: string;
}

export interface QueuedErrorReport {
  id: string;
  fingerprint: string;
  payload: ErrorReportPayload;
  queuedAt: number;
}

export type SendReportOutcome =
  | 'sent'
  | 'queued'
  | 'rate_limited'
  | 'duplicate'
  | 'empty';

export interface ErrorFeedbackState {
  currentError: CapturedError | null;
  toastVisible: boolean;
  sheetOpen: boolean;
}

type StateListener = (state: ErrorFeedbackState) => void;

let currentContext: { mode: string; screen: string } = {
  mode: 'chat',
  screen: 'chat',
};

let feedbackState: ErrorFeedbackState = {
  currentError: null,
  toastVisible: false,
  sheetOpen: false,
};

let handlersInstalled = false;
let flushingQueue = false;
const listeners = new Set<StateListener>();

function emitState(): void {
  for (const listener of listeners) {
    listener(feedbackState);
  }
}

function makeReportId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `err-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeFeature(raw?: string | null): ErrorFeature {
  const value = String(raw ?? '').trim().toLowerCase() as ErrorFeature;
  return VALID_FEATURES.has(value) ? value : 'other';
}

export function inferFeatureFromContext(mode?: string | null, stack?: string | null): ErrorFeature {
  const s = String(stack ?? '').toLowerCase();
  if (s.includes('/features/video/') || s.includes('videopipeline')) return 'video';
  if (s.includes('/features/image/') || s.includes('puterimage')) return 'image';
  if (s.includes('/features/animate/')) return 'animate';
  if (s.includes('/features/puter/') || s.includes('puter.ts')) return 'auth';
  if (s.includes('homework')) return 'homework';
  if (s.includes('task')) return 'tasks';

  const normalizedMode = String(mode ?? '').trim().toLowerCase();
  if (VALID_FEATURES.has(normalizedMode as ErrorFeature)) {
    return normalizedMode as ErrorFeature;
  }
  return 'other';
}

/**
 * Removes obvious personal/account tokens (emails, query strings, bearer tokens)
 * before storing or transmitting an error message or stack trace.
 */
export function redactSensitiveText(input: string): string {
  return String(input ?? '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/Bearer\s+[A-Za-z0-9._\-+=]+/gi, 'Bearer [redacted]')
    .replace(/([?&](?:token|key|api_key|apikey|email|user|uid|auth|session|sig)=)[^&\s]+/gi, '$1[redacted]')
    .replace(/\bdata:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/g, '[image-data]')
    .replace(/(?<!\w)(?!\d{4}-\d{2}-\d{2}(?!\d))(?:\+?\d|\(\d{2,4}\))[\d\s\-()]{7,}\d(?!\w)/g, '[phone]');
}

export function trimStackTrace(stack?: string | null, maxLen = MAX_STACK_LENGTH): string {
  const cleaned = redactSensitiveText(String(stack ?? '').trim());
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 16)}\n...[truncated]`;
}

export function formatTimestampWithTimezone(date: Date = new Date()): string {
  const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0');
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const offsetHours = Math.floor(Math.abs(offsetMinutes) / 60);
  const offsetMins = Math.abs(offsetMinutes) % 60;
  const isoLocal = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${sign}${pad(offsetHours)}:${pad(offsetMins)}`;
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    tz = '';
  }
  return tz ? `${isoLocal} (${tz})` : isoLocal;
}

export function getBrowserDeviceInfo(): string {
  if (typeof navigator === 'undefined') return 'Unknown environment';
  const parts: string[] = [];
  if (navigator.userAgent) parts.push(navigator.userAgent);
  const plat = (navigator as { platform?: string }).platform;
  if (plat) parts.push(`platform=${plat}`);
  if (navigator.language) parts.push(`lang=${navigator.language}`);
  if (typeof window !== 'undefined' && window.innerWidth && window.innerHeight) {
    parts.push(`viewport=${window.innerWidth}x${window.innerHeight}`);
  }
  parts.push(`online=${navigator.onLine ? 'yes' : 'no'}`);
  return parts.join(' | ');
}

export function computeErrorFingerprint(
  feature: ErrorFeature,
  message: string,
  stack: string,
): string {
  const shortMsg = message.trim().slice(0, 120);
  const topLine =
    stack
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.startsWith('at ') || line.includes('@') || line.includes(':')) ?? '';
  return `${feature}|${shortMsg}|${topLine.slice(0, 120)}`;
}

export function buildErrorReportPayload(
  entry: CapturedError,
  optionalNote = '',
): ErrorReportPayload {
  const safeMessage = redactSensitiveText(entry.message || 'Unexpected error').slice(0, 400);
  const shortSubjectMessage = safeMessage.replace(/\s+/g, ' ').slice(0, 72);
  const safeNote = redactSensitiveText(optionalNote.trim()).slice(0, 600);

  return {
    subject: `[AUREX] ${entry.feature} - ${shortSubjectMessage}`,
    appVersion: APP_VERSION,
    timestamp: entry.timestamp,
    feature: entry.feature,
    mode: entry.mode || 'chat',
    screen: entry.screen || 'unknown',
    errorMessage: safeMessage,
    stackTrace: trimStackTrace(entry.stack, MAX_STACK_LENGTH),
    browserDevice: entry.browserDevice,
    note: safeNote,
  };
}

export function formatErrorReportPlainText(payload: ErrorReportPayload): string {
  return [
    payload.subject,
    `App Version: ${payload.appVersion}`,
    `Time: ${payload.timestamp}`,
    `Feature: ${payload.feature}`,
    `Mode: ${payload.mode}`,
    `Screen: ${payload.screen}`,
    `Error: ${payload.errorMessage}`,
    ...(payload.note ? [`Student Note: ${payload.note}`] : []),
    `Device: ${payload.browserDevice}`,
    ...(payload.stackTrace ? ['Stack Trace:', payload.stackTrace] : []),
  ].join('\n');
}

function readStorage(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch {
    // ignore quota / privacy mode errors
  }
}

function readQueue(): QueuedErrorReport[] {
  const raw = readStorage(QUEUE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedErrorReport[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: QueuedErrorReport[]): void {
  writeStorage(QUEUE_KEY, JSON.stringify(items.slice(-MAX_QUEUED_REPORTS)));
}

export function getQueuedErrorReports(): QueuedErrorReport[] {
  return readQueue();
}

function enqueueReport(item: QueuedErrorReport): void {
  const queue = readQueue();
  if (queue.length > 0 && queue[queue.length - 1].fingerprint === item.fingerprint) {
    return;
  }
  queue.push(item);
  writeQueue(queue);
}

function getLastSentAt(): number {
  const raw = Number(readStorage(LAST_SENT_AT_KEY) ?? 0);
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

function getLastFingerprint(): string {
  return readStorage(LAST_FINGERPRINT_KEY) ?? '';
}

function markReportSent(fingerprint: string, nowMs: number): void {
  writeStorage(LAST_SENT_AT_KEY, String(nowMs));
  writeStorage(LAST_FINGERPRINT_KEY, fingerprint);
}

export function checkReportGuard(
  fingerprint: string,
  nowMs: number = Date.now(),
): 'allowed' | 'rate_limited' | 'duplicate' {
  if (fingerprint && getLastFingerprint() === fingerprint) {
    return 'duplicate';
  }
  const lastAt = getLastSentAt();
  if (lastAt > 0 && nowMs - lastAt < REPORT_COOLDOWN_MS) {
    return 'rate_limited';
  }
  return 'allowed';
}

function shouldIgnoreNoise(message: string, stack = ''): boolean {
  const lower = message.toLowerCase();
  const lowerStack = stack.toLowerCase();
  return (
    lower.includes('resizeobserver loop limit exceeded') ||
    lower.includes('resizeobserver loop completed with undelivered notifications') ||
    lower.includes('formspree.io') ||
    lower.includes('websocket closed without opened') ||
    (lower.includes('websocket') && lowerStack.includes('/@vite/client'))
  );
}

function extractErrorFields(err: unknown): { message: string; stack: string } {
  if (err instanceof Error) {
    return {
      message: err.message || err.name || 'Unexpected error',
      stack: err.stack || '',
    };
  }
  if (typeof err === 'string') {
    return { message: err, stack: '' };
  }
  if (err && typeof err === 'object') {
    const obj = err as { message?: unknown; error?: unknown; stack?: unknown };
    const message = String(obj.message ?? obj.error ?? 'Unexpected error');
    const stack = typeof obj.stack === 'string' ? obj.stack : '';
    return { message, stack };
  }
  return { message: String(err ?? 'Unexpected error'), stack: '' };
}

export function setErrorContext(next: { mode?: string; screen?: string }): void {
  if (next.mode) currentContext.mode = next.mode;
  if (next.screen) currentContext.screen = next.screen;
}

export function getErrorFeedbackState(): ErrorFeedbackState {
  return feedbackState;
}

export function subscribeErrorFeedback(listener: StateListener): () => void {
  listeners.add(listener);
  listener(feedbackState);
  return () => {
    listeners.delete(listener);
  };
}

export function captureError(
  err: unknown,
  options?: {
    feature?: ErrorFeature | string;
    source?: CapturedError['source'];
    componentStack?: string;
    showToast?: boolean;
  },
): CapturedError | null {
  try {
    const extracted = extractErrorFields(err);
    const rawMessage = extracted.message.trim() || 'Unexpected error';
    const combinedStack = [extracted.stack, options?.componentStack ?? '']
      .filter(Boolean)
      .join('\n');
    if (shouldIgnoreNoise(rawMessage, combinedStack)) return null;
    const safeMessage = redactSensitiveText(rawMessage).slice(0, 400);
    const safeStack = trimStackTrace(combinedStack, MAX_STACK_LENGTH);
    const feature = options?.feature
      ? normalizeFeature(options.feature)
      : inferFeatureFromContext(currentContext.mode, combinedStack);
    const fingerprint = computeErrorFingerprint(feature, safeMessage, safeStack);

    const entry: CapturedError = {
      id: makeReportId(),
      feature,
      mode: currentContext.mode || 'chat',
      screen: currentContext.screen || 'unknown',
      message: safeMessage,
      stack: safeStack,
      timestamp: formatTimestampWithTimezone(),
      fingerprint,
      browserDevice: getBrowserDeviceInfo(),
      source: options?.source ?? 'manual',
    };

    const showToast = options?.showToast !== false && options?.source !== 'error-boundary';
    feedbackState = {
      currentError: entry,
      toastVisible: showToast ? true : feedbackState.toastVisible,
      sheetOpen: feedbackState.sheetOpen,
    };
    emitState();
    return entry;
  } catch {
    return null;
  }
}

export function dismissErrorToast(): void {
  feedbackState = { ...feedbackState, toastVisible: false };
  emitState();
}

export function openErrorReportSheet(): void {
  if (!feedbackState.currentError) return;
  feedbackState = { ...feedbackState, toastVisible: false, sheetOpen: true };
  emitState();
}

export function closeErrorReportSheet(): void {
  feedbackState = { ...feedbackState, sheetOpen: false };
  emitState();
}

async function postToFormspree(payload: ErrorReportPayload): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  if (typeof fetch !== 'function') {
    return false;
  }
  try {
    const res = await fetch(FORMSPREE_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function submitErrorReport(
  entry: CapturedError | null,
  optionalNote = '',
  nowMs: number = Date.now(),
): Promise<SendReportOutcome> {
  if (!entry) return 'empty';

  const guard = checkReportGuard(entry.fingerprint, nowMs);
  if (guard === 'duplicate') return 'duplicate';
  if (guard === 'rate_limited') return 'rate_limited';

  const payload = buildErrorReportPayload(entry, optionalNote);
  const sent = await postToFormspree(payload);

  if (sent) {
    markReportSent(entry.fingerprint, nowMs);
    return 'sent';
  }

  // Queue locally for later retry (never lose the report on failure/offline)
  enqueueReport({
    id: entry.id,
    fingerprint: entry.fingerprint,
    payload,
    queuedAt: nowMs,
  });
  return 'queued';
}

export async function flushQueuedErrorReports(nowMs: number = Date.now()): Promise<number> {
  if (flushingQueue) return 0;
  const queue = readQueue();
  if (queue.length === 0) return 0;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;

  flushingQueue = true;
  let sentCount = 0;
  try {
    const next = queue[0];
    const guard = checkReportGuard(next.fingerprint, nowMs);
    if (guard === 'duplicate') {
      writeQueue(queue.slice(1));
      return 0;
    }
    if (guard === 'rate_limited') {
      return 0;
    }

    const ok = await postToFormspree(next.payload);
    if (ok) {
      markReportSent(next.fingerprint, nowMs);
      writeQueue(queue.slice(1));
      sentCount += 1;
    }
  } catch {
    // Keep queue intact for next retry
  } finally {
    flushingQueue = false;
  }
  return sentCount;
}

export function installGlobalErrorHandlers(): void {
  if (typeof window === 'undefined' || handlersInstalled) return;
  handlersInstalled = true;

  const win = window as unknown as {
    __aurexReportError?: (error: unknown, meta?: { feature?: string }) => void;
  };

  win.__aurexReportError = (error: unknown, meta?: { feature?: string }) => {
    captureError(error, {
      feature: meta?.feature ? normalizeFeature(meta.feature) : undefined,
      source: 'manual',
      showToast: true,
    });
  };

  window.onerror = (message, source, lineno, colno, error) => {
    const errObj =
      error ??
      new Error(
        `${String(message || 'Script error')}${source ? ` (${source}:${lineno ?? 0}:${colno ?? 0})` : ''}`,
      );
    captureError(errObj, { source: 'onerror', showToast: true });
    return false;
  };

  window.onunhandledrejection = (event: PromiseRejectionEvent) => {
    captureError(event?.reason ?? new Error('Unhandled promise rejection'), {
      source: 'unhandledrejection',
      showToast: true,
    });
  };

  window.addEventListener('online', () => {
    void flushQueuedErrorReports();
  });

  // Gentle retry on load for any queued reports from earlier offline sessions
  window.setTimeout(() => {
    void flushQueuedErrorReports();
  }, 4000);
}

/**
 * Reset helper strictly for unit tests.
 */
export function __resetErrorReporterForTest(): void {
  handlersInstalled = false;
  flushingQueue = false;
  currentContext = { mode: 'chat', screen: 'chat' };
  feedbackState = { currentError: null, toastVisible: false, sheetOpen: false };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(LAST_SENT_AT_KEY);
      localStorage.removeItem(LAST_FINGERPRINT_KEY);
      localStorage.removeItem(QUEUE_KEY);
    }
  } catch {
    // ignore
  }
  emitState();
}
