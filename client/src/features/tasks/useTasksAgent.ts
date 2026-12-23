import { useCallback, useEffect, useRef, useState } from 'react';
import { ensureSignedIn, isPuterSignedIn } from '../../lib/puter';
import { checkImagePromptSafetyLocal } from '../image/puterImage';
import {
  advanceTaskAfterRun,
  filterTasks,
  formatCatchUpBanner,
  getLocalTimezone,
  isToolNameAllowed,
  normalizeTaskRepeat,
  normalizeTaskType,
  parseTimeExpression,
  pickDueTasksForCatchUp,
} from './scheduler';
import { loadTasksFromPuterKv, saveTasksToPuterKv } from './tasksKv';
import type {
  AurexTask,
  PendingTaskProposal,
  TaskFilter,
  TaskRepeat,
  TaskType,
} from './types';

function makeTaskId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface TasksAgentCallbacks {
  onRunImmediateImage: (prompt: string) => Promise<void> | void;
  onRunImmediateAnimation?: (topic: string, durationSec?: number) => Promise<void> | void;
  onRunScheduledImage: (prompt: string) => Promise<boolean> | boolean;
  onRunScheduledAnimation?: (topic: string, durationSec?: number) => Promise<boolean> | boolean;
  onToast: (message: string, tone?: 'neutral' | 'error' | 'success') => void;
}

