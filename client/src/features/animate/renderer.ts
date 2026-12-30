import rough from 'roughjs';
import { ANIMATE_LOGICAL_HEIGHT, ANIMATE_LOGICAL_WIDTH } from './checks';
import {
  detectSceneTheme,
  drawIllustratedWorld,
  pickCameraMotion,
} from './sceneArt';
import type { AnimateEasing, AnimateSceneSpec, AnimateSpec } from './types';

function clamp01(t: number): number {
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

/** Easing functions with spring & overshoot support. */
export function evaluateEasing(easing: AnimateEasing, t: number): number {
  const x = clamp01(t);
  switch (easing) {
    case 'spring': {
      if (x === 0 || x === 1) return x;
      const c4 = (2 * Math.PI) / 3.4;
      return Math.pow(2, -9 * x) * Math.sin((x * 9 - 0.75) * c4) + 1;
    }
    case 'easeOutBack': {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    }
    case 'easeInOutCubic':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'easeOutQuart':
      return 1 - Math.pow(1 - x, 4);
    case 'easeOutCubic':
      return 1 - Math.pow(1 - x, 3);
    case 'linear':
    default:
      return x;
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

let cachedGrainCanvas: HTMLCanvasElement | null = null;

function getGrainPatternCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedGrainCanvas) return cachedGrainCanvas;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(128, 128);
  const d = img.data;
  let s = 1337;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const v = (s >>> 24) & 255;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 11;
  }
  g.putImageData(img, 0, 0);
  cachedGrainCanvas = c;
  return c;
}

/** Soft volumetric god-ray light shafts sweeping gently across the frame. */
function drawVolumetricGodRays(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentColor: string,
  timeSec: number,
  sceneIndex: number,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const rayCount = 3;
  for (let i = 0; i < rayCount; i++) {
    const sweep = Math.sin(timeSec * 0.28 + i * 2.1 + sceneIndex) * 48;
    const xTop = width * (0.22 + i * 0.26) + sweep;
    const spread = 110 + i * 32;
    const grad = ctx.createLinearGradient(xTop, -30, xTop + 140, height * 0.92);
    grad.addColorStop(0, i === 1 ? `${accentColor}19` : 'rgba(255,255,255,0.065)');
    grad.addColorStop(0.55, i === 1 ? `${accentColor}08` : 'rgba(255,255,255,0.02)');
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(xTop - 36, -30);
    ctx.lineTo(xTop + 36, -30);
    ctx.lineTo(xTop + 165 + spread, height);
    ctx.lineTo(xTop + 30 - spread * 0.4, height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** 3-plane parallax bokeh & atmospheric particle system (far soft, mid crisp, near streaks). */
function drawDepthParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentColor: string,
  timeSec: number,
  sceneIndex: number,
): void {
  ctx.save();

  // Far bokeh discs (slow, large, ultra-soft depth)
  for (let i = 0; i < 6; i++) {
    const seed = (i + 1) * 143.3 + sceneIndex * 29.1;
    const baseX = ((seed * 19.7) % 1) * width;
    const baseY = ((seed * 41.3) % 1) * height;
    const x = (baseX + Math.sin(timeSec * 0.25 + seed) * 34 + width) % width;
    const y = (baseY - timeSec * (4 + (i % 3) * 2) + height * 4) % height;
    const radius = 14 + (i % 3) * 11;
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, i % 2 === 0 ? `${accentColor}26` : 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mid glowing dust motes
  for (let i = 0; i < 18; i++) {
    const seed = (i + 1) * 91.7 + sceneIndex * 17.3;
    const baseX = ((seed * 37.9) % 1) * width;
    const baseY = ((seed * 53.1) % 1) * height;
    const speedY = 12 + (i % 4) * 5;
    const x = (baseX + Math.sin(timeSec * 0.55 + seed) * 26 + width) % width;
    const y = (baseY - timeSec * speedY + height * 4) % height;
    const size = 1.4 + (i % 3) * 1.1;
    const pulse = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(timeSec * 1.9 + seed));
    ctx.globalAlpha = pulse * 0.75;
    ctx.fillStyle = i % 3 === 0 ? accentColor : '#FFFFFF';
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }

  // Near fast subtle diagonal parallax streaks
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const seed = (i + 1) * 71.9 + sceneIndex * 41;
    const x = (((seed * 23.1) % 1) * width - timeSec * 48 + width * 8) % width;
    const y = (((seed * 67.3) % 1) * height + timeSec * 22) % height;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 12, y - 4);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Hand-crafted editorial Rough.js line accents (organic title underline + subtle corner frame marks)
 * using deterministic seed + gentle 4fps hand-drawn boil for a studio motion-graphics look.
 */
function drawRoughEditorialAccents(
  ctx: CanvasRenderingContext2D,
  accentColor: string,
  titleEndX: number,
  underlineY: number,
  enterProgress: number,
  sceneIndex: number,
  timeSec: number,
): void {
  const canvas = ctx.canvas;
  if (!canvas || typeof document === 'undefined') return;
  try {
    const rc = rough.canvas(canvas);
    const boilSeed = 100 + sceneIndex * 31 + (Math.floor(timeSec * 4) % 3);
    const lineLen = Math.max(40, Math.min(240, titleEndX * evaluateEasing('easeOutCubic', enterProgress)));
    rc.line(28, underlineY, 28 + lineLen, underlineY + 1, {
      stroke: accentColor,
      strokeWidth: 2.6,
      roughness: 1.35,
      bowing: 1.6,
      seed: boilSeed,
    });

    // Subtle handcrafted top-right editorial bracket mark
    const bx = ANIMATE_LOGICAL_WIDTH - 46;
    const by = 28;
    rc.linearPath(
      [
        [bx - 16, by],
        [bx, by],
        [bx, by + 16],
      ],
      {
        stroke: 'rgba(255,255,255,0.28)',
        strokeWidth: 1.4,
        roughness: 1.1,
        seed: boilSeed + 7,
      },
    );
  } catch {
    // Graceful fallback if roughjs cannot bind custom mock canvas in headless tests
  }
}

/** Word-by-word spring staggered kinetic headline reveal. */
function drawKineticHeadline(
  ctx: CanvasRenderingContext2D,
  titleText: string,
  x: number,
  y: number,
  localTimeSec: number,
  maxWidth: number,
): number {
  const words = titleText.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;

  ctx.font = '700 25px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const totalNaturalW = ctx.measureText(titleText).width;
  const scaleX = totalNaturalW > maxWidth ? maxWidth / totalNaturalW : 1;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX, 1);

  let cursorX = 0;
  const spaceW = ctx.measureText(' ').width;
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const startDelay = i * 0.085;
    const t = clamp01((localTimeSec - startDelay) / 0.42);
    const springT = evaluateEasing('spring', t);
    const offsetY = (1 - springT) * 18;
    const alpha = clamp01(t * 1.6);

    ctx.save();
    ctx.globalAlpha = ctx.globalAlpha * alpha;
    ctx.shadowColor = 'rgba(0,0,0,0.68)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(word, cursorX, offsetY);
    ctx.restore();

    cursorX += ctx.measureText(word).width + spaceW;
  }

  ctx.restore();
  return Math.min(maxWidth, cursorX * scaleX);
}

