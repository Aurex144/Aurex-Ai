import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeOrbDragOffset,
  computeTranscriptOpacity,
  DOCK_DOWN_THRESHOLD_PX,
  resolveOrbRelease,
  UNDOCK_UP_THRESHOLD_PX,
} from './voiceCallDrag.ts';

describe('voiceCallDrag persistent docking helpers', () => {
  it('stays docked after pulling orb downward past threshold and releasing', () => {
    const res = resolveOrbRelease(DOCK_DOWN_THRESHOLD_PX + 20, false);
    assert.equal(res.nextDocked, true);
    assert.equal(res.shouldToggleDock, true);
    assert.equal(res.offsetY, 0);
  });

  it('remains expanded when downward pull is too small', () => {
    const res = resolveOrbRelease(24, false);
    assert.equal(res.nextDocked, false);
    assert.equal(res.shouldToggleDock, false);
  });

  it('remains docked on slight downward drag after docking', () => {
    const res = resolveOrbRelease(35, true);
    assert.equal(res.nextDocked, true);
    assert.equal(res.shouldToggleDock, false);
  });

  it('undocks when dragging compact orb back up or tapping it', () => {
    const draggedUp = resolveOrbRelease(UNDOCK_UP_THRESHOLD_PX - 10, true);
    assert.equal(draggedUp.nextDocked, false);
    assert.equal(draggedUp.shouldToggleDock, true);

    const tapped = resolveOrbRelease(2, true);
    assert.equal(tapped.nextDocked, false);
    assert.equal(tapped.shouldToggleDock, true);
  });

  it('keeps transcript fully visible while docked and hidden at rest when expanded', () => {
    assert.equal(computeTranscriptOpacity(0, true), 1);
    assert.equal(computeTranscriptOpacity(0, false), 0);
    assert.ok(computeTranscriptOpacity(44, false) > 0.4);
    assert.equal(computeTranscriptOpacity(90, false), 1);
  });

  it('applies damped drag offsets in both expanded and docked states', () => {
    assert.ok(computeOrbDragOffset(80, false) > 0);
    assert.ok(computeOrbDragOffset(-80, true) < 0);
  });
});
