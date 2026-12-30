import {
  BookOpenCheck,
  GraduationCap,
} from 'lucide-react';
import React from 'react';
import { AnimateEmptyState } from '../features/animate/AnimateMode';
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

  if (mode === 'animate') {
    return <AnimateEmptyState t={t} onSelectPrompt={onSelectSuggestion} />;
  }

  if (mode === 'classwork' || mode === 'homework') {
    const isClasswork = mode === 'classwork';
    return (
      <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col items-center justify-center px-5 py-8 text-center">
        <div
          className="island-enter flex h-11 w-11 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.04] text-[var(--text)]"
          style={{ '--enter-delay': '0ms' } as React.CSSProperties}
        >
          {isClasswork ? (
            <BookOpenCheck className="h-5 w-5" />
          ) : (
            <GraduationCap className="h-5 w-5" />
          )}
        </div>

        <h1
          className="island-enter mt-4 max-w-md text-[22px] font-medium leading-[1.3] tracking-[-0.015em] text-[var(--text)]"
          style={{ textWrap: 'balance', '--enter-delay': '50ms' } as React.CSSProperties}
        >
          {isClasswork ? t.classworkEmptyHeadline : t.homeworkEmptyHeadline}
        </h1>

        <div
          className="composer-chip-fade island-enter mt-4 flex w-full max-w-[540px] items-center justify-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ '--enter-delay': '90ms' } as React.CSSProperties}
          role="group"
          aria-label="Subject filters"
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
                className={`inline-flex h-[34px] shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-[12.5px] font-medium transition-colors ${
                  active
                    ? 'border-white/40 bg-white text-black'
                    : 'border-white/[0.10] bg-transparent text-[var(--muted)] hover:border-white/25 hover:text-[var(--text)]'
                }`}
              >
                {t.homeworkSubjects[subId]}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Pure Google AI Studio-inspired empty chat screen: zero suggestion chips, zero clutter.
  return (
    <div
      data-testid="empty-chat-minimal"
      className="mx-auto flex w-full max-w-[640px] flex-1 flex-col items-center justify-center px-6 py-8 text-center"
    >
      <h1
        className="island-enter max-w-md text-[24px] font-medium leading-[1.3] tracking-[-0.02em] text-[var(--text)]/92 sm:text-[28px]"
        style={{ textWrap: 'balance', '--enter-delay': '0ms' } as React.CSSProperties}
      >
        {t.emptyHeadline}
      </h1>

      <div
        className="island-enter mt-5"
        style={{ '--enter-delay': '180ms' } as React.CSSProperties}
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