export function useTasksAgent(callbacks: TasksAgentCallbacks) {
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  const [tasks, setTasks] = useState<AurexTask[]>([]);
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [pendingProposal, setPendingProposal] = useState<PendingTaskProposal | null>(null);
  const [busy, setBusy] = useState(false);
  const [catchUpBanner, setCatchUpBanner] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () => {
      if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
      return Notification.permission;
    },
  );

  const catchingUpRef = useRef(false);
  const lastCatchUpCheckRef = useRef(0);

  const sendBrowserNotificationIfAllowed = useCallback((title: string, body: string) => {
    try {
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        new Notification(title, { body });
      }
    } catch {
      // Ignore notification errors in restricted browsers/iframes
    }
  }, []);

  const requestNotifications = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      callbacksRef.current.onToast('Notifications are not supported on this device.', 'neutral');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setNotifPermission(permission);
      if (permission === 'granted') {
        callbacksRef.current.onToast('Notifications enabled for reminders.', 'success');
      } else {
        callbacksRef.current.onToast('Notifications stay off. Reminders will show inside AUREX.', 'neutral');
      }
    } catch {
      callbacksRef.current.onToast('Could not update notification setting.', 'error');
    }
  }, []);

  const persistTasks = useCallback(async (next: AurexTask[]) => {
    setTasks(next);
    if (isPuterSignedIn()) {
      await saveTasksToPuterKv(next);
    }
  }, []);

  const runDueCatchUp = useCallback(
    async (loadedList?: AurexTask[]) => {
      if (catchingUpRef.current) return;
      if (!isPuterSignedIn()) return;
      const nowMs = Date.now();
      // Avoid duplicate rapid triggers on focus + visibilitychange
      if (nowMs - lastCatchUpCheckRef.current < 10_000) return;
      lastCatchUpCheckRef.current = nowMs;
      catchingUpRef.current = true;

      try {
        const list = loadedList ?? (await loadTasksFromPuterKv());
        if (list.length === 0) return;
        const due = pickDueTasksForCatchUp(list, nowMs);
        if (due.length === 0) return;

        let updated = [...list];
        let finishedCount = 0;

        for (const task of due) {
          const idx = updated.findIndex((t) => t.id === task.id);
          if (idx === -1) continue;

          if (!checkImagePromptSafetyLocal(task.prompt).allowed) {
            updated[idx] = { ...task, status: 'paused' as const, needsVideoApproval: false };
            continue;
          }

          if (task.type === 'reminder') {
            sendBrowserNotificationIfAllowed('AUREX Reminder', task.prompt);
            callbacksRef.current.onToast(`Reminder: ${task.prompt}`, 'neutral');
            updated[idx] = advanceTaskAfterRun(task, nowMs);
            finishedCount += 1;
          } else if (task.type === 'animation' && callbacksRef.current.onRunScheduledAnimation) {
            const ok = await Promise.resolve(
              callbacksRef.current.onRunScheduledAnimation(task.prompt, task.durationSec),
            );
            if (ok) {
              updated[idx] = advanceTaskAfterRun(task, nowMs);
              finishedCount += 1;
            }
          } else if (task.type === 'image') {
            const ok = await Promise.resolve(callbacksRef.current.onRunScheduledImage(task.prompt));
            if (ok) {
              updated[idx] = advanceTaskAfterRun(task, nowMs);
              finishedCount += 1;
            }
          }
        }

        await persistTasks(updated);
        if (finishedCount > 0) {
          setCatchUpBanner(formatCatchUpBanner(finishedCount));
        }
      } catch {
        // Keep app responsive even if catch-up encounters an issue
      } finally {
        catchingUpRef.current = false;
      }
    },
    [persistTasks, sendBrowserNotificationIfAllowed],
  );

  // Load saved tasks on mount and run catch-up when opening AUREX or returning to the tab
  useEffect(() => {
    let active = true;
    const syncAndCatchUp = async () => {
      if (!isPuterSignedIn()) return;
      try {
        const loaded = await loadTasksFromPuterKv();
        if (!active) return;
        setTasks(loaded);
        void runDueCatchUp(loaded);
      } catch {
        // Keep UI usable even if saved tasks could not be loaded
      }
    };

    void syncAndCatchUp();

    const onReturn = () => {
      if (document.visibilityState === 'hidden') return;
      void syncAndCatchUp();
    };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      active = false;
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [runDueCatchUp]);

  const sendAgentPrompt = useCallback(
    async (userText: string): Promise<string | null> => {
      const trimmed = userText.trim();
      if (!trimmed) return null;

      const inputSafety = checkImagePromptSafetyLocal(trimmed);
      if (!inputSafety.allowed) {
        const msg = inputSafety.suggestion
          ? `${inputSafety.message} ${inputSafety.suggestion}`
          : inputSafety.message || "I can't schedule or create that in AUREX.";
        callbacksRef.current.onToast(msg, 'error');
        return msg;
      }

      setBusy(true);

      try {
        const timezone = getLocalTimezone();
        const res = await fetch('/api/tasks/agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            timezone,
            nowIso: new Date().toISOString(),
            tasks: tasks.map((t) => ({
              id: t.id,
              type: t.type,
              prompt: t.prompt,
              repeat: t.repeat,
              timeLabel: t.timeLabel,
              status: t.status,
            })),
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          reply?: string;
          toolCalls?: Array<{ name?: string; arguments?: Record<string, unknown> }>;
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || 'Could not process that task right now.');
        }

        const calls = Array.isArray(data.toolCalls) ? data.toolCalls : [];
        const allowedCall = calls.find((c) => typeof c.name === 'string' && isToolNameAllowed(c.name));

        if (allowedCall && allowedCall.name) {
          const args = allowedCall.arguments ?? {};
          const now = new Date();

          if (allowedCall.name === 'schedule_task' || allowedCall.name === 'remind') {
            const type: TaskType =
              allowedCall.name === 'remind' ? 'reminder' : normalizeTaskType(args.type);
            const repeat: TaskRepeat =
              allowedCall.name === 'remind' ? 'once' : normalizeTaskRepeat(args.repeat);
            const prompt = String(args.prompt ?? args.text ?? trimmed).trim().slice(0, 220);
            const timeStr = String(args.time ?? '6:00 PM').trim();
            const parsed = parseTimeExpression(timeStr, repeat, now);

            setPendingProposal({
              id: makeTaskId(),
              kind: 'schedule',
              type,
              prompt,
              repeat,
              timeLabel: parsed.timeLabel,
              scheduledHour: parsed.hour,
              scheduledMinute: parsed.minute,
              weekday: parsed.weekday,
              nextRunAt: parsed.nextRunAt,
              timezone,
              runOnOpen: true,
            });
          } else if (allowedCall.name === 'create_image') {
            const prompt = String(args.prompt ?? trimmed).trim();
            setPendingProposal({
              id: makeTaskId(),
              kind: 'immediate_image',
              type: 'image',
              prompt,
              repeat: 'once',
              timeLabel: 'Now',
              scheduledHour: now.getHours(),
              scheduledMinute: now.getMinutes(),
              nextRunAt: now.getTime(),
              timezone,
              runOnOpen: true,
            });
          } else if (allowedCall.name === 'create_video') {
            callbacksRef.current.onToast('Video generation is not available in AUREX.', 'neutral');
          } else if (allowedCall.name === 'create_animation') {
            const topic = String(args.topic ?? trimmed).trim();
            const durationSec = Math.max(10, Math.min(30, Number(args.length) || 15));
            const style = args.style ? String(args.style) : undefined;
            setPendingProposal({
              id: makeTaskId(),
              kind: 'immediate_animation',
              type: 'animation',
              prompt: topic,
              repeat: 'once',
              timeLabel: `Now (${durationSec}s)`,
              scheduledHour: now.getHours(),
              scheduledMinute: now.getMinutes(),
              nextRunAt: now.getTime(),
              timezone,
              runOnOpen: true,
              durationSec,
              style,
            });
          } else if (allowedCall.name === 'pause_task' || allowedCall.name === 'delete_task') {
            const targetId = String(args.id ?? '').trim();
            const match = tasks.find((t) => t.id === targetId);
            if (match) {
              setPendingProposal({
                id: makeTaskId(),
                kind: allowedCall.name === 'pause_task' ? 'pause' : 'delete',
                type: match.type,
                prompt: match.prompt,
                repeat: match.repeat,
                timeLabel: match.timeLabel,
                scheduledHour: match.scheduledHour,
                scheduledMinute: match.scheduledMinute,
                weekday: match.weekday,
                nextRunAt: match.nextRunAt,
                timezone: match.timezone,
                runOnOpen: match.runOnOpen,
                targetTaskId: match.id,
              });
            }
          } else if (allowedCall.name === 'list_tasks') {
            setFilter('all');
          }
        }

        return data.reply || null;
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Could not reach Tasks right now. Please try again.';
        callbacksRef.current.onToast(msg, 'error');
        return msg;
      } finally {
        setBusy(false);
      }
    },
    [tasks],
  );

  const confirmProposal = useCallback(async () => {
    const proposal = pendingProposal;
    if (!proposal) return;

    if (proposal.kind === 'immediate_image') {
      setPendingProposal(null);
      await Promise.resolve(callbacksRef.current.onRunImmediateImage(proposal.prompt));
      return;
    }

    if (proposal.kind === 'immediate_animation' && callbacksRef.current.onRunImmediateAnimation) {
      setPendingProposal(null);
      await Promise.resolve(
        callbacksRef.current.onRunImmediateAnimation(proposal.prompt, proposal.durationSec),
      );
      return;
    }

    if (proposal.kind === 'immediate_video') {
      setPendingProposal(null);
      callbacksRef.current.onToast('Video generation is not available in AUREX.', 'neutral');
      return;
    }

    // Saving / updating scheduled tasks requires puter.kv sign-in first
    const saveAction = async () => {
      try {
        const current = await loadTasksFromPuterKv();
        const baseList = current.length > 0 ? current : tasks;

        if (proposal.kind === 'pause' && proposal.targetTaskId) {
          const updated = baseList.map((t) =>
            t.id === proposal.targetTaskId ? { ...t, status: 'paused' as const } : t,
          );
          await persistTasks(updated);
          callbacksRef.current.onToast('Task paused.', 'neutral');
          return;
        }

        if (proposal.kind === 'delete' && proposal.targetTaskId) {
          const updated = baseList.filter((t) => t.id !== proposal.targetTaskId);
          await persistTasks(updated);
          callbacksRef.current.onToast('Task deleted.', 'neutral');
          return;
        }

        const newTask: AurexTask = {
          id: proposal.id,
          type: proposal.type,
          prompt: proposal.prompt,
          repeat: proposal.repeat,
          timeLabel: proposal.timeLabel,
          scheduledHour: proposal.scheduledHour,
          scheduledMinute: proposal.scheduledMinute,
          weekday: proposal.weekday,
          nextRunAt: proposal.nextRunAt,
          timezone: proposal.timezone,
          status: 'active',
          runOnOpen: proposal.runOnOpen,
          durationSec: proposal.durationSec,
          style: proposal.style,
          createdAt: Date.now(),
        };
        await persistTasks([newTask, ...baseList]);
        callbacksRef.current.onToast('Task saved.', 'success');
      } catch {
        callbacksRef.current.onToast('Could not save task right now. Please try again.', 'error');
      }
    };

    setPendingProposal(null);
    if (!isPuterSignedIn()) {
      void ensureSignedIn(saveAction);
      return;
    }
    await saveAction();
  }, [pendingProposal, persistTasks, tasks]);

  const updateProposalRunOnOpen = useCallback((runOnOpen: boolean) => {
    setPendingProposal((prev) => (prev ? { ...prev, runOnOpen } : null));
  }, []);

  const cancelProposal = useCallback(() => {
    setPendingProposal(null);
  }, []);

  const toggleTaskPause = useCallback(
    async (taskId: string) => {
      const updated = tasks.map((t) =>
        t.id === taskId
          ? { ...t, status: (t.status === 'paused' ? 'active' : 'paused') as AurexTask['status'] }
          : t,
      );
      try {
        await persistTasks(updated);
      } catch {
        callbacksRef.current.onToast('Could not update task right now. Please try again.', 'error');
      }
    },
    [persistTasks, tasks],
  );

  const toggleTaskRunOnOpen = useCallback(
    async (taskId: string) => {
      const updated = tasks.map((t) =>
        t.id === taskId ? { ...t, runOnOpen: !t.runOnOpen } : t,
      );
      try {
        await persistTasks(updated);
      } catch {
        callbacksRef.current.onToast('Could not update task right now. Please try again.', 'error');
      }
    },
    [persistTasks, tasks],
  );

  const deleteTaskById = useCallback(
    async (taskId: string) => {
      const updated = tasks.filter((t) => t.id !== taskId);
      try {
        await persistTasks(updated);
        callbacksRef.current.onToast('Task deleted.', 'neutral');
      } catch {
        callbacksRef.current.onToast('Could not delete task right now. Please try again.', 'error');
      }
    },
    [persistTasks],
  );

  const filteredTasks = filterTasks(tasks, filter);

  return {
    tasks,
    filteredTasks,
    filter,
    setFilter,
    pendingProposal,
    busy,
    catchUpBanner,
    dismissCatchUpBanner: () => setCatchUpBanner(null),
    notifPermission,
    requestNotifications,
    sendAgentPrompt,
    confirmProposal,
    cancelProposal,
    updateProposalRunOnOpen,
    toggleTaskPause,
    toggleTaskRunOnOpen,
    deleteTaskById,
  };
}
