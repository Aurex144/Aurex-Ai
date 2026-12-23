import { CheckCircle2, RefreshCw, X } from 'lucide-react';
import React from 'react';

export interface ToastData {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: 'neutral' | 'error' | 'success';
}

interface ToastProps {
  toast: ToastData | null;
  sidebarOpen?: boolean;
  hasContextIsland?: boolean;
  onDismiss: () => void;
}

export const Toast: React.FC<ToastProps> = ({
  toast,
  sidebarOpen = false,
  hasContextIsland = false,
  onDismiss,
}) => {
  if (!toast) return null;

  const isError = toast.tone === 'error';
  const isSuccess = toast.tone === 'success';

  const toneClass = isError
    ? 'toast-island-error'
    : isSuccess
      ? 'toast-island-success'
      : 'toast-island-neutral';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed left-0 right-0 z-50 flex justify-center px-3 transition-[left,top] duration-[250ms] ease-out ${
        sidebarOpen ? 'lg:left-[332px]' : ''
      }`}
      style={{
        top: hasContextIsland
          ? 'calc(env(safe-area-inset-top) + 114px)'
          : 'calc(env(safe-area-inset-top) + 60px)',
      }}
    >
      <div
        key={toast.id}
        className={`toast-enter glass glass-2 pointer-events-auto flex max-w-[min(92vw,420px)] items-center gap-2 rounded-[20px] px-3.5 py-1.5 text-[13px] font-medium leading-snug ${toneClass}`}
      >
        {isSuccess && (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
        )}

        {toast.onAction ? (
          <button
            type="button"
            onClick={toast.onAction}
            className="island-interactive flex min-h-[34px] min-w-0 flex-1 items-center gap-2 rounded-full px-0.5 text-left font-semibold text-[var(--primary)]"
          >
            <RefreshCw className="h-3.5 w-3.5 shrink-0" />
            <span className="line-clamp-2 min-w-0 text-[13px] text-[var(--text)]">
              {toast.message}
            </span>
            {toast.actionLabel && (
              <span className="ml-auto shrink-0 rounded-full border border-[var(--glass-border)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--primary)]">
                {toast.actionLabel}
              </span>
            )}
          </button>
        ) : (
          <span className="line-clamp-2 min-w-0 flex-1 text-[13px]">{toast.message}</span>
        )}

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="island-interactive flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--text)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
