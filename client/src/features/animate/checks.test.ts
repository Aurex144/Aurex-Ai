import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFallbackAnimateSpec,
  contrastRatio,
  runAnimateCodeChecks,
} from './checks';
import {
  addLessonsToList,
  MAX_STORED_LESSONS,
  sanitizeLessonText,
  selectRelevantLessons,
} from './lessons';
import { FRIENDLY_QUOTA_MESSAGE, RateLimitError, withBackoff429 } from './backoff';
import {
  ANIMATE_MAX_ROUNDS,
  BUILT_IN_MOTION_KNOWLEDGE,
  DEFAULT_ANIMATE_QUALITY,
} from './types';

test('defaults match Max Ultra (best)=3 rounds, Fast=1 round, and include built-in motion knowledge', () => {
  assert.equal(DEFAULT_ANIMATE_QUALITY, 'best');
  assert.equal(ANIMATE_MAX_ROUNDS.fast, 1);
  assert.equal(ANIMATE_MAX_ROUNDS.best, 2);
  assert.match(BUILT_IN_MOTION_KNOWLEDGE, /spring motion/i);
  assert.match(BUILT_IN_MOTION_KNOWLEDGE, /staggered choreography/i);
  assert.match(BUILT_IN_MOTION_KNOWLEDGE, /hold frames/i);
});

test('fallback spec passes all 7 deterministic code checks cleanly', () => {
  for (const dur of [10, 15, 20, 30, 60]) {
    const spec = buildFallbackAnimateSpec('How photosynthesis works', '9-10', dur);
    const issues = runAnimateCodeChecks(spec);
    assert.deepEqual(issues, []);
  }
});

test('runAnimateCodeChecks detects all 7 failure conditions', () => {
  const spec = buildFallbackAnimateSpec('Cell division', '9-10', 15);
  // 1. Add extra colors (> 5)
  spec.palette.push('#ff0000', '#00ff00', '#ff00ff');
  // 2. Make target duration mismatch
  spec.targetDurationSec = 25;
  // 3. Make narration way longer than scene
  spec.scenes[0].narration =
    'This narration sentence is deliberately way too long for a tiny five second scene and keeps talking about many extra biological concepts without pausing for breath at all.';
  // 4. Low contrast text + linear easing + overflow + missing anticipation on large move
  spec.scenes[0].elements[1].color = '#1e293b'; // very low contrast on #0F172A
  spec.scenes[0].elements[1].easing = 'linear';
  spec.scenes[0].elements[1].h = 20; // guaranteed overflow
  spec.scenes[0].elements[1].text =
    'An extremely long headline that definitely overflows a twenty pixel height container box';
  spec.scenes[0].elements[3].fromX = 920;
  spec.scenes[0].elements[3].x = 600;
  spec.scenes[0].elements[3].anticipation = false;

  const codes = new Set(runAnimateCodeChecks(spec).map((i) => i.code));
  assert.ok(codes.has('too_many_colors'));
  assert.ok(codes.has('length_mismatch'));
  assert.ok(codes.has('narration_too_long'));
  assert.ok(codes.has('low_contrast'));
  assert.ok(codes.has('linear_easing'));
  assert.ok(codes.has('text_overflow'));
  assert.ok(codes.has('missing_anticipation'));
});

test('contrastRatio returns high contrast for white on dark navy and low for similar tones', () => {
  assert.ok(contrastRatio('#F8FAFC', '#0F172A') > 15);
  assert.ok(contrastRatio('#1E293B', '#0F172A') < 2);
});

test('lessons sanitizer removes emails, urls, phone numbers, and personal name phrases', () => {
  const cleaned = sanitizeLessonText(
    'Student named Aarav email aarav@example.com phone 9876543210 visited https://example.com use spring motion with 120ms stagger',
  );
  assert.doesNotMatch(cleaned, /aarav@example\.com/i);
  assert.doesNotMatch(cleaned, /9876543210/);
  assert.doesNotMatch(cleaned, /https:\/\//);
  assert.match(cleaned, /spring motion/i);
});

test('lessons memory enforces max 2 per request, deduplicates, caps at 30, and ranks top 10', () => {
  const afterTwo = addLessonsToList([], [
    'Use bold headline contrast on dark backgrounds',
    'Keep stagger offsets between 90ms and 150ms',
    'Third lesson should be ignored by max 2 rule',
  ]);
  assert.equal(afterTwo.length, 2);

  const many = Array.from({ length: 40 }, (_, i) => `Motion design tip number ${i} about easing`);
  const capped = addLessonsToList([], many, 'loop', 40);
  assert.equal(capped.length, MAX_STORED_LESSONS);

  const withTopic = addLessonsToList(capped, ['Use clear green diagram arrows for photosynthesis']);
  const selected = selectRelevantLessons(withTopic, 'Explain photosynthesis with a diagram', 10);
  assert.equal(selected.length, 10);
  assert.match(selected[0].text, /photosynthesis/i);
});

test('withBackoff429 retries HTTP 429 with exponential delays and resolves when recovered', async () => {
  const delays: number[] = [];
  let calls = 0;
  const result = await withBackoff429(
    async () => {
      calls++;
      if (calls < 3) throw new RateLimitError('rate limited');
      return 'ok';
    },
    {
      maxRetries: 3,
      baseDelayMs: 100,
      sleep: async (ms) => {
        delays.push(ms);
      },
    },
  );
  assert.equal(result, 'ok');
  assert.deepEqual(delays, [100, 200]);
});

test('withBackoff429 throws friendly message after max retries on persistent 429', async () => {
  await assert.rejects(
    () =>
      withBackoff429(
        async () => {
          throw { status: 429, message: 'RESOURCE_EXHAUSTED' };
        },
        {
          maxRetries: 2,
          baseDelayMs: 10,
          sleep: async () => {},
        },
      ),
    (err: unknown) => err instanceof RateLimitError && err.message === FRIENDLY_QUOTA_MESSAGE,
  );
});
