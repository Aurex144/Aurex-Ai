import { GraduationCap, X } from 'lucide-react';
import React from 'react';
import type { HomeworkStyle } from '../lib/homework';
import type { Translations } from '../lib/i18n';
import { playTapTick } from '../lib/soundPack';

interface HomeworkContextIslandProps {
  styleValue: HomeworkStyle;
  sidebarOpen: boolean;
  t: Translations;
  labelOverride?: string;
  hideStyleToggle?: boolean;
  onChangeStyle: (style: HomeworkStyle) => void;
  onExitHomework: () => void;
}

export const HomeworkContextIsland: React.FC<HomeworkContextIslandProps> = ({
  styleValue,
  sidebarOpen,
  t,
  labelOverride,
  hideStyleToggle = false,
  onChangeStyle,
  onExitHomework,
}) => {
  return (
    <div
      className={`pointer-events-none fixed left-0 right-0 z-20 flex justify-center px-3 transition-[left] duration-[250ms] ease-out ${
        sidebarOpen ? 'lg:left-[332px]' : ''
      }`}
      style={{ top: 'calc(env(safe-area-inset-top) + 60px)' }}
    >
      <div className="island-enter max-w-[520px]" style={{ '--enter-delay': '120ms' } as React.CSSProperties}>
        <div className="island-bob-panel" data-float-seed="3">
          <div
            data-testid="homework-context-island"
            className="glass glass-2 pointer-events-auto flex h-[40px] max-w-[96vw] items-center gap-1.5 rounded-full pl-3 pr-1"
          >
            <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <div className="flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[var(--primary)]">
                <GraduationCap className="h-3.5 w-3.5 shrink-0" />
                <span className="xs:inline sm:inline">{labelOverride || t.homeworkModeBanner}</span>
              </div>

              {!hideStyleToggle && (
              <div
                role="group"
                aria-label={t.homeworkAnswerStyle}
                className="flex h-[30px] shrink-0 items-center rounded-full border border-[var(--glass-stroke)] bg-[var(--surface-card)] p-0.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    playTapTick();
                    onChangeStyle('full');
                  }}
                  aria-pressed={styleValue === 'full'}
                  className={`h-[26px] whitespace-nowrap rounded-full px-2.5 text-[12px] font-medium transition-colors duration-[150ms] ${
                    styleValue === 'full'
                      ? 'border border-[var(--glass-border)] bg-[var(--segment-active-bg)] font-semibold text-[var(--text)] shadow-xs'
                      : 'border border-transparent text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {t.homeworkFullStyle}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playTapTick();
                    onChangeStyle('hint');
                  }}
                  aria-pressed={styleValue === 'hint'}
                  className={`h-[26px] whitespace-nowrap rounded-full px-2.5 text-[12px] font-medium transition-colors duration-[150ms] ${
                    styleValue === 'hint'
                      ? 'border border-[var(--glass-border)] bg-[var(--segment-active-bg)] font-semibold text-[var(--text)] shadow-xs'
                      : 'border border-transparent text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {t.homeworkHintLabel}
                </button>
              </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                playTapTick();
                onExitHomework();
              }}
              aria-label={t.close}
              title={t.switchToChat}
              className="island-interactive flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
