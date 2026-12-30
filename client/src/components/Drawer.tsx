import {
  Cloud,
  Hammer,
  History,
  LogIn,
  MessageSquare,
  Settings,
  X,
} from 'lucide-react';
import React from 'react';
import { APP_NAME } from '../../../config/limits';
import type { ChatMode } from '../lib/homework';
import type { Translations } from '../lib/i18n';
import { playTapTick } from '../lib/soundPack';
import { AddToHomeScreenButton } from './AddToHomeScreenButton';
import { LogoMark } from './LogoMark';
import type { FirebaseAccountSummary } from './SettingsSheet';

export type ActiveScreen = 'workspace' | 'history' | 'dashboard' | 'build';

interface DrawerProps {
  mobileOpen: boolean;
  desktopOpen: boolean;
  activeMode: ChatMode;
  activeScreen: ActiveScreen;
  t: Translations;
  firebaseUser: FirebaseAccountSummary | null;
  authReady: boolean;
  authBusy: boolean;
  canPromptInstall: boolean;
  isStandalone: boolean;
  onPromptInstall: () => Promise<boolean>;
  onCloseMobile: () => void;
  onSelectMode: (mode: ChatMode) => void;
  onSelectScreen: (screen: ActiveScreen) => void;
  onOpenAuth: () => void;
  onOpenSettings: () => void;
}

export const Drawer: React.FC<DrawerProps> = ({
  mobileOpen,
  desktopOpen,
  activeMode,
  activeScreen,
  t,
  firebaseUser,
  authReady,
  authBusy,
  canPromptInstall,
  isStandalone,
  onPromptInstall,
  onCloseMobile,
  onSelectMode,
  onSelectScreen,
  onOpenAuth,
  onOpenSettings,
}) => {
  const navItems: Array<{
    id: string;
    label: string;
    active: boolean;
    Icon: React.FC<{ className?: string }>;
    onClick: () => void;
  }> = [
    {
      id: 'chat',
      label: 'Chat',
      active: activeScreen === 'workspace' && activeMode === 'chat',
      Icon: MessageSquare,
      onClick: () => {
        onSelectScreen('workspace');
        onSelectMode('chat');
      },
    },
    {
      id: 'history',
      label: 'History',
      active: activeScreen === 'history',
      Icon: History,
      onClick: () => onSelectScreen('history'),
    },
    {
      id: 'settings',
      label: 'Settings',
      active: false,
      Icon: Settings,
      onClick: () => onOpenSettings(),
    },
    {
      id: 'build',
      label: 'Build Mode (Coming Soon)',
      active: activeScreen === 'build',
      Icon: Hammer,
      onClick: () => onSelectScreen('build'),
    },
  ];

  const drawerBody = (isMobileOverlay: boolean) => (
    <div className="flex h-full flex-col overflow-hidden border-r border-[var(--glass-stroke)] bg-[var(--sidebar-bg)] text-[var(--text)]">
      {/* Header */}
      <div className="flex h-[58px] shrink-0 items-center justify-between border-b border-[var(--glass-stroke)] px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[var(--glass-border)] bg-[var(--surface)] text-[var(--text)]">
            <LogoMark size={18} color="currentColor" />
          </div>
          <span className="text-[15px] font-semibold tracking-[0.14em] text-[var(--text)]">
            {APP_NAME}
          </span>
        </div>
        {isMobileOverlay && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={t.close}
            className="flex h-[40px] w-[40px] items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Exact 4 Navigation Items */}
      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4">
        <div className="flex flex-col gap-1">
          {navItems.map(({ id, label, active, Icon, onClick }) => (
            <button
              key={id}
              type="button"
              data-testid={`drawer-nav-${id}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                playTapTick();
                if (isMobileOverlay) onCloseMobile();
                onClick();
              }}
              className={`flex min-h-[48px] w-full items-center gap-3.5 rounded-[14px] px-3.5 text-left text-[14.5px] transition-colors ${
                active
                  ? 'border border-[var(--primary-border)] bg-[var(--surface-2)] font-semibold text-[var(--text)]'
                  : 'border border-transparent font-medium text-[var(--muted)] hover:bg-[var(--surface-card)] hover:text-[var(--text)]'
              }`}
            >
              <Icon
                className={`h-[19px] w-[19px] shrink-0 ${
                  active ? 'text-[var(--text)]' : 'text-[var(--muted)]'
                }`}
              />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Clean install + account footer */}
      <div className="shrink-0 space-y-2 border-t border-[var(--glass-stroke)] p-3">
        <AddToHomeScreenButton
          variant="drawer"
          canPromptInstall={canPromptInstall}
          isStandalone={isStandalone}
          onPromptInstall={onPromptInstall}
        />
        {firebaseUser ? (
          <button
            type="button"
            onClick={() => {
              playTapTick();
              if (isMobileOverlay) onCloseMobile();
              onOpenSettings();
            }}
            className="flex min-h-[46px] w-full items-center justify-between gap-2.5 rounded-[14px] border border-[var(--glass-stroke)] bg-[var(--surface-card)] px-3 py-2 text-left hover:bg-[var(--surface-2)]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {firebaseUser.photoURL ? (
                <img
                  src={firebaseUser.photoURL}
                  alt={firebaseUser.displayName ?? 'User'}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 shrink-0 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] text-[12px] font-semibold text-[var(--text)]">
                  {(firebaseUser.displayName || firebaseUser.email || 'A')
                    .slice(0, 1)
                    .toUpperCase()}
                </div>
              )}
              <span className="truncate text-[13px] font-medium text-[var(--text)]">
                {firebaseUser.displayName || firebaseUser.email}
              </span>
            </div>
            <Cloud className="h-4 w-4 shrink-0 text-[var(--soft-mint)]" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              playTapTick();
              if (isMobileOverlay) onCloseMobile();
              onOpenAuth();
            }}
            disabled={authBusy || !authReady}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--primary)] px-4 text-[13.5px] font-semibold text-[var(--primary-fg)] transition-opacity hover:opacity-92 disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            <span>{authBusy ? t.signingIn : 'Sign in'}</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Slide-Over Drawer */}
      <div
        className={`fixed inset-0 z-50 lg:hidden ${
          mobileOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        aria-hidden={!mobileOpen}
      >
        <div
          className={`fixed inset-0 bg-[var(--scrim)] transition-opacity duration-[220ms] ease-out ${
            mobileOpen ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={onCloseMobile}
        />
        <aside
          aria-label={APP_NAME}
          data-testid="mobile-drawer"
          className={`fixed inset-y-0 left-0 z-10 transition-transform duration-[240ms] ease-out ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
          style={{
            width: 'min(82vw, 308px)',
            paddingTop: 'env(safe-area-inset-top)',
            paddingBottom: 'env(safe-area-inset-bottom)',
          }}
        >
          {drawerBody(true)}
        </aside>
      </div>

      {/* Desktop Fixed Side Drawer */}
      <aside
        aria-label={APP_NAME}
        className={`fixed inset-y-0 left-0 z-30 hidden transition-transform duration-[240ms] ease-out lg:block ${
          desktopOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{
          width: '308px',
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        {drawerBody(false)}
      </aside>
    </>
  );
};