function getSceneHeadline(scene: AnimateSceneSpec, fallbackTitle: string): string {
  if (scene.title && scene.title.trim()) return scene.title.trim();
  const headlineEl = (scene.elements ?? []).find((e) => e.kind === 'headline' && e.text?.trim());
  if (headlineEl?.text) return headlineEl.text.trim();
  return fallbackTitle.trim();
}

export function locateSceneAtTime(
  spec: AnimateSpec,
  timeSec: number,
): { scene: AnimateSceneSpec; sceneIndex: number; localTimeSec: number; totalSec: number } {
  const totalSec = Math.max(
    1,
    spec.scenes.reduce((acc, s) => acc + Math.max(0.5, s.durationSec), 0),
  );
  const clamped = Math.max(0, Math.min(totalSec, timeSec));
  let cursor = 0;

  for (let i = 0; i < spec.scenes.length; i++) {
    const scene = spec.scenes[i];
    const dur = Math.max(0.5, scene.durationSec);
    if (clamped <= cursor + dur || i === spec.scenes.length - 1) {
      return {
        scene,
        sceneIndex: i,
        localTimeSec: Math.max(0, clamped - cursor),
        totalSec,
      };
    }
    cursor += dur;
  }

  const lastIdx = Math.max(0, spec.scenes.length - 1);
  return {
    scene: spec.scenes[lastIdx],
    sceneIndex: lastIdx,
    localTimeSec: 0,
    totalSec,
  };
}

