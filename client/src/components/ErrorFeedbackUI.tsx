import { AlertTriangle, Check, Copy, Send, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  buildErrorReportPayload,
  closeErrorReportSheet,
  dismissErrorToast,
  formatErrorReportPlainText,
  getErrorFeedbackState,
  openErrorReportSheet,
  submitErrorReport,
  subscribeErrorFeedback,
  type ErrorFeedbackState,
  type SendReportOutcome,
} from '../lib/errorReporter';
import { playTapTick } from '../lib/soundPack';

export async function copyPlainTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

interface ErrorFeedbackUIProps {
  sidebarOpen?: boolean;
}

export const ErrorFeedbackUI: React.FC<ErrorFeedbackUIProps> = ({
  sidebarOpen = false,
}) => {
  const [state, setState] = useState<ErrorFeedbackState>(() => getErrorFeedbackState());
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<SendReportOutcome | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return subscribeErrorFeedback(setState);
  }, []);

  useEffect(() => {
    if (state.sheetOpen) {
      setNote('');
      setOutcome(null);
      setCopied(false);
      setSending(false);
    }
  }, [state.sheetOpen, state.currentError?.id]);

  useEffect(() => {
    if (!state.toastVisible || state.sheetOpen) return undefined;
    const timer = window.setTimeout(() => dismissErrorToast(), 5000);
    return () => window.clearTimeout(timer);
  }, [state.toastVisible, state.sheetOpen, state.currentError?.id]);

  const handleCopy = async () => {
    playTapTick();
    if (!state.currentError) return;
    const payload = buildErrorReportPayload(state.currentError, note);
    const text = formatErrorReportPlainText(payload);
    const ok = await copyPlainTextToClipboard(text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || !state.currentError) return;
    playTapTick();
    setSending(true);
    try {
      const result = await submitErrorReport(state.currentError, note);
      setOutcome(result);
    } catch {
      setOutcome('queued');
    } finally {
      setSending(false);
    }
  };

  const outcomeMessage =
    outcome === 'sent' || outcome === 'queued'
      ? 'Thanks, we got it.'
      : outcome === 'rate_limited'
        ? 'Please wait 30 seconds before sending another report.'
        : outcome === 'duplicate'
          ? 'This error was already reported.'
          : null;

  return (
    <>
      {/* Friendly glass error toast */}
      {state.toastVisible && !state.sheetOpen && state.currentError && (
        <div
          role="alert"
          aria-live="assertive"
          data-testid="aurex-error-toast"
          className={`pointer-events-none fixed left-0 right-0 z-[70] flex justify-center px-3 transition-[left] duration-[250ms] ease-out ${
            sidebarOpen ? 'lg:left-[332px]' : ''
          }`}
          style={{ top: 'calc(env(safe-area-inset-top) + 64px)' }}
        >
          <div className="toast-enter glass glass-3 pointer-events-auto flex w-full max-w-[520px] flex-wrap items-center justify-between gap-2.5 rounded-[20px] px-4 py-2.5 text-[var(--text)] sm:flex-nowrap">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--danger)]/15 text-[var(--danger)]">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </div>
              <p className="text-[13.5px] font-semibold leading-snug">
                Something went wrong in AUREX.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 sm:ml-2">
              <button
                type="button"
                data-testid="error-toast-send-report"
                onClick={() => {
                  playTapTick();
                  openErrorReportSheet();
                }}
                className="island-interactive inline-flex min-h-[44px] items-center justify-center rounded-full bg-[var(--primary)] px-4 text-[13px] font-semibold text-[var(--primary-fg)] hover:opacity-95"
              >
                Send report
              </button>
              <button
                type="button"
                data-testid="error-toast-dismiss"
                onClick={() => {
                  playTapTick();
                  dismissErrorToast();
                }}
                className="island-interactive inline-flex min-h-[44px] items-center justify-center rounded-full border border-[var(--glass-border)] px-3.5 text-[13px] font-medium text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Small glass feedback sheet */}
      {state.sheetOpen && state.currentError && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center p-3 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="error-report-title"
          data-testid="error-report-sheet"
        >
          <div
            className="backdrop-enter fixed inset-0 bg-[var(--scrim)]"
            onClick={() => closeErrorReportSheet()}
          />

          <div className="pop-enter relative z-10 w-full max-w-[400px]">
            <div className="glass glass-3 relative rounded-[26px] p-5 text-[var(--text)]">
              <button
                type="button"
                onClick={() => {
                  playTapTick();
                  closeErrorReportSheet();
                }}
                aria-label="Close"
                className="island-interactive absolute right-2 top-2 flex h-[44px] w-[44px] items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              >
                <X className="h-4 w-4" />
              </button>

              <h2
                id="error-report-title"
                className="pr-8 text-[17px] font-semibold leading-snug text-[var(--text)]"
              >
                Send report
              </h2>

              {outcomeMessage ? (
                <div className="mt-4">
                  <div
                    data-testid="error-report-outcome"
                    className="flex items-center gap-2.5 rounded-[16px] border border-[var(--glass-border)] bg-[var(--surface-2)] px-3.5 py-3 text-[14px] font-medium text-[var(--text)]"
                  >
                    <Check className="h-4 w-4 shrink-0 text-[var(--success)]" />
                    <span>{outcomeMessage}</span>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      data-testid="error-report-copy-btn"
                      onClick={() => void handleCopy()}
                      className="glass-lite island-interactive inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-[var(--text)]"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-[var(--success)]" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy error details'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => closeErrorReportSheet()}
                      className="island-interactive inline-flex min-h-[44px] items-center justify-center rounded-full bg-[var(--primary)] px-5 text-[13.5px] font-semibold text-[var(--primary-fg)]"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSend(e)} className="mt-3">
                  <label
                    htmlFor="aurex-error-note"
                    className="block text-[13.5px] font-medium text-[var(--text)]"
                  >
                    What were you doing?
                  </label>
                  <textarea
                    id="aurex-error-note"
                    data-testid="error-report-note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                    maxLength={600}
                    placeholder="Optional short note..."
                    className="mt-1.5 w-full resize-none rounded-[14px] border border-[var(--glass-border)] bg-[var(--surface-2)] px-3 py-2.5 text-[13.5px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--primary)] focus:outline-none"
                  />
                  <p className="mt-1.5 text-[12px] leading-snug text-[var(--muted)]">
                    Please do not write your name, phone number or school.
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      data-testid="error-report-copy-btn"
                      onClick={() => void handleCopy()}
                      className="glass-lite island-interactive inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-[var(--text)]"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-[var(--success)]" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy error details'}</span>
                    </button>

                    <button
                      type="submit"
                      data-testid="error-report-submit"
                      disabled={sending}
                      className="island-interactive inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[var(--primary)] px-5 text-[13.5px] font-semibold text-[var(--primary-fg)] hover:opacity-95 disabled:opacity-60"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{sending ? 'Sending...' : 'Send'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
