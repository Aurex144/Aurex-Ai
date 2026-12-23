import {
  Blocks,
  BookOpenCheck,
  CalendarClock,
  Cloud,
  GraduationCap,
  Hammer,
  Image as ImageIcon,
  LogIn,
  MessageSquare,
  Plus,
  Search,
  Settings,
  X,
} from 'lucide-react';
import React from 'react';
import { APP_NAME } from '../../../config/limits';
import type { ChatRecord } from '../lib/db';
import type { ChatMode } from '../lib/homework';
import { formatMessage, type Translations } from '../lib/i18n';
import { playTapTick } from '../lib/soundPack';
import { ChatList } from './ChatList';
import { InstallButton } from './InstallButton';
import { LogoMark } from './LogoMark';
import type { FirebaseAccountSummary } from './SettingsSheet';

interface DrawerProps {
  mobileOpen: boolean;
  desktopOpen: boolean;
  chats: ChatRecord[];
  activeChatId: string | null;
  activeMode: ChatMode;
  searchQuery: string;
  remainingMessages: number;
  t: Translations;
  canPromptInstall: boolean;
  isIOSHintVisible: boolean;
  isStandalone: boolean;
  onPromptInstall: () => Promise<boolean>;
  onDismissIOSHint: () => void;
  onSearchChange: (q: string) => void;
  onCloseMobile: () => void;
  onNewChat: () => void;
  onSelectMode: (mode: ChatMode) => void;
  onBuildModeComingSoon: () => void;
  onSelectChat: (chatId: string) => void;
  onRenameChat: (chatId: string, title: string) => void;
  onDeleteChat: (chatId: string) => void;
  activeConnectorsCount: number;
  firebaseUser: FirebaseAccountSummary | null;
  authReady: boolean;
  authBusy: boolean;
  onOpenAuth: () => void;
  onOpenConnectors: () => void;
  onOpenSettings: () => void;
}

const DRAWER_MODES: Array<{
  id: ChatMode;
  labelKey:
    | 'mode_chat'
    | 'mode_homework'
    | 'mode_classwork'
    | 'mode_image'
    | 'mode_tasks';
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'chat', labelKey: 'mode_chat', Icon: MessageSquare },
  { id: 'homework', labelKey: 'mode_homework', Icon: GraduationCap },
  { id: 'classwork', labelKey: 'mode_classwork', Icon: BookOpenCheck },
  { id: 'image', labelKey: 'mode_image', Icon: ImageIcon },
  { id: 'tasks', labelKey: 'mode_tasks', Icon: CalendarClock },
];

