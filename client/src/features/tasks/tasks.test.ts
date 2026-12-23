import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceTaskAfterRun,
  filterTasks,
  formatCatchUpBanner,
  isToolNameAllowed,
  MAX_CATCHUP_PER_VISIT,
  parseTimeExpression,
  pickDueTasksForCatchUp,
} from './scheduler.ts';
import type { AurexTask } from './types.ts';

function makeTask(overrides: Partial<AurexTask>): AurexTask {
  return {
    id: overrides.id ?? 't1',
    type: overrides.type ?? 'reminder',
    prompt: overrides.prompt ?? 'Revise Math',
    repeat: overrides.repeat ?? 'once',
    timeLabel: overrides.timeLabel ?? '6:00 PM',
    scheduledHour: overrides.scheduledHour ?? 18,
    scheduledMinute: overrides.scheduledMinute ?? 0,
    weekday: overrides.weekday,
    nextRunAt: overrides.nextRunAt ?? 1_700_000_000_000,
    timezone: 'UTC',
    status: overrides.status ?? 'active',
    runOnOpen: overrides.runOnOpen ?? true,
    createdAt: 1_699_999_000_000,
  };
}

test('strictly allows only the 8 documented task agent tools', () => {
  const allowed = [
    'create_image',
    'create_video',
    'create_animation',
    'schedule_task',
    'list_tasks',
    'pause_task',
    'delete_task',
    'remind',
  ];
  for (const name of allowed) {
    assert.equal(isToolNameAllowed(name), true);
  }
  assert.equal(isToolNameAllowed('browse_web'), false);
  assert.equal(isToolNameAllowed('login_external'), false);
  assert.equal(isToolNameAllowed('read_password'), false);
});

test('parses natural times respecting repeat mode', () => {
  const now = new Date('2026-12-19T10:00:00');
  const math = parseTimeExpression('6 pm', 'once', now);
  assert.equal(math.hour, 18);
  assert.equal(math.minute, 0);
  assert.equal(math.timeLabel, '6:00 PM');
  assert.ok(math.nextRunAt > now.getTime());

  const sun = parseTimeExpression('Sunday 9:30 am', 'weekly', now);
  assert.equal(sun.hour, 9);
  assert.equal(sun.minute, 30);
  assert.equal(sun.weekday, 0);
  assert.match(sun.timeLabel, /Sunday 9:30 AM/);
});

test('catch-up picks max 3 missed tasks with reminders and animations first, respecting runOnOpen', () => {
  const nowMs = 2_000_000;
  const tasks: AurexTask[] = [
    makeTask({ id: 'vid', type: 'video', nextRunAt: 1_000_000, runOnOpen: true }),
    makeTask({ id: 'img-off', type: 'image', nextRunAt: 900_000, runOnOpen: false }),
    makeTask({ id: 'img-on', type: 'image', nextRunAt: 1_100_000, runOnOpen: true }),
    makeTask({ id: 'anim', type: 'animation', nextRunAt: 1_500_000 }),
    makeTask({ id: 'rem', type: 'reminder', nextRunAt: 1_600_000 }),
    makeTask({ id: 'future', type: 'reminder', nextRunAt: 3_000_000 }),
    makeTask({ id: 'paused', type: 'reminder', nextRunAt: 500_000, status: 'paused' }),
  ];

  const picked = pickDueTasksForCatchUp(tasks, nowMs);
  assert.equal(picked.length, MAX_CATCHUP_PER_VISIT);
  assert.deepEqual(
    picked.map((t) => t.id),
    ['rem', 'anim', 'img-on'],
  );
  assert.equal(formatCatchUpBanner(2), 'AUREX finished 2 tasks while you were away');
  assert.equal(formatCatchUpBanner(1), 'AUREX finished 1 task while you were away');
});

test('advanceTaskAfterRun completes once tasks and advances daily/weekly repeats', () => {
  const now = new Date('2026-12-19T18:30:00').getTime();
  const once = advanceTaskAfterRun(makeTask({ repeat: 'once' }), now);
  assert.equal(once.status, 'completed');

  const daily = advanceTaskAfterRun(makeTask({ repeat: 'daily', scheduledHour: 18, scheduledMinute: 0 }), now);
  assert.equal(daily.status, 'active');
  assert.ok(daily.nextRunAt > now);

  const weekly = advanceTaskAfterRun(
    makeTask({ repeat: 'weekly', weekday: 0, scheduledHour: 9, scheduledMinute: 0 }),
    now,
  );
  assert.equal(weekly.status, 'active');
  assert.ok(weekly.nextRunAt > now);
});

test('filterTasks supports All, Today, and Paused cleanly', () => {
  const now = new Date('2026-12-19T12:00:00').getTime();
  const laterToday = new Date('2026-12-19T18:00:00').getTime();
  const nextWeek = new Date('2026-12-26T18:00:00').getTime();
  const list = [
    makeTask({ id: 'a', status: 'active', nextRunAt: laterToday }),
    makeTask({ id: 'b', status: 'active', nextRunAt: nextWeek }),
    makeTask({ id: 'c', status: 'paused', nextRunAt: laterToday }),
  ];

  assert.deepEqual(filterTasks(list, 'all', now).map((t) => t.id), ['a', 'b', 'c']);
  assert.deepEqual(filterTasks(list, 'today', now).map((t) => t.id), ['a']);
  assert.deepEqual(filterTasks(list, 'paused', now).map((t) => t.id), ['c']);
});
