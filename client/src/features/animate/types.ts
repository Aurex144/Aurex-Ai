import type { HomeworkLevel } from '../../lib/homework';

export type AnimateQuality = 'fast' | 'best';
export type AnimateDuration = 10 | 15 | 20 | 30 | 60;
export type AnimateEasing =
  | 'spring'
  | 'easeOutCubic'
  | 'easeInOutCubic'
  | 'easeOutBack'
  | 'easeOutQuart'
  | 'linear';

export const ANIMATE_QUALITIES: readonly AnimateQuality[] = ['fast', 'best'] as const;
export const ANIMATE_DURATIONS: readonly AnimateDuration[] = [10, 15, 20, 30, 60] as const;

export const DEFAULT_ANIMATE_QUALITY: AnimateQuality = 'best';
export const DEFAULT_ANIMATE_DURATION: AnimateDuration = 15;
export const DEFAULT_ANIMATE_CLASS_LEVEL: HomeworkLevel = '9-10';

export const ANIMATE_MAX_ROUNDS: Record<AnimateQuality, number> = {
  fast: 1,
  best: 2,
};

/**
 * Built-in motion-design craft guidance injected into every Animate generation
 * and revision prompt.
 */
export const BUILT_IN_MOTION_KNOWLEDGE = [
  'Apply spring motion for primary focal entrances with soft overshoot and quick settle.',
  'Use staggered choreography: offset sibling elements by 90-160ms so the eye reads in order.',
  'Use purposeful easing (easeOutCubic, easeInOutCubic, easeOutBack, spring) — never linear.',
  'Include hold frames (0.4s-1.0s) after each key reveal so students can read comfortably.',
  'Maintain clear visual hierarchy: one headline, concise supporting text, clean focal diagram.',
  'Keep a tasteful palette of at most 5 cohesive colours with >= 4.5:1 text contrast, plus subtle colour grade and soft film grain.',
  'Keep consistent timing rhythm and smooth shared transition pacing across every scene.',
].join(' ');

export interface AnimateElementSpec {
  id: string;
  kind: 'headline' | 'body' | 'badge' | 'shape' | 'arrow';
  text?: string;
  /** Normalized canvas coordinates (0..960 width, 0..540 height logical space). */
  x: number;
  y: number;
  w: number;
  h: number;
  fromX?: number;
  fromY?: number;
  color: string;
  fontSize?: number;
  shape?: 'circle' | 'roundedRect' | 'ring';
  easing: AnimateEasing;
  anticipation?: boolean;
  staggerMs: number;
  holdSec: number;
}

export interface AnimateSceneSpec {
  id: string;
  durationSec: number;
  backgroundColor: string;
  accentColor: string;
  sceneTheme?: 'nature' | 'water_cycle' | 'space' | 'science' | 'ocean' | 'city' | 'story';
  cameraMotion?: 'push_in' | 'pan_right' | 'pan_left' | 'pull_out';
  title?: string;
  narration: string;
  elements: AnimateElementSpec[];
}

export interface AnimateSpec {
  title: string;
  classLevel: HomeworkLevel;
  targetDurationSec: number;
  palette: string[];
  scenes: AnimateSceneSpec[];
}

export interface AnimateCheckIssue {
  code:
    | 'text_overflow'
    | 'low_contrast'
    | 'too_many_colors'
    | 'linear_easing'
    | 'length_mismatch'
    | 'missing_anticipation'
    | 'narration_too_long';
  sceneIndex?: number;
  message: string;
}

export interface AnimateReviewResult {
  score: number;
  scores: {
    composition: number;
    colourHarmony: number;
    readability: number;
    spacing: number;
    polish: number;
  };
  fixes: string[];
  lessons: string[];
}

export interface AnimateFactCheckResult {
  ok: boolean;
  flaggedClaims: Array<{
    sceneIndex: number;
    claim: string;
    suggestion: string;
  }>;
  revisedNarrations: Array<{
    sceneIndex: number;
    narration: string;
  }>;
}

export interface AnimateLessonItem {
  id: string;
  text: string;
  tags: string[];
  source: 'loop' | 'web';
  createdAt: number;
}

export interface AnimateResultRecord {
  id: string;
  chatId: string;
  prompt: string;
  classLevel: HomeworkLevel;
  quality: AnimateQuality;
  spec: AnimateSpec;
  roundsRun: number;
  createdAt: number;
}

export interface AnimatePrefs {
  quality: AnimateQuality;
  duration: AnimateDuration;
  classLevel: HomeworkLevel;
}

const ANIMATE_PREFS_KEY = 'aurex_animate_prefs_v1';

export function getStoredAnimatePrefs(): AnimatePrefs {
  try {
    const raw = localStorage.getItem(ANIMATE_PREFS_KEY);
    if (!raw) {
      return {
        quality: DEFAULT_ANIMATE_QUALITY,
        duration: DEFAULT_ANIMATE_DURATION,
        classLevel: DEFAULT_ANIMATE_CLASS_LEVEL,
      };
    }
    const parsed = JSON.parse(raw) as Partial<AnimatePrefs>;
    const quality: AnimateQuality =
      parsed.quality === 'best' || parsed.quality === 'fast'
        ? parsed.quality
        : DEFAULT_ANIMATE_QUALITY;
    const duration: AnimateDuration =
      parsed.duration === 10 ||
      parsed.duration === 15 ||
      parsed.duration === 20 ||
      parsed.duration === 30 ||
      parsed.duration === 60
        ? parsed.duration
        : DEFAULT_ANIMATE_DURATION;
    const classLevel: HomeworkLevel =
      parsed.classLevel === '5-8' ||
      parsed.classLevel === '9-10' ||
      parsed.classLevel === '11-12' ||
      parsed.classLevel === 'college'
        ? parsed.classLevel
        : DEFAULT_ANIMATE_CLASS_LEVEL;
    return { quality, duration, classLevel };
  } catch {
    return {
      quality: DEFAULT_ANIMATE_QUALITY,
      duration: DEFAULT_ANIMATE_DURATION,
      classLevel: DEFAULT_ANIMATE_CLASS_LEVEL,
    };
  }
}

export function setStoredAnimatePrefs(prefs: AnimatePrefs): void {
  try {
    localStorage.setItem(ANIMATE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function clearStoredAnimatePrefs(): void {
  try {
    localStorage.removeItem(ANIMATE_PREFS_KEY);
  } catch {
    // ignore
  }
}
