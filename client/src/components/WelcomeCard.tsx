import React from 'react';
import { playTapTick } from '../lib/soundPack';
import { LogoMark } from './LogoMark';

export const WELCOME_SEEN_KEY = 'aurex_welcome_seen_v1';

export function hasSeenWelcome(): boolean {
  try {
    if (typeof window === 'undefined') return true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return true;
    return localStorage.getItem(WELCOME_SEEN_KEY) === '1';
  } catch {
    return true;
  }
}

export function markWelcomeSeen(): void {
  try {
    localStorage.setItem(WELCOME_SEEN_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

interface WelcomeCardProps {
  onStart: () => void;
}

export const WelcomeCard: React.FC<WelcomeCardProps> = ({ onStart }) => {
  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="aurex-welcome-title"
      data-testid="aurex-welcome-card"
    >
      <div
        className="backdrop-enter fixed inset-0 bg-[var(--scrim)]"
        onClick={onStart}
      />
      <div className="pop-enter relative z-10 w-full max-w-[380px]">
        <div className="glass glass-3 rounded-[28px] p-5 text-[var(--text)]">
          <div className="flex h-12 w-12 items-center justify-center rounded-[14px] border border-white/15 bg-black text-white">
            <LogoMark size={30} />
          </div>

          <h2
            id="aurex-welcome-title"
            className="mt-3.5 text-[20px] font-semibold leading-snug text-[var(--text)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Welcome to AUREX
          </h2>

          <p className="mt-2 text-[14px] leading-relaxed text-[var(--muted)]">
            Your calm, smart AI companion for study, creation, and voice conversations—all in one clean place.
          </p>

          <ul className="mt-3 space-y-1.5 text-[13px] leading-snug text-[var(--text)]">
            <li>• Tap the top mode menu or sidebar to switch between Chat, Homework, Classwork, Image, Video, Animate, and Tasks.</li>
            <li>• Tap the Voice Call icon in the message bar for a live black-and-white voice chat.</li>
            <li>• Never share your phone number, password, or private details.</li>
          </ul>

          <button
            type="button"
            data-testid="aurex-welcome-start-btn"
            onClick={() => {
              playTapTick();
              onStart();
            }}
            className="island-interactive mt-5 flex min-h-[44px] w-full items-center justify-center rounded-full bg-white px-4 text-[14px] font-semibold text-black hover:opacity-95"
          >
            Get started
          </button>
        </div>
      </div>
    </div>
  );
};
