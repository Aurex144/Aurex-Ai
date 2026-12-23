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

test('exposes exactly three quality modes: Default, Fast, and Max Ultra', () => {
  assert.deepEqual(
    INTELLIGENCE_MODES.map((m) => m.id),
    ['default', 'fast', 'max_ultra'],
  );
  assert.deepEqual(
    INTELLIGENCE_MODES.map((m) => m.shortLabel),
    ['Default', 'Fast', 'Max Ultra'],
  );
});

test('normalizeClientIntelligenceMode maps legacy max/ultra to max_ultra and falls back to default', () => {
  assert.equal(normalizeClientIntelligenceMode('fast'), 'fast');
  assert.equal(normalizeClientIntelligenceMode('max_ultra'), 'max_ultra');
  assert.equal(normalizeClientIntelligenceMode('max'), 'max_ultra');
  assert.equal(normalizeClientIntelligenceMode('ultra'), 'max_ultra');
  assert.equal(normalizeClientIntelligenceMode('default'), 'default');
  assert.equal(normalizeClientIntelligenceMode('turbo'), DEFAULT_INTELLIGENCE_MODE);
  assert.equal(normalizeClientIntelligenceMode(null), DEFAULT_INTELLIGENCE_MODE);
  assert.equal(normalizeClientIntelligenceMode(undefined), DEFAULT_INTELLIGENCE_MODE);
});

test('persists and restores intelligence mode cleanly from storage', () => {
  const storage = makeMemoryStorage();
  assert.equal(getStoredIntelligenceMode(storage), 'default');

  setStoredIntelligenceMode('max_ultra', storage);
  assert.equal(storage.getItem(INTELLIGENCE_MODE_STORAGE_KEY), 'max_ultra');
  assert.equal(getStoredIntelligenceMode(storage), 'max_ultra');

  // Legacy stored value upgrades seamlessly
  storage.setItem(INTELLIGENCE_MODE_STORAGE_KEY, 'max');
  assert.equal(getStoredIntelligenceMode(storage), 'max_ultra');

  setStoredIntelligenceMode('fast', storage);
  assert.equal(getStoredIntelligenceMode(storage), 'fast');
  assert.equal(getIntelligenceModeOption('max_ultra').shortLabel, 'Max Ultra');
});
