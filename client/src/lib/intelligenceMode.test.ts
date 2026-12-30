import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_INTELLIGENCE_MODE,
  getIntelligenceModeOption,
  getStoredIntelligenceMode,
  INTELLIGENCE_MODE_STORAGE_KEY,
  INTELLIGENCE_MODES,
  normalizeClientIntelligenceMode,
  setStoredIntelligenceMode,
} from './intelligenceMode.ts';

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

test('exposes four separate quality modes: Default, Fast, Max, and Ultra', () => {
  assert.deepEqual(
    INTELLIGENCE_MODES.map((m) => m.id),
    ['default', 'fast', 'max', 'ultra'],
  );
  assert.deepEqual(
    INTELLIGENCE_MODES.map((m) => m.shortLabel),
    ['Default', 'Fast', 'Max', 'Ultra'],
  );
});

test('normalizeClientIntelligenceMode keeps all four modes distinct and upgrades legacy max_ultra', () => {
  assert.equal(normalizeClientIntelligenceMode('default'), 'default');
  assert.equal(normalizeClientIntelligenceMode('fast'), 'fast');
  assert.equal(normalizeClientIntelligenceMode('max'), 'max');
  assert.equal(normalizeClientIntelligenceMode('ultra'), 'ultra');
  assert.equal(normalizeClientIntelligenceMode('max_ultra'), 'ultra');
  assert.equal(normalizeClientIntelligenceMode('turbo'), DEFAULT_INTELLIGENCE_MODE);
  assert.equal(normalizeClientIntelligenceMode(null), DEFAULT_INTELLIGENCE_MODE);
  assert.equal(normalizeClientIntelligenceMode(undefined), DEFAULT_INTELLIGENCE_MODE);
});

test('persists and restores each quality mode independently from storage', () => {
  const storage = makeMemoryStorage();
  assert.equal(getStoredIntelligenceMode(storage), 'default');

  setStoredIntelligenceMode('max', storage);
  assert.equal(storage.getItem(INTELLIGENCE_MODE_STORAGE_KEY), 'max');
  assert.equal(getStoredIntelligenceMode(storage), 'max');

  setStoredIntelligenceMode('ultra', storage);
  assert.equal(storage.getItem(INTELLIGENCE_MODE_STORAGE_KEY), 'ultra');
  assert.equal(getStoredIntelligenceMode(storage), 'ultra');

  setStoredIntelligenceMode('fast', storage);
  assert.equal(getStoredIntelligenceMode(storage), 'fast');
  assert.equal(getIntelligenceModeOption('max').shortLabel, 'Max');
  assert.equal(getIntelligenceModeOption('ultra').shortLabel, 'Ultra');
});
