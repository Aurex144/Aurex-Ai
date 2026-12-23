import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APP_NAME,
  DAILY_MESSAGES_PER_DEVICE,
  DAILY_MESSAGES_PER_IP,
  IMAGE_MODEL_NAME,
  IMAGE_PROMPT_MAX_CHARS,
  IMAGE_PROVIDER_ORDER,
  IMAGE_TIMEOUT_MS,
  IMAGES_PER_DEVICE_PER_DAY,
  IMAGES_PER_IP_PER_DAY,
  MAX_HISTORY_MESSAGES,
  MAX_INPUT_CHARS,
  MAX_OUTPUT_TOKENS,
  MODEL_NAME,
  PROVIDER_COOLDOWN_MINUTES,
} from '../../config/limits.ts';
import {
  DailyRateLimiter,
  getFriendlyServerError,
  getKathmanduDayKey,
  sanitizeMessages,
} from './limits.ts';

test('config constants match Stage 1 & Stage 4 specifications', () => {
  assert.equal(APP_NAME, 'AUREX');
  assert.equal(DAILY_MESSAGES_PER_DEVICE, 50);
  assert.equal(DAILY_MESSAGES_PER_IP, 150);
  assert.equal(MAX_INPUT_CHARS, 4000);
  assert.equal(MAX_HISTORY_MESSAGES, 20);
  assert.equal(MAX_OUTPUT_TOKENS, 1024);
  assert.equal(MODEL_NAME, 'gemini-3.5-flash-lite');

  // Stage 4 constants
  assert.equal(IMAGE_MODEL_NAME, 'gemini-3.1-flash-lite-image');
  assert.deepEqual([...IMAGE_PROVIDER_ORDER], ['gemini', 'svg']);
  assert.equal(IMAGES_PER_DEVICE_PER_DAY, 10);
  assert.equal(IMAGES_PER_IP_PER_DAY, 40);
  assert.equal(IMAGE_PROMPT_MAX_CHARS, 500);
  assert.equal(IMAGE_TIMEOUT_MS, 60_000);
  assert.equal(PROVIDER_COOLDOWN_MINUTES, 30);
});

test('getKathmanduDayKey rolls over at Asia/Kathmandu midnight (UTC+5:45)', () => {
  // 2026-01-10T18:14:59Z == 2026-01-10 23:59:59 NPT
  const beforeMidnight = new Date('2026-01-10T18:14:59Z');
  // 2026-01-10T18:15:00Z == 2026-01-11 00:00:00 NPT
  const atMidnight = new Date('2026-01-10T18:15:00Z');

  assert.equal(getKathmanduDayKey(beforeMidnight), '2026-01-10');
  assert.equal(getKathmanduDayKey(atMidnight), '2026-01-11');
});

test('DailyRateLimiter enforces per-device and per-IP caps and resets on new Kathmandu day', () => {
  const day1 = new Date('2026-01-10T10:00:00Z');
  const day2 = new Date('2026-01-10T18:16:00Z'); // Next day in Asia/Kathmandu
  const limiter = new DailyRateLimiter(3, 5, day1);

  assert.equal(limiter.checkOnly('devA', '1.1.1.1', day1).allowed, true);
  assert.equal(limiter.checkOnly('devA', '1.1.1.1', day1).used, 0);

  assert.equal(limiter.checkAndConsume('devA', '1.1.1.1', day1).allowed, true);
  assert.equal(limiter.checkAndConsume('devA', '1.1.1.1', day1).allowed, true);
  assert.equal(limiter.checkAndConsume('devA', '1.1.1.1', day1).allowed, true);

  // checkOnly still does not consume and reports blocked
  const peekBlocked = limiter.checkOnly('devA', '1.1.1.1', day1);
  assert.equal(peekBlocked.allowed, false);
  assert.equal(peekBlocked.reason, 'device');

  const devBlocked = limiter.checkAndConsume('devA', '1.1.1.1', day1);
  assert.equal(devBlocked.allowed, false);
  assert.equal(devBlocked.reason, 'device');
  assert.equal(devBlocked.used, 3);
  assert.equal(devBlocked.limit, 3);

  // Different device on same IP hits IP limit at 5 total
  assert.equal(limiter.checkAndConsume('devB', '1.1.1.1', day1).allowed, true);
  assert.equal(limiter.checkAndConsume('devB', '1.1.1.1', day1).allowed, true);
  const ipBlocked = limiter.checkAndConsume('devB', '1.1.1.1', day1);
  assert.equal(ipBlocked.allowed, false);
  assert.equal(ipBlocked.reason, 'ip');

  // Day rollover resets both device and IP counters
  const nextDayCheck = limiter.checkAndConsume('devA', '1.1.1.1', day2);
  assert.equal(nextDayCheck.allowed, true);
  assert.equal(nextDayCheck.used, 1);
});

test('sanitizeMessages keeps last 20 messages and rejects > 4000 chars', () => {
  const tooLong = 'a'.repeat(MAX_INPUT_CHARS + 1);
  const longResult = sanitizeMessages([{ role: 'user', content: tooLong }]);
  assert.equal(longResult.ok, false);
  if (!longResult.ok) {
    assert.equal(longResult.code, 'INPUT_TOO_LONG');
  }

  const many = Array.from({ length: 25 }, (_, i) => ({
    role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
    content: `msg-${i}`,
  }));
  const trimmedResult = sanitizeMessages(many);
  assert.equal(trimmedResult.ok, true);
  if (trimmedResult.ok) {
    assert.equal(trimmedResult.messages.length, MAX_HISTORY_MESSAGES);
    assert.equal(trimmedResult.messages[0].content, 'msg-5');
    assert.equal(trimmedResult.messages[19].content, 'msg-24');
  }
});

test('getFriendlyServerError returns localized messages for chat and image errors in en, hi, ne', () => {
  assert.match(getFriendlyServerError('en', 'RATE_LIMIT'), /limit/i);
  assert.match(getFriendlyServerError('hi', 'RATE_LIMIT'), /सीमा/);
  assert.match(getFriendlyServerError('ne', 'RATE_LIMIT'), /सीमा/);

  assert.match(getFriendlyServerError('en', 'IMAGE_RATE_LIMIT'), /image limit/i);
  assert.match(getFriendlyServerError('hi', 'IMAGE_RATE_LIMIT'), /सीमा/);
  assert.match(getFriendlyServerError('ne', 'IMAGE_RATE_LIMIT'), /सीमा/);

  assert.match(getFriendlyServerError('en', 'IMAGE_PROMPT_TOO_LONG'), /500/);
  assert.match(getFriendlyServerError('en', 'IMAGE_FAILED'), /draw/i);
});
