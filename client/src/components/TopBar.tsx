import {
  BookOpenCheck,
  CalendarClock,
  Check,
  ChevronDown,
  GraduationCap,
  Hammer,
  Image as ImageIcon,
  Menu,
  MessageSquare,
  PanelLeft,
  SquarePen,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { APP_NAME } from '../../../config/limits';
import type { ChatMode } from '../lib/homework';
import type { Translations } from '../lib/i18n';
import { playTapTick } from '../lib/soundPack';

interface TopBarProps {
  t: Translations;
  title?: string | null;
  mode: ChatMode;
  sidebarOpen: boolean;
  entered: boolean;
  onToggleMenu: () => void;
  onNewChat: () => void;
  onSelectMode: (mode: ChatMode) => void;
  onBuildModeComingSoon: () => void;
}

const MODE_OPTIONS: Array<{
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

export const TopBar: React.FC<TopBarProps> = ({
  t,
  title,
  mode,
  sidebarOpen,
  entered,
  onToggleMenu,
  onNewChat,
  onSelectMode,
  onBuildModeComingSoon,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const activeMeta = MODE_OPTIONS.find((m) => m.id === mode) ?? MODE_OPTIONS[0];
  const displayTitle =
    mode === 'chat' ? title?.trim() || APP_NAME : t[activeMeta.labelKey];

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header
      className={`pointer-events-none fixed left-0 right-0 z-30 transition-[left] duration-[250ms] ease-out ${
        sidebarOpen ? 'lg:left-[332px]' : ''
      }`}
      style={{
        top: 'calc(env(safe-area-inset-top) + 8px)',
        paddingLeft: '12px',
        paddingRight: '12px',
      }}
    >
      <div className="relative flex h-[44px] w-full items-center justify-between">
        {/* Left Island: Menu button */}
        <div
          className={entered ? 'island-enter' : 'opacity-0'}
          style={{ '--enter-delay': '0ms' } as React.CSSProperties}
        >
          <div className="island-bob" data-float-seed="0">
            <button
              type="button"
              onClick={() => {
                playTapTick();
                onToggleMenu();
              }}
              aria-label={t.menuLabel}
              className="pointer-events-auto glass glass-1 island-interactive flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text)]"
            >
              <Menu className="h-5 w-5 lg:hidden" />
              <PanelLeft className="hidden h-5 w-5 lg:block" />
            </button>
          </div>
        </div>

        {/* Center Island: Tappable Mode Menu dropdown */}
        <div
          ref={menuRef}
          className={`pointer-events-none relative flex max-w-[64vw] justify-center ${
            entered ? 'island-enter' : 'opacity-0'
          }`}
          style={{ '--enter-delay': '60ms' } as React.CSSProperties}
        >
          <div className="island-bob-panel max-w-full" data-float-seed="1">
            <button
              type="button"
              onClick={() => {
                playTapTick();
                setMenuOpen((prev) => !prev);
              }}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Switch mode"
              data-testid="topbar-mode-menu-btn"
              className="pointer-events-auto glass glass-2 island-interactive flex h-[44px] max-w-[64vw] items-center gap-1.5 rounded-full px-4 text-[var(--text)]"
            >
              <span
                className="truncate text-[15px] font-semibold tracking-[0.02em]"
                style={displayTitle === APP_NAME ? { fontFamily: 'var(--font-display)' } : undefined}
              >
                {displayTitle}
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform duration-150 ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {menuOpen && (
            <div
              role="menu"
              aria-label="AUREX Modes"
              data-testid="topbar-mode-dropdown"
              className="pop-enter glass glass-3 pointer-events-auto absolute left-1/2 top-[calc(100%+8px)] z-40 w-[236px] -translate-x-1/2 rounded-[22px] p-1.5 text-[var(--text)]"
            >
              {MODE_OPTIONS.map(({ id, labelKey, Icon }) => {
                const selected = mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="menuitem"
                    data-testid={`mode-menu-item-${id}`}
                    onClick={() => {
                      playTapTick();
                      setMenuOpen(false);
                      onSelectMode(id);
                    }}
                    className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-[14px] px-3 text-[13.5px] font-medium transition-colors ${
                      selected
                        ? 'bg-[var(--primary-soft)] font-semibold text-[var(--primary)]'
                        : 'hover:bg-[var(--surface-2)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0 opacity-85" />
                      <span>{t[labelKey]}</span>
                    </span>
                    {selected && <Check className="h-4 w-4 shrink-0" />}
                  </button>
                );
              })}

              <div className="my-1 border-t border-[var(--glass-stroke)]" />

              <button
                type="button"
                role="menuitem"
                data-testid="mode-menu-item-build"
                onClick={() => {
                  playTapTick();
                  setMenuOpen(false);
                  onBuildModeComingSoon();
                }}
                className="flex min-h-[40px] w-full items-center gap-2.5 rounded-[14px] px-3 text-[12.5px] font-medium text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              >
                <Hammer className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.buildModeComingSoon}</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Island: New Chat button */}
        <div
          className={entered ? 'island-enter' : 'opacity-0'}
          style={{ '--enter-delay': '120ms' } as React.CSSProperties}
        >
          <div className="island-bob" data-float-seed="2">
            <button
              type="button"
              onClick={() => {
                playTapTick();
                onNewChat();
              }}
              aria-label={t.newChat}
              title={t.newChat}
              className="pointer-events-auto glass glass-1 island-interactive flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--primary)]"
            >
              <SquarePen className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
