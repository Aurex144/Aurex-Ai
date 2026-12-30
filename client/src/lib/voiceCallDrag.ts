/**
 * Pure gesture helpers for ChatGPT-style Voice Call orb docking.
 * Dragging the orb downward shrinks and docks it cleanly above the input bar,
 * keeping it docked after release until dragged back up or tapped.
 */

export const MAX_ORB_PULL_PX = 160;
export const DOCK_DOWN_THRESHOLD_PX = 56;
export const UNDOCK_UP_THRESHOLD_PX = -40;
export const TAP_MOVE_LIMIT_PX = 8;

export interface OrbGestureResult {
  offsetY: number;
  shouldToggleDock: boolean;
  nextDocked: boolean;
}

/**
 * Applies smooth rubber-band resistance during drag.
 */
export function computeOrbDragOffset(rawDeltaY: number, isDocked: boolean): number {
  if (!Number.isFinite(rawDeltaY)) return 0;

  if (!isDocked) {
    if (rawDeltaY <= 0) {
      return Math.max(-24, rawDeltaY * 0.25);
    }
    const damped = MAX_ORB_PULL_PX * (1 - Math.exp(-rawDeltaY / 130));
    return Math.round(damped * 10) / 10;
  }

  // When already docked near bottom, allow smooth upward drag to expand back.
  if (rawDeltaY >= 0) {
    return Math.min(20, rawDeltaY * 0.22);
  }
  const dampedUp = -MAX_ORB_PULL_PX * (1 - Math.exp(rawDeltaY / 130));
  return Math.round(dampedUp * 10) / 10;
}

/**
 * Determines final docked state when the user releases the orb.
 * - Dragging down past DOCK_DOWN_THRESHOLD_PX while expanded -> stays DOCKED.
 * - Dragging up past UNDOCK_UP_THRESHOLD_PX while docked -> returns EXPANDED.
 * - Tapping a docked orb (minimal movement) -> returns EXPANDED.
 * - Otherwise keeps current docked state unchanged!
 */
export function resolveOrbRelease(
  rawDeltaY: number,
  currentlyDocked: boolean,
): OrbGestureResult {
  if (!Number.isFinite(rawDeltaY)) {
    return { offsetY: 0, shouldToggleDock: false, nextDocked: currentlyDocked };
  }

  if (!currentlyDocked && rawDeltaY >= DOCK_DOWN_THRESHOLD_PX) {
    return { offsetY: 0, shouldToggleDock: true, nextDocked: true };
  }

  if (currentlyDocked) {
    if (rawDeltaY <= UNDOCK_UP_THRESHOLD_PX || Math.abs(rawDeltaY) <= TAP_MOVE_LIMIT_PX) {
      return { offsetY: 0, shouldToggleDock: true, nextDocked: false };
    }
  }

  return { offsetY: 0, shouldToggleDock: false, nextDocked: currentlyDocked };
}

/**
 * Smooth transcript reveal progress while pulling down from expanded state.
 */
export function computeTranscriptOpacity(rawOffsetY: number, isDocked: boolean): number {
  if (isDocked) return 1;
  if (!Number.isFinite(rawOffsetY) || rawOffsetY <= 16) return 0;
  if (rawOffsetY >= 72) return 1;
  return Math.round(((rawOffsetY - 16) / (72 - 16)) * 1000) / 1000;
}
