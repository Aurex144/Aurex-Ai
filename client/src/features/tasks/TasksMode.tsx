import {
  Bell,
  CalendarClock,
  Check,
  Film,
  Image as ImageIcon,
  Pause,
  Play,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import React from 'react';
import type { Translations } from '../../lib/i18n';
import { playTapTick } from '../../lib/soundPack';
import {
  TASK_FILTERS,
  type AurexTask,
  type PendingTaskProposal,
  type TaskFilter,
  type TaskType,
} from './types';

function TaskTypeIcon({ type }: { type: TaskType }) {
  if (type === 'image') return <ImageIcon className="h-4 w-4" />;
  if (type === 'video') return <Film className="h-4 w-4" />;
  if (type === 'animation') return <Sparkles className="h-4 w-4" />;
  return <Bell className="h-4 w-4" />;
}

interface TasksContextIslandProps {
  filter: TaskFilter;
  sidebarOpen: boolean;
  t: Translations;
  onChangeFilter: (filter: TaskFilter) => void;
  onExitTasks: () => void;
}

export const TasksContextIsland: React.FC<TasksContextIslandProps> = ({
  filter,
  sidebarOpen,
  t,
  onChangeFilter,
  onExitTasks,
}) => {
  const labels: Record<TaskFilter, string> = {
    all: 'All',
    today: 'Today',
    paused: 'Paused',
  };

  return (
    <div
      className={`pointer-events-none fixed left-0 right-0 z-20 flex justify-center px-2 transition-[left] duration-[250ms] ease-out sm:px-3 ${
        sidebarOpen ? 'lg:left-[332px]' : ''
      }`}
      style={{ top: 'calc(env(safe-area-inset-top) + 60px)' }}
    >
      <div
        className="island-enter relative max-w-[96vw]"
        style={{ '--enter-delay': '120ms' } as React.CSSProperties}
      >
        <div className="island-bob-panel" data-float-seed="5">
          <div
            data-testid="tasks-context-island"
            className="glass glass-2 pointer-events-auto flex h-[40px] max-w-full items-center gap-1 rounded-full pl-1.5 pr-1 sm:gap-1.5 sm:pl-2"
          >
            <div className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {TASK_FILTERS.map((id) => {
                const active = filter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`tasks-filter-${id}`}
                    aria-pressed={active}
                    onClick={() => {
                      playTapTick();
                      onChangeFilter(id);
                    }}
                    className={`island-interactive inline-flex h-[30px] shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[12px] font-medium ${
                      active
                        ? 'bg-[var(--primary)] font-semibold text-[var(--primary-fg)]'
                        : 'text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {labels[id]}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                playTapTick();
                onExitTasks();
              }}
              aria-label={t.close}
              title={t.switchToChat}
              data-testid="tasks-context-close"
              className="island-interactive flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface TasksEmptyStateProps {
  t: Translations;
  tasks: AurexTask[];
  totalTaskCount?: number;
  filter?: TaskFilter;
  notifPermission: NotificationPermission | 'unsupported';
  onRequestNotifications: () => void;
  onSelectPrompt: (prompt: string) => void;
  onTogglePause: (id: string) => void;
  onToggleRunOnOpen: (id: string) => void;
  onDelete: (id: string) => void;
}

export const TasksEmptyState: React.FC<TasksEmptyStateProps> = ({
  tasks,
  totalTaskCount = tasks.length,
  filter = 'all',
  notifPermission,
  onRequestNotifications,
  onSelectPrompt,
  onTogglePause,
  onToggleRunOnOpen,
  onDelete,
}) => {
  const suggestions = [
    {
      label: 'Remind me to revise Math at 6 pm',
      prompt: 'Remind me to revise Math at 6 pm',
      Icon: Bell,
    },
    {
      label: 'Every Sunday make a 30 second science animation',
      prompt: 'Every Sunday make a 30 second science animation',
      Icon: Sparkles,
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col items-center justify-center px-3.5 py-4 text-center">
      <div className="glass-lite-2 flex h-[48px] w-[48px] items-center justify-center rounded-[16px] text-[var(--primary)]">
        <CalendarClock className="h-6 w-6" />
      </div>

      <h1
        data-testid="tasks-empty-headline"
        className="mt-3 max-w-md text-[22px] font-semibold leading-[1.25] tracking-tight text-[var(--text)]"
        style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
      >
        What should I remember or make?
      </h1>

      <p
        data-testid="tasks-honest-note"
        className="mt-1 text-[12px] font-medium text-[var(--muted)]"
      >
        Tasks run when you open AUREX.
      </p>

      {notifPermission === 'default' && (
        <button
          type="button"
          data-testid="tasks-enable-notifications-btn"
          onClick={() => {
            playTapTick();
            onRequestNotifications();
          }}
          className="glass-lite island-interactive mt-2.5 inline-flex h-[34px] items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold text-[var(--primary)]"
        >
          <Bell className="h-3.5 w-3.5" />
          <span>Allow reminder notifications</span>
        </button>
      )}

      <div className="mt-3.5 grid w-full max-w-[540px] grid-cols-2 gap-2">
        {suggestions.map(({ label, prompt, Icon }) => (
          <button
            key={label}
            type="button"
            onClick={() => {
              playTapTick();
              onSelectPrompt(prompt);
            }}
            className="glass-lite-2 island-interactive flex min-h-[52px] w-full items-start gap-2 rounded-[14px] px-2.5 py-2 text-left text-[13px] font-medium leading-[1.3] text-[var(--text)]"
          >
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] bg-[var(--primary-soft)] text-[var(--primary)]">
              <Icon className="h-3.5 w-3.5" />
            </span>
            <span className="line-clamp-2">{label}</span>
          </button>
        ))}
      </div>

      {(tasks.length > 0 || totalTaskCount > 0) && (
        <div className="mt-6 w-full max-w-[540px] text-left">
          <TasksListPanel
            tasks={tasks}
            totalTaskCount={totalTaskCount}
            filter={filter}
            onTogglePause={onTogglePause}
            onToggleRunOnOpen={onToggleRunOnOpen}
            onDelete={onDelete}
          />
        </div>
      )}
    </div>
  );
};

interface TasksListPanelProps {
  tasks: AurexTask[];
  totalTaskCount?: number;
  filter?: TaskFilter;
  onTogglePause: (id: string) => void;
  onToggleRunOnOpen: (id: string) => void;
  onDelete: (id: string) => void;
}

export const TasksListPanel: React.FC<TasksListPanelProps> = ({
  tasks,
  totalTaskCount = tasks.length,
  filter = 'all',
  onTogglePause,
  onToggleRunOnOpen,
  onDelete,
}) => {
  if (tasks.length === 0) {
    if (totalTaskCount === 0) return null;
    const emptyMsg =
      filter === 'today'
        ? 'No tasks scheduled for today.'
        : filter === 'paused'
          ? 'No paused tasks.'
          : 'No matching tasks.';
    return (
      <div
        data-testid="tasks-filter-empty"
        className="glass-lite rounded-[16px] px-4 py-4 text-center text-[13px] font-medium text-[var(--muted)]"
      >
        {emptyMsg}
      </div>
    );
  }

  return (
    <div data-testid="tasks-list-panel" className="flex flex-col gap-2.5">
      {tasks.map((task) => {
        const isMediaToggle = task.type === 'image' || task.type === 'video';
        const isPaused = task.status === 'paused';
        return (
          <div
            key={task.id}
            data-testid="task-list-item"
            className="glass-lite-2 flex flex-col gap-2 rounded-[16px] px-3.5 py-3 text-[var(--text)]"
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--primary-soft)] text-[var(--primary)]">
                  <TaskTypeIcon type={task.type} />
                </span>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold leading-snug">{task.prompt}</p>
                  <p className="mt-0.5 text-[12px] text-[var(--muted)]">
                    {task.timeLabel} · {task.repeat} · {task.status}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {task.status !== 'completed' && (
                  <button
                    type="button"
                    aria-label={isPaused ? 'Resume task' : 'Pause task'}
                    onClick={() => {
                      playTapTick();
                      onTogglePause(task.id);
                    }}
                    className="island-interactive flex h-[44px] w-[44px] items-center justify-center rounded-full border border-[var(--glass-border)] text-[var(--muted)] hover:text-[var(--text)]"
                  >
                    {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Delete task"
                  onClick={() => {
                    playTapTick();
                    onDelete(task.id);
                  }}
                  className="island-interactive flex h-[44px] w-[44px] items-center justify-center rounded-full border border-[var(--glass-border)] text-[var(--muted)] hover:text-[var(--danger)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {isMediaToggle && task.status !== 'completed' && (
              <div className="flex items-center justify-between border-t border-[var(--glass-stroke)] pt-2 text-[12px]">
                <span className="text-[var(--muted)]">Run when I open AUREX</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={task.runOnOpen}
                  aria-label="Run when I open AUREX"
                  onClick={() => {
                    playTapTick();
                    onToggleRunOnOpen(task.id);
                  }}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-end"
                >
                  <span
                    className={`relative flex h-[26px] w-[44px] shrink-0 items-center rounded-full p-0.5 transition-colors ${
                      task.runOnOpen ? 'bg-[var(--soft-mint)]' : 'bg-[var(--border)]'
                    }`}
                  >
                    <span
                      className={`h-[20px] w-[20px] rounded-full bg-white shadow transition-transform ${
                        task.runOnOpen ? 'translate-x-[18px]' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

interface TaskConfirmationCardProps {
  proposal: PendingTaskProposal;
  onToggleRunOnOpen: (next: boolean) => void;
  onConfirm: () => void;
  onCancel: () => void;
}

export const TaskConfirmationCard: React.FC<TaskConfirmationCardProps> = ({
  proposal,
  onToggleRunOnOpen,
  onConfirm,
  onCancel,
}) => {
  const showRunOnOpen =
    proposal.kind === 'schedule' && (proposal.type === 'image' || proposal.type === 'video');
  const heading =
    proposal.kind === 'pause'
      ? 'Pause this task?'
      : proposal.kind === 'delete'
        ? 'Delete this task?'
        : proposal.kind === 'schedule'
          ? 'Save this task?'
          : 'Run this now?';

  return (
    <div
      className="fixed inset-0 z-[58] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      data-testid="task-confirmation-card"
    >
      <div className="backdrop-enter fixed inset-0 bg-[var(--scrim)]" onClick={onCancel} />
      <div className="pop-enter relative z-10 w-full max-w-[380px]">
        <div className="glass glass-3 rounded-[26px] p-5 text-[var(--text)]">
          <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--primary-soft)] text-[var(--primary)]">
            <TaskTypeIcon type={proposal.type} />
          </div>

          <h2 className="mt-3 text-[18px] font-semibold leading-snug">
            {heading}
          </h2>

          <div className="mt-3 space-y-1.5 rounded-[14px] border border-[var(--glass-border)] bg-[var(--surface-2)] px-3.5 py-3 text-[13px]">
            <div className="flex justify-between gap-3">
              <span className="text-[var(--muted)]">Task</span>
              <span className="text-right font-semibold text-[var(--text)]">{proposal.prompt}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[var(--muted)]">Time</span>
              <span className="text-right font-medium text-[var(--text)]">{proposal.timeLabel}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[var(--muted)]">Repeat</span>
              <span className="text-right font-medium capitalize text-[var(--text)]">
                {proposal.repeat}
              </span>
            </div>
          </div>

          {showRunOnOpen && (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-[14px] border border-[var(--glass-border)] px-3.5 py-2 text-[13px]">
              <span className="font-medium text-[var(--text)]">Run when I open AUREX</span>
              <button
                type="button"
                role="switch"
                aria-checked={proposal.runOnOpen}
                aria-label="Run when I open AUREX"
                onClick={() => onToggleRunOnOpen(!proposal.runOnOpen)}
                className="flex min-h-[44px] min-w-[46px] items-center justify-end"
              >
                <span
                  className={`relative flex h-[26px] w-[46px] shrink-0 items-center rounded-full p-0.5 transition-colors ${
                    proposal.runOnOpen ? 'bg-[var(--soft-mint)]' : 'bg-[var(--border)]'
                  }`}
                >
                  <span
                    className={`h-[20px] w-[20px] rounded-full bg-white shadow transition-transform ${
                      proposal.runOnOpen ? 'translate-x-[20px]' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            </div>
          )}

          <p className="mt-2.5 text-[12px] text-[var(--muted)]">
            Tasks run when you open AUREX.
          </p>

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              data-testid="task-confirm-btn"
              onClick={() => {
                playTapTick();
                onConfirm();
              }}
              className="island-interactive inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-[var(--primary)] px-4 text-[14px] font-semibold text-[var(--primary-fg)] hover:opacity-95"
            >
              <Check className="h-4 w-4" />
              <span>Confirm</span>
            </button>
            <button
              type="button"
              data-testid="task-cancel-btn"
              onClick={() => {
                playTapTick();
                onCancel();
              }}
              className="flex min-h-[44px] w-full items-center justify-center rounded-full px-4 text-[13px] font-medium text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface TasksCatchUpBannerProps {
  message: string;
  sidebarOpen: boolean;
  onDismiss: () => void;
}

export const TasksCatchUpBanner: React.FC<TasksCatchUpBannerProps> = ({
  message,
  sidebarOpen,
  onDismiss,
}) => (
  <div
    role="status"
    data-testid="tasks-catchup-banner"
    className={`pointer-events-none fixed left-0 right-0 z-[45] flex justify-center px-3 transition-[left] duration-[250ms] ease-out ${
      sidebarOpen ? 'lg:left-[332px]' : ''
    }`}
    style={{ top: 'calc(env(safe-area-inset-top) + 108px)' }}
  >
    <div className="toast-enter glass glass-3 pointer-events-auto flex max-w-[min(92vw,420px)] items-center justify-between gap-2 rounded-full py-1 pl-3.5 pr-1 text-[13px] font-medium leading-[1.3] text-[var(--text)]">
      <div className="flex min-w-0 items-center gap-2">
        <CalendarClock className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
        <span className="line-clamp-2">{message}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  </div>
);
