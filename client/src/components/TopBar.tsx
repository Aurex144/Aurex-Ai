import { Menu, Plus } from 'lucide-react';
import React from 'react';
import { APP_NAME } from '../../../config/limits';
import type { ChatMode } from '../lib/homework';
import type { Translations } from '../lib/i18n';
import { playTapTick } from '../lib/soundPack';

interface TopBarProps {
  t: Translations;
  screenTitle?: string | null;
  mode: ChatMode;
  sidebarOpen: boolean;
  entered: boolean;
  onToggleMenu: () => void;
  onNewChat: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  t,
  screenTitle,
  sidebarOpen,
  onToggleMenu,
  onNewChat,
}) => {
  const centerLabel = screenTitle?.trim() || APP_NAME;

  return (
    <header
      data-testid="topbar"
      className={`fixed left-0 right-0 top-0 z-30 border-b border-[var(--glass-stroke)] bg-[var(--bg)]/92 backdrop-blur-md transition-[left] duration-[250ms] ease-out ${
        sidebarOpen ? 'lg:left-[308px]' : ''
      }`}
      style={{
        paddingTop: 'env(safe-area-inset-top)',
      }}
    >
      <div className="flex h-[58px] w-full items-center justify-between px-3">
        {/* Left: Hamburger menu */}
        <button
          type="button"
          onClick={() => {
            playTapTick();
            onToggleMenu();
          }}
          aria-label={t.menuLabel}
          data-testid="topbar-menu-btn"
          className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text)] transition-colors hover:bg-[var(--surface-2)] active:scale-95"
        >
          <Menu className="h-[22px] w-[22px] stroke-[1.9]" />
        </button>

        {/* Center: Clean AUREX wordmark or screen title */}
        <div
          data-testid="topbar-title"
          className="pointer-events-none truncate px-2 text-[15.5px] font-semibold tracking-[0.16em] text-[var(--text)]"
        >
          {centerLabel}
        </div>

        {/* Right: New Chat (+) */}
        <button
          type="button"
          onClick={() => {
            playTapTick();
            onNewChat();
          }}
          aria-label={t.newChat}
          title={t.newChat}
          data-testid="topbar-new-chat-btn"
          className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text)] transition-colors hover:bg-[var(--surface-2)] active:scale-95"
        >
          <Plus className="h-[22px] w-[22px] stroke-[1.9]" />
        </button>
      </div>
    </header>
  );
};
