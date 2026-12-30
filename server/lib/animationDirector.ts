export const MIN_ANIMATION_DURATION_SEC = 10;
export const MAX_ANIMATION_DURATION_SEC = 600; // 10 minutes
export const DEFAULT_ANIMATION_DURATION_SEC = 60;

export const ANIMATION_LIBRARIES = [
  'remotion-dev/remotion',
  'GovinduSasanka/opus-motion-library',
  'lifeprompt-team/remotion-scenes',
  '@remotion/three',
  'remotion-dev/skills',
  'Liamrjohnston/remotion-motion-graphics-skill',
  'rough-stuff/rough',
  'greensock/GSAP',
  'motion-canvas/motion-canvas',
] as const;

export interface PlannedSceneWindow {
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  role: string;
}

export interface ScenePlan {
  totalDurationSec: number;
  sceneCount: number;
  avgSceneSec: number;
  fps: 30;
  scenes: PlannedSceneWindow[];
}

const STRONG_ANIMATION_TRIGGERS: RegExp[] = [
  /\b2d\s+animat(?:ion|e|ed|ing)\b/i,
  /\bmotion\s+graph(?:ic|ics)\b/i,
  /\bremotion\b/i,
  /\bopus[- ]motion[- ]library\b/i,
  /\banimat(?:e|ion)\s+(?:video|plan|script|storyboard|scene|explainer|story|reel|short|clip|film|intro|outro)\b/i,
  /\b(?:create|make|build|design|direct|generate|plan|write)\b.{0,40}\banimat(?:ion|e)\b/i,
  /\banimat(?:e|ion)\b.{0,40}\b(?:for|about|on|of|showing|explaining)\b/i,
  /\b(?:banao|bana\s*do|bna\s*do|tayyar\s*karo)\b.{0,40}\banimat(?:ion|e)\b/i,
  /\banimat(?:ion|e)\b.{0,40}\b(?:banao|bana\s*do|bna\s*do|chahiye)\b/i,
  /\bexplainer\s+animation\b/i,
  /\bcinematic\s+2d\b/i,
];

const EXCLUDED_NON_ANIMATION_TRIGGERS: RegExp[] = [
  /\b(?:what|who|define|meaning)\s+is\s+(?:an?\s+)?animation\b/i,
  /\bcss\s+animation\s+(?:bug|error|property|keyframes)\b/i,
  /\bgenerate\s+(?:an?\s+)?image\b/i,
  /\bdraw\s+(?:a|an)\s+(?:picture|image|photo)\b/i,
];

/** Detects whether a user chat message asks for AUREX's Premium 2D Animation Engine. */
export function isAnimationRequest(text: string): boolean {
  const cleaned = text.trim();
  if (cleaned.length < 6) return false;
  if (EXCLUDED_NON_ANIMATION_TRIGGERS.some((re) => re.test(cleaned))) {
    return false;
  }
  return STRONG_ANIMATION_TRIGGERS.some((re) => re.test(cleaned));
}

function clampDuration(sec: number): number {
  if (!Number.isFinite(sec)) return DEFAULT_ANIMATION_DURATION_SEC;
  return Math.max(
    MIN_ANIMATION_DURATION_SEC,
    Math.min(MAX_ANIMATION_DURATION_SEC, Math.round(sec)),
  );
}

/**
 * Extracts requested duration in seconds from natural language (English/Hinglish),
 * supporting combined forms like "2m 30s", "1.5 minutes", "45 sec", "10 seconds".
 * Clamped to [10, 600] seconds.
 */
