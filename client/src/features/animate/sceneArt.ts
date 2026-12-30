export type AnimateSceneTheme =
  | 'nature'
  | 'water_cycle'
  | 'space'
  | 'science'
  | 'ocean'
  | 'city'
  | 'story';

export type AnimateCameraMotion =
  | 'push_in'
  | 'pan_right'
  | 'pan_left'
  | 'pull_out';

const THEME_RULES: Array<{ theme: AnimateSceneTheme; re: RegExp }> = [
  {
    theme: 'water_cycle',
    re: /\b(?:water\s*cycle|rain\w*|evaporat\w*|condensat\w*|precipitat\w*|monsoon|cloud\w*|river\w*|storm\w*|weather|drizzle|paani|baarish)\b/i,
  },
  {
    theme: 'nature',
    re: /\b(?:photosynth\w*|plant\w*|tree\w*|forest\w*|leaf|leaves|chlorophyll|sunlight|flower\w*|seed\w*|garden\w*|oxygen|carbon\s*dioxide|eco\w*|biodiversity|season\w*|spring|autumn|jungle|ped|paudha)\b/i,
  },
  {
    theme: 'space',
    re: /\b(?:space|planet\w*|earth|moon|sun|solar|galaxy|star\w*|rocket\w*|orbit\w*|gravity|astronaut\w*|mars|cosmos|universe|comet\w*|eclipse|satellite\w*|nebula|antariksh)\b/i,
  },
  {
    theme: 'ocean',
    re: /\b(?:ocean\w*|sea|underwater|fish\w*|whale\w*|coral|dolphin\w*|marine|shark\w*|reef\w*|submarine|wave\w*|tide\w*|jellyfish|samundar)\b/i,
  },
  {
    theme: 'science',
    re: /\b(?:atom\w*|molecule\w*|dna|rna|cell\w*|mitosis|chemistry|lab|flask\w*|reaction\w*|electron\w*|proton\w*|neutron\w*|magnet\w*|electric\w*|circuit\w*|energy|physics|formula\w*|wave\s*motion|enzyme\w*|microscope|vigyan)\b/i,
  },
  {
    theme: 'city',
    re: /\b(?:city|traffic|car\w*|train\w*|bridge\w*|building\w*|skyscraper\w*|street\w*|urban|transport\w*|highway|metro|economy|business|market|startup|office|shehar)\b/i,
  },
];

export function detectSceneTheme(
  explicit: string | undefined,
  textHint: string,
): AnimateSceneTheme {
  const norm = (explicit ?? '').toLowerCase().trim();
  if (
    norm === 'nature' ||
    norm === 'water_cycle' ||
    norm === 'space' ||
    norm === 'science' ||
    norm === 'ocean' ||
    norm === 'city' ||
    norm === 'story'
  ) {
    return norm;
  }
  for (const rule of THEME_RULES) {
    if (rule.re.test(textHint)) return rule.theme;
  }
  return 'story';
}

export function pickCameraMotion(
  explicit: string | undefined,
  sceneIndex: number,
): AnimateCameraMotion {
  if (
    explicit === 'push_in' ||
    explicit === 'pan_right' ||
    explicit === 'pan_left' ||
    explicit === 'pull_out'
  ) {
    return explicit;
  }
  const cycle: AnimateCameraMotion[] = ['push_in', 'pan_right', 'pull_out', 'pan_left'];
  return cycle[sceneIndex % cycle.length];
}

function drawRoundedPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawBird(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  phase: number,
  color: string,
): void {
  const flap = Math.sin(phase) * 9;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-16, flap);
  ctx.quadraticCurveTo(-7, -10 - flap * 0.4, 0, 0);
  ctx.quadraticCurveTo(7, -10 - flap * 0.4, 16, flap);
  ctx.stroke();
  ctx.restore();
}

function drawSoftCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  fill: string,
  alpha = 0.9,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(-44, 8, 28, 0, Math.PI * 2);
  ctx.arc(-14, -10, 36, 0, Math.PI * 2);
  ctx.arc(24, -4, 32, 0, Math.PI * 2);
  ctx.arc(52, 10, 24, 0, Math.PI * 2);
  ctx.rect(-46, 8, 98, 28);
  ctx.fill();
  ctx.restore();
}

/**
 * Articulated hierarchical 2D character rig with breathing, blinking eyes,
 * head tilt, scarf wind physics, waving/pointing arm, and contact shadow.
 */
