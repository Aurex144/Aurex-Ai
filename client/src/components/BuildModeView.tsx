import { Hammer } from 'lucide-react';
import React from 'react';
import { playTapTick } from '../lib/soundPack';

interface BuildModeViewProps {
  onBackToChat: () => void;
}

export const BuildModeView: React.FC<BuildModeViewProps> = ({ onBackToChat }) => {
  return (
    <div
      data-testid="build-mode-view"
      className="mx-auto flex w-full max-w-[520px] flex-1 flex-col items-center justify-center px-6 text-center"
      style={{ paddingTop: 'calc(env(safe-area-inset-top) + 58px)' }}
    >
      <div className="flex h-16 w-16 items-center justify-center rounded-[20px] border border-[var(--glass-border)] bg-[var(--surface-card)] text-[var(--text)]">
        <Hammer className="h-7 w-7 stroke-[1.6]" />
      </div>

      <h1 className="mt-5 text-[24px] font-semibold tracking-tight text-[var(--text)]">
        Build Mode
      </h1>
      <p className="mt-1.5 text-[14px] font-medium tracking-[0.06em] uppercase text-[var(--muted)]">
        Coming Soon
      </p>
      <p className="mt-3 max-w-sm text-[14.5px] leading-relaxed text-[var(--muted)]">
        A focused workspace for building and refining apps, prototypes, and tools directly with
        AUREX is on the way.
      </p>

      <button
        type="button"
        onClick={() => {
          playTapTick();
          onBackToChat();
        }}
        className="mt-7 inline-flex min-h-[46px] items-center justify-center rounded-full bg-[var(--primary)] px-6 text-[14px] font-semibold text-[var(--primary-fg)] transition-opacity hover:opacity-92"
      >
        Back to Chat
      </button>
    </div>
  );
};
