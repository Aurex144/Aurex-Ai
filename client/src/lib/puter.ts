export interface PuterUser {
  username?: string;
  email?: string;
  uuid?: string;
}

export interface PuterTxt2ImgOptions {
  model?: string;
  provider?: string;
  ratio?: { w: number; h: number };
  aspect_ratio?: string;
  quality?: string;
  disable_safety_checker?: boolean;
}

export interface PuterChatOptions {
  model?: string;
  stream?: boolean;
  max_tokens?: number;
}

export interface PuterTxt2VidOptions {
  model?: string;
  seconds?: number;
  duration?: number;
  size?: string;
  input_reference?: string | Blob;
  last_frame?: string | Blob;
  testMode?: boolean;
}

export interface PuterTxt2SpeechOptions {
  provider?: string;
  model?: string;
  voice?: string;
  language?: string;
  testMode?: boolean;
}

export interface PuterSignInOptions {
  /** Supported Puter.js option: whether to auto-create a temporary user. */
  attempt_temp_user_creation?: boolean;
  /** Supported Puter.js option: prompt user to re-pick/switch account. */
  request_auth?: boolean;
}

export interface PuterSDK {
  auth: {
    isSignedIn: () => boolean | Promise<boolean>;
    signIn: (options?: PuterSignInOptions) => Promise<PuterUser | void>;
    signOut: () => Promise<void> | void;
    getUser: () => Promise<PuterUser>;
  };
  ai: {
    txt2img: (
      prompt: string,
      options?: PuterTxt2ImgOptions | boolean,
    ) => Promise<HTMLImageElement>;
    txt2vid?: (
      prompt: string,
      options?: PuterTxt2VidOptions | boolean,
    ) => Promise<HTMLVideoElement>;
    txt2speech?: (
      text: string,
      options?: PuterTxt2SpeechOptions | boolean,
    ) => Promise<HTMLAudioElement>;
    chat: (
      prompt: string,
      options?: PuterChatOptions,
    ) => Promise<string | { message?: { content?: string | Array<{ text?: string }> }; toString?: () => string }>;
    listModels?: () => Promise<Array<{ id?: string; name?: string }>>;
  };
  kv: {
    get: (key: string) => Promise<string | number | null | undefined>;
    set: (key: string, value: string | number) => Promise<boolean | void>;
    del?: (key: string) => Promise<boolean | void>;
  };
}

declare global {
  interface Window {
    puter?: PuterSDK;
  }
}

export interface PuterAuthErrorDetails {
  message: string;
  code: string | null;
  popupBlocked: boolean;
  timeIso: string;
  browser: string;
}

export interface PuterAuthSnapshot {
  isSignedIn: boolean;
  user: PuterUser | null;
  promptOpen: boolean;
  error: string | null;
  errorDetails: PuterAuthErrorDetails | null;
  showHelpCard: boolean;
  busy: boolean;
}

type SnapshotListener = (snapshot: PuterAuthSnapshot) => void;
type PendingAction = () => void | Promise<void>;

const PUTER_SIGNED_IN_CACHE_KEY = 'aurex_puter_signed_in';
const PUTER_USERNAME_CACHE_KEY = 'aurex_puter_username';

function readCachedSignedIn(): boolean {
  try {
    return localStorage.getItem(PUTER_SIGNED_IN_CACHE_KEY) === '1';
  } catch {
    return false;
  }
}

function readCachedUsername(): string | null {
  try {
    return localStorage.getItem(PUTER_USERNAME_CACHE_KEY) || null;
  } catch {
    return null;
  }
}

