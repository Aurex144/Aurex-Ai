import {
  ALLOWED_TASK_TOOLS,
  type AurexTask,
  type TaskFilter,
  type TaskRepeat,
  type TaskToolName,
  type TaskType,
} from './types.ts';

export const TASKS_KV_KEY = 'aurex_tasks_v1';
export const MAX_CATCHUP_PER_VISIT = 3;

const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

const WEEKDAY_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export function isToolNameAllowed(name: string): name is TaskToolName {
  return ALLOWED_TASK_TOOLS.has(name as TaskToolName);
}

export function normalizeTaskType(raw: unknown): TaskType {
  if (raw === 'reminder' || raw === 'image' || raw === 'animation' || raw === 'video') {
    return raw;
  }
  return 'reminder';
}

export function normalizeTaskRepeat(raw: unknown): TaskRepeat {
  if (raw === 'once' || raw === 'daily' || raw === 'weekly') {
    return raw;
  }
  return 'once';
}

export function getLocalTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function formatHourMinute(hour: number, minute: number): string {
  const h = ((hour % 24) + 24) % 24;
  const m = Math.max(0, Math.min(59, Math.floor(minute)));
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function parseTimeExpression(
  timeStr: string,
  repeat: TaskRepeat,
  now: Date = new Date(),
): {
  nextRunAt: number;
  timeLabel: string;
  hour: number;
  minute: number;
  weekday?: number;
} {
  const raw = String(timeStr ?? '').trim();
  const lower = raw.toLowerCase();

  // Direct ISO timestamp check
  if (/^\d{4}-\d{2}-\d{2}t\d{2}:\d{2}/i.test(raw)) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      const hour = parsed.getHours();
      const minute = parsed.getMinutes();
      const weekday = repeat === 'weekly' ? parsed.getDay() : undefined;
      return {
        nextRunAt: parsed.getTime(),
        timeLabel:
          repeat === 'weekly'
            ? `${WEEKDAY_LABELS[parsed.getDay()]} ${formatHourMinute(hour, minute)}`
            : formatHourMinute(hour, minute),
        hour,
        minute,
        weekday,
      };
    }
  }

  let hour = 9;
  let minute = 0;

  const ampmMatch = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  const h24Match = lower.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (ampmMatch) {
    let h = Number(ampmMatch[1]);
    minute = Number(ampmMatch[2] ?? 0);
    if (ampmMatch[3] === 'pm' && h < 12) h += 12;
    if (ampmMatch[3] === 'am' && h === 12) h = 0;
    hour = h;
  } else if (h24Match) {
    hour = Number(h24Match[1]);
    minute = Number(h24Match[2]);
  } else if (lower.includes('evening')) {
    hour = 18;
    minute = 0;
  } else if (lower.includes('afternoon')) {
    hour = 15;
    minute = 0;
  } else if (lower.includes('night')) {
    hour = 20;
    minute = 0;
  } else if (lower.includes('noon')) {
    hour = 12;
    minute = 0;
  }

  let weekday: number | undefined;
  for (let i = 0; i < WEEKDAYS.length; i++) {
    if (lower.includes(WEEKDAYS[i])) {
      weekday = i;
      break;
    }
  }

  const candidate = new Date(now.getTime());
  candidate.setSeconds(0, 0);
  candidate.setHours(hour, minute, 0, 0);

  if (lower.includes('tomorrow')) {
    candidate.setDate(candidate.getDate() + 1);
  } else if (weekday !== undefined) {
    let diff = weekday - candidate.getDay();
    if (diff < 0 || (diff === 0 && candidate.getTime() <= now.getTime())) {
      diff += 7;
    }
    candidate.setDate(candidate.getDate() + diff);
  } else if (candidate.getTime() <= now.getTime()) {
    candidate.setDate(candidate.getDate() + (repeat === 'weekly' ? 7 : 1));
  }

  const finalWeekday = repeat === 'weekly' ? (weekday ?? candidate.getDay()) : weekday;
  const formattedTime = formatHourMinute(hour, minute);
  const timeLabel =
    repeat === 'weekly'
      ? `${WEEKDAY_LABELS[finalWeekday ?? candidate.getDay()]} ${formattedTime}`
      : repeat === 'daily'
        ? `Daily ${formattedTime}`
        : lower.includes('tomorrow')
          ? `Tomorrow ${formattedTime}`
          : formattedTime;

  return {
    nextRunAt: candidate.getTime(),
    timeLabel,
    hour,
    minute,
    weekday: finalWeekday,
  };
}

export function advanceTaskAfterRun(task: AurexTask, nowMs: number = Date.now()): AurexTask {
  if (task.repeat === 'once') {
    return {
      ...task,
      status: 'completed',
      lastRunAt: nowMs,
      needsVideoApproval: false,
    };
  }

  const next = new Date(nowMs);
  next.setSeconds(0, 0);
  next.setHours(task.scheduledHour, task.scheduledMinute, 0, 0);

  if (task.repeat === 'daily') {
    while (next.getTime() <= nowMs) {
      next.setDate(next.getDate() + 1);
    }
  } else {
    const targetDay = task.weekday ?? next.getDay();
    let diff = targetDay - next.getDay();
    if (diff <= 0 || next.getTime() <= nowMs) {
      diff += 7;
    }
    next.setDate(next.getDate() + diff);
  }

  return {
    ...task,
    lastRunAt: nowMs,
    nextRunAt: next.getTime(),
    needsVideoApproval: false,
  };
}

export function isSameLocalDay(aMs: number, bMs: number): boolean {
  const a = new Date(aMs);
  const b = new Date(bMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function filterTasks(
  tasks: AurexTask[],
  filter: TaskFilter,
  nowMs: number = Date.now(),
): AurexTask[] {
  if (filter === 'paused') {
    return tasks.filter((t) => t.status === 'paused');
  }
  if (filter === 'today') {
    return tasks.filter(
      (t) =>
        t.status === 'active' &&
        (isSameLocalDay(t.nextRunAt, nowMs) || t.nextRunAt <= nowMs),
    );
  }
  return tasks;
}

const CATCHUP_PRIORITY: Record<TaskType, number> = {
  reminder: 0,
  animation: 1,
  image: 2,
  video: 3,
};

/**
 * Picks up to MAX_CATCHUP_PER_VISIT (3) missed tasks to catch up on when the student
 * opens AUREX or returns to the tab.
 *
 * Priority: reminders and animations FIRST (zero credits), then images, then videos.
 * Image/video tasks with runOnOpen === false are skipped.
 */
export function pickDueTasksForCatchUp(
  tasks: AurexTask[],
  nowMs: number = Date.now(),
): AurexTask[] {
  const due = tasks.filter((task) => {
    if (task.status !== 'active') return false;
    if (task.needsVideoApproval) return false;
    if (task.nextRunAt > nowMs) return false;
    if ((task.type === 'image' || task.type === 'video') && !task.runOnOpen) {
      return false;
    }
    return true;
  });

  due.sort((a, b) => {
    const pDiff = CATCHUP_PRIORITY[a.type] - CATCHUP_PRIORITY[b.type];
    if (pDiff !== 0) return pDiff;
    return a.nextRunAt - b.nextRunAt;
  });

  return due.slice(0, MAX_CATCHUP_PER_VISIT);
}

export function formatCatchUpBanner(count: number): string {
  if (count === 1) return 'AUREX finished 1 task while you were away';
  return `AUREX finished ${count} tasks while you were away`;
}
