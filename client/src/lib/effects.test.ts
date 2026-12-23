import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getDefaultEffectsForHardware,
  parseEffectsLevel,
  shouldDowngradeEffectsFromFps,
} from './effects.ts';

test('getDefaultEffectsForHardware returns light on low memory or <=4 cores and full otherwise', () => {
  assert.equal(getDefaultEffectsForHardware({ deviceMemory: 2, hardwareConcurrency: 8 }), 'light');
  assert.equal(getDefaultEffectsForHardware({ deviceMemory: 3, hardwareConcurrency: 8 }), 'light');
  assert.equal(getDefaultEffectsForHardware({ deviceMemory: 8, hardwareConcurrency: 4 }), 'light');
  assert.equal(getDefaultEffectsForHardware({ deviceMemory: 8, hardwareConcurrency: 2 }), 'light');
  assert.equal(getDefaultEffectsForHardware({ deviceMemory: 8, hardwareConcurrency: 8 }), 'full');
  assert.equal(getDefaultEffectsForHardware({}), 'full');
});

test('parseEffectsLevel validates full, light, off and rejects invalid values', () => {
  assert.equal(parseEffectsLevel('full'), 'full');
  assert.equal(parseEffectsLevel('light'), 'light');
  assert.equal(parseEffectsLevel('off'), 'off');
  assert.equal(parseEffectsLevel('ultra'), null);
  assert.equal(parseEffectsLevel(undefined), null);
});

test('shouldDowngradeEffectsFromFps triggers under 40 fps after >= 1.5s', () => {
  assert.equal(shouldDowngradeEffectsFromFps(50, 2000), true); // 25 fps
  assert.equal(shouldDowngradeEffectsFromFps(78, 2000), true); // 39 fps
  assert.equal(shouldDowngradeEffectsFromFps(84, 2000), false); // 42 fps
  assert.equal(shouldDowngradeEffectsFromFps(120, 2000), false); // 60 fps
  assert.equal(shouldDowngradeEffectsFromFps(10, 500), false); // window too short
});
