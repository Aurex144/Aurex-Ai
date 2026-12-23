import { Download, Share, X } from 'lucide-react';
import React from 'react';
import type { Translations } from '../lib/i18n';

interface InstallButtonProps {
  variant: 'empty' | 'drawer';
  t: Translations;
  canPromptInstall: boolean;
  isIOSHintVisible: boolean;
  isStandalone: boolean;
  onPromptInstall: () => Promise<boolean>;
  onDismissIOSHint: () => void;
}

export const InstallButton: React.FC<InstallButtonProps> = ({
  variant,
  t,
  canPromptInstall,
  isIOSHintVisible,
  isStandalone,
  onPromptInstall,
  onDismissIOSHint,
}) => {
  if (isStandalone) {
    return null;
  }

  if (canPromptInstall) {
    if (variant === 'drawer') {
      return (
        <div className="island-bob" data-float-seed="6">
          <button
            type="button"
            onClick={() => void onPromptInstall()}
            className="glass-lite island-interactive flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full px-4 text-[14px] font-medium text-[var(--text)]"
          >
            <Download className="h-4 w-4 text-[var(--primary)]" />
            <span className="truncate">{t.installApp}</span>
          </button>
        </div>
      );
    }

    return (
      <div className="island-bob mt-6" data-float-seed="7">
        <button
          type="button"
          onClick={() => void onPromptInstall()}
          className="glass glass-1 island-interactive inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold text-[var(--text)]"
        >
          <Download className="h-4 w-4 shrink-0 text-[var(--primary)]" />
          <span>{t.installApp}</span>
        </button>
      </div>
    );
  }

  if (isIOSHintVisible) {
    return (
      <div
        role="region"
        aria-label={t.installApp}
        className={`${variant === 'empty' ? 'mt-6 max-w-sm' : 'w-full'} island-bob-panel`}
        data-float-seed="8"
      >
        <div className="glass-lite-2 flex items-center justify-between gap-2 rounded-[18px] px-4 py-2.5 text-left">
          <div className="flex items-center gap-2.5 text-[13px] text-[var(--text)]">
            <Share className="h-4 w-4 shrink-0 text-[var(--primary)]" />
            <span>{t.iosInstallHint}</span>
          </div>
          <button
            type="button"
            onClick={onDismissIOSHint}
            aria-label={t.dismiss}
            className="island-interactive flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return null;
};