function drawSingleSceneWorld(
  ctx: CanvasRenderingContext2D,
  spec: AnimateSpec,
  scene: AnimateSceneSpec,
  sceneIndex: number,
  localTimeSec: number,
  globalTimeSec: number,
): void {
  const accent = scene.accentColor || '#38BDF8';
  const dur = Math.max(0.5, scene.durationSec);
  const progress = clamp01(localTimeSec / dur);
  const easedP = evaluateEasing('easeInOutCubic', progress);

  const hintText = [
    spec.title,
    scene.title,
    scene.narration,
    ...(scene.elements ?? []).map((e) => e.text ?? ''),
  ].join(' ');

  const theme = detectSceneTheme(scene.sceneTheme, hintText);
  const cameraMotion = pickCameraMotion(scene.cameraMotion, sceneIndex);

  // Smooth virtual camera transform with subtle organic camera breathing
  const breathe = Math.sin(globalTimeSec * 0.9) * 0.004;
  let camZoom = 1.02 + breathe;
  let camX = 0;
  let camY = 0;
  if (cameraMotion === 'push_in') {
    camZoom = 1.0 + easedP * 0.095 + breathe;
    camX = easedP * 30;
    camY = Math.sin(globalTimeSec * 0.45) * 3.5;
  } else if (cameraMotion === 'pull_out') {
    camZoom = 1.10 - easedP * 0.08 + breathe;
    camX = (1 - easedP) * 28;
    camY = Math.cos(globalTimeSec * 0.4) * 3.5;
  } else if (cameraMotion === 'pan_right') {
    camZoom = 1.05 + breathe;
    camX = -26 + easedP * 58;
    camY = Math.sin(globalTimeSec * 0.5) * 3;
  } else {
    camZoom = 1.05 + breathe;
    camX = 32 - easedP * 58;
    camY = Math.cos(globalTimeSec * 0.5) * 3;
  }

  ctx.save();
  ctx.translate(ANIMATE_LOGICAL_WIDTH / 2, ANIMATE_LOGICAL_HEIGHT / 2 + camY);
  ctx.scale(camZoom, camZoom);
  ctx.translate(-ANIMATE_LOGICAL_WIDTH / 2, -ANIMATE_LOGICAL_HEIGHT / 2);

  drawIllustratedWorld(
    ctx,
    theme,
    ANIMATE_LOGICAL_WIDTH,
    ANIMATE_LOGICAL_HEIGHT,
    globalTimeSec,
    camX,
    sceneIndex,
    accent,
  );
  ctx.restore();

  // Volumetric god-ray light shafts + 3-plane depth bokeh particles
  drawVolumetricGodRays(ctx, ANIMATE_LOGICAL_WIDTH, ANIMATE_LOGICAL_HEIGHT, accent, globalTimeSec, sceneIndex);
  drawDepthParticles(ctx, ANIMATE_LOGICAL_WIDTH, ANIMATE_LOGICAL_HEIGHT, accent, globalTimeSec, sceneIndex);

  // Subtle corner storytelling chip + kinetic word-staggered title + Rough.js underline
  const enterAlpha = clamp01(localTimeSec / 0.45);
  const exitAlpha = localTimeSec > dur - 0.35 ? clamp01((dur - localTimeSec) / 0.35) : 1;
  const uiAlpha = enterAlpha * exitAlpha;
  const titleText = getSceneHeadline(scene, spec.title).slice(0, 44);
  const slideY = (1 - evaluateEasing('easeOutCubic', enterAlpha)) * 12;

  ctx.save();
  ctx.globalAlpha = uiAlpha;

  // Subtle soft corner scrim guarantees razor-sharp title legibility even over bright sun/clouds
  const titleScrim = ctx.createRadialGradient(130, 52, 20, 130, 52, 270);
  titleScrim.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
  titleScrim.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = titleScrim;
  ctx.fillRect(0, 0, 440, 145);

  const badgeText = `SCENE ${sceneIndex + 1} / ${spec.scenes.length}`;
  ctx.font = '700 12px system-ui, -apple-system, sans-serif';
  const badgeW = Math.max(98, ctx.measureText(badgeText).width + 24);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.50)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, 28, 24 + slideY, badgeW, 28, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, 28 + badgeW / 2, 38.5 + slideY);

  if (titleText) {
    const measuredW = drawKineticHeadline(ctx, titleText, 28, 60 + slideY, localTimeSec, 480);
    drawRoughEditorialAccents(ctx, accent, measuredW, 93 + slideY, enterAlpha, sceneIndex, globalTimeSec);
  }

  ctx.restore();
}

/**
 * Render an AnimateSpec at timestamp `timeSec` onto a 2D canvas context
 * with multi-plane illustrated worlds, volumetric god rays, Rough.js organic
 * editorial accents, kinetic word-staggered titles, and smart bloom transitions.
 */
