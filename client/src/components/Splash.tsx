import React, { useEffect, useRef, useState } from 'react';
import { APP_NAME } from '../../../config/limits';
import type { Translations } from '../lib/i18n';
import { playStartupSoundPack, unlockSoundPack } from '../lib/soundPack';
import { playStartupGreeting, prefetchStartupGreeting } from '../lib/speech';
import { LogoMark } from './LogoMark';

interface SplashProps {
  t: Translations;
  onStart: () => void;
}

const SPLASH_DURATION_MS = 2200;

export const Splash: React.FC<SplashProps> = ({ t, onStart }) => {
  const [exiting, setExiting] = useState(false);
  const completedRef = useRef(false);

  const triggerExit = (withUserGesture = false) => {
    if (completedRef.current) return;
    completedRef.current = true;
    setExiting(true);
    if (withUserGesture) {
      void unlockSoundPack().then(() => {
        void playStartupSoundPack();
      });
      playStartupGreeting(APP_NAME);
    } else {
      void playStartupSoundPack();
      playStartupGreeting(APP_NAME);
    }
    onStart();
  };

  useEffect(() => {
    prefetchStartupGreeting(APP_NAME);

    const handleGesture = () => {
      void unlockSoundPack().then(() => {
        void playStartupSoundPack();
      });
    };
    window.addEventListener('pointerdown', handleGesture, { once: true });
    window.addEventListener('keydown', handleGesture, { once: true });

    const autoTimer = window.setTimeout(() => {
      triggerExit(false);
    }, SPLASH_DURATION_MS);

    return () => {
      window.clearTimeout(autoTimer);
      window.removeEventListener('pointerdown', handleGesture);
      window.removeEventListener('keydown', handleGesture);
    };
  }, []);

  return (
    <div
      data-testid="splash-screen"
      onClick={() => triggerExit(true)}
      className={`splash-bg fixed inset-0 z-50 flex min-h-dvh w-full flex-col items-center justify-center overflow-hidden px-6 text-white ${
        exiting ? 'anim-app-exit' : ''
      }`}
      style={{
        background: '#050505',
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          triggerExit(true);
        }}
        className="absolute right-4 top-4 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/15 bg-white/5 px-4 text-sm font-medium text-white/80 transition-colors duration-150 hover:border-white/40 hover:text-white"
        style={{ marginTop: 'env(safe-area-inset-top)' }}
      >
        {t.skip}
      </button>

      <div className="relative flex flex-col items-center text-center">
        <div className="relative mb-7 flex items-center justify-center">
          <div
            aria-hidden="true"
            className="splash-ring-monochrome absolute h-[148px] w-[148px] rounded-full border border-white/12"
          />
          <div className="splash-logo-fast relative flex h-[110px] w-[156px] items-center justify-center rounded-[28px] border border-white/15 bg-white/[0.03]">
            <LogoMark size={92} color="#FFFFFF" animated />
          </div>
        </div>

        <h1 className="splash-title-fast text-[26px] font-semibold tracking-[0.28em] text-white">
          {APP_NAME}
        </h1>

        <p className="splash-tagline-fast mt-2.5 max-w-xs text-[13px] tracking-[0.02em] text-white/55">
          {t.tagline}
        </p>

        <div className="mt-8 h-[2px] w-32 overflow-hidden rounded-full bg-white/12">
          <div className="splash-progress-fast h-full w-full bg-white" />
        </div>
      </div>
    </div>
  );
};