function drawAnimatedCharacter(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  scale: number,
  timeSec: number,
  options: {
    coatColor: string;
    accentColor: string;
    skinColor?: string;
    pose?: 'wave' | 'point' | 'walk' | 'idle';
    facing?: 1 | -1;
  },
): void {
  const skin = options.skinColor ?? '#F3C8A8';
  const facing = options.facing ?? 1;
  const pose = options.pose ?? 'point';
  const breath = Math.sin(timeSec * 2.4) * 2.2;
  const headBob = Math.sin(timeSec * 2.4 - 0.5) * 1.6;
  const blink = (timeSec % 3.8) > 3.66;
  const walkSwing = pose === 'walk' ? Math.sin(timeSec * 5.2) : 0;

  ctx.save();
  ctx.translate(baseX, baseY);
  ctx.scale(scale * facing, scale);

  // Ground contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 34, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, -48);
  ctx.lineTo(-10 + walkSwing * 14, -6);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(10, -48);
  ctx.lineTo(10 - walkSwing * 14, -6);
  ctx.stroke();

  // Shoes
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.ellipse(-8 + walkSwing * 14, -4, 11, 5.5, 0, 0, Math.PI * 2);
  ctx.ellipse(12 - walkSwing * 14, -4, 11, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Back arm
  ctx.save();
  ctx.translate(-14, -92 + breath);
  ctx.rotate(pose === 'walk' ? -walkSwing * 0.45 : 0.22 + Math.sin(timeSec * 1.8) * 0.08);
  ctx.strokeStyle = options.coatColor;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-14, 34);
  ctx.stroke();
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(-14, 36, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Flowing scarf (secondary wind physics)
  const scarfWave = Math.sin(timeSec * 3.8) * 8;
  ctx.fillStyle = options.accentColor;
  ctx.beginPath();
  ctx.moveTo(-6, -104 + breath);
  ctx.quadraticCurveTo(-34, -98 + breath + scarfWave * 0.5, -54, -84 + breath + scarfWave);
  ctx.quadraticCurveTo(-48, -74 + breath + scarfWave * 0.8, -10, -90 + breath);
  ctx.closePath();
  ctx.fill();

  // Torso jacket with subtle rim light
  const torsoGrad = ctx.createLinearGradient(-22, -108, 22, -46);
  torsoGrad.addColorStop(0, options.coatColor);
  torsoGrad.addColorStop(1, '#0F172A');
  ctx.fillStyle = torsoGrad;
  drawRoundedPath(ctx, -22, -104 + breath, 44, 62, 18);
  ctx.fill();
  ctx.strokeStyle = `${options.accentColor}66`;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Scarf collar
  ctx.fillStyle = options.accentColor;
  drawRoundedPath(ctx, -17, -108 + breath, 34, 13, 6);
  ctx.fill();

  // Front gesturing arm
  ctx.save();
  ctx.translate(16, -92 + breath);
  const armAngle =
    pose === 'wave'
      ? -1.25 + Math.sin(timeSec * 5.6) * 0.25
      : pose === 'point'
        ? -0.82 + Math.sin(timeSec * 1.9) * 0.08
        : pose === 'walk'
          ? walkSwing * 0.45
          : 0.16 + Math.sin(timeSec * 2) * 0.06;
  ctx.rotate(armAngle);
  ctx.strokeStyle = options.coatColor;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(30, 8);
  ctx.stroke();
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(32, 9, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Head
  ctx.save();
  ctx.translate(0, -134 + headBob);
  ctx.rotate(Math.sin(timeSec * 1.1) * 0.045);

  // Hair back volume
  ctx.fillStyle = '#1C1917';
  ctx.beginPath();
  ctx.arc(-2, -4, 25, 0, Math.PI * 2);
  ctx.fill();

  // Face
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(2, 0, 22, 0, Math.PI * 2);
  ctx.fill();

  // Hair top swoop
  ctx.fillStyle = '#1C1917';
  ctx.beginPath();
  ctx.arc(0, -6, 22, Math.PI * 0.92, Math.PI * 2.08);
  ctx.quadraticCurveTo(18, -14, 14, -10);
  ctx.quadraticCurveTo(2, -16, -21, -2);
  ctx.closePath();
  ctx.fill();

  // Subtle rim glow on face edge
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(2, 0, 21.5, -Math.PI * 0.4, Math.PI * 0.25);
  ctx.stroke();

  // Eyes (with blinking)
  ctx.fillStyle = '#0F172A';
  if (blink) {
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(4, -2);
    ctx.lineTo(10, -2);
    ctx.moveTo(14, -2);
    ctx.lineTo(19, -2);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(7, -2, 2.5, 0, Math.PI * 2);
    ctx.arc(16, -2, 2.5, 0, Math.PI * 2);
    ctx.fill();
    // Eye catchlight
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(7.8, -3, 0.9, 0, Math.PI * 2);
    ctx.arc(16.8, -3, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gentle warm smile
  ctx.strokeStyle = '#9A3412';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(11, 5, 5, 0.2, Math.PI - 0.2);
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}

function drawNatureScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  camX: number,
  sceneIndex: number,
  accent: string,
): void {
  // Golden morning / emerald sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  if (sceneIndex % 3 === 1) {
    sky.addColorStop(0, '#0C2B3D');
    sky.addColorStop(0.55, '#13545C');
    sky.addColorStop(1, '#1B4332');
  } else {
    sky.addColorStop(0, '#0D253F');
    sky.addColorStop(0.52, '#1E5B70');
    sky.addColorStop(0.84, '#3B8A72');
    sky.addColorStop(1, '#163526');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(-100, -60, w + 200, h + 120);

  // Sun with rotating corona rays
  const sunX = 760 - camX * 0.15;
  const sunY = 115;
  const sunHalo = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 220);
  sunHalo.addColorStop(0, '#FEF08A');
  sunHalo.addColorStop(0.28, 'rgba(253, 224, 71, 0.42)');
  sunHalo.addColorStop(1, 'transparent');
  ctx.fillStyle = sunHalo;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 220, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(sunX, sunY);
  ctx.rotate(t * 0.18);
  for (let i = 0; i < 12; i++) {
    ctx.rotate((Math.PI * 2) / 12);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
    ctx.beginPath();
    ctx.moveTo(-4, -58);
    ctx.lineTo(4, -58);
    ctx.lineTo(14, -125 - (i % 2) * 20);
    ctx.lineTo(-14, -125 - (i % 2) * 20);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.fillStyle = '#FEF9C3';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
  ctx.fill();

  // Drifting clouds (far parallax)
  drawSoftCloud(ctx, 180 + ((t * 14) % 1080) - 100 - camX * 0.22, 92, 0.9, '#E0F2FE', 0.55);
  drawSoftCloud(ctx, 560 + ((t * 9) % 1120) - 180 - camX * 0.18, 146, 0.7, '#BAE6FD', 0.42);

  // Far mountains
  ctx.fillStyle = '#184A52';
  ctx.beginPath();
  ctx.moveTo(-120, h);
  ctx.lineTo(-40 - camX * 0.3, 315);
  ctx.lineTo(170 - camX * 0.3, 225);
  ctx.lineTo(360 - camX * 0.3, 305);
  ctx.lineTo(580 - camX * 0.3, 200);
  ctx.lineTo(820 - camX * 0.3, 290);
  ctx.lineTo(w + 140, 245);
  ctx.lineTo(w + 140, h);
  ctx.closePath();
  ctx.fill();

  // Sun photon beams flowing toward the central living plant/tree
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const p = (t * 0.55 + i * 0.17) % 1;
    const px = sunX + (510 - sunX) * p + Math.sin(p * Math.PI * 2 + i) * 14;
    const py = sunY + (255 - sunY) * p;
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.85;
    ctx.fillStyle = '#FDE047';
    ctx.shadowColor = '#FDE047';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Rolling midground hill
  ctx.fillStyle = '#1E6146';
  ctx.beginPath();
  ctx.moveTo(-120, h);
  ctx.quadraticCurveTo(240 - camX * 0.65, 318, 520 - camX * 0.65, 376);
  ctx.quadraticCurveTo(790 - camX * 0.65, 336, w + 140, 396);
  ctx.lineTo(w + 140, h);
  ctx.closePath();
  ctx.fill();

  // Soil cross-section floor
  const soil = ctx.createLinearGradient(0, 412, 0, h);
  soil.addColorStop(0, '#14532D');
  soil.addColorStop(0.28, '#3F2D1D');
  soil.addColorStop(1, '#261A10');
  ctx.fillStyle = soil;
  ctx.fillRect(-120, 412, w + 240, h - 412 + 40);

  // Living animated tree / plant with roots & oxygen bubbles
  const treeX = 520 - camX * 0.9;
  const sway = Math.sin(t * 1.45) * 7;

  // Roots underground
  ctx.strokeStyle = '#785A3D';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(treeX, 422);
  ctx.quadraticCurveTo(treeX - 35, 456, treeX - 88, 492);
  ctx.moveTo(treeX, 422);
  ctx.quadraticCurveTo(treeX + 28, 462, treeX + 84, 496);
  ctx.moveTo(treeX - 4, 424);
  ctx.quadraticCurveTo(treeX - 6, 470, treeX - 24, 510);
  ctx.stroke();

  // Rising water particles inside roots -> trunk
  for (let i = 0; i < 6; i++) {
    const p = (t * 0.6 + i * 0.16) % 1;
    const wy = 492 - p * 185;
    const wx = treeX + Math.sin(p * 8 + i) * (p < 0.35 ? 28 : 5);
    ctx.fillStyle = '#38BDF8';
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.9;
    ctx.beginPath();
    ctx.arc(wx, wy, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Trunk
  ctx.fillStyle = '#6B4423';
  ctx.beginPath();
  ctx.moveTo(treeX - 20, 420);
  ctx.quadraticCurveTo(treeX - 10, 325, treeX - 12 + sway * 0.4, 240);
  ctx.lineTo(treeX + 12 + sway * 0.4, 240);
  ctx.quadraticCurveTo(treeX + 10, 325, treeX + 22, 420);
  ctx.closePath();
  ctx.fill();

  // Layered swaying foliage clusters
  const foliage = [
    { dx: -52, dy: 252, r: 58, c: '#15803D' },
    { dx: 54, dy: 258, r: 54, c: '#166534' },
    { dx: 0, dy: 196, r: 74, c: '#22C55E' },
    { dx: -26, dy: 214, r: 56, c: '#16A34A' },
    { dx: 28, dy: 210, r: 52, c: '#4ADE80' },
  ];
  for (const f of foliage) {
    ctx.fillStyle = f.c;
    ctx.beginPath();
    ctx.arc(treeX + f.dx + sway, f.dy, f.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rising glowing oxygen bubbles
  for (let i = 0; i < 8; i++) {
    const p = (t * 0.42 + i * 0.13) % 1;
    const bx = treeX - 75 + i * 22 + Math.sin(t * 2 + i) * 12;
    const by = 220 - p * 165;
    ctx.strokeStyle = '#BAE6FD';
    ctx.fillStyle = 'rgba(186, 230, 253, 0.25)';
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.85;
    ctx.beginPath();
    ctx.arc(bx, by, 5 + (i % 3) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Animated explorer/student watching & pointing at the tree
  drawAnimatedCharacter(ctx, 240 - camX, 424, 1.08, t, {
    coatColor: '#1E3A8A',
    accentColor: accent || '#38BDF8',
    pose: sceneIndex === 0 ? 'wave' : 'point',
    facing: 1,
  });

  // Flying birds
  drawBird(ctx, ((t * 58 + 120) % 1120) - 80, 128 + Math.sin(t * 2) * 14, 0.9, t * 7, '#F8FAFC');
  drawBird(ctx, ((t * 48 + 380) % 1120) - 80, 162 + Math.cos(t * 1.7) * 12, 0.65, t * 6.5 + 1.2, '#E2E8F0');
}

function drawWaterCycleScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  camX: number,
  sceneIndex: number,
  accent: string,
): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, sceneIndex === 1 ? '#0F172A' : '#0B2E4F');
  sky.addColorStop(0.55, sceneIndex === 1 ? '#334155' : '#1E6091');
  sky.addColorStop(1, '#164E63');
  ctx.fillStyle = sky;
  ctx.fillRect(-100, -60, w + 200, h + 120);

  // Warm sun positioned cleanly away from top-left title
  const sunX = 335 - camX * 0.15;
  const sunY = 112;
  const sGrad = ctx.createRadialGradient(sunX, sunY, 16, sunX, sunY, 180);
  sGrad.addColorStop(0, '#FEF08A');
  sGrad.addColorStop(0.32, 'rgba(251, 191, 36, 0.35)');
  sGrad.addColorStop(1, 'transparent');
  ctx.fillStyle = sGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 180, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FDE68A';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 38, 0, Math.PI * 2);
  ctx.fill();

  // Mountain range on the right for condensation & runoff
  ctx.fillStyle = '#1E3A3A';
  ctx.beginPath();
  ctx.moveTo(480 - camX * 0.5, 420);
  ctx.lineTo(660 - camX * 0.5, 225);
  ctx.lineTo(800 - camX * 0.5, 285);
  ctx.lineTo(940 - camX * 0.5, 195);
  ctx.lineTo(w + 150, 420);
  ctx.closePath();
  ctx.fill();

  // Snow caps
  ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.beginPath();
  ctx.moveTo(660 - camX * 0.5, 225);
  ctx.lineTo(626 - camX * 0.5, 266);
  ctx.lineTo(662 - camX * 0.5, 256);
  ctx.lineTo(695 - camX * 0.5, 270);
  ctx.closePath();
  ctx.fill();

  // Ocean with animated dual sine waves
  for (let layer = 0; layer < 2; layer++) {
    ctx.fillStyle = layer === 0 ? '#0369A1' : '#0284C7';
    ctx.beginPath();
    ctx.moveTo(-100, h);
    for (let x = -100; x <= w + 100; x += 24) {
      const y =
        405 +
        layer * 20 +
        Math.sin(x * 0.018 + t * (2.2 + layer * 0.9) + layer) * 8 +
        Math.cos(x * 0.009 - t * 1.4) * 5;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w + 100, h);
    ctx.closePath();
    ctx.fill();
  }

  // Rising evaporation vapor wisps
  ctx.save();
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.65)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const p = (t * 0.45 + i * 0.17) % 1;
    const baseX = 120 + i * 56 - camX * 0.3;
    const baseY = 390 - p * 220;
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.72;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY + 26);
    ctx.quadraticCurveTo(baseX + Math.sin(t * 3 + i) * 14, baseY + 10, baseX - Math.sin(t * 3 + i) * 8, baseY - 12);
    ctx.stroke();
  }
  ctx.restore();

  // Clouds growing & carrying moisture toward mountain
  const cloudX = 360 + Math.sin(t * 0.4) * 38 - camX * 0.25;
  drawSoftCloud(ctx, cloudX, 130, 1.15, '#E2E8F0', 0.9);
  drawSoftCloud(ctx, 690 + Math.cos(t * 0.35) * 26 - camX * 0.35, 118, 1.35, '#94A3B8', 0.95);

  // Falling angled rain over mountain
  ctx.save();
  ctx.strokeStyle = '#7DD3FC';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 24; i++) {
    const rx = 595 + (i % 8) * 30 - camX * 0.35;
    const p = (t * 1.45 + i * 0.19) % 1;
    const ry = 152 + p * 225;
    ctx.globalAlpha = 0.78 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 8, ry + 18);
    ctx.stroke();
  }
  ctx.restore();

  // Gentle rainbow arc on final scene
  if (sceneIndex >= 2) {
    const colors = ['#EF4444', '#F59E0B', '#FACC15', '#22C55E', '#38BDF8'];
    ctx.save();
    ctx.globalAlpha = 0.32;
    colors.forEach((c, idx) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(460, 408, 250 - idx * 8, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    });
    ctx.restore();
  }

  // Animated student character standing on grounded foreground rocky shore
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.moveTo(-100, h + 20);
  ctx.lineTo(-100, 444);
  ctx.quadraticCurveTo(180 - camX, 412, 315 - camX, 466);
  ctx.lineTo(350 - camX, h + 20);
  ctx.closePath();
  ctx.fill();
  drawAnimatedCharacter(ctx, 195 - camX, 434, 0.88, t, {
    coatColor: '#0E7490',
    accentColor: accent || '#38BDF8',
    pose: 'point',
    facing: 1,
  });
}

function drawSpaceScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  camX: number,
  sceneIndex: number,
  accent: string,
): void {
  const sky = ctx.createLinearGradient(0, 0, w, h);
  sky.addColorStop(0, '#030712');
  sky.addColorStop(0.5, '#0F172A');
  sky.addColorStop(1, '#1E1B4B');
  ctx.fillStyle = sky;
  ctx.fillRect(-100, -60, w + 200, h + 120);

  // Soft nebula clouds
  const neb1 = ctx.createRadialGradient(260 - camX * 0.12, 160, 20, 260 - camX * 0.12, 160, 290);
  neb1.addColorStop(0, 'rgba(99, 102, 241, 0.34)');
  neb1.addColorStop(1, 'transparent');
  ctx.fillStyle = neb1;
  ctx.fillRect(-80, -40, w + 160, h + 80);

  const neb2 = ctx.createRadialGradient(740 - camX * 0.16, 360, 20, 740 - camX * 0.16, 360, 260);
  neb2.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
  neb2.addColorStop(1, 'transparent');
  ctx.fillStyle = neb2;
  ctx.fillRect(-80, -40, w + 160, h + 80);

  // Organic pseudo-random parallax twinkling starfield
  const hash01 = (n: number) => {
    const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let i = 0; i < 80; i++) {
    const sx = hash01(i * 3.17 + 1.1) * (w + 120) - 60 - camX * (0.08 + (i % 3) * 0.06);
    const sy = hash01(i * 7.91 + 4.3) * h;
    const tw = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * (1.6 + (i % 4) * 0.55) + i * 1.3));
    ctx.globalAlpha = tw;
    ctx.fillStyle = i % 9 === 0 ? '#BAE6FD' : '#FFFFFF';
    ctx.beginPath();
    ctx.arc((sx + w + 180) % (w + 120) - 60, sy, 0.9 + hash01(i * 5.7) * 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Shooting comet
  const cometP = (t * 0.28 + sceneIndex * 0.3) % 1.4;
  if (cometP < 1) {
    const cx = 80 + cometP * 760;
    const cy = 60 + cometP * 180;
    const tail = ctx.createLinearGradient(cx, cy, cx - 130, cy - 32);
    tail.addColorStop(0, 'rgba(224,242,254,0.9)');
    tail.addColorStop(1, 'transparent');
    ctx.strokeStyle = tail;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - 130, cy - 32);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hero 3D-shaded planet with tilted rings
  const px = 610 - camX * 0.5;
  const py = 278 + Math.sin(t * 0.8) * 10;
  const pR = 112;

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-0.26);
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.ellipse(0, 0, 195, 42, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Planet atmosphere glow
  const atmo = ctx.createRadialGradient(px, py, pR * 0.8, px, py, pR * 1.4);
  atmo.addColorStop(0, `${accent}66`);
  atmo.addColorStop(1, 'transparent');
  ctx.fillStyle = atmo;
  ctx.beginPath();
  ctx.arc(px, py, pR * 1.4, 0, Math.PI * 2);
  ctx.fill();

  const pGrad = ctx.createRadialGradient(px - 38, py - 38, 12, px, py, pR);
  pGrad.addColorStop(0, '#7DD3FC');
  pGrad.addColorStop(0.5, '#2563EB');
  pGrad.addColorStop(1, '#0F172A');
  ctx.fillStyle = pGrad;
  ctx.beginPath();
  ctx.arc(px, py, pR, 0, Math.PI * 2);
  ctx.fill();

  // Rotating continent bands clipped to sphere
  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, pR, 0, Math.PI * 2);
  ctx.clip();
  const bandOff = (t * 20) % 240;
  ctx.fillStyle = 'rgba(52, 211, 153, 0.38)';
  ctx.beginPath();
  ctx.ellipse(px - 60 + bandOff, py - 18, 52, 28, 0.3, 0, Math.PI * 2);
  ctx.ellipse(px - 180 + bandOff, py + 32, 46, 22, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Front half of tilted ring
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-0.26);
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.62)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.ellipse(0, 0, 195, 42, 0, 0, Math.PI);
  ctx.stroke();
  ctx.restore();

  // Orbiting moon
  const moonAngle = t * 0.72;
  const mx = px + Math.cos(moonAngle) * 235;
  const my = py + Math.sin(moonAngle) * 68;
  ctx.fillStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.arc(mx, my, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(15,23,42,0.45)';
  ctx.beginPath();
  ctx.arc(mx + 6, my + 2, 16, 0, Math.PI * 2);
  ctx.fill();

  // Animated launching rocket with exhaust flame
  const rx = 250 - camX * 0.8 + Math.sin(t * 1.4) * 14;
  const ry = 290 + Math.cos(t * 1.8) * 16;
  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(0.45);
  // Flame
  const flameH = 38 + Math.sin(t * 28) * 12;
  const fGrad = ctx.createLinearGradient(0, 32, 0, 32 + flameH);
  fGrad.addColorStop(0, '#FEF08A');
  fGrad.addColorStop(0.5, '#F97316');
  fGrad.addColorStop(1, 'transparent');
  ctx.fillStyle = fGrad;
  ctx.beginPath();
  ctx.moveTo(-11, 30);
  ctx.lineTo(11, 30);
  ctx.lineTo(0, 32 + flameH);
  ctx.closePath();
  ctx.fill();
  // Fins
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.moveTo(-16, 12);
  ctx.lineTo(-30, 36);
  ctx.lineTo(-10, 28);
  ctx.closePath();
  ctx.moveTo(16, 12);
  ctx.lineTo(30, 36);
  ctx.lineTo(10, 28);
  ctx.closePath();
  ctx.fill();
  // Body
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.moveTo(0, -52);
  ctx.quadraticCurveTo(22, -16, 18, 30);
  ctx.lineTo(-18, 30);
  ctx.quadraticCurveTo(-22, -16, 0, -52);
  ctx.closePath();
  ctx.fill();
  // Nose cone
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.moveTo(0, -52);
  ctx.quadraticCurveTo(14, -30, 12, -22);
  ctx.lineTo(-12, -22);
  ctx.quadraticCurveTo(-14, -30, 0, -52);
  ctx.closePath();
  ctx.fill();
  // Porthole window
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.arc(0, -4, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function drawOceanScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  camX: number,
  _sceneIndex: number,
  _accent: string,
): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0EA5E9');
  bg.addColorStop(0.28, '#0369A1');
  bg.addColorStop(0.75, '#0C4A6E');
  bg.addColorStop(1, '#082F49');
  ctx.fillStyle = bg;
  ctx.fillRect(-100, -60, w + 200, h + 120);

  // Shimmering caustic light shafts
  for (let i = 0; i < 6; i++) {
    const x = 90 + i * 165 + Math.sin(t * 0.7 + i) * 35 - camX * 0.25;
    const g = ctx.createLinearGradient(x, 0, x - 60, h * 0.85);
    g.addColorStop(0, 'rgba(186, 230, 253, 0.28)');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 24, 0);
    ctx.lineTo(x + 28, 0);
    ctx.lineTo(x - 20, h * 0.85);
    ctx.lineTo(x - 110, h * 0.85);
    ctx.closePath();
    ctx.fill();
  }

  // Seabed sand dune
  ctx.fillStyle = '#0F3D5E';
  ctx.beginPath();
  ctx.moveTo(-100, h);
  ctx.quadraticCurveTo(300 - camX * 0.7, 425, 620 - camX * 0.7, 456);
  ctx.quadraticCurveTo(850 - camX * 0.7, 416, w + 120, 468);
  ctx.lineTo(w + 120, h);
  ctx.closePath();
  ctx.fill();

  // Swaying kelp strands
  const kelpXs = [110, 155, 760, 815, 860];
  kelpXs.forEach((kx, i) => {
    ctx.strokeStyle = i % 2 === 0 ? '#10B981' : '#059669';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const base = kx - camX * 0.9;
    ctx.moveTo(base, h);
    ctx.bezierCurveTo(
      base + Math.sin(t * 1.4 + i) * 24,
      h - 100,
      base - Math.cos(t * 1.2 + i) * 28,
      h - 200,
      base + Math.sin(t * 1.7 + i) * 20,
      h - (220 + (i % 2) * 55),
    );
    ctx.stroke();
  });

  // Animated swimming fish school
  const fish = [
    { x: 240, y: 205, s: 1.1, c: '#F59E0B', sp: 46 },
    { x: 540, y: 280, s: 0.85, c: '#FB7185', sp: 38 },
    { x: 410, y: 175, s: 0.7, c: '#FDE047', sp: 54 },
    { x: 680, y: 345, s: 1.0, c: '#38BDF8', sp: 32 },
  ];
  fish.forEach((f, idx) => {
    const fx = ((f.x + t * f.sp) % (w + 160)) - 80;
    const fy = f.y + Math.sin(t * 2 + idx * 1.5) * 14;
    const tail = Math.sin(t * 9 + idx) * 7;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.scale(f.s, f.s);
    ctx.fillStyle = f.c;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(-42, -13 + tail);
    ctx.lineTo(-42, 13 + tail);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(14, -3, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Rising bubbles
  for (let i = 0; i < 16; i++) {
    const p = (t * 0.35 + i * 0.14) % 1;
    const bx = ((i * 83) % w) + Math.sin(t * 2 + i) * 10;
    const by = h - p * (h + 20);
    ctx.strokeStyle = 'rgba(224,242,254,0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(bx, by, 3 + (i % 4) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawScienceScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  camX: number,
  _sceneIndex: number,
  accent: string,
): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0B1120');
  bg.addColorStop(1, '#1E1B4B');
  ctx.fillStyle = bg;
  ctx.fillRect(-100, -60, w + 200, h + 120);

  // Subtle laboratory grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x - (camX * 0.2) % 48, 0);
    ctx.lineTo(x - (camX * 0.2) % 48, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Lab desk surface
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(-100, 405, w + 200, h - 380);
  ctx.fillStyle = '#334155';
  ctx.fillRect(-100, 405, w + 200, 6);

  // Center glowing 3D atom with orbiting electrons
  const ax = 580 - camX * 0.6;
  const ay = 248 + Math.sin(t * 1.1) * 8;
  const glow = ctx.createRadialGradient(ax, ay, 8, ax, ay, 145);
  glow.addColorStop(0, `${accent}55`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(ax, ay, 145, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate((i * Math.PI) / 3 + t * 0.14);
    ctx.strokeStyle = `${accent}AA`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 128, 42, 0, 0, Math.PI * 2);
    ctx.stroke();

    const eAngle = t * (2.2 + i * 0.35) + i * 2.1;
    const ex = Math.cos(eAngle) * 128;
    const ey = Math.sin(eAngle) * 42;
    ctx.fillStyle = '#FEF08A';
    ctx.shadowColor = '#FEF08A';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(ex, ey, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.arc(ax, ay, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(ax + 6, ay - 4, 10, 0, Math.PI * 2);
  ctx.fill();

  // Bubbling chemistry flask on desk
  const fx = 790 - camX * 0.85;
  ctx.save();
  ctx.translate(fx, 405);
  ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.68)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-14, -96);
  ctx.lineTo(-14, -62);
  ctx.lineTo(-48, 0);
  ctx.lineTo(48, 0);
  ctx.lineTo(14, -62);
  ctx.lineTo(14, -96);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#22D3EE88';
  ctx.beginPath();
  ctx.moveTo(-29, -34);
  ctx.lineTo(-45, -2);
  ctx.lineTo(45, -2);
  ctx.lineTo(29, -34);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const p = (t * 0.8 + i * 0.22) % 1;
    ctx.fillStyle = '#BAE6FD';
    ctx.globalAlpha = 1 - p;
    ctx.beginPath();
    ctx.arc(Math.sin(t * 3 + i) * 14, -14 - p * 115, 3 + (i % 3) * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Scientist / student explaining the atom
  drawAnimatedCharacter(ctx, 250 - camX, 408, 1.05, t, {
    coatColor: '#E2E8F0',
    accentColor: accent || '#38BDF8',
    pose: 'point',
    facing: 1,
  });
}

function drawCityScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  camX: number,
  _sceneIndex: number,
  accent: string,
): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#090D1F');
  sky.addColorStop(0.55, '#1E1B4B');
  sky.addColorStop(1, '#3B1D5E');
  ctx.fillStyle = sky;
  ctx.fillRect(-100, -60, w + 200, h + 120);

  // Crescent moon
  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.arc(780 - camX * 0.1, 108, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0D1128';
  ctx.beginPath();
  ctx.arc(794 - camX * 0.1, 100, 30, 0, Math.PI * 2);
  ctx.fill();

  // Far buildings (parallax 0.35)
  const drawRow = (mult: number, baseColor: string, heights: number[], yBase: number, litAlpha: number) => {
    heights.forEach((bh, i) => {
      const bx = i * 96 - 40 - camX * mult;
      ctx.fillStyle = baseColor;
      ctx.fillRect(bx, yBase - bh, 82, bh + 60);
      ctx.fillStyle = `rgba(253, 224, 71, ${litAlpha})`;
      for (let wy = yBase - bh + 18; wy < yBase - 18; wy += 24) {
        for (let wx = bx + 14; wx < bx + 68; wx += 20) {
          if (((i * 7 + wy + wx) % 5) !== 0) {
            ctx.fillRect(wx, wy, 9, 12);
          }
        }
      }
    });
  };
  drawRow(0.32, '#111827', [180, 240, 150, 290, 210, 260, 175, 225, 275, 195, 230, 200], 415, 0.25);
  drawRow(0.6, '#0B1220', [120, 175, 145, 215, 160, 190, 130, 165, 205, 150, 180, 140], 432, 0.55);

  // Road
  ctx.fillStyle = '#111827';
  ctx.fillRect(-120, 428, w + 240, h - 410);
  ctx.fillStyle = '#475569';
  for (let i = 0; i < 16; i++) {
    const dx = ((i * 90 - t * 140) % (w + 180) + w + 180) % (w + 180) - 90;
    ctx.fillRect(dx, 476, 46, 5);
  }

  // Cruising car with headlight glow
  const carX = ((t * 155 + 100) % (w + 260)) - 130;
  ctx.save();
  ctx.translate(carX, 444);
  const beam = ctx.createLinearGradient(58, 0, 210, 12);
  beam.addColorStop(0, 'rgba(254, 240, 138, 0.42)');
  beam.addColorStop(1, 'transparent');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(58, -4);
  ctx.lineTo(210, -28);
  ctx.lineTo(210, 28);
  ctx.lineTo(58, 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = accent || '#38BDF8';
  drawRoundedPath(ctx, -56, -12, 114, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#E0F2FE';
  drawRoundedPath(ctx, -34, -30, 62, 22, 8);
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(-30, 16, 12, 0, Math.PI * 2);
  ctx.arc(32, 16, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStoryScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  camX: number,
  sceneIndex: number,
  accent: string,
): void {
  // Warm twilight illustrated horizon with character & floating glowing ideas
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0B132B');
  sky.addColorStop(0.55, '#1C2541');
  sky.addColorStop(1, '#3A506B');
  ctx.fillStyle = sky;
  ctx.fillRect(-100, -60, w + 200, h + 120);

  // Soft glowing moon / horizon orb
  const orbX = 720 - camX * 0.2;
  const orbY = 160;
  const orbHalo = ctx.createRadialGradient(orbX, orbY, 20, orbX, orbY, 220);
  orbHalo.addColorStop(0, `${accent}55`);
  orbHalo.addColorStop(1, 'transparent');
  ctx.fillStyle = orbHalo;
  ctx.beginPath();
  ctx.arc(orbX, orbY, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F8FAFC';
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(orbX, orbY, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Parallax hills & silhouettes
  ctx.fillStyle = '#152038';
  ctx.beginPath();
  ctx.moveTo(-120, h);
  ctx.quadraticCurveTo(220 - camX * 0.35, 300, 520 - camX * 0.35, 358);
  ctx.quadraticCurveTo(790 - camX * 0.35, 290, w + 120, 360);
  ctx.lineTo(w + 120, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#0D1526';
  ctx.beginPath();
  ctx.moveTo(-120, h);
  ctx.quadraticCurveTo(320 - camX * 0.7, 368, 660 - camX * 0.7, 420);
  ctx.quadraticCurveTo(880 - camX * 0.7, 385, w + 120, 428);
  ctx.lineTo(w + 120, h);
  ctx.closePath();
  ctx.fill();

  // Floating glowing lanterns drifting upward
  for (let i = 0; i < 6; i++) {
    const p = (t * 0.12 + i * 0.18) % 1;
    const lx = 430 + i * 82 + Math.sin(t * 1.1 + i) * 18 - camX * 0.45;
    const ly = 390 - p * 270;
    const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 28);
    lg.addColorStop(0, '#FEF08A');
    lg.addColorStop(0.5, 'rgba(251, 191, 36, 0.35)');
    lg.addColorStop(1, 'transparent');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lx, ly, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF9C3';
    drawRoundedPath(ctx, lx - 6, ly - 8, 12, 16, 4);
    ctx.fill();
  }

  // Animated main character gesturing toward the story lights
  drawAnimatedCharacter(ctx, 280 - camX, 430, 1.12, t, {
    coatColor: '#1E293B',
    accentColor: accent || '#38BDF8',
    pose: sceneIndex === 0 ? 'wave' : sceneIndex === 1 ? 'point' : 'idle',
    facing: 1,
  });

  // Flying birds in distance
  drawBird(ctx, ((t * 42 + 180) % 1080) - 60, 118 + Math.sin(t * 1.5) * 10, 0.75, t * 6, '#CBD5E1');
}

export function drawIllustratedWorld(
  ctx: CanvasRenderingContext2D,
  theme: AnimateSceneTheme,
  width: number,
  height: number,
  timeSec: number,
  camX: number,
  sceneIndex: number,
  accentColor: string,
): void {
  switch (theme) {
    case 'nature':
      drawNatureScene(ctx, width, height, timeSec, camX, sceneIndex, accentColor);
      break;
    case 'water_cycle':
      drawWaterCycleScene(ctx, width, height, timeSec, camX, sceneIndex, accentColor);
      break;
    case 'space':
      drawSpaceScene(ctx, width, height, timeSec, camX, sceneIndex, accentColor);
      break;
    case 'ocean':
      drawOceanScene(ctx, width, height, timeSec, camX, sceneIndex, accentColor);
      break;
    case 'science':
      drawScienceScene(ctx, width, height, timeSec, camX, sceneIndex, accentColor);
      break;
    case 'city':
      drawCityScene(ctx, width, height, timeSec, camX, sceneIndex, accentColor);
      break;
    case 'story':
    default:
      drawStoryScene(ctx, width, height, timeSec, camX, sceneIndex, accentColor);
      break;
  }
}
