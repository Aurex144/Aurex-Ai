import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __bip?: BeforeInstallPromptEvent | null;
  }
}

const IOS_HINT_DISMISSED_KEY = 'opex_ios_install_dismissed';

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    nav.standalone === true
  );
}

function checkIsIOSSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isWebKit = /WebKit/i.test(ua);
  const isOtherIOSBrowser = /CriOS|FxiOS|OPiOS|EdgiOS/i.test(ua);
  return isIOS && isWebKit && !isOtherIOSBrowser;
}

export function useInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    typeof window !== 'undefined' ? window.__bip ?? null : null,
  );
  const [isStandalone, setIsStandalone] = useState<boolean>(() => checkIsStandalone());
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [iosDismissed, setIosDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(IOS_HINT_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    setIsStandalone(checkIsStandalone());
    if (window.__bip) {
      setDeferredPrompt(window.__bip);
    }

    const onBipReady = () => {
      if (window.__bip) {
        setDeferredPrompt(window.__bip);
      }
    };

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const bipEvent = e as BeforeInstallPromptEvent;
      window.__bip = bipEvent;
      setDeferredPrompt(bipEvent);
    };

    const onAppInstalled = () => {
      window.__bip = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
      setIsStandalone(true);
    };

    const mql = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayModeChange = () => {
      setIsStandalone(checkIsStandalone());
    };

    window.addEventListener('opex-bip-ready', onBipReady);
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    mql?.addEventListener?.('change', onDisplayModeChange);

    return () => {
      window.removeEventListener('opex-bip-ready', onBipReady);
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
      mql?.removeEventListener?.('change', onDisplayModeChange);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<boolean> => {
    const promptEvent = deferredPrompt ?? window.__bip;
    if (!promptEvent) return false;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        window.__bip = null;
        setDeferredPrompt(null);
        setIsInstalled(true);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [deferredPrompt]);

  const dismissIOSHint = useCallback(() => {
    setIosDismissed(true);
    try {
      localStorage.setItem(IOS_HINT_DISMISSED_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  const hidden = isStandalone || isInstalled;
  const canPromptInstall = !hidden && Boolean(deferredPrompt);
  const isIOSHintVisible = !hidden && !canPromptInstall && checkIsIOSSafari() && !iosDismissed;

  return {
    canPromptInstall,
    isIOSHintVisible,
    isStandalone: hidden,
    promptInstall,
    dismissIOSHint,
  };
}
