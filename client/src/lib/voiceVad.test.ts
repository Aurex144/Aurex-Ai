import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeAdaptiveThresholds,
  computeNormalizedLevel,
  computeRms,
  END_SILENCE_MS,
  INITIAL_VAD_STATE,
  MAX_UTTERANCE_MS,
  stepVad,
} from './voiceVad.ts';

describe('voiceVad adaptive silent energy detector', () => {
  it('computes accurate RMS energy and normalized orb glow level', () => {
    assert.equal(computeRms([]), 0);
    assert.equal(computeRms([0, 0, 0]), 0);
    const rms = computeRms([0.5, -0.5, 0.5, -0.5]);
    assert.ok(Math.abs(rms - 0.5) < 0.0001);
    assert.equal(computeNormalizedLevel(0.001), 0);
    assert.ok(computeNormalizedLevel(0.025) > 0.3 && computeNormalizedLevel(0.025) < 0.6);
    assert.equal(computeNormalizedLevel(0.2), 1);
  });

  it('triggers reliably on soft Android phone speech (~0.012 RMS) and ignores quiet hum', () => {
    const quiet = stepVad(INITIAL_VAD_STATE, 0.003, 0);
    assert.equal(quiet.event, 'none');
    assert.equal(quiet.state.isSpeaking, false);

    // Soft phone voice should trigger immediately!
    const start = stepVad(quiet.state, 0.012, 100);
    assert.equal(start.event, 'speech_start');
    assert.equal(start.state.isSpeaking, true);

    const mid = stepVad(start.state, 0.018, 450);
    assert.equal(mid.event, 'none');
    assert.equal(mid.state.isSpeaking, true);

    const end = stepVad(mid.state, 0.002, 450 + END_SILENCE_MS + 10);
    assert.equal(end.event, 'speech_end');
    assert.equal(end.state.isSpeaking, false);
  });

  it('adapts threshold upward in noisier rooms', () => {
    const low = computeAdaptiveThresholds(0.003);
    const high = computeAdaptiveThresholds(0.012);
    assert.ok(high.startThreshold > low.startThreshold);
    assert.ok(high.continueThreshold > low.continueThreshold);
  });

  it('discards very short pops/coughs below MIN_SPEECH_MS', () => {
    const start = stepVad(INITIAL_VAD_STATE, 0.05, 0);
    const end = stepVad(start.state, 0.001, END_SILENCE_MS + 50);
    assert.equal(end.event, 'discard_short');
    assert.equal(end.state.isSpeaking, false);
  });

  it('forces speech_end at MAX_UTTERANCE_MS safety limit', () => {
    const start = stepVad(INITIAL_VAD_STATE, 0.06, 0);
    const end = stepVad(start.state, 0.06, MAX_UTTERANCE_MS + 1);
    assert.equal(end.event, 'speech_end');
    assert.equal(end.state.isSpeaking, false);
  });
});
