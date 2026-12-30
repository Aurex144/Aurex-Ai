import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildFallbackAnimateSpec } from './checks.ts';
import {
  ANIMATE_RESULTS_STORAGE_KEY,
  clearAnimateResults,
  loadAnimateResults,
  pruneAnimateResults,
  saveAnimateResults,
} from './storage.ts';
import type { AnimateResultRecord } from './types.ts';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

function makeRecord(chatId: string, prompt: string, createdAt: number): AnimateResultRecord {
  return {
    id: `anim-${chatId}`,
    chatId,
    prompt,
    classLevel: '9-10',
    quality: 'fast',
    spec: buildFallbackAnimateSpec(prompt, '9-10', 15),
    roundsRun: 1,
    createdAt,
  };
}

describe('animate storage persistence', () => {
  it('saves, loads, and clears per-chat animation previews', () => {
    const storage = createMemoryStorage();
    const rec = makeRecord('chat-1', 'Water cycle from ocean to rain', 1000);

    saveAnimateResults({ 'chat-1': rec }, storage);
    assert.ok(storage.getItem(ANIMATE_RESULTS_STORAGE_KEY));

    const loaded = loadAnimateResults(storage);
    assert.equal(loaded['chat-1']?.prompt, 'Water cycle from ocean to rain');
    assert.equal(loaded['chat-1']?.spec.scenes[0]?.sceneTheme, 'water_cycle');

    clearAnimateResults(storage);
    assert.deepEqual(loadAnimateResults(storage), {});
  });

  it('prunes saved records to newest entries', () => {
    const records: Record<string, AnimateResultRecord> = {};
    for (let i = 1; i <= 25; i++) {
      records[`chat-${i}`] = makeRecord(`chat-${i}`, `Topic ${i}`, i * 100);
    }

    const pruned = pruneAnimateResults(records, 20);
    assert.equal(Object.keys(pruned).length, 20);
    assert.ok(pruned['chat-25']);
    assert.equal(pruned['chat-1'], undefined);
  });

  it('handles corrupted storage JSON gracefully', () => {
    const storage = createMemoryStorage();
    storage.setItem(ANIMATE_RESULTS_STORAGE_KEY, '{bad-json');
    assert.deepEqual(loadAnimateResults(storage), {});
  });

  it('attaches illustrated sceneTheme, cameraMotion, and title on fallback specs', () => {
    const spec = buildFallbackAnimateSpec('Solar system planets orbit the sun', '9-10', 15);
    assert.equal(spec.scenes.length, 3);
    for (const scene of spec.scenes) {
      assert.equal(scene.sceneTheme, 'space');
      assert.ok(scene.cameraMotion);
      assert.ok(scene.title && scene.title.length > 0);
    }
  });
});
