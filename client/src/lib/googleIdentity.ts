export interface GoogleCredentialResponse {
  credential?: string;
  select_by?: string;
}

export interface GooglePromptMomentNotification {
  isDisplayMoment?: () => boolean;
  isDisplayed?: () => boolean;
  isNotDisplayed?: () => boolean;
  getNotDisplayedReason?: () => string;
  isSkippedMoment?: () => boolean;
  getSkippedReason?: () => string;
  isDismissedMoment?: () => boolean;
  getDismissedReason?: () => string;
}

interface GoogleAccountsId {
  initialize(config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    context?: 'signin' | 'signup' | 'use';
    itp_support?: boolean;
    use_fedcm_for_button?: boolean;
  }): void;
  prompt(listener?: (notification: GooglePromptMomentNotification) => void): void;
  cancel(): void;
  renderButton(
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      logo_alignment?: 'left' | 'center';
      width?: number | string;
    },
  ): void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

export type GoogleAuthFallbackAction = 'cancelled' | 'redirect' | 'error';

export function resolveGoogleAuthFallbackAction(
  errorCode: string,
  options?: { alreadyTriedRedirect?: boolean },
): GoogleAuthFallbackAction {
  if (
    errorCode === 'auth/popup-closed-by-user' ||
    errorCode === 'auth/cancelled-popup-request'
  ) {
    return 'cancelled';
  }
  if (
    !options?.alreadyTriedRedirect &&
    (errorCode === 'auth/popup-blocked' ||
      errorCode === 'auth/operation-not-supported-in-this-environment')
  ) {
    return 'redirect';
  }
  return 'error';
}

export function shouldFallbackFromPromptMoment(
  notification: GooglePromptMomentNotification,
  manualTrigger: boolean,
): 'fallback' | 'cancelled' | 'handled' {
  if (notification.isNotDisplayed?.()) {
    return 'fallback';
  }
  if (notification.isSkippedMoment?.()) {
    const reason = notification.getSkippedReason?.() ?? '';
    if (!manualTrigger && reason === 'user_cancel') {
      return 'cancelled';
    }
    return manualTrigger ? 'fallback' : 'cancelled';
  }
  if (notification.isDismissedMoment?.()) {
    const reason = notification.getDismissedReason?.() ?? '';
    if (reason === 'credential_returned') {
      return 'handled';
    }
    if (reason === 'cancel_called' || reason === 'tap_outside' || reason === 'user_cancel') {
      return manualTrigger ? 'fallback' : 'cancelled';
    }
    return manualTrigger ? 'fallback' : 'cancelled';
  }
  return 'handled';
}

export function getFriendlyFirebaseAuthError(err: unknown, hostname?: string): string {
  const code = (err as { code?: string })?.code ?? '';
  const host =
    hostname ?? (typeof window !== 'undefined' ? window.location.hostname : 'this domain');
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Email or password did not match. Please try again.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'This email is already registered. Try logging in instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Please choose a password with at least 6 characters.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return '';
  }
  if (code === 'auth/unauthorized-domain') {
    return `Google Sign-In isn't authorized for ${host} yet. Add ${host} in Firebase Console → Authentication → Settings → Authorized domains, or sign in with Email below.`;
  }
  if (code === 'auth/popup-blocked') {
    return 'Sign-in popup was blocked. Allow popups for this site and try again, or use Email below.';
  }
  if (code === 'auth/operation-not-supported-in-this-environment') {
    return "Google Sign-In popup isn't supported inside this app window. Open AUREX in Chrome or use Email below.";
  }
  if (code === 'auth/web-storage-unsupported') {
    return 'Browser storage is blocked. Enable cookies/storage or open AUREX in Chrome.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error during sign-in. Check your internet connection and try again.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email using a different sign-in method.';
  }
  if (code === 'auth/internal-error') {
    return `Google Sign-In hit a configuration error. Check that ${host} is authorized in Firebase Auth, or use Email below.`;
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (code) {
    return `Could not complete sign-in (${code}). Please try again or use Email below.`;
  }
  return 'Could not complete sign-in right now. Please try again.';
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const nav = navigator as Navigator & { standalone?: boolean };
    return (
      Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
      nav.standalone === true
    );
  } catch {
    return false;
  }
}