export function parseRequestedDurationSec(text: string): number {
  const cleaned = text.toLowerCase();

  // Combined minutes + seconds (e.g. "2 min 30 sec" or "1m 20s")
  const combo = cleaned.match(
    /\b(\d+(?:\.\d+)?)\s*(?:min(?:ute)?s?|m)\s*(?:and\s*)?(\d+)\s*(?:sec(?:ond)?s?|s)\b/,
  );
  if (combo) {
    const mins = parseFloat(combo[1]);
    const secs = parseFloat(combo[2]);
    return clampDuration(mins * 60 + secs);
  }

  // Minutes only (e.g. "2 minutes", "1.5 min", "10m")
  const minsMatch = cleaned.match(/\b(\d+(?:\.\d+)?)\s*(?:min(?:ute)?s?|minute-long|min-long)\b/);
  if (minsMatch) {
    return clampDuration(parseFloat(minsMatch[1]) * 60);
  }

  // Seconds only (e.g. "15s", "45 seconds", "30-second", "60 sec")
  const secsMatch = cleaned.match(/\b(\d+(?:\.\d+)?)\s*[-]?\s*(?:sec(?:ond)?s?|s)\b/);
  if (secsMatch) {
    return clampDuration(parseFloat(secsMatch[1]));
  }

  return DEFAULT_ANIMATION_DURATION_SEC;
}

const SCENE_ROLES = [
  'Opening Hook',
  'World Establish',
  'Core Build',
  'Rising Energy',
  'Visual Climax',
  'Resolution & Hold',
];

function roleForIndex(idx: number, total: number): string {
  if (idx === 0) return 'Opening Hook';
  if (idx === total - 1) return 'Resolution & Outro';
  if (total === 2) return 'Resolution & Outro';
  if (idx === Math.floor(total * 0.65)) return 'Visual Climax';
  return SCENE_ROLES[Math.min(SCENE_ROLES.length - 2, Math.max(1, Math.floor(((idx + 1) / total) * (SCENE_ROLES.length - 1))))];
}

