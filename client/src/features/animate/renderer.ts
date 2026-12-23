import { ANIMATE_LOGICAL_HEIGHT, ANIMATE_LOGICAL_WIDTH } from './checks';
import type { AnimateEasing, AnimateElementSpec, AnimateSceneSpec, AnimateSpec } from './types';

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

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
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

function drawGrainOverlay(ctx: CanvasRenderingContext2D, width: number, height: number, seed: number): void {
  ctx.save();
  ctx.globalAlpha = 0.032;
  ctx.fillStyle = '#FFFFFF';
  let s = (Math.floor(seed * 997) + 13) % 233280;
  for (let i = 0; i < 200; i++) {
    s = (s * 9301 + 49297) % 233280;
    const x = (s / 233280) * width;
    s = (s * 9301 + 49297) % 233280;
    const y = (s / 233280) * height;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
}

function drawVolumetricGodRays(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentColor: string,
  timeSec: number,
): void {
  ctx.save();
  const sweep = Math.sin(timeSec * 0.35) * 48;
  for (let i = 0; i < 3; i++) {
    const startX = width * (0.28 + i * 0.24) + sweep * (0.6 + i * 0.25);
    const beamWidth = 110 + i * 38;
    const grad = ctx.createLinearGradient(startX, -40, startX - 180, height * 0.92);
    grad.addColorStop(0, `${accentColor}1E`);
    grad.addColorStop(0.55, `${accentColor}0A`);
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(startX - beamWidth * 0.35, -40);
    ctx.lineTo(startX + beamWidth * 0.35, -40);
    ctx.lineTo(startX - 180 + beamWidth, height);
    ctx.lineTo(startX - 180 - beamWidth * 0.6, height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawParallaxPlanes(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentColor: string,
  timeSec: number,
  sceneIndex: number,
): void {
  ctx.save();
  const layers = [
    { speed: 6, alpha: 0.045, radius: 220, yRatio: 0.88 },
    { speed: 12, alpha: 0.06, radius: 170, yRatio: 0.93 },
    { speed: 20, alpha: 0.07, radius: 120, yRatio: 0.98 },
  ];
  layers.forEach((layer, idx) => {
    const drift = Math.sin(timeSec * 0.4 + idx * 1.4 + sceneIndex) * layer.speed;
    ctx.globalAlpha = layer.alpha;
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.ellipse(
      width * (0.25 + idx * 0.28) + drift,
      height * layer.yRatio,
      layer.radius * 1.8,
      layer.radius * 0.45,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  });
  ctx.restore();
}

function drawAmbientParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentColor: string,
  timeSec: number,
  sceneIndex: number,
): void {
  ctx.save();
  const count = 24;
  for (let i = 0; i < count; i++) {
    const seed = (i + 1) * 91.7 + sceneIndex * 17.3;
    const baseX = ((seed * 37.9) % 1) * width;
    const baseY = ((seed * 53.1) % 1) * height;
    const speedY = 10 + (i % 5) * 4;
    const x = (baseX + Math.sin(timeSec * 0.5 + seed) * 22 + width) % width;
    const y = (baseY - timeSec * speedY + height * 4) % height;
    const size = 1.2 + (i % 3) * 0.9;
    const pulse = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(timeSec * 1.8 + seed));
    ctx.globalAlpha = pulse * 0.65;
    ctx.fillStyle = i % 4 === 0 ? accentColor : '#FFFFFF';
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawElement(
  ctx: CanvasRenderingContext2D,
  el: AnimateElementSpec,
  localTimeSec: number,
  sceneDurationSec: number,
): void {
  const delaySec = Math.max(0, (el.staggerMs || 0) / 1000);
  const enterDuration = 0.65;
  const elapsed = localTimeSec - delaySec;
  if (elapsed < 0) return;

  const rawProgress = clamp01(elapsed / enterDuration);

  // Subtle anticipation pullback on large moves before launching forward
  let eased = evaluateEasing(el.easing, rawProgress);
  if (el.anticipation && rawProgress < 0.22) {
    const a = rawProgress / 0.22;
    eased = -0.09 * Math.sin(a * Math.PI);
  }

  // Gentle settle hold & fade-out in final 0.35s of scene
  const exitFade =
    localTimeSec > sceneDurationSec - 0.35
      ? clamp01((sceneDurationSec - localTimeSec) / 0.35)
      : 1;
  const alpha = clamp01(rawProgress * 2.2) * exitFade;

  const fromX = el.fromX ?? el.x;
  const fromY = el.fromY ?? el.y;
  const x = fromX + (el.x - fromX) * eased;
  const y = fromY + (el.y - fromY) * eased;

  ctx.save();
  ctx.globalAlpha = alpha;

  if (el.kind === 'shape') {
    const cx = x + el.w / 2;
    const cy = y + el.h / 2;
    const radius = Math.min(el.w, el.h) / 2;

    // Soft grounded contact shadow for almost-3D depth
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(cx, y + el.h + 10, radius * 0.68, Math.max(6, radius * 0.14), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const grad = ctx.createRadialGradient(
      cx - radius * 0.28,
      cy - radius * 0.3,
      radius * 0.08,
      cx,
      cy,
      radius,
    );
    grad.addColorStop(0, el.color);
    grad.addColorStop(1, `${el.color}55`);

    // Subtle rim glow
    ctx.shadowColor = `${el.color}55`;
    ctx.shadowBlur = 18;

    if (el.shape === 'ring') {
      ctx.strokeStyle = el.color;
      ctx.lineWidth = Math.max(10, radius * 0.18);
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.78, 0, Math.PI * 2);
      ctx.stroke();
    } else if (el.shape === 'roundedRect') {
      ctx.fillStyle = grad;
      drawRoundedRect(ctx, x, y, el.w, el.h, 28);
      ctx.fill();
    } else {
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (el.kind === 'arrow') {
    ctx.strokeStyle = el.color;
    ctx.fillStyle = el.color;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y + el.h / 2);
    ctx.lineTo(x + el.w - 14, y + el.h / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + el.w, y + el.h / 2);
    ctx.lineTo(x + el.w - 16, y + el.h / 2 - 9);
    ctx.lineTo(x + el.w - 16, y + el.h / 2 + 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  const text = (el.text ?? '').trim();
  if (!text) {
    ctx.restore();
    return;
  }

  const fontSize = el.fontSize ?? (el.kind === 'headline' ? 40 : el.kind === 'badge' ? 14 : 21);
  if (el.kind === 'badge') {
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = `${el.color}24`;
    ctx.strokeStyle = `${el.color}70`;
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, x, y, el.w, el.h, el.h / 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = el.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + el.w / 2, y + el.h / 2 + 0.5, el.w - 16);
    ctx.restore();
    return;
  }

  ctx.fillStyle = el.color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `${el.kind === 'headline' ? 700 : 400} ${fontSize}px system-ui, -apple-system, sans-serif`;
  const lines = wrapLines(ctx, text, Math.max(40, el.w - 8));
  const lineHeight = fontSize * 1.28;
  lines.forEach((line, idx) => {
    const ly = y + idx * lineHeight;
    if (ly + fontSize <= y + el.h + 18) {
      ctx.fillText(line, x, ly);
    }
  });
  ctx.restore();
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

/**
 * Render an AnimateSpec at timestamp `timeSec` onto a 2D canvas context.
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
  const accent = scene.accentColor || '#38BDF8';
  const sceneProgress = clamp01(localTimeSec / Math.max(0.5, scene.durationSec));

  ctx.save();
  ctx.scale(width / ANIMATE_LOGICAL_WIDTH, height / ANIMATE_LOGICAL_HEIGHT);

  // Base backdrop + atmospheric depth gradient
  ctx.fillStyle = scene.backgroundColor || '#0F172A';
  ctx.fillRect(0, 0, ANIMATE_LOGICAL_WIDTH, ANIMATE_LOGICAL_HEIGHT);

  const glow = ctx.createRadialGradient(780, 120, 20, 780, 120, 560);
  glow.addColorStop(0, `${accent}2E`);
  glow.addColorStop(0.6, `${accent}0E`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, ANIMATE_LOGICAL_WIDTH, ANIMATE_LOGICAL_HEIGHT);

  // Multi-plane parallax depth silhouettes + volumetric god rays
  drawParallaxPlanes(ctx, ANIMATE_LOGICAL_WIDTH, ANIMATE_LOGICAL_HEIGHT, accent, timeSec, sceneIndex);
  drawVolumetricGodRays(ctx, ANIMATE_LOGICAL_WIDTH, ANIMATE_LOGICAL_HEIGHT, accent, timeSec);

  // Subtle cinematic camera push-in + gentle breathing drift
  const camZoom = 1 + sceneProgress * 0.032;
  const breatheX = Math.sin(timeSec * 0.65) * 4.5;
  const breatheY = Math.cos(timeSec * 0.45) * 2.5;
  ctx.save();
  ctx.translate(ANIMATE_LOGICAL_WIDTH / 2 + breatheX, ANIMATE_LOGICAL_HEIGHT / 2 + breatheY);
  ctx.scale(camZoom, camZoom);
  ctx.translate(-ANIMATE_LOGICAL_WIDTH / 2, -ANIMATE_LOGICAL_HEIGHT / 2);

  // Scene elements
  for (const el of scene.elements ?? []) {
    drawElement(ctx, el, localTimeSec, scene.durationSec);
  }
  ctx.restore();

  // Foreground atmospheric dust / spark particles
  drawAmbientParticles(ctx, ANIMATE_LOGICAL_WIDTH, ANIMATE_LOGICAL_HEIGHT, accent, timeSec, sceneIndex);

  // Subtle vignette + film grain
  const vignette = ctx.createRadialGradient(
    ANIMATE_LOGICAL_WIDTH / 2,
    ANIMATE_LOGICAL_HEIGHT / 2,
    260,
    ANIMATE_LOGICAL_WIDTH / 2,
    ANIMATE_LOGICAL_HEIGHT / 2,
    640,
  );
  vignette.addColorStop(0, 'transparent');
  vignette.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, ANIMATE_LOGICAL_WIDTH, ANIMATE_LOGICAL_HEIGHT);
  drawGrainOverlay(ctx, ANIMATE_LOGICAL_WIDTH, ANIMATE_LOGICAL_HEIGHT, Math.floor(timeSec * 12));

  // Subtle caption bar at bottom
  const narration = (scene.narration ?? '').trim();
  if (narration) {
    ctx.save();
    ctx.font = '500 18px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    drawRoundedRect(ctx, 56, 466, ANIMATE_LOGICAL_WIDTH - 112, 46, 23);
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(narration, ANIMATE_LOGICAL_WIDTH / 2, 489, ANIMATE_LOGICAL_WIDTH - 148);
    ctx.restore();
  }

  // Progress bar hairline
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
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  const ratios = [0.18, 0.5, 0.82];
  const frames: string[] = [];
  for (const r of ratios) {
    renderAnimateFrame(ctx, spec, totalSec * r, canvas.width, canvas.height);
    frames.push(canvas.toDataURL('image/png'));
  }

  // Release temporary draft canvas immediately
  canvas.width = 0;
  canvas.height = 0;
  return frames;
}