export function renderAnimateFrame(
  ctx: CanvasRenderingContext2D,
  spec: AnimateSpec,
  timeSec: number,
  width: number = ANIMATE_LOGICAL_WIDTH,
  height: number = ANIMATE_LOGICAL_HEIGHT,
): void {
  if (!spec.scenes.length) return;
  const { scene, sceneIndex, localTimeSec, totalSec } = locateSceneAtTime(spec, timeSec);

  ctx.save();
  ctx.scale(width / ANIMATE_LOGICAL_WIDTH, height / ANIMATE_LOGICAL_HEIGHT);

  // Smart zoom-crossfade + soft directional light bloom transition between scenes
  const transitionDur = 0.52;
  if (sceneIndex > 0 && localTimeSec < transitionDur) {
    const prevScene = spec.scenes[sceneIndex - 1];
    const p = evaluateEasing('easeInOutCubic', localTimeSec / transitionDur);

    ctx.save();
    ctx.translate(ANIMATE_LOGICAL_WIDTH / 2, ANIMATE_LOGICAL_HEIGHT / 2);
    const outScale = 1 + p * 0.055;
    ctx.scale(outScale, outScale);
    ctx.translate(-ANIMATE_LOGICAL_WIDTH / 2, -ANIMATE_LOGICAL_HEIGHT / 2);
    drawSingleSceneWorld(ctx, spec, prevScene, sceneIndex - 1, prevScene.durationSec, timeSec);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = p;
    ctx.translate(ANIMATE_LOGICAL_WIDTH / 2, ANIMATE_LOGICAL_HEIGHT / 2);
    const inScale = 1.06 - p * 0.06;
    ctx.scale(inScale, inScale);
    ctx.translate(-ANIMATE_LOGICAL_WIDTH / 2, -ANIMATE_LOGICAL_HEIGHT / 2);
    drawSingleSceneWorld(ctx, spec, scene, sceneIndex, localTimeSec, timeSec);
    ctx.restore();

    // Soft transition bloom flash peak at midpoint
    const bloomPeak = Math.sin(p * Math.PI) * 0.14;
    if (bloomPeak > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 255, 255, ${bloomPeak.toFixed(3)})`;
      ctx.fillRect(0, 0, ANIMATE_LOGICAL_WIDTH, ANIMATE_LOGICAL_HEIGHT);
      ctx.restore();
    }
  } else {
    drawSingleSceneWorld(ctx, spec, scene, sceneIndex, localTimeSec, timeSec);
  }

  // Subtle cinematic edge vignette
  const vignette = ctx.createRadialGradient(
    ANIMATE_LOGICAL_WIDTH / 2,
    ANIMATE_LOGICAL_HEIGHT / 2,
    275,
    ANIMATE_LOGICAL_WIDTH / 2,
    ANIMATE_LOGICAL_HEIGHT / 2,
    625,
  );
  vignette.addColorStop(0, 'transparent');
  vignette.addColorStop(1, 'rgba(0,0,0,0.36)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, ANIMATE_LOGICAL_WIDTH, ANIMATE_LOGICAL_HEIGHT);

  // Ultra-fast cached film grain overlay
  const grain = getGrainPatternCanvas();
  if (grain) {
    const pattern = ctx.createPattern(grain, 'repeat');
    if (pattern) {
      ctx.save();
      const ox = (Math.floor(timeSec * 12) * 37) % 128;
      const oy = (Math.floor(timeSec * 12) * 53) % 128;
      ctx.translate(-ox, -oy);
      ctx.fillStyle = pattern;
      ctx.fillRect(ox, oy, ANIMATE_LOGICAL_WIDTH, ANIMATE_LOGICAL_HEIGHT);
      ctx.restore();
    }
  }

  // Compact bottom caption strip (crisp, never dominates the frame)
  const narration = (scene.narration ?? '').trim();
  if (narration) {
    ctx.save();
    ctx.font = '500 16px system-ui, -apple-system, sans-serif';
    const textW = Math.min(ANIMATE_LOGICAL_WIDTH - 120, ctx.measureText(narration).width + 40);
    const pillX = (ANIMATE_LOGICAL_WIDTH - textW) / 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, pillX, 478, textW, 38, 19);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(narration, ANIMATE_LOGICAL_WIDTH / 2, 497.5, textW - 26);
    ctx.restore();
  }

  // Thin progress bar at bottom edge
  const pct = Math.max(0, Math.min(1, timeSec / totalSec));
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, ANIMATE_LOGICAL_HEIGHT - 4, ANIMATE_LOGICAL_WIDTH, 4);
  ctx.fillStyle = scene.accentColor || '#38BDF8';
  ctx.fillRect(0, ANIMATE_LOGICAL_HEIGHT - 4, ANIMATE_LOGICAL_WIDTH * pct, 4);

  ctx.restore();
}

/**
 * Render 3 preview PNG frames (opening 18%, middle 50%, closing 82%) for
 * vision rubric scoring. Temporary canvas is discarded immediately afterward.
 */
export function renderThreePreviewFrames(spec: AnimateSpec): string[] {
  if (typeof document === 'undefined') return [];
  const totalSec = Math.max(
    1,
    spec.scenes.reduce((acc, s) => acc + Math.max(0.5, s.durationSec), 0),
  );
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 270;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  const ratios = [0.18, 0.5, 0.82];
  const frames: string[] = [];
  for (const r of ratios) {
    renderAnimateFrame(ctx, spec, totalSec * r, canvas.width, canvas.height);
    frames.push(canvas.toDataURL('image/png'));
  }

  canvas.width = 0;
  canvas.height = 0;
  return frames;
}