export const Drawer: React.FC<DrawerProps> = ({
  mobileOpen,
  desktopOpen,
  chats,
  activeChatId,
  activeMode,
  searchQuery,
  remainingMessages,
  t,
  canPromptInstall,
  isIOSHintVisible,
  isStandalone,
  onPromptInstall,
  onDismissIOSHint,
  onSearchChange,
  onCloseMobile,
  onNewChat,
  onSelectMode,
  onBuildModeComingSoon,
  onSelectChat,
  onRenameChat,
  onDeleteChat,
  activeConnectorsCount,
  firebaseUser,
  authReady,
  authBusy,
  onOpenAuth,
  onOpenConnectors,
  onOpenSettings,
}) => {
  const drawerBody = (isMobileOverlay: boolean) => (
    <div className="glass glass-3 flex h-full flex-col overflow-hidden rounded-[28px] text-[var(--text)]">
      {/* Header with monochrome A X mark */}
      <div className="flex h-[60px] shrink-0 items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-white/15 bg-black text-white">
            <LogoMark size={22} color="#FFFFFF" />
          </div>
          <span className="text-[16px] font-semibold tracking-[0.06em] text-[var(--text)]">
            {APP_NAME}
          </span>
        </div>
        {isMobileOverlay && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={t.close}
            className="island-interactive flex h-[44px] w-[44px] items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* New Chat + Search */}
      <div className="flex shrink-0 flex-col gap-2 px-3 pt-1">
        <button
          type="button"
          onClick={() => {
            playTapTick();
            onNewChat();
            if (isMobileOverlay) onCloseMobile();
          }}
          className="glass-lite island-interactive flex h-[44px] w-full items-center justify-center gap-2 rounded-full px-4 text-[14px] font-semibold text-[var(--text)]"
        >
          <Plus className="h-4 w-4 text-[var(--primary)]" />
          <span>{t.newChat}</span>
        </button>

        {/* Clean separate Modes menu (moved out of bottom Composer) */}
        <nav aria-label={t.toolsLabel} className="mt-1 flex flex-col gap-0.5">
          <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
            Modes
          </div>
          <div className="grid grid-cols-2 gap-1">
            {DRAWER_MODES.map(({ id, labelKey, Icon }) => {
              const selected = activeMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`drawer-mode-${id}`}
                  onClick={() => {
                    playTapTick();
                    onSelectMode(id);
                    if (isMobileOverlay) onCloseMobile();
                  }}
                  className={`flex min-h-[38px] items-center gap-2 rounded-[12px] px-2.5 text-[12.5px] font-medium transition-colors ${
                    selected
                      ? 'border border-[var(--primary-border)] bg-[var(--primary-soft)] font-semibold text-[var(--primary)]'
                      : 'border border-transparent text-[var(--text)] hover:bg-[var(--surface-2)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 opacity-85" />
                  <span className="truncate">{t[labelKey]}</span>
                </button>
              );
            })}
            <button
              type="button"
              data-testid="drawer-mode-build"
              onClick={() => {
                playTapTick();
                if (isMobileOverlay) onCloseMobile();
                onBuildModeComingSoon();
              }}
              className="flex min-h-[38px] items-center gap-2 rounded-[12px] border border-transparent px-2.5 text-[12px] font-medium text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              <Hammer className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Build Mode</span>
            </button>
          </div>
        </nav>

        <div className="relative mt-1 flex items-center">
          <Search className="pointer-events-none absolute left-3 z-10 h-4 w-4 text-[var(--muted)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.searchChats}
            aria-label={t.searchChats}
            className="h-[40px] w-full rounded-[12px] border border-[var(--border)] bg-[var(--surface-card)] pl-9 pr-3 text-[14px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--primary)] focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            playTapTick();
            if (isMobileOverlay) onCloseMobile();
            onOpenConnectors();
          }}
          className="island-interactive flex min-h-[40px] w-full items-center justify-between gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--surface-card)] px-3 text-[13px] font-medium text-[var(--text)] hover:bg-[var(--surface-2)]"
        >
          <span className="flex items-center gap-2">
            <Blocks className="h-4 w-4 text-[var(--primary)]" />
            <span>{t.connectorsAndSkills}</span>
          </span>
          <span className="text-[12px] font-semibold tabular-nums text-[var(--muted)]">
            {activeConnectorsCount}
          </span>
        </button>
      </div>

      {/* Scrollable chat history */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <ChatList
          chats={chats}
          activeChatId={activeChatId}
          hasSearchQuery={searchQuery.trim().length > 0}
          t={t}
          onSelectChat={(id) => {
            onSelectChat(id);
            if (isMobileOverlay) onCloseMobile();
          }}
          onRenameChat={onRenameChat}
          onDeleteChat={onDeleteChat}
        />
      </div>

      {/* Install prompt */}
      {(canPromptInstall || isIOSHintVisible) && !isStandalone && (
        <div className="shrink-0 px-3 pb-2">
          <InstallButton
            variant="drawer"
            t={t}
            canPromptInstall={canPromptInstall}
            isIOSHintVisible={isIOSHintVisible}
            isStandalone={isStandalone}
            onPromptInstall={onPromptInstall}
            onDismissIOSHint={onDismissIOSHint}
          />
        </div>
      )}

      {/* Account chip */}
      <div className="shrink-0 px-3 pb-2">
        {firebaseUser ? (
          <button
            type="button"
            onClick={() => {
              playTapTick();
              if (isMobileOverlay) onCloseMobile();
              onOpenSettings();
            }}
            className="island-interactive flex min-h-[42px] w-full items-center justify-between gap-2 rounded-[14px] border border-[var(--glass-stroke)] bg-[var(--surface-card)] px-3 py-1.5 text-left hover:bg-[var(--surface-2)]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {firebaseUser.photoURL ? (
                <img
                  src={firebaseUser.photoURL}
                  alt={firebaseUser.displayName ?? 'User'}
                  referrerPolicy="no-referrer"
                  className="h-6 w-6 shrink-0 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[11px] font-semibold text-[var(--primary)]">
                  {(firebaseUser.displayName || firebaseUser.email || 'A')
                    .slice(0, 1)
                    .toUpperCase()}
                </div>
              )}
              <span className="truncate text-[13px] font-medium text-[var(--text)]">
                {firebaseUser.displayName || firebaseUser.email}
              </span>
            </div>
            <Cloud className="h-3.5 w-3.5 shrink-0 text-[var(--soft-mint)]" />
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
            className="island-interactive flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[14px] border border-white/15 bg-white px-3 text-[13px] font-semibold text-black hover:opacity-95 disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            <span>{authBusy ? t.signingIn : 'Sign in / Create account'}</span>
          </button>
        )}
      </div>

      {/* Footer */}
      <div className="flex min-h-[52px] shrink-0 items-center justify-between gap-2 border-t border-[var(--glass-stroke)] px-3 py-1.5">
        <button
          type="button"
          onClick={() => {
            playTapTick();
            if (isMobileOverlay) onCloseMobile();
            onOpenSettings();
          }}
          className="island-interactive flex min-h-[44px] items-center gap-2 rounded-full px-3 text-[14px] font-medium text-[var(--text)] hover:bg-[var(--surface-2)]"
        >
          <Settings className="h-4 w-4 text-[var(--muted)]" />
          <span>{t.settings}</span>
        </button>

        <span className="text-[12px] font-medium tabular-nums text-[var(--muted)]">
          {formatMessage(t.messagesLeftToday, { count: remainingMessages })}
        </span>
      </div>
    </div>
  );

  return (
    <>
      <div
        className={`fixed inset-0 z-40 lg:hidden ${
          mobileOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        aria-hidden={!mobileOpen}
      >
        <div
          className={`fixed inset-0 bg-[var(--scrim)] transition-opacity duration-[250ms] ease-out ${
            mobileOpen ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={onCloseMobile}
        />
        <aside
          aria-label={APP_NAME}
          className={`fixed z-10 transition-all duration-[250ms] ease-out ${
            mobileOpen
              ? 'drawer-enter translate-x-0 scale-100 opacity-100'
              : 'pointer-events-none -translate-x-[calc(100%+24px)] scale-[0.98] opacity-0'
          }`}
          style={{
            top: 'calc(env(safe-area-inset-top) + 12px)',
            bottom: 'calc(env(safe-area-inset-bottom) + 12px)',
            left: '12px',
            width: 'min(84vw, 320px)',
          }}
        >
          {drawerBody(true)}
        </aside>
      </div>

      <aside
        aria-label={APP_NAME}
        className={`fixed z-30 hidden transition-all duration-[250ms] ease-out lg:block ${
          desktopOpen
            ? 'drawer-enter translate-x-0 scale-100 opacity-100'
            : 'pointer-events-none -translate-x-[340px] scale-[0.98] opacity-0'
        }`}
        style={{
          top: 'calc(env(safe-area-inset-top) + 12px)',
          bottom: 'calc(env(safe-area-inset-bottom) + 12px)',
          left: '12px',
          width: '308px',
        }}
      >
        <div className="h-full w-full">{drawerBody(false)}</div>
      </aside>
    </>
  );
};
