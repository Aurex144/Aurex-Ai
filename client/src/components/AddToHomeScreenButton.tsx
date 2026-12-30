import { Check, Copy, ExternalLink, Rocket, Share, Smartphone, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { APP_NAME } from '../../../config/limits';
import { resolvePwaInstallTarget } from '../lib/pwaInstallUrl';
import { playTapTick } from '../lib/soundPack';

interface AddToHomeScreenButtonProps {
  variant?: 'drawer' | 'settings' | 'compact';
  canPromptInstall: boolean;
  isStandalone: boolean;
  onPromptInstall: () => Promise<boolean>;
}

function detectInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function detectIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export const AddToHomeScreenButton: React.FC<AddToHomeScreenButtonProps> = ({
  variant = 'drawer',
  canPromptInstall,
  isStandalone,
  onPromptInstall,
}) => {
  const [guideOpen, setGuideOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const inIframe = useMemo(() => detectInIframe(), []);
  const isIOS = useMemo(() => detectIOS(), []);
  const installTarget = useMemo(() => {
    if (typeof window === 'undefined') {
      return resolvePwaInstallTarget('');
    }
    return resolvePwaInstallTarget(window.location.origin);
  }, []);

  if (isStandalone) {
    return null;
  }

  const handleClick = async () => {
    playTapTick();
    if (canPromptInstall) {
      const accepted = await onPromptInstall();
      if (accepted) return;
    }
    setGuideOpen(true);
  };

  const handleCopyLink = async () => {
    const url = installTarget.copyableUrl;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      try {
        const input = document.createElement('input');
        input.value = url;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      } catch {
        // ignore
      }
    }
  };

  const buttonClass =
    variant === 'compact'
      ? 'inline-flex min-h-[38px] items-center justify-center gap-2 rounded-full border border-[var(--glass-border)] bg-[var(--surface-2)] px-4 text-[13px] font-medium text-[var(--text)] transition-colors hover:bg-[var(--surface)]'
      : 'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] border border-[var(--glass-border)] bg-[var(--surface-card)] px-3.5 text-[13.5px] font-medium text-[var(--text)] transition-colors hover:bg-[var(--surface-2)]';

  return (
    <>
      <button
        type="button"
        data-testid={`add-to-home-btn-${variant}`}
        onClick={() => void handleClick()}
        className={buttonClass}
      >
        <Smartphone className="h-4 w-4 shrink-0 text-[var(--text)]" />
        <span className="truncate">Add to Home Screen</span>
      </button>

      {guideOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="a2hs-title"
            data-testid="add-to-home-modal"
          >
            <div
              className="fixed inset-0 bg-[var(--scrim)] backdrop-blur-sm"
              onClick={() => setGuideOpen(false)}
            />
            <div className="relative z-10 w-full max-w-[380px] rounded-[24px] border border-[var(--glass-border)] bg-[var(--glass-solid-3)] p-5 text-[var(--text)] shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--glass-border)] bg-[var(--surface-2)]">
                    {installTarget.isPrivatePreview ? (
                      <Rocket className="h-5 w-5 text-[var(--text)]" />
                    ) : (
                      <Smartphone className="h-5 w-5 text-[var(--text)]" />
                    )}
                  </div>
                  <div>
                    <h2 id="a2hs-title" className="text-[16px] font-semibold leading-tight">
                      Add {APP_NAME} to Home Screen
                    </h2>
                    <p className="mt-0.5 text-[12px] text-[var(--muted)]">
                      {installTarget.isPrivatePreview
                        ? 'Publish once to get your live app link'
                        : 'Install as a full-screen mobile app'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setGuideOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {installTarget.isPrivatePreview ? (
                <div
                  data-testid="a2hs-publish-required"
                  className="mt-4 space-y-2.5 rounded-[14px] border border-[var(--glass-stroke)] bg-[var(--surface-2)] p-3.5 text-[13px] leading-relaxed text-[var(--muted)]"
                >
                  <p className="text-[var(--text)]">
                    This preview link is private inside AI Studio, so mobile browsers show{' '}
                    <strong>403 / 404</strong> until you publish the app.
                  </p>
                  <p>
                    1. Tap <strong className="text-[var(--text)]">Publish</strong> (or{' '}
                    <strong className="text-[var(--text)]">Share</strong>) in AI Studio.
                  </p>
                  <p>
                    2. Open the live published link in{' '}
                    <strong className="text-[var(--text)]">
                      {isIOS ? 'Safari' : 'Chrome'}
                    </strong>{' '}
                    and tap <strong className="text-[var(--text)]">Add to Home Screen</strong>.
                  </p>
                </div>
              ) : (
                <>
                  {inIframe && (
                    <div className="mt-4 rounded-[14px] border border-[var(--glass-stroke)] bg-[var(--surface-2)] p-3 text-[12.5px] leading-relaxed text-[var(--muted)]">
                      Preview iframe ke andar browser install popup block hota hai. Neeche{' '}
                      <strong className="font-semibold text-[var(--text)]">Open in Browser</strong>{' '}
                      daba kar direct link kholo, phir 1-tap mein Home Screen par install ho jayega.
                    </div>
                  )}

                  <div className="mt-4 space-y-2.5 rounded-[14px] border border-[var(--glass-stroke)] bg-[var(--surface-card)] p-3.5 text-[13px] leading-snug text-[var(--text)]">
                    {isIOS ? (
                      <>
                        <div className="flex items-start gap-2.5">
                          <Share className="mt-0.5 h-4 w-4 shrink-0 text-[var(--muted)]" />
                          <span>
                            1. Safari mein neeche <strong>Share</strong> button dabao.
                          </span>
                        </div>
                        <div className="pl-[26px]">
                          2. Scroll karke <strong>Add to Home Screen</strong> chuno aur{' '}
                          <strong>Add</strong> dabao.
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          1. Chrome mein upar-right <strong>⋮ Menu</strong> dabao.
                        </div>
                        <div>
                          2. <strong>Install app</strong> ya <strong>Add to Home screen</strong> chuno.
                        </div>
                      </>
                    )}
                  </div>
                </>
              )}

              <div className="mt-4 flex flex-col gap-2">
                {installTarget.externalUrl && (
                  <a
                    href={installTarget.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="a2hs-open-browser-link"
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--primary)] px-4 text-[14px] font-semibold text-[var(--primary-fg)] transition-opacity hover:opacity-92"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>Open in Browser</span>
                  </a>
                )}

                {installTarget.copyableUrl && (
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    data-testid="a2hs-copy-link-btn"
                    className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] px-4 text-[13.5px] font-medium transition-colors ${
                      installTarget.externalUrl
                        ? 'border border-[var(--glass-border)] bg-[var(--surface-2)] text-[var(--text)] hover:bg-[var(--surface)]'
                        : 'bg-[var(--primary)] text-[var(--primary-fg)] font-semibold hover:opacity-92'
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>Link Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>
                          {installTarget.isPrivatePreview
                            ? 'Copy Published Link'
                            : 'Copy App Link'}
                        </span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
