import {
  Atom,
  BookOpen,
  BookOpenCheck,
  Calculator,
  Code2,
  GraduationCap,
  Newspaper,
  PenLine,
  Utensils,
} from 'lucide-react';
import React from 'react';
import { ImageEmptyState } from '../features/image/ImageMode';
import { TasksEmptyState } from '../features/tasks/TasksMode';
import type { AurexTask } from '../features/tasks/types';
import type { ImageRecord } from '../lib/db';
import {
  HOMEWORK_SUBJECTS,
  type ChatMode,
  type HomeworkSubjectId,
} from '../lib/homework';
import type { Translations } from '../lib/i18n';
import { playTapTick } from '../lib/soundPack';
import { InstallButton } from './InstallButton';
import { LogoMark } from './LogoMark';

interface EmptyStateProps {
  mode: ChatMode;
  subject?: HomeworkSubjectId;
  imagesToday?: number;
  recentImages?: ImageRecord[];
  t: Translations;
  canPromptInstall: boolean;
  isIOSHintVisible: boolean;
  isStandalone: boolean;
  onSelectSubject: (subject?: HomeworkSubjectId) => void;
  onPromptInstall: () => Promise<boolean>;
  onDismissIOSHint: () => void;
  onSelectSuggestion: (prompt: string) => void;
  tasks?: AurexTask[];
  tasksTotalCount?: number;
  taskFilter?: 'all' | 'today' | 'paused';
  notifPermission?: NotificationPermission | 'unsupported';
  onRequestNotifications?: () => void;
  onToggleTaskPause?: (id: string) => void;
  onToggleTaskRunOnOpen?: (id: string) => void;
  onDeleteTask?: (id: string) => void;
}

const SUGGESTION_ICONS = [BookOpen, PenLine, Utensils, Code2, Newspaper];
const HOMEWORK_ICONS = [Calculator, Atom, BookOpen];

