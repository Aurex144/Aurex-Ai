import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_DAILY_COOLDOWN_MS,
  DEFAULT_RPM_COOLDOWN_MS,
  formatShortRetryWindow,
  getNextTtsRetryAfterMs,
  isTtsRateLimitError,
  parseTtsRetryDelayMs,
  pickAvailableTtsModels,
} from './ttsCooldown.ts';

describe('Gemini TTS cooldown helper', () => {
  it('detects 429 rate-limit errors accurately', () => {
    assert.equal(isTtsRateLimitError({ status: 429 }), true);
    assert.equal(
      isTtsRateLimitError(
        new Error('429 Rate limit exceeded for model gemini-3.8-flash-lite-tts'),
      ),
      true,
    );
    assert.equal(isTtsRateLimitError(new Error('Network reset')), false);
  });

  it('parses retry durations from Gemini 429 messages', () => {
    assert.equal(
      parseTtsRetryDelayMs('Please retry in 17h24m or upgrade your tier.'),
      (17 * 3600 + 24 * 60) * 1000,
    );
    assert.equal(parseTtsRetryDelayMs('Please retry in 49s.'), 49_000);
    assert.equal(parseTtsRetryDelayMs('Limit exceeded per day.'), DEFAULT_DAILY_COOLDOWN_MS);
    assert.equal(parseTtsRetryDelayMs('Too many requests.'), DEFAULT_RPM_COOLDOWN_MS);
  });

  it('skips cooled-down models and computes earliest retry window', () => {
    const now = 1_000_000;
    const models = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;
    const cooldowns = new Map<string, number>([
      ['gemini-3.8-flash-lite-tts', now + 60_000 * 60],
    ]);

    assert.deepEqual(pickAvailableTtsModels(models, cooldowns, now), ['gemini-3.8-flash-tts']);

    cooldowns.set('gemini-3.8-flash-tts', now + 45_000);
    assert.deepEqual(pickAvailableTtsModels(models, cooldowns, now), []);
    assert.equal(getNextTtsRetryAfterMs(models, cooldowns, now), 45_000);
    assert.equal(formatShortRetryWindow(45_000), '45s');
    assert.equal(formatShortRetryWindow((17 * 3600 + 24 * 60) * 1000), '17h 24m');
  });
});
