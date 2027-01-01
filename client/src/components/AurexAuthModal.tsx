import { ChevronLeft, Loader2, Lock, Mail, X } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  getGoogleOAuthClientId,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogleFlow,
  signInWithGoogleIdToken,
  signUpWithEmail,
} from '../lib/firebase';
import {
  cancelGoogleAccountChooserPrompt,
  clearActiveGoogleCredentialHandler,
  getFriendlyFirebaseAuthError,
  initializeGoogleIdentity,
  promptGoogleAccountChooser,
  renderOfficialGoogleButton,
} from '../lib/googleIdentity';

export interface AurexAuthModalProps {
  featureTitle?: string;
  featureSubtitle?: string;
  onSuccess: (greeting: string) => void;
  onDismiss: () => void;
}

const GoogleGlyph: React.FC = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

export const AurexAuthModal: React.FC<AurexAuthModalProps> = ({
  featureTitle = 'Sign in to AUREX',
  featureSubtitle = 'Choose your Google account to keep your chats and memory private.',
  onSuccess,
  onDismiss,
}) => {
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [tab, setTab] = useState<'login' | 'signup'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [gisReady, setGisReady] = useState(false);
  const gisButtonHostRef = useRef<HTMLDivElement | null>(null);
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  const runFirebasePopupOrRedirect = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const outcome = await signInWithGoogleFlow({ allowRedirectFallback: true });
      if (outcome.redirected || outcome.cancelled) {
        return;
      }
      if (outcome.user) {
        const firstName = (outcome.user.displayName || '').trim().split(/\s+/)[0];
        onSuccessRef.current(
          firstName ? `Welcome, ${firstName}. You're signed in.` : "Welcome! You're signed in.",
        );
      }
    } catch (err) {
      const msg = getFriendlyFirebaseAuthError(err);
      if (msg) setError(msg);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const clientId = getGoogleOAuthClientId();
    if (!clientId) return;

    let cancelled = false;
    const handleCredential = (idToken: string) => {
      if (cancelled) return;
      setBusy(true);
      setError(null);
      void signInWithGoogleIdToken(idToken)
        .then((user) => {
          if (cancelled) return;
          const firstName = (user.displayName || '').trim().split(/\s+/)[0];
          onSuccessRef.current(
            firstName ? `Welcome, ${firstName}. You're signed in.` : "Welcome! You're signed in.",
          );
        })
        .catch((err) => {
          if (cancelled) return;
          const msg = getFriendlyFirebaseAuthError(err);
          if (msg) setError(msg);
        })
        .finally(() => {
          if (!cancelled) setBusy(false);
        });
    };

    void initializeGoogleIdentity(clientId, handleCredential).then((api) => {
      if (cancelled || !api) return;

      const host = gisButtonHostRef.current;
      if (host && !showEmailForm) {
        const width = host.clientWidth > 0 ? Math.min(host.clientWidth, 352) : 320;
        const rendered = renderOfficialGoogleButton(host, { width });
        if (rendered) {
          setGisReady(true);
        }
      }

      // Automatically surface Chrome's native FedCM Account Chooser sheet when accounts exist.
      if (!showEmailForm) {
        promptGoogleAccountChooser();
      }
    });

    return () => {
      cancelled = true;
      clearActiveGoogleCredentialHandler(handleCredential);
      cancelGoogleAccountChooserPrompt();
    };
  }, [showEmailForm]);

  const handleGoogleClick = () => {
    if (busy) return;
    setError(null);
    cancelGoogleAccountChooserPrompt();
    void runFirebasePopupOrRedirect();
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    setResetSent(false);
    try {
      const user =
        tab === 'signup'
          ? await signUpWithEmail(trimmedEmail, password, displayName)
          : await signInWithEmail(trimmedEmail, password);
      const firstName = (user.displayName || displayName || '').trim().split(/\s+/)[0];
      onSuccess(firstName ? `Welcome, ${firstName}. You're signed in.` : "Welcome! You're signed in.");
    } catch (err) {
      const msg = getFriendlyFirebaseAuthError(err);
      if (msg) setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your email above first so we can send a reset link.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await sendPasswordReset(trimmedEmail);
      setResetSent(true);
    } catch (err) {
      const msg = getFriendlyFirebaseAuthError(err);
      if (msg) setError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={featureTitle}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onDismiss();
      }}
    >
      <div className="glass glass-3 relative w-full max-w-[400px] rounded-[24px] p-6 text-[var(--text)]">
        <button
          type="button"
          onClick={onDismiss}
          disabled={busy}
          aria-label="Close sign in"
          className="absolute right-4 top-4 inline-flex h-[44px] w-[44px] items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
        >
          <X className="h-4.5 w-4.5" />
        </button>

        <div className="pr-10">
          <h2 className="text-[19px] font-semibold tracking-tight text-[var(--text)]">
            {featureTitle}
          </h2>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--muted)]">
            {showEmailForm ? 'Sign in or create an account with your email.' : featureSubtitle}
          </p>
        </div>

        {!showEmailForm ? (
          <div className="mt-5 flex flex-col gap-3">
            {/* Genuine Google Identity Services FedCM button (uses device/browser Account Chooser on supported Chrome) */}
            <div
              ref={gisButtonHostRef}
              className={`min-h-[44px] w-full items-center justify-center overflow-hidden ${
                gisReady ? 'flex' : 'hidden'
              }`}
              aria-label="Google Account Chooser"
            />

            {/* Primary Google button fallback when GIS button isn't rendered, or quiet link to add/switch account */}
            {gisReady ? (
              <button
                type="button"
                onClick={handleGoogleClick}
                disabled={busy}
                className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-[12px] px-3 text-[12.5px] font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-1)] hover:text-[var(--text)] disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>Use a different Google account</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleClick}
                disabled={busy}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--surface-2)] px-4 text-[14px] font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-3)] disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleGlyph />}
                <span>Continue with Google</span>
              </button>
            )}

            {error && (
              <p role="alert" className="text-[12.5px] font-medium leading-snug text-red-400">
                {error}
              </p>
            )}

            <div className="my-1 flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-[var(--muted)]">
              <span className="h-px flex-1 bg-[var(--glass-stroke)]" />
              <span>or</span>
              <span className="h-px flex-1 bg-[var(--glass-stroke)]" />
            </div>

            <button
              type="button"
              onClick={() => {
                cancelGoogleAccountChooserPrompt();
                setError(null);
                setGisReady(false);
                setShowEmailForm(true);
              }}
              disabled={busy}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[14px] px-3 text-[13.5px] font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-1)] hover:text-[var(--text)]"
            >
              <Mail className="h-4 w-4" />
              <span>Use email instead</span>
            </button>
          </div>
        ) : (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setResetSent(false);
                setShowEmailForm(false);
              }}
              disabled={busy}
              className="mb-3 inline-flex min-h-[34px] items-center gap-1 text-[13px] font-medium text-[var(--muted)] transition-colors hover:text-[var(--text)]"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Back to Google Sign-In</span>
            </button>

            <div className="mb-3 grid grid-cols-2 rounded-[12px] border border-[var(--glass-stroke)] bg-[var(--surface-1)] p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError(null);
                }}
                className={`min-h-[38px] rounded-[9px] text-[13px] font-semibold transition-colors ${
                  tab === 'login'
                    ? 'bg-[var(--surface-3)] text-[var(--text)]'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('signup');
                  setError(null);
                }}
                className={`min-h-[38px] rounded-[9px] text-[13px] font-semibold transition-colors ${
                  tab === 'signup'
                    ? 'bg-[var(--surface-3)] text-[var(--text)]'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={(e) => void handleEmailSubmit(e)} className="flex flex-col gap-2.5">
              {tab === 'signup' && (
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name (optional)"
                  autoComplete="name"
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--glass-stroke)] bg-[var(--surface-1)] px-3.5 text-[14px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--primary)] focus:outline-none"
                />
              )}

              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  autoComplete="email"
                  required
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--glass-stroke)] bg-[var(--surface-1)] pl-10 pr-3.5 text-[14px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--primary)] focus:outline-none"
                />
              </div>

              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                  required
                  className="min-h-[44px] w-full rounded-[12px] border border-[var(--glass-stroke)] bg-[var(--surface-1)] pl-10 pr-3.5 text-[14px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--primary)] focus:outline-none"
                />
              </div>

              {error && (
                <p role="alert" className="text-[12.5px] font-medium leading-snug text-red-400">
                  {error}
                </p>
              )}
              {resetSent && (
                <p role="status" className="text-[12.5px] font-medium text-emerald-400">
                  Password reset link sent to your email.
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="mt-1 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--primary)] px-4 text-[14px] font-semibold text-[var(--primary-fg)] transition-opacity hover:opacity-95 disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                <span>{tab === 'signup' ? 'Create Account' : 'Log In'}</span>
              </button>

              {tab === 'login' && (
                <button
                  type="button"
                  onClick={() => void handleForgotPassword()}
                  disabled={busy}
                  className="mt-1 min-h-[36px] self-center text-[12.5px] font-medium text-[var(--muted)] transition-colors hover:text-[var(--text)]"
                >
                  Forgot password?
                </button>
              )}
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
