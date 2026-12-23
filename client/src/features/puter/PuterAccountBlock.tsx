import { LogOut, Sparkles, UserCheck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  formatPuterAuthError,
  getPuterAuthSnapshot,
  refreshPuterUser,
  signOutPuter,
  startPuterSignInFromClick,
  subscribePuterAuth,
  type PuterAuthSnapshot,
} from '../../lib/puter';
import { playTapTick } from '../../lib/soundPack';

interface PuterAccountBlockProps {
  onStatusToast?: (message: string, tone?: 'neutral' | 'error' | 'success') => void;
}

export const PuterAccountBlock: React.FC<PuterAccountBlockProps> = ({ onStatusToast }) => {
  const [auth, setAuth] = useState<PuterAuthSnapshot>(() => getPuterAuthSnapshot());
  const [signingOut, setSigningOut] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribePuterAuth(setAuth);
    void refreshPuterUser();
    return unsub;
  }, []);

  const handleSignOut = async () => {
    if (signingOut) return;
    playTapTick();
    setSigningOut(true);
    setLocalError(null);
    try {
      await signOutPuter();
      onStatusToast?.('Signed out of Puter.', 'neutral');
    } catch (err) {
      const msg = formatPuterAuthError(err);
      setLocalError(msg);
      onStatusToast?.(msg, 'error');
    } finally {
      setSigningOut(false);
    }
  };

  const handleEnable = () => {
    playTapTick();
    setLocalError(null);
    // Synchronous call directly inside click handler
    startPuterSignInFromClick();
  };

  const displayName = auth.user?.username || 'Puter account';

  return (
    <div
      data-testid="puter-account-block"
      className="settings-group-card px-4 py-3"
    >
      <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]">
        <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
        <span>Account</span>
      </div>

      {auth.isSignedIn ? (
        <div className="flex items-center justify-between gap-3 py-1">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
              <UserCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div
                data-testid="puter-account-username"
                className="truncate text-[14px] font-semibold text-[var(--text)]"
              >
                {displayName}
              </div>
              <div className="text-[12px] text-[var(--muted)]">
                Optional for cloud tasks and extra image speed.
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            data-testid="puter-signout-btn"
            className="island-interactive flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-4 text-[13px] font-medium text-[var(--text)] hover:opacity-90 disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5 text-[var(--muted)]" />
            <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 py-1">
          <p className="text-[12.5px] leading-snug text-[var(--muted)]">
            Optional for cloud tasks and extra image speed.
          </p>
          <button
            type="button"
            onClick={handleEnable}
            disabled={auth.busy}
            data-testid="puter-settings-enable-btn"
            className="island-interactive flex min-h-[44px] shrink-0 items-center justify-center rounded-full bg-[var(--primary)] px-4 text-[13px] font-semibold text-[var(--primary-fg)] transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            {auth.busy ? 'Connecting...' : 'Enable'}
          </button>
        </div>
      )}

      {(localError || auth.error) && (
        <p className="mt-2 text-[12px] text-[var(--danger)]">{localError || auth.error}</p>
      )}
    </div>
  );
};