function writeCachedAuth(signedIn: boolean, username?: string | null): void {
  try {
    if (signedIn) {
      localStorage.setItem(PUTER_SIGNED_IN_CACHE_KEY, '1');
      if (username) {
        localStorage.setItem(PUTER_USERNAME_CACHE_KEY, username);
      }
    } else {
      localStorage.removeItem(PUTER_SIGNED_IN_CACHE_KEY);
      localStorage.removeItem(PUTER_USERNAME_CACHE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

let snapshot: PuterAuthSnapshot = {
  isSignedIn: typeof window !== 'undefined' ? readCachedSignedIn() : false,
  user:
    typeof window !== 'undefined' && readCachedUsername()
      ? { username: readCachedUsername() ?? undefined }
      : null,
  promptOpen: false,
  error: null,
  errorDetails: null,
  showHelpCard: false,
  busy: false,
};

let pendingActions: PendingAction[] = [];
let ensureResolvers: Array<(signedIn: boolean) => void> = [];
const listeners = new Set<SnapshotListener>();

function emitSnapshot(): void {
  for (const listener of listeners) {
    listener(snapshot);
  }
}

function updateSnapshot(patch: Partial<PuterAuthSnapshot>): void {
  snapshot = { ...snapshot, ...patch };
  emitSnapshot();
}

export function getPuter(): PuterSDK | null {
  if (typeof window === 'undefined') return null;
  return window.puter ?? null;
}

export function getPuterAuthSnapshot(): PuterAuthSnapshot {
  return snapshot;
}

export function subscribePuterAuth(listener: SnapshotListener): () => void {
  listeners.add(listener);
  listener(snapshot);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Checks Puter SDK sign-in state synchronously when possible.
 */
export function isPuterSignedIn(): boolean {
  const puter = getPuter();
  if (!puter?.auth?.isSignedIn) {
    return false;
  }
  try {
    const result = puter.auth.isSignedIn();
    return result === true;
  } catch {
    return false;
  }
}

export async function refreshPuterUser(): Promise<PuterUser | null> {
  const puter = getPuter();
  if (!puter?.auth) {
    updateSnapshot({ isSignedIn: false, user: null });
    return null;
  }
  try {
    const signedIn = await Promise.resolve(puter.auth.isSignedIn());
    if (!signedIn) {
      writeCachedAuth(false);
      updateSnapshot({ isSignedIn: false, user: null });
      return null;
    }
    let user: PuterUser | null = snapshot.user;
    try {
      user = (await puter.auth.getUser()) ?? null;
    } catch {
      // Keep cached user if getUser is temporarily unavailable
    }
    writeCachedAuth(true, user?.username ?? null);
    updateSnapshot({ isSignedIn: true, user });
    return user;
  } catch {
    return null;
  }
}

function resolveAllPending(signedIn: boolean): void {
  const resolvers = ensureResolvers.splice(0, ensureResolvers.length);
  for (const resolve of resolvers) {
    resolve(signedIn);
  }
  const actions = pendingActions.splice(0, pendingActions.length);
  if (signedIn) {
    for (const action of actions) {
      try {
        void Promise.resolve(action()).catch(() => {
          // Individual action handlers display user-facing errors
        });
      } catch {
        // ignore synchronous throw in queued continuation
      }
    }
  }
}

function extractRawAuthError(err: unknown): { message: string; code: string | null } {
  if (err instanceof Error) {
    const codeMatch = err.message.match(/\bcode[:\s#]*([A-Za-z0-9_-]{3,})\b/i);
    const propCode =
      'code' in err && (err as { code?: unknown }).code
        ? String((err as { code?: unknown }).code)
        : null;
    return {
      message: err.message || 'Unknown sign-in error',
      code: propCode || codeMatch?.[1] || null,
    };
  }
  if (typeof err === 'object' && err !== null) {
    const obj = err as { error?: unknown; message?: unknown; code?: unknown };
    const message = String(obj.message ?? obj.error ?? 'Unknown sign-in error');
    const codeMatch = message.match(/\bcode[:\s#]*([A-Za-z0-9_-]{3,})\b/i);
    return {
      message,
      code: obj.code ? String(obj.code) : codeMatch?.[1] || null,
    };
  }
  const message = String(err ?? 'Unknown sign-in error');
  const codeMatch = message.match(/\bcode[:\s#]*([A-Za-z0-9_-]{3,})\b/i);
  return { message, code: codeMatch?.[1] || null };
}

export function isPopupBlockedError(err: unknown): boolean {
  const { message } = extractRawAuthError(err);
  return /popup|pop-up|blocked/i.test(message);
}

export function isAuthWindowClosedError(err: unknown): boolean {
  const { message } = extractRawAuthError(err);
  return /auth_window_closed|window closed|cancel|abort/i.test(message);
}

/**
 * Friendly error formatter for Puter sign-in cancellations and failures.
 */
export function formatPuterAuthError(err: unknown): string {
  const { message } = extractRawAuthError(err);
  const lower = message.toLowerCase();
  if (isPopupBlockedError(err)) {
    return 'Your browser blocked the Puter popup. Click the popup icon in your address bar, allow popups for AUREX, then tap Try again.';
  }
  if (isAuthWindowClosedError(err)) {
    return 'The sign-in window closed before finishing. Open puter.com in a new tab, sign in there, then come back to AUREX. Chat, Homework, Image, and Animate still work normally.';
  }
  if (lower.includes('could not be created') || lower.includes('account')) {
    return 'Puter could not finish creating an account right now. Follow the steps below to continue.';
  }
  return 'Could not enable creation right now. Chat, Homework, Image, and Animate still work normally.';
}

export function buildPuterErrorDetails(err: unknown): PuterAuthErrorDetails {
  const { message, code } = extractRawAuthError(err);
  const browser =
    typeof navigator !== 'undefined' && navigator.userAgent
      ? navigator.userAgent
      : 'Unknown browser';
  return {
    message,
    code,
    popupBlocked: isPopupBlockedError(err),
    timeIso: new Date().toISOString(),
    browser,
  };
}

export function formatErrorDetailsForCopy(details: PuterAuthErrorDetails): string {
  return [
    'AUREX — Puter Sign-In Error Details',
    `Message: ${details.message}`,
    ...(details.code ? [`Code: ${details.code}`] : []),
    `Popup blocked: ${details.popupBlocked ? 'Yes' : 'No'}`,
    `Time: ${details.timeIso}`,
    `Browser: ${details.browser}`,
  ].join('\n');
}

/**
 * Reports auth failures to an optional global error handler with feature tag 'auth'.
 */
function reportPuterAuthFailure(err: unknown): void {
  try {
    const win =
      typeof window !== 'undefined'
        ? (window as unknown as {
            __aurexReportError?: (error: unknown, meta: { feature: string }) => void;
            reportError?: (error: unknown) => void;
          })
        : null;
    if (typeof win?.__aurexReportError === 'function') {
      win.__aurexReportError(err, { feature: 'auth' });
      return;
    }
    if (typeof win?.reportError === 'function') {
      const tagged =
        err instanceof Error
          ? err
          : new Error(`[auth] ${extractRawAuthError(err).message}`);
      win.reportError(tagged);
    }
  } catch {
    // Never let error reporting break user flow
  }
}

/**
 * Shared sign-in gate for every Puter-powered feature (Image, Video, Voice Animate, Media Tasks).
 *
 * - Returns `true` immediately when already signed in.
 * - Otherwise opens the AUREX "Turn on creation" glass card, remembers `onContinue`
 *   to run automatically after successful sign-in, and resolves `true`/`false`.
 */
export async function ensureSignedIn(onContinue?: PendingAction): Promise<boolean> {
  const puter = getPuter();
  if (!puter?.auth) {
    updateSnapshot({
      promptOpen: true,
      error: 'Creation tools are still loading. Please try again in a second.',
    });
    if (onContinue) {
      pendingActions.push(onContinue);
    }
    return new Promise<boolean>((resolve) => {
      ensureResolvers.push(resolve);
    });
  }

  try {
    const signedIn = await Promise.resolve(puter.auth.isSignedIn());
    if (signedIn) {
      if (!snapshot.isSignedIn || !snapshot.user?.username) {
        void refreshPuterUser();
      } else {
        writeCachedAuth(true, snapshot.user.username);
      }
      if (onContinue) {
        void Promise.resolve(onContinue());
      }
      return true;
    }
  } catch {
    // Fall through to open the sign-in card
  }

  writeCachedAuth(false);
  if (onContinue) {
    pendingActions.push(onContinue);
  }
  updateSnapshot({
    isSignedIn: false,
    promptOpen: true,
    error: null,
    errorDetails: null,
    showHelpCard: false,
  });

  return new Promise<boolean>((resolve) => {
    ensureResolvers.push(resolve);
  });
}

/**
 * Triggers `puter.auth.signIn()` synchronously inside a user click handler
 * so browser popup blockers never block the Puter sign-in dialog.
 */
export function startPuterSignInFromClick(): void {
  const puter = getPuter();
  if (!puter?.auth?.signIn) {
    updateSnapshot({
      busy: false,
      error: 'Creation tools are still loading. Please check your connection and try again.',
    });
    return;
  }

  updateSnapshot({ busy: true, error: null, errorDetails: null });

  const handleFailure = (err: unknown) => {
    const windowClosed = isAuthWindowClosedError(err);

    const finalizeFailure = () => {
      // Do not trigger a scary crash toast when the student closed/detached the auth window.
      if (!windowClosed) {
        reportPuterAuthFailure(err);
      }
      const details = buildPuterErrorDetails(err);
      updateSnapshot({
        busy: false,
        showHelpCard: true,
        error: formatPuterAuthError(err),
        errorDetails: details,
      });
    };

    // On Android Chrome, completing sign-in inside the popup can detach the window
    // and reject with auth_window_closed even though the session succeeded.
    if (windowClosed && puter.auth.isSignedIn) {
      Promise.resolve(puter.auth.isSignedIn())
        .then(async (signedIn) => {
          if (!signedIn) {
            finalizeFailure();
            return;
          }
          let user: PuterUser | null = snapshot.user;
          try {
            user = (await puter.auth.getUser()) ?? user;
          } catch {
            // Keep existing user info if getUser briefly fails
          }
          writeCachedAuth(true, user?.username ?? null);
          updateSnapshot({
            isSignedIn: true,
            user,
            promptOpen: false,
            showHelpCard: false,
            busy: false,
            error: null,
            errorDetails: null,
          });
          resolveAllPending(true);
        })
        .catch(() => finalizeFailure());
      return;
    }

    finalizeFailure();
  };

  let signInPromise: Promise<PuterUser | void>;
  try {
    // IMPORTANT: Called directly inside click handler — ZERO awaits before this line.
    // Uses only documented Puter.js signIn option (`attempt_temp_user_creation`).
    signInPromise = Promise.resolve(
      puter.auth.signIn({ attempt_temp_user_creation: false }),
    );
  } catch (err) {
    handleFailure(err);
    return;
  }

  signInPromise
    .then(async (returnedUser) => {
      let user: PuterUser | null =
        returnedUser && typeof returnedUser === 'object' ? returnedUser : null;
      if (!user?.username) {
        try {
          user = (await puter.auth.getUser()) ?? null;
        } catch {
          // ignore if getUser fails right after sign-in
        }
      }
      writeCachedAuth(true, user?.username ?? null);
      updateSnapshot({
        isSignedIn: true,
        user,
        promptOpen: false,
        showHelpCard: false,
        busy: false,
        error: null,
        errorDetails: null,
      });
      resolveAllPending(true);
    })
    .catch((err) => {
      handleFailure(err);
    });
}

/**
 * Re-checks puter.auth.isSignedIn() when the student returns from puter.com
 * (triggered by window focus or document visibilitychange) and automatically
 * continues any pending action if signed in.
 */
export async function checkPuterAuthOnReturn(): Promise<boolean> {
  if (!snapshot.promptOpen && pendingActions.length === 0) {
    return snapshot.isSignedIn;
  }
  const puter = getPuter();
  if (!puter?.auth?.isSignedIn) return false;
  try {
    const signedIn = await Promise.resolve(puter.auth.isSignedIn());
    if (!signedIn) return false;
    let user: PuterUser | null = snapshot.user;
    try {
      user = (await puter.auth.getUser()) ?? user;
    } catch {
      // Keep existing user info if getUser briefly fails
    }
    writeCachedAuth(true, user?.username ?? null);
    updateSnapshot({
      isSignedIn: true,
      user,
      promptOpen: false,
      showHelpCard: false,
      busy: false,
      error: null,
      errorDetails: null,
    });
    resolveAllPending(true);
    return true;
  } catch {
    return false;
  }
}

export function dismissPuterSignInCard(): void {
  updateSnapshot({
    promptOpen: false,
    showHelpCard: false,
    busy: false,
    error: null,
    errorDetails: null,
  });
  resolveAllPending(false);
}

export async function signOutPuter(): Promise<void> {
  const puter = getPuter();
  try {
    if (puter?.auth?.signOut) {
      await Promise.resolve(puter.auth.signOut());
    }
  } finally {
    writeCachedAuth(false);
    updateSnapshot({
      isSignedIn: false,
      user: null,
      promptOpen: false,
      showHelpCard: false,
      busy: false,
      error: null,
      errorDetails: null,
    });
  }
}

/**
 * Reset helper strictly for unit tests.
 */
export function __resetPuterAuthForTest(): void {
  pendingActions = [];
  ensureResolvers = [];
  snapshot = {
    isSignedIn: false,
    user: null,
    promptOpen: false,
    error: null,
    errorDetails: null,
    showHelpCard: false,
    busy: false,
  };
  emitSnapshot();
}
