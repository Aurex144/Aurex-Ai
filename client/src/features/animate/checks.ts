import { detectSceneTheme } from './sceneArt';
import type { AnimateCheckIssue, AnimateElementSpec, AnimateSceneSpec, AnimateSpec } from './types';

export const ANIMATE_LOGICAL_WIDTH = 960;
export const ANIMATE_LOGICAL_HEIGHT = 540;
export const MAX_ANIMATE_COLORS = 5;
export const MIN_CONTRAST_RATIO = 4.5;
export const LARGE_MOVE_THRESHOLD_PX = 120;
export const WORDS_PER_SECOND_ESTIMATE = 2.6;

/** Parse #RGB or #RRGGBB into [r, g, b] 0..255. Returns null for invalid strings. */
export function parseHexColor(hex: string): [number, number, number] | null {
  if (typeof hex !== 'string') return null;
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function relativeLuminance(rgb: [number, number, number]): number {
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const [r, g, b] = rgb.map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colors (1..21). Returns 1 if invalid. */
export function contrastRatio(hexA: string, hexB: string): number {
  const rgbA = parseHexColor(hexA);
  const rgbB = parseHexColor(hexB);
  if (!rgbA || !rgbB) return 1;
  const lumA = relativeLuminance(rgbA);
  const lumB = relativeLuminance(rgbB);
  const bright = Math.max(lumA, lumB);
  const dark = Math.min(lumA, lumB);
  return (bright + 0.05) / (dark + 0.05);
}

/** Estimate how many words can comfortably be narrated inside durationSec. */
export function estimateNarrationDurationSec(text: string): number {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  if (words === 0) return 0;
  return words / WORDS_PER_SECOND_ESTIMATE;
}

function estimateTextOverflow(el: AnimateElementSpec): boolean {
  if (!el.text) return false;
  const fontSize = Math.max(12, el.fontSize ?? (el.kind === 'headline' ? 38 : 20));
  const avgCharWidth = fontSize * 0.54;
  const usableWidth = Math.max(24, el.w - 16);
  const charsPerLine = Math.max(4, Math.floor(usableWidth / avgCharWidth));
  const words = el.text.trim().split(/\s+/).filter(Boolean);
  let lines = 1;
  let currentLineLen = 0;

  for (const word of words) {
    if (word.length > charsPerLine) {
      lines += Math.ceil(word.length / charsPerLine);
      currentLineLen = word.length % charsPerLine;
      continue;
    }
    if (currentLineLen === 0) {
      currentLineLen = word.length;
    } else if (currentLineLen + 1 + word.length <= charsPerLine) {
      currentLineLen += 1 + word.length;
    } else {
      lines += 1;
      currentLineLen = word.length;
    }
  }

  const lineHeight = fontSize * 1.28;
  const requiredHeight = lines * lineHeight;
  return requiredHeight > el.h + 6 || el.x < 0 || el.x + el.w > ANIMATE_LOGICAL_WIDTH + 4;
}

function moveDistance(el: AnimateElementSpec): number {
  const dx = el.fromX !== undefined ? el.x - el.fromX : 0;
  const dy = el.fromY !== undefined ? el.y - el.fromY : 0;
  return Math.hypot(dx, dy);
}

export function collectDistinctColors(spec: AnimateSpec): string[] {
  const seen = new Set<string>();
  const add = (c?: string) => {
    if (!c) return;
    const norm = c.trim().toLowerCase();
    if (parseHexColor(norm)) seen.add(norm);
  };
  for (const c of spec.palette ?? []) add(c);
  for (const scene of spec.scenes ?? []) {
    add(scene.backgroundColor);
    add(scene.accentColor);
    for (const el of scene.elements ?? []) {
      add(el.color);
    }
  }
  return Array.from(seen);
}

/**
 * Run all deterministic code checks on an AnimateSpec:
 * 1. text overflow
 * 2. contrast below 4.5
 * 3. more than 5 colours
 * 4. linear easing
 * 5. length mismatch
 * 6. missing anticipation on large moves
 * 7. narration longer than its scene
 */
export function runAnimateCodeChecks(spec: AnimateSpec): AnimateCheckIssue[] {
  const issues: AnimateCheckIssue[] = [];

  // 3. Colour count check (> 5 distinct hex colours)
  const distinctColors = collectDistinctColors(spec);
  if (distinctColors.length > MAX_ANIMATE_COLORS) {
    issues.push({
      code: 'too_many_colors',
      message: `Spec uses ${distinctColors.length} colours; limit is ${MAX_ANIMATE_COLORS}.`,
    });
  }

  // 5. Length mismatch check
  const totalSec = spec.scenes.reduce((acc, s) => acc + Math.max(0, Number(s.durationSec) || 0), 0);
  if (Math.abs(totalSec - spec.targetDurationSec) > 0.75) {
    issues.push({
      code: 'length_mismatch',
      message: `Scenes total ${totalSec.toFixed(1)}s but target length is ${spec.targetDurationSec}s.`,
    });
  }

  spec.scenes.forEach((scene: AnimateSceneSpec, sIdx: number) => {
    // 7. Narration longer than its scene
    const estimatedSpeechSec = estimateNarrationDurationSec(scene.narration || '');
    if (estimatedSpeechSec > scene.durationSec * 1.05) {
      issues.push({
        code: 'narration_too_long',
        sceneIndex: sIdx,
        message: `Scene ${sIdx + 1} narration needs ~${estimatedSpeechSec.toFixed(1)}s inside a ${scene.durationSec.toFixed(1)}s scene.`,
      });
    }

    for (const el of scene.elements ?? []) {
      // 1. Text overflow
      if ((el.kind === 'headline' || el.kind === 'body' || el.kind === 'badge') && estimateTextOverflow(el)) {
        issues.push({
          code: 'text_overflow',
          sceneIndex: sIdx,
          message: `Scene ${sIdx + 1} text element "${el.id}" may overflow its box.`,
        });
      }

      // 2. Contrast below 4.5 for text elements
      if (el.kind === 'headline' || el.kind === 'body' || el.kind === 'badge') {
        const ratio = contrastRatio(el.color, scene.backgroundColor);
        if (ratio < MIN_CONTRAST_RATIO) {
          issues.push({
            code: 'low_contrast',
            sceneIndex: sIdx,
            message: `Scene ${sIdx + 1} text "${el.id}" contrast ${ratio.toFixed(2)}:1 is below ${MIN_CONTRAST_RATIO}:1.`,
          });
        }
      }

      // 4. Linear easing
      if (el.easing === 'linear') {
        issues.push({
          code: 'linear_easing',
          sceneIndex: sIdx,
          message: `Scene ${sIdx + 1} element "${el.id}" uses linear easing; switch to spring or cubic easing.`,
        });
      }

      // 6. Missing anticipation on large moves
      if (moveDistance(el) >= LARGE_MOVE_THRESHOLD_PX && !el.anticipation) {
        issues.push({
          code: 'missing_anticipation',
          sceneIndex: sIdx,
          message: `Scene ${sIdx + 1} element "${el.id}" moves ${Math.round(moveDistance(el))}px without anticipation.`,
        });
      }
    }
  });

  return issues;
}

/**
 * Normalize/repair obvious structural issues locally if the AI returns partial JSON.
 */
export function buildFallbackAnimateSpec(
  prompt: string,
  classLevel: AnimateSpec['classLevel'],
  targetDurationSec: number,
): AnimateSpec {
  const cleanTitle = prompt.trim().slice(0, 48) || 'Quick Lesson';
  const sceneCount = 3;
  const eachSec = Number((targetDurationSec / sceneCount).toFixed(1));
  const lastSec = Number((targetDurationSec - eachSec * (sceneCount - 1)).toFixed(1));
  const palette = ['#0F172A', '#1E293B', '#F8FAFC', '#38BDF8', '#CBD5E1'];
  const inferredTheme = detectSceneTheme(undefined, cleanTitle);
  const cameraMotions: Array<NonNullable<AnimateSceneSpec['cameraMotion']>> = [
    'push_in',
    'pan_right',
    'pull_out',
  ];

  const makeScene = (
    idx: number,
    durationSec: number,
    headline: string,
    body: string,
    narration: string,
  ): AnimateSceneSpec => ({
    id: `scene-${idx + 1}`,
    title: headline,
    sceneTheme: inferredTheme,
    cameraMotion: cameraMotions[idx % cameraMotions.length],
    durationSec,
    backgroundColor: idx === 1 ? '#1E293B' : '#0F172A',
    accentColor: '#38BDF8',
    narration,
    elements: [
      {
        id: `badge-${idx + 1}`,
        kind: 'badge',
        text: `STEP ${idx + 1}`,
        x: 72,
        y: 66,
        w: 140,
        h: 36,
        color: '#38BDF8',
        fontSize: 15,
        easing: 'spring',
        staggerMs: 0,
        holdSec: 0.6,
      },
      {
        id: `title-${idx + 1}`,
        kind: 'headline',
        text: headline,
        x: 72,
        y: 120,
        w: 560,
        h: 120,
        fromY: 160,
        color: '#F8FAFC',
        fontSize: 40,
        easing: 'easeOutCubic',
        staggerMs: 110,
        holdSec: 0.7,
      },
      {
        id: `body-${idx + 1}`,
        kind: 'body',
        text: body,
        x: 72,
        y: 260,
        w: 540,
        h: 130,
        fromY: 295,
        color: '#CBD5E1',
        fontSize: 22,
        easing: 'easeOutCubic',
        staggerMs: 220,
        holdSec: 0.9,
      },
      {
        id: `visual-${idx + 1}`,
        kind: 'shape',
        shape: idx === 0 ? 'circle' : idx === 1 ? 'ring' : 'roundedRect',
        x: 690,
        y: 155,
        w: 190,
        h: 190,
        fromX: 830,
        fromY: 155,
        color: '#38BDF8',
        easing: 'easeOutBack',
        anticipation: true,
        staggerMs: 160,
        holdSec: 0.6,
      },
    ],
  });

  return {
    title: cleanTitle,
    classLevel,
    targetDurationSec,
    palette,
    scenes: [
      makeScene(
        0,
        eachSec,
        cleanTitle,
        'Let us break this idea into clear, easy steps.',
        `Quick overview: ${cleanTitle}.`,
      ),
      makeScene(
        1,
        eachSec,
        'How It Works',
        'Notice how each part connects smoothly in order.',
        'Watch the main pieces connect step by step.',
      ),
      makeScene(
        2,
        lastSec,
        'Key Takeaway',
        'Remember the core idea and try explaining it aloud.',
        'Remember this core idea and review it anytime.',
      ),
    ],
  };
}