export function isMobileUserAgent(userAgent?: string): boolean {
  const ua =
    userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
}

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const GIS_LOAD_TIMEOUT_MS = 6_000;

let gisLoadPromise: Promise<GoogleAccountsId | null> | null = null;
let initializedClientId: string | null = null;
let activeCredentialHandler: ((idToken: string) => void) | null = null;

export function loadGoogleIdentityScript(): Promise<GoogleAccountsId | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve(window.google.accounts.id);
  }
  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (api: GoogleAccountsId | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (!api) gisLoadPromise = null;
      resolve(api);
    };

    const timer = window.setTimeout(() => finish(null), GIS_LOAD_TIMEOUT_MS);

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_URL}"]`,
    );
    if (existing) {
      existing.addEventListener('load', () => finish(window.google?.accounts?.id ?? null), {
        once: true,
      });
      existing.addEventListener('error', () => finish(null), { once: true });
      if (window.google?.accounts?.id) {
        finish(window.google.accounts.id);
      }
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => finish(window.google?.accounts?.id ?? null);
    script.onerror = () => finish(null);
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function initializeGoogleIdentity(
  clientId: string,
  onCredential: (idToken: string) => void,
): Promise<GoogleAccountsId | null> {
  if (!clientId) return null;
  const api = await loadGoogleIdentityScript();
  if (!api) return null;

  activeCredentialHandler = onCredential;

  if (initializedClientId !== clientId) {
    api.initialize({
      client_id: clientId,
      callback: (response) => {
        if (response?.credential && activeCredentialHandler) {
          activeCredentialHandler(response.credential);
        }
      },
      auto_select: false,
      cancel_on_tap_outside: true,
      context: 'signin',
      itp_support: true,
      use_fedcm_for_button: true,
    });
    initializedClientId = clientId;
  }

  return api;
}

export function clearActiveGoogleCredentialHandler(
  handler: (idToken: string) => void,
): void {
  if (activeCredentialHandler === handler) {
    activeCredentialHandler = null;
  }
}

export function cancelGoogleAccountChooserPrompt(): void {
  try {
    window.google?.accounts?.id?.cancel();
  } catch {
    // ignore
  }
}

export function promptGoogleAccountChooser(
  options?: {
    onFallback?: (reason: string) => void;
    onCancelled?: () => void;
  },
): boolean {
  const api = typeof window !== 'undefined' ? window.google?.accounts?.id : undefined;
  if (!api) return false;
  try {
    // Use FedCM-compatible prompt() without deprecated isNotDisplayed/isSkippedMoment listeners.
    api.prompt((notification) => {
      if (notification.isDismissedMoment?.()) {
        const reason = notification.getDismissedReason?.() ?? '';
        if (reason === 'credential_returned') {
          return;
        }
        if (reason === 'cancel_called' || reason === 'tap_outside' || reason === 'user_cancel') {
          options?.onCancelled?.();
          return;
        }
        options?.onFallback?.(reason || 'dismissed');
      }
    });
    return true;
  } catch {
    return false;
  }
}

export function renderOfficialGoogleButton(
  container: HTMLElement,
  options?: { width?: number },
): boolean {
  const api = typeof window !== 'undefined' ? window.google?.accounts?.id : undefined;
  if (!api) return false;
  try {
    container.innerHTML = '';
    const clampedWidth = Math.max(200, Math.min(400, Math.round(options?.width ?? 340)));
    api.renderButton(container, {
      type: 'standard',
      theme: 'filled_black',
      size: 'large',
      text: 'continue_with',
      shape: 'pill',
      logo_alignment: 'left',
      width: clampedWidth,
    });
    return true;
  } catch {
    return false;
  }
}