/** Formats seconds cleanly as M:SS (e.g., 75 -> "1:15"). */
export function formatTimecode(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

/** Computes a balanced cinematic scene plan for any duration from 10s to 600s. */
export function computeScenePlan(rawDurationSec: number): ScenePlan {
  const totalDurationSec = clampDuration(rawDurationSec);

  let targetSceneSec = 10;
  if (totalDurationSec <= 15) targetSceneSec = 5;
  else if (totalDurationSec <= 30) targetSceneSec = 6;
  else if (totalDurationSec <= 90) targetSceneSec = 10;
  else if (totalDurationSec <= 180) targetSceneSec = 15;
  else if (totalDurationSec <= 360) targetSceneSec = 24;
  else targetSceneSec = 30;

  const sceneCount = Math.max(
    2,
    Math.min(20, Math.round(totalDurationSec / targetSceneSec)),
  );
  const baseSec = Math.floor(totalDurationSec / sceneCount);
  let remainder = totalDurationSec - baseSec * sceneCount;

  const scenes: PlannedSceneWindow[] = [];
  let cursor = 0;
  for (let i = 0; i < sceneCount; i++) {
    const dur = baseSec + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;
    const end = cursor + dur;
    scenes.push({
      index: i + 1,
      startSec: cursor,
      endSec: end,
      durationSec: dur,
      role: roleForIndex(i, sceneCount),
    });
    cursor = end;
  }

  return {
    totalDurationSec,
    sceneCount,
    avgSceneSec: Math.round((totalDurationSec / sceneCount) * 10) / 10,
    fps: 30,
    scenes,
  };
}

/**
 * Builds the strict system directive for AUREX's Premium 2D Animation Engine,
 * enforcing Max Ultra quality, real library architecture, cinematic direction,
 * and the exact 6-section output format.
 */
export function buildAnimationDirectorInstruction(userPrompt: string): string {
  const requestedSec = parseRequestedDurationSec(userPrompt);
  const plan = computeScenePlan(requestedSec);
  const timingSummary = plan.scenes
    .map(
      (s) =>
        `Scene ${s.index} (${formatTimecode(s.startSec)}–${formatTimecode(s.endSec)}, ${s.durationSec}s, ${s.role})`,
    )
    .join('; ');

  return [
    'ACTIVE ENGINE: PREMIUM 2D ANIMATION ENGINE OF AUREX (Default Quality: Max Ultra).',
    'Your sole mission in this turn is to direct an expensive, modern, cinematic, almost-3D 2D animation with strong depth, lighting, smooth motion, emotional intelligence, and seamless visual continuity (never looking like separate clips stitched together).',
    `TARGET PACING: ${plan.totalDurationSec} seconds total (${formatTimecode(plan.totalDurationSec)}) at ${plan.fps} fps across ${plan.sceneCount} seamless scenes. Suggested windows: ${timingSummary}.`,
    'MATCH USER LANGUAGE: Reply in the same language style as the user (English, Hindi, or Hinglish) while keeping the exact 6 numbered section headings clear.',
    'REAL LIBRARIES, SKILLS & ARCHITECTURE (MUST REFERENCE & USE):',
    '1. remotion-dev/remotion (main composition, Sequence/Series timeline, useCurrentFrame, interpolate, spring)',
    '2. remotion-dev/skills (/remotion-best-practices frame timing, layout choreography, spring physics)',
    '3. Liamrjohnston/remotion-motion-graphics-skill (zero-slop editorial palette, aspect-ratio pacing, disciplined typography)',
    '4. GovinduSasanka/opus-motion-library (reusable high-craft motion primitives and physics curves)',
    '5. lifeprompt-team/remotion-scenes (professional modular scene layouts and pacing templates)',
    '6. rough-stuff/rough (Rough.js organic hand-drawn editorial strokes, sketches, and tactile line boil)',
    '7. greensock/GSAP (timeline staggers, motion paths, morphing curves)',
    '8. motion-canvas/motion-canvas (programmatic vector explainers and procedural diagrams)',
    '9. @remotion/three (ThreeCanvas camera rig, Z-depth planes, volumetric light beams, atmospheric depth)',
    'MANDATORY ADVANCED TECHNIQUES & 12 PRINCIPLES OF ANIMATION:',
    '- Depth & Lighting: 4–6 plane multi-plane parallax, soft volumetric lighting + god rays, realistic contact shadows, atmospheric perspective + subtle fog, 3-plane depth-of-field bokeh particles, subtle filmic grain.',
    '- Motion & Camera: squash & stretch, anticipation & follow-through, overlapping secondary motion (hair/cloth/particles/props), arcs over straight lines, slow push-in, parallax drift, gentle orbit, micro camera breathing, spring-based easing with controlled overshoot.',
    '- Character & Detail (when characters appear): micro-expressions, subtle eye movement, grounded body language, soft rim glow on key focal elements, strict Character Consistency System (proportions, palette, line weight, silhouette locked across every scene).',
    'SPECIAL ENHANCEMENT SYSTEMS (MUST APPLY):',
    '1. Advanced Particle System (3-plane depth: far bokeh, mid dust/sparks, near motion streaks matching the mood)',
    '2. Kinetic Typography (word-by-word staggered spring entrances with organic underline accents — never static labels)',
    '3. Smart Transition System (radial bloom, morph, match-cut, whip, zoom-through — zero hard cuts)',
    '4. Character Consistency System (if characters exist, lock design sheet & proportions)',
    'SOUND DESIGN SYSTEM: include subtle ambient bed, soft whoosh/transition cues, emphasis foley/chimes when key elements or typography land, mood-based minimal music direction, and exact timing notes.',
    'DIRECTION CRAFT: rule of thirds, leading lines, intentional negative space, emotional rhythm, and visual hierarchy guiding the viewer’s eye in every shot.',
    'STRICT OUTPUT STRUCTURE (ALWAYS FOLLOW EXACTLY):',
    '1. Short Understanding',
    '2. Total Duration + Number of Scenes',
    '3. Overall Visual Style & Mood',
    '4. Scene-by-Scene Breakdown',
    '   For EVERY scene include these exact 7 bullets:',
    '   - Visual',
    '   - Camera',
    '   - Motion',
    '   - Lighting',
    '   - Particles',
    '   - Typography',
    '   - Sound',
    '5. Technical Notes (exact remotion-dev/remotion, GovinduSasanka/opus-motion-library, lifeprompt-team/remotion-scenes, and @remotion/three component/rig plan, FPS/resolution, easing presets, transition math, character lock tokens, particle count/seed strategy, audio stem mix)',
    '6. Final Summary',
    'BREVITY & COMPLETENESS: Keep every bullet vivid, specific, and tight (1–2 crisp sentences each) so ALL 6 numbered sections — including Section 6 (Final Summary) — always finish completely without running long or truncating. Be honest that actual MP4 rendering happens in a local Remotion project; present a complete, production-ready direction blueprint without fabricating fake video links.',
  ].join('\n');
}