export const EmptyState: React.FC<EmptyStateProps> = ({
  mode,
  subject,
  imagesToday,
  recentImages,
  t,
  canPromptInstall,
  isIOSHintVisible,
  isStandalone,
  onSelectSubject,
  onPromptInstall,
  onDismissIOSHint,
  onSelectSuggestion,
  tasks = [],
  tasksTotalCount = tasks.length,
  taskFilter = 'all',
  notifPermission = 'unsupported',
  onRequestNotifications,
  onToggleTaskPause,
  onToggleTaskRunOnOpen,
  onDeleteTask,
}) => {
  if (mode === 'tasks') {
    return (
      <TasksEmptyState
        t={t}
        tasks={tasks}
        totalTaskCount={tasksTotalCount}
        filter={taskFilter}
        notifPermission={notifPermission}
        onRequestNotifications={() => onRequestNotifications?.()}
        onSelectPrompt={onSelectSuggestion}
        onTogglePause={(id) => onToggleTaskPause?.(id)}
        onToggleRunOnOpen={(id) => onToggleTaskRunOnOpen?.(id)}
        onDelete={(id) => onDeleteTask?.(id)}
      />
    );
  }

  if (mode === 'image') {
    return (
      <ImageEmptyState
        t={t}
        imagesToday={imagesToday}
        recentImages={recentImages}
        onSelectPrompt={onSelectSuggestion}
      />
    );
  }

  if (mode === 'classwork') {
    return (
      <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col items-center justify-center px-3 py-4 text-center">
        <div
          className="island-enter flex items-center justify-center"
          style={{ '--enter-delay': '0ms' } as React.CSSProperties}
        >
          <div className="island-bob-panel" data-float-seed="4">
            <div className="glass-lite-2 flex h-[48px] w-[48px] items-center justify-center rounded-[16px] text-[var(--primary)]">
              <BookOpenCheck className="h-6 w-6" />
            </div>
          </div>
        </div>

        <h1
          className="island-enter mt-3 max-w-md text-[22px] font-semibold leading-[1.25] tracking-tight text-[var(--text)]"
          style={
            {
              fontFamily: 'var(--font-display)',
              textWrap: 'balance',
              '--enter-delay': '60ms',
            } as React.CSSProperties
          }
        >
          {t.classworkEmptyHeadline}
        </h1>

        <div className="mt-4 grid w-full max-w-[540px] grid-cols-1 gap-2 sm:grid-cols-2">
          {t.classworkSuggestions.map((item, idx) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onSelectSuggestion(item.prompt)}
              className={`glass-lite-2 island-interactive flex min-h-[48px] w-full items-center gap-2.5 rounded-[14px] px-3 py-2 text-left text-[13px] font-medium leading-[1.3] text-[var(--text)] ${
                idx === t.classworkSuggestions.length - 1 && t.classworkSuggestions.length % 2 === 1
                  ? 'sm:col-span-2'
                  : ''
              }`}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-[var(--primary-soft)] text-[var(--primary)]">
                <BookOpenCheck className="h-3.5 w-3.5" />
              </span>
              <span className="line-clamp-2">{item.label}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (mode === 'homework') {
    return (
      <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col items-center justify-center px-3 py-4 text-center">
        <div
          className="island-enter flex items-center justify-center"
          style={{ '--enter-delay': '0ms' } as React.CSSProperties}
        >
          <div className="island-bob-panel" data-float-seed="4">
            <div className="glass-lite-2 flex h-[48px] w-[48px] items-center justify-center rounded-[16px] text-[var(--primary)]">
              <GraduationCap className="h-6 w-6" />
            </div>
          </div>
        </div>

        <h1
          className="island-enter mt-3 max-w-md text-[22px] font-semibold leading-[1.25] tracking-tight text-[var(--text)]"
          style={
            {
              fontFamily: 'var(--font-display)',
              textWrap: 'balance',
              '--enter-delay': '60ms',
            } as React.CSSProperties
          }
        >
          {t.homeworkEmptyHeadline}
        </h1>

        <div
          className="composer-chip-fade island-enter mt-3 flex w-full max-w-[600px] items-center gap-1.5 overflow-x-auto pr-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ '--enter-delay': '120ms' } as React.CSSProperties}
          role="group"
          aria-label={t.homeworkModeBanner}
        >
          {HOMEWORK_SUBJECTS.map((subId) => {
            const active = subject === subId;
            return (
              <button
                key={subId}
                type="button"
                onClick={() => {
                  playTapTick();
                  onSelectSubject(active ? undefined : subId);
                }}
                aria-pressed={active}
                className={`glass-lite island-interactive inline-flex h-[30px] shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[12px] font-medium ${
                  active
                    ? 'border-[var(--primary-border)] bg-[var(--primary-soft)] font-semibold text-[var(--primary)]'
                    : 'text-[var(--text)]'
                }`}
              >
                {t.homeworkSubjects[subId]}
              </button>
            );
          })}
        </div>

        <div className="mt-3 grid w-full max-w-[540px] grid-cols-2 gap-2">
          {t.homeworkSuggestions.map((item, idx) => {
            const Icon = HOMEWORK_ICONS[idx % HOMEWORK_ICONS.length];
            const isLastOdd =
              idx === t.homeworkSuggestions.length - 1 && t.homeworkSuggestions.length % 2 === 1;
            return (
              <div
                key={item.label}
                className={`island-enter ${isLastOdd ? 'col-span-2' : ''}`}
                style={{ '--enter-delay': `${160 + idx * 50}ms` } as React.CSSProperties}
              >
                <div className="island-bob-panel h-full" data-float-seed={String((idx + 6) % 12)}>
                  <button
                    type="button"
                    onClick={() => onSelectSuggestion(item.prompt)}
                    className="glass-lite-2 island-interactive flex h-full min-h-[48px] w-full items-center gap-2 rounded-[14px] px-2.5 py-2 text-left text-[13px] font-medium leading-[1.3] text-[var(--text)]"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-[var(--primary-soft)] text-[var(--primary)]">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="line-clamp-2">{item.label}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col items-center justify-center px-3 py-4 text-center">
      <div
        className="island-enter flex items-center justify-center"
        style={{ '--enter-delay': '0ms' } as React.CSSProperties}
      >
        <div className="island-bob-panel" data-float-seed="4">
          <div className="glass-lite-2 relative flex h-[48px] w-[48px] items-center justify-center rounded-[16px]">
            <LogoMark size={28} color="var(--primary)" />
          </div>
        </div>
      </div>

      <h1
        className="island-enter mt-3 max-w-md text-[22px] font-semibold leading-[1.25] tracking-tight text-[var(--text)]"
        style={
          {
            fontFamily: 'var(--font-display)',
            textWrap: 'balance',
            '--enter-delay': '60ms',
          } as React.CSSProperties
        }
      >
        {t.emptyHeadline}
      </h1>

      <div className="mt-4 grid w-full max-w-[540px] grid-cols-2 gap-2">
        {t.suggestions.map((item, idx) => {
          const Icon = SUGGESTION_ICONS[idx % SUGGESTION_ICONS.length];
          const isNewsPill = idx === t.suggestions.length - 1 && t.suggestions.length % 2 === 1;
          return (
            <div
              key={item.label}
              className={`island-enter ${isNewsPill ? 'col-span-2' : ''}`}
              style={{ '--enter-delay': `${100 + idx * 50}ms` } as React.CSSProperties}
            >
              <div className="island-bob-panel h-full" data-float-seed={String((idx + 5) % 12)}>
                <button
                  type="button"
                  onClick={() => onSelectSuggestion(item.prompt)}
                  className="glass-lite-2 island-interactive group flex h-full min-h-[48px] w-full items-center gap-2 rounded-[14px] px-2.5 py-2 text-left text-[13px] font-medium leading-[1.3] text-[var(--text)]"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-[var(--primary-soft)] text-[var(--primary)]">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="line-clamp-2">{item.label}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div
        className="island-enter"
        style={{ '--enter-delay': '420ms' } as React.CSSProperties}
      >
        <InstallButton
          variant="empty"
          t={t}
          canPromptInstall={canPromptInstall}
          isIOSHintVisible={isIOSHintVisible}
          isStandalone={isStandalone}
          onPromptInstall={onPromptInstall}
          onDismissIOSHint={onDismissIOSHint}
        />
      </div>
    </div>
  );
};
