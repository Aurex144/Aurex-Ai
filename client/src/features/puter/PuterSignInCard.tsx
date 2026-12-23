import { AlertCircle, Check, Copy, ExternalLink, Sparkles, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  checkPuterAuthOnReturn,
  dismissPuterSignInCard,
  formatErrorDetailsForCopy,
  getPuterAuthSnapshot,
  startPuterSignInFromClick,
  subscribePuterAuth,
  type PuterAuthSnapshot,
} from '../../lib/puter';
import { playTapTick } from '../../lib/soundPack';

interface PuterSignInCardProps {
  onErrorToast?: (message: string) => void;
}

export const PuterSignInCard: React.FC<PuterSignInCardProps> = ({ onErrorToast }) => {
  const [auth, setAuth] = useState<PuterAuthSnapshot>(() => getPuterAuthSnapshot());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return subscribePuterAuth(setAuth);
  }, []);

  // Re-check puter.auth.isSignedIn() when the student returns from puter.com
  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState === 'hidden') return;
      void checkPuterAuthOnReturn();
    };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, []);

  useEffect(() => {
    if (!auth.showHelpCard) {
      setCopied(false);
    }
  }, [auth.showHelpCard]);

  if (!auth.promptOpen) return null;

  const handleEnableClick = () => {
    playTapTick();
    // Calls puter.auth.signIn() synchronously inside the click handler (no await before it)
    startPuterSignInFromClick();
  };

  const handleNotNow = () => {
    playTapTick();
    if (auth.error && onErrorToast) {
      onErrorToast(auth.error);
    }
    dismissPuterSignInCard();
  };

  const handleCopyDetails = async () => {
    playTapTick();
    if (!auth.errorDetails) return;
    const text = formatErrorDetailsForCopy(auth.errorDetails);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      onErrorToast?.('Could not copy automatically. Please try again.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="puter-signin-title"
      data-testid="puter-signin-card"
    >
      <div
        className="backdrop-enter fixed inset-0 bg-[var(--scrim)]"
        onClick={handleNotNow}
      />

      <div className="pop-enter relative z-10 w-full max-w-[380px]">
        <div className="glass glass-3 relative rounded-[28px] p-5 text-[var(--text)]">
          <button
            type="button"
            onClick={handleNotNow}
            aria-label="Close"
            className="island-interactive absolute right-2 top-2 flex h-[44px] w-[44px] items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>

          {!auth.showHelpCard ? (
            <>
              <div className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[var(--primary-soft)] text-[var(--primary)]">
                <Sparkles className="h-5 w-5" />
              </div>

              <h2
                id="puter-signin-title"
                className="mt-3.5 text-[18px] font-semibold leading-snug text-[var(--text)]"
              >
                Turn on creation
              </h2>

              <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--muted)]">
                One tap to switch on images and videos. Ask a parent or teacher if you are not sure.
              </p>

              {auth.error && (
                <p
                  role="alert"
                  data-testid="puter-signin-error"
                  className="mt-3 rounded-[12px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3 py-2 text-[12.5px] leading-snug text-[var(--danger)]"
                >
                  {auth.error}
                </p>
              )}

              <div className="mt-5 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleEnableClick}
                  disabled={auth.busy}
                  data-testid="puter-enable-btn"
                  className="island-interactive flex min-h-[44px] w-full items-center justify-center rounded-full bg-[var(--primary)] px-4 text-[14px] font-semibold text-[var(--primary-fg)] transition-opacity hover:opacity-95 disabled:opacity-60"
                >
                  {auth.busy ? 'Connecting...' : 'Enable'}
                </button>

                <button
                  type="button"
                  onClick={handleNotNow}
                  disabled={auth.busy}
                  data-testid="puter-not-now-btn"
                  className="flex min-h-[44px] w-full items-center justify-center rounded-full px-4 text-[13px] font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-50"
                >
                  Not now
                </button>
              </div>
            </>
          ) : (
            <div data-testid="puter-signin-help-card">
              <div className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[var(--danger-bg)] text-[var(--danger)]">
                <AlertCircle className="h-5 w-5" />
              </div>

              <h2
                id="puter-signin-title"
                className="mt-3.5 text-[18px] font-semibold leading-snug text-[var(--text)]"
              >
                Could not enable creation
              </h2>

              {auth.error && (
                <p
                  role="alert"
                  data-testid="puter-signin-error"
                  className="mt-2 rounded-[12px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3 py-2 text-[12.5px] leading-snug text-[var(--danger)]"
                >
                  {auth.error}
                </p>
              )}

              <ol className="mt-3 space-y-2 text-[13px] leading-snug text-[var(--text)]">
                <li className="flex gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] text-[11px] font-semibold text-[var(--primary)]">
                    1
                  </span>
                  <span>In the Puter window tap &apos;Sign up with Google&apos; or &apos;Log In&apos;.</span>
                </li>
                <li className="flex gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] text-[11px] font-semibold text-[var(--primary)]">
                    2
                  </span>
                  <span>Or open puter.com in a new tab, create the account there, then come back and tap Enable again.</span>
                </li>
                <li className="flex gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] text-[11px] font-semibold text-[var(--primary)]">
                    3
                  </span>
                  <span>Turn off VPN or data saver and allow popups.</span>
                </li>
              </ol>

              <p className="mt-2.5 text-[12px] text-[var(--muted)]">
                Chat, Homework, Image, and Animate still work normally without signing in.
              </p>

              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleEnableClick}
                  disabled={auth.busy}
                  data-testid="puter-try-again-btn"
                  className="island-interactive flex min-h-[44px] w-full items-center justify-center rounded-full bg-[var(--primary)] px-4 text-[14px] font-semibold text-[var(--primary-fg)] transition-opacity hover:opacity-95 disabled:opacity-60"
                >
                  {auth.busy ? 'Connecting...' : 'Try again'}
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href="https://puter.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="puter-open-site-btn"
                    className="island-interactive inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--surface-2)] px-3 text-[12.5px] font-medium text-[var(--text)] hover:opacity-90"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    <span>Open puter.com</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleCopyDetails()}
                    data-testid="puter-copy-error-btn"
                    className="island-interactive inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[var(--glass-stroke)] bg-[var(--surface-2)] px-3 text-[12.5px] font-medium text-[var(--text)] hover:opacity-90"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 shrink-0 text-[var(--soft-mint)]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 shrink-0" />
                        <span>Copy error details</span>
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleNotNow}
                  data-testid="puter-not-now-btn"
                  className="flex min-h-[44px] w-full items-center justify-center rounded-full px-4 text-[13px] font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                >
                  Not now
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
