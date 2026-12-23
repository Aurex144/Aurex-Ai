import React from 'react';
import {
  buildErrorReportPayload,
  captureError,
  formatErrorReportPlainText,
  submitErrorReport,
  type CapturedError,
  type SendReportOutcome,
} from '../lib/errorReporter';
import { copyPlainTextToClipboard } from './ErrorFeedbackUI';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  captured: CapturedError | null;
  reportOpen: boolean;
  note: string;
  sending: boolean;
  outcome: SendReportOutcome | null;
  copied: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      captured: null,
      reportOpen: false,
      note: '',
      sending: false,
      outcome: null,
      copied: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    const captured = captureError(error, {
      feature: 'other',
      source: 'error-boundary',
      componentStack: errorInfo?.componentStack ?? '',
      showToast: false,
    });
    if (captured) {
      this.setState({ captured });
    }
  }

  private handleCopyDetails = async (): Promise<void> => {
    const { captured, note, message } = this.state;
    const entry =
      captured ??
      captureError(new Error(message || 'Unexpected crash'), {
        feature: 'other',
        source: 'error-boundary',
        showToast: false,
      });
    if (!entry) return;
    const text = formatErrorReportPlainText(buildErrorReportPayload(entry, note));
    const ok = await copyPlainTextToClipboard(text);
    if (ok) {
      this.setState({ copied: true });
      window.setTimeout(() => this.setState({ copied: false }), 2400);
    }
  };

  private handleSendReport = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (this.state.sending) return;
    const entry =
      this.state.captured ??
      captureError(new Error(this.state.message || 'Unexpected crash'), {
        feature: 'other',
        source: 'error-boundary',
        showToast: false,
      });
    if (!entry) return;

    this.setState({ sending: true });
    try {
      const outcome = await submitErrorReport(entry, this.state.note);
      this.setState({ outcome });
    } catch {
      this.setState({ outcome: 'queued' });
    } finally {
      this.setState({ sending: false });
    }
  };

  render() {
    if (this.state.hasError) {
      const outcomeMsg =
        this.state.outcome === 'sent' || this.state.outcome === 'queued'
          ? 'Thanks, we got it.'
          : this.state.outcome === 'rate_limited'
            ? 'Please wait 30 seconds before sending another report.'
            : this.state.outcome === 'duplicate'
              ? 'This error was already reported.'
              : null;

      return (
        <div
          data-testid="error-boundary-screen"
          className="aurex-ambient-bg flex min-h-dvh w-full items-center justify-center p-4 text-[var(--text)]"
        >
          <div className="glass glass-3 w-full max-w-md rounded-[28px] p-6 text-center">
            <h1 className="text-[18px] font-semibold">Something went wrong in AUREX.</h1>
            <p className="mt-2 break-words text-[13px] text-[var(--muted)]">
              You can reload the app or send a quick report to help us fix it.
            </p>

            {this.state.reportOpen && (
              <div className="mt-4 text-left">
                {outcomeMsg ? (
                  <div
                    data-testid="error-boundary-outcome"
                    className="rounded-[14px] border border-[var(--glass-border)] bg-[var(--surface-2)] px-3.5 py-3 text-center text-[13.5px] font-medium"
                  >
                    {outcomeMsg}
                  </div>
                ) : (
                  <form onSubmit={(e) => void this.handleSendReport(e)}>
                    <label
                      htmlFor="boundary-error-note"
                      className="block text-[13px] font-medium text-[var(--text)]"
                    >
                      What were you doing?
                    </label>
                    <textarea
                      id="boundary-error-note"
                      value={this.state.note}
                      onChange={(e) => this.setState({ note: e.target.value })}
                      rows={3}
                      maxLength={600}
                      placeholder="Optional short note..."
                      className="mt-1.5 w-full resize-none rounded-[14px] border border-[var(--glass-border)] bg-[var(--surface-2)] px-3 py-2 text-[13px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--primary)] focus:outline-none"
                    />
                    <p className="mt-1 text-[12px] text-[var(--muted)]">
                      Please do not write your name, phone number or school.
                    </p>
                    <button
                      type="submit"
                      disabled={this.state.sending}
                      className="island-interactive mt-3 inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-[var(--primary)] px-4 text-[13.5px] font-semibold text-[var(--primary-fg)] disabled:opacity-60"
                    >
                      {this.state.sending ? 'Sending...' : 'Send'}
                    </button>
                  </form>
                )}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {!this.state.reportOpen && (
                <button
                  type="button"
                  onClick={() => this.setState({ reportOpen: true })}
                  className="glass-lite island-interactive inline-flex min-h-[44px] items-center justify-center rounded-full px-4 text-[13.5px] font-semibold text-[var(--text)]"
                >
                  Send report
                </button>
              )}
              <button
                type="button"
                data-testid="error-boundary-copy-btn"
                onClick={() => void this.handleCopyDetails()}
                className="glass-lite island-interactive inline-flex min-h-[44px] items-center justify-center rounded-full px-4 text-[13.5px] font-semibold text-[var(--text)]"
              >
                {this.state.copied ? 'Copied' : 'Copy error details'}
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="btn-send-primary inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-[13.5px] font-semibold"
              >
                Reload app
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
