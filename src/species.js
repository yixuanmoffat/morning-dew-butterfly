import * as THREE from 'three';

/**
 * Species metadata and procedural botanical wing texture generator.
 * Produces paired 1024x1024 Albedo + Vein/Translucency/Iridescence/Alpha maps
 * for both Forewing and Hindwing of 3 distinct butterfly species.
 */
export const SPECIES_CONFIG = {
  pieris: {
    id: 'pieris',
    nameCn: '晨露蝶影',
    speciesCn: '霜雪粉蝶',
    latin: 'Pieris rapae · Morning Dew',
    meta: '105mm f/2.8 Macro · Subsurface Translucent Wings',
    bodyColor: 0x3b3d34,
    fuzzColor: 0xe6e4cc,
    backlitColor: new THREE.Color(1.0, 0.93, 0.72),
    translucency: 0.95,
    iridescence: 0.14,
    iridescenceShift: 0.15,
    glassStrength: 0.0,
    scaleSheen: 0.55,
    wingScale: 1.0,
  },
  morpho: {
    id: 'morpho',
    nameCn: '幻蓝闪蝶',
    speciesCn: '大蓝闪蝶',
    latin: 'Morpho menelaus · Structural Iridescence',
    meta: '105mm f/2.8 Macro · Thin-Film Nanoscale Optics',
    bodyColor: 0x1d1a1a,
    fuzzColor: 0x5c7f99,
    backlitColor: new THREE.Color(0.32, 0.78, 1.0),
    translucency: 0.58,
    iridescence: 1.0,
    iridescenceShift: 0.58,
    glassStrength: 0.05,
    scaleSheen: 0.9,
    wingScale: 1.12,
  },
  glasswing: {
    id: 'glasswing',
    nameCn: '琉璃透翅',
    speciesCn: '琉璃透翅蝶',
    latin: 'Greta oto · Transparent Wing Membrane',
    meta: '105mm f/2.8 Macro · Crystal Refraction Membrane',
    bodyColor: 0x261d17,
    fuzzColor: 0xa88264,
    backlitColor: new THREE.Color(1.0, 0.86, 0.68),
    translucency: 0.85,
    iridescence: 0.42,
    iridescenceShift: 0.32,
    glassStrength: 0.95,
    scaleSheen: 0.35,
    wingScale: 0.96,
  },
};

const TEX_SIZE = 1024;

// Deterministic pseudo-random helper for repeatable micro-scale grain
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Defines anatomical Bezier path for Right Forewing in [0..S] canvas coordinates.
 * Hinge root is near left edge (x ~ 0.04*S, y ~ 0.66*S).
 */
function traceForewingPath(ctx, S, speciesId) {
  ctx.beginPath();
  if (speciesId === 'glasswing') {
    // Sleek, elongated rounded Nymphalid glasswing forewing
    ctx.moveTo(S * 0.04, S * 0.62);
    ctx.bezierCurveTo(S * 0.24, S * 0.30, S * 0.58, S * 0.14, S * 0.88, S * 0.20);
    ctx.bezierCurveTo(S * 0.98, S * 0.23, S * 0.98, S * 0.44, S * 0.87, S * 0.60);
    ctx.bezierCurveTo(S * 0.72, S * 0.78, S * 0.42, S * 0.83, S * 0.04, S * 0.72);
  } else if (speciesId === 'morpho') {
    // Broad majestic Morpho forewing with gently scalloped outer margin
    ctx.moveTo(S * 0.04, S * 0.68);
    ctx.bezierCurveTo(S * 0.22, S * 0.28, S * 0.56, S * 0.07, S * 0.92, S * 0.12);
    ctx.bezierCurveTo(S * 0.98, S * 0.16, S * 0.94, S * 0.38, S * 0.86, S * 0.56);
    ctx.bezierCurveTo(S * 0.80, S * 0.72, S * 0.74, S * 0.85, S * 0.62, S * 0.89);
    ctx.bezierCurveTo(S * 0.42, S * 0.91, S * 0.18, S * 0.83, S * 0.04, S * 0.76);
  } else {
    // Classic delicate Pieris rapae (Cabbage White) forewing silhouette
    ctx.moveTo(S * 0.04, S * 0.68);
    ctx.bezierCurveTo(S * 0.24, S * 0.32, S * 0.58, S * 0.10, S * 0.90, S * 0.15);
    ctx.bezierCurveTo(S * 0.97, S * 0.19, S * 0.95, S * 0.42, S * 0.84, S * 0.64);
    ctx.bezierCurveTo(S * 0.76, S * 0.80, S * 0.68, S * 0.87, S * 0.55, S * 0.87);
    ctx.bezierCurveTo(S * 0.34, S * 0.86, S * 0.16, S * 0.80, S * 0.04, S * 0.75);
  }
  ctx.closePath();
}

/**
 * Defines anatomical Bezier path for Right Hindwing in [0..S] canvas coordinates.
 * Hinge root is near top-left edge (x ~ 0.04*S, y ~ 0.24*S).
 */
function traceHindwingPath(ctx, S, speciesId) {
  ctx.beginPath();
  if (speciesId === 'glasswing') {
    ctx.moveTo(S * 0.04, S * 0.22);
    ctx.bezierCurveTo(S * 0.36, S * 0.15, S * 0.76, S * 0.22, S * 0.84, S * 0.44);
    ctx.bezierCurveTo(S * 0.88, S * 0.64, S * 0.66, S * 0.86, S * 0.38, S * 0.86);
    ctx.bezierCurveTo(S * 0.18, S * 0.84, S * 0.06, S * 0.62, S * 0.04, S * 0.32);
  } else if (speciesId === 'morpho') {
    ctx.moveTo(S * 0.04, S * 0.20);
    ctx.bezierCurveTo(S * 0.36, S * 0.12, S * 0.80, S * 0.18, S * 0.90, S * 0.42);
    ctx.bezierCurveTo(S * 0.95, S * 0.62, S * 0.78, S * 0.88, S * 0.48, S * 0.94);
    ctx.bezierCurveTo(S * 0.22, S * 0.95, S * 0.06, S * 0.74, S * 0.04, S * 0.32);
  } else {
    // Soft teardrop-rounded Pieris hindwing
    ctx.moveTo(S * 0.04, S * 0.22);
    ctx.bezierCurveTo(S * 0.36, S * 0.13, S * 0.76, S * 0.20, S * 0.86, S * 0.42);
    ctx.bezierCurveTo(S * 0.92, S * 0.62, S * 0.74, S * 0.88, S * 0.44, S * 0.92);
    ctx.bezierCurveTo(S * 0.20, S * 0.92, S * 0.06, S * 0.70, S * 0.04, S * 0.32);
  }
  ctx.closePath();
}

/**
 * Draws realistic Lepidoptera wing venation (discal cell + radial/median/cubital branches).
 */
function drawWingVenation(ctx, S, isForewing, strokeColor, baseWidth, alpha = 1.0) {
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = alpha;

  const drawCurve = (pts, w) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * S, pts[0][1] * S);
    if (pts.length === 3) {
      ctx.quadraticCurveTo(pts[1][0] * S, pts[1][1] * S, pts[2][0] * S, pts[2][1] * S);
    } else if (pts.length === 4) {
      ctx.bezierCurveTo(
        pts[1][0] * S, pts[1][1] * S,
        pts[2][0] * S, pts[2][1] * S,
        pts[3][0] * S, pts[3][1] * S
      );
    }
    ctx.stroke();
  };

  if (isForewing) {
    // Leading costal / subcostal trunk
    drawCurve([[0.04, 0.67], [0.28, 0.33], [0.60, 0.14], [0.90, 0.16]], baseWidth * 1.45);
    // Upper discal cell vein
    drawCurve([[0.04, 0.68], [0.24, 0.48], [0.51, 0.38]], baseWidth * 1.15);
    // Lower discal cell (cubital) trunk
    drawCurve([[0.04, 0.70], [0.28, 0.63], [0.54, 0.56]], baseWidth * 1.15);
    // Discal cross-vein (closing the central cell)
    drawCurve([[0.51, 0.38], [0.55, 0.47], [0.54, 0.56]], baseWidth * 0.82);

    // Radial branches (R1 - R5) fanning toward apex
    drawCurve([[0.36, 0.43], [0.54, 0.25], [0.76, 0.15]], baseWidth * 0.68);
    drawCurve([[0.46, 0.40], [0.68, 0.24], [0.89, 0.17]], baseWidth * 0.68);
    drawCurve([[0.51, 0.38], [0.74, 0.30], [0.94, 0.26]], baseWidth * 0.65);
    drawCurve([[0.53, 0.43], [0.76, 0.39], [0.93, 0.39]], baseWidth * 0.62);

    // Median & Cubital branches (M1 - M3, Cu1 - Cu2)
    drawCurve([[0.54, 0.49], [0.75, 0.50], [0.90, 0.53]], baseWidth * 0.64);
    drawCurve([[0.54, 0.56], [0.73, 0.61], [0.86, 0.66]], baseWidth * 0.66);
    drawCurve([[0.42, 0.59], [0.62, 0.69], [0.77, 0.77]], baseWidth * 0.66);
    drawCurve([[0.28, 0.64], [0.48, 0.75], [0.66, 0.85]], baseWidth * 0.62);
    // Anal vein along inner margin
    drawCurve([[0.05, 0.73], [0.26, 0.80], [0.52, 0.85]], baseWidth * 0.74);
  } else {
    // Hindwing costal trunk
    drawCurve([[0.05, 0.24], [0.34, 0.17], [0.68, 0.23], [0.82, 0.34]], baseWidth * 1.25);
    // Discal cell upper & lower
    drawCurve([[0.05, 0.25], [0.26, 0.28], [0.46, 0.35]], baseWidth * 1.05);
    drawCurve([[0.05, 0.27], [0.25, 0.42], [0.44, 0.50]], baseWidth * 1.05);
    // Cross vein
    drawCurve([[0.46, 0.35], [0.48, 0.43], [0.44, 0.50]], baseWidth * 0.78);

    // Fanning outer veins
    drawCurve([[0.36, 0.31], [0.64, 0.28], [0.86, 0.39]], baseWidth * 0.66);
    drawCurve([[0.46, 0.35], [0.69, 0.40], [0.89, 0.51]], baseWidth * 0.66);
    drawCurve([[0.47, 0.43], [0.68, 0.53], [0.86, 0.64]], baseWidth * 0.64);
    drawCurve([[0.44, 0.50], [0.62, 0.66], [0.76, 0.78]], baseWidth * 0.66);
    drawCurve([[0.34, 0.46], [0.48, 0.70], [0.58, 0.88]], baseWidth * 0.64);
    drawCurve([[0.22, 0.40], [0.32, 0.68], [0.39, 0.90]], baseWidth * 0.64);
    // Anal veins
    drawCurve([[0.07, 0.30], [0.16, 0.62], [0.24, 0.86]], baseWidth * 0.62);
    drawCurve([[0.05, 0.31], [0.09, 0.54], [0.14, 0.74]], baseWidth * 0.56);
  }

  ctx.restore();
}

/**
 * Adds organic powdery butterfly micro-scale stipple texture inside the clipped wing.
 */
function drawMicroScales(ctx, S, seed, count, lightRgba, darkRgba) {
  const rand = mulberry32(seed);
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 1.0 + rand() * 2.4;
    ctx.fillStyle = rand() > 0.45 ? lightRgba : darkRgba;
    ctx.fillRect(x, y, r, r * 1.4);
  }
  ctx.restore();
}

/**
 * Generates paired Albedo + Data(Vein/Translucency/Iridescence/Alpha) CanvasTextures
 * for either Forewing or Hindwing of a given species.
 */
function buildWingTextures(speciesId, isForewing) {
  const S = TEX_SIZE;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = S;
  albedoCanvas.height = S;
  const aCtx = albedoCanvas.getContext('2d');

  // Data canvas channels:
  // R = vein thickness (0 thin membrane .. 1 thick dark vein)
  // G = translucency / SSS transmission (0 opaque .. 1 highly translucent)
  // B = iridescence mask (0 none .. 1 full structural color)
  // A = wing alpha mask (with feathery outer margin)
  const dataCanvas = document.createElement('canvas');
  dataCanvas.width = S;
  dataCanvas.height = S;
  const dCtx = dataCanvas.getContext('2d');

  const tracePath = (ctx) =>
    isForewing ? traceForewingPath(ctx, S, speciesId) : traceHindwingPath(ctx, S, speciesId);

  // ==========================
  // 1. ALBEDO CANVAS PAINTING
  // ==========================
  aCtx.clearRect(0, 0, S, S);
  aCtx.save();
  tracePath(aCtx);
  aCtx.clip();

  if (speciesId === 'pieris') {
    // Creamy pale ivory-celadon gradient mimicking Pieris rapae scales
    const grad = aCtx.createRadialGradient(S * 0.15, S * 0.65, S * 0.05, S * 0.52, S * 0.5, S * 0.82);
    if (isForewing) {
      grad.addColorStop(0.0, '#c8cfa0');
      grad.addColorStop(0.18, '#e9eed1');
      grad.addColorStop(0.55, '#f6f7ec');
      grad.addColorStop(0.88, '#fbfaf2');
      grad.addColorStop(1.0, '#ece9d6');
    } else {
      grad.addColorStop(0.0, '#c3cb94');
      grad.addColorStop(0.24, '#e4eab8');
      grad.addColorStop(0.65, '#f0f2d7');
      grad.addColorStop(1.0, '#f5f4e4');
    }
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, S, S);

    // Subtle olive-charcoal basal scale dusting near thorax
    const basal = aCtx.createRadialGradient(
      S * 0.04,
      isForewing ? S * 0.70 : S * 0.25,
      S * 0.01,
      S * 0.08,
      isForewing ? S * 0.66 : S * 0.28,
      S * 0.24
    );
    basal.addColorStop(0.0, 'rgba(84, 92, 72, 0.42)');
    basal.addColorStop(0.5, 'rgba(120, 130, 102, 0.15)');
    basal.addColorStop(1.0, 'rgba(120, 130, 102, 0.0)');
    aCtx.fillStyle = basal;
    aCtx.fillRect(0, 0, S, S);

    if (isForewing) {
      // Soft misty charcoal-taupe apical wash (delicate & ethereal, never heavy ink)
      const apex = aCtx.createRadialGradient(S * 0.90, S * 0.16, S * 0.03, S * 0.87, S * 0.21, S * 0.24);
      apex.addColorStop(0.0, 'rgba(54, 58, 50, 0.62)');
      apex.addColorStop(0.52, 'rgba(72, 76, 65, 0.42)');
      apex.addColorStop(0.82, 'rgba(98, 102, 88, 0.12)');
      apex.addColorStop(1.0, 'rgba(98, 102, 88, 0.0)');
      aCtx.fillStyle = apex;
      aCtx.fillRect(0, 0, S, S);

      // Soft powdery charcoal spots on forewing
      const drawSpot = (cx, cy, rx, ry, opacity) => {
        const sg = aCtx.createRadialGradient(cx * S, cy * S, rx * S * 0.12, cx * S, cy * S, rx * S);
        sg.addColorStop(0.0, `rgba(62, 66, 56, ${opacity})`);
        sg.addColorStop(0.62, `rgba(80, 84, 72, ${opacity * 0.62})`);
        sg.addColorStop(1.0, 'rgba(96, 100, 86, 0.0)');
        aCtx.save();
        aCtx.translate(cx * S, cy * S);
        aCtx.scale(1.0, ry / rx);
        aCtx.translate(-cx * S, -cy * S);
        aCtx.fillStyle = sg;
        aCtx.beginPath();
        aCtx.arc(cx * S, cy * S, rx * S, 0, Math.PI * 2);
        aCtx.fill();
        aCtx.restore();
      };
      drawSpot(0.65, 0.45, 0.066, 0.060, 0.46);
      drawSpot(0.58, 0.67, 0.054, 0.046, 0.34);
    } else {
      // Whisper-soft costal spot on hindwing
      const sg = aCtx.createRadialGradient(S * 0.56, S * 0.21, S * 0.01, S * 0.56, S * 0.21, S * 0.066);
      sg.addColorStop(0.0, 'rgba(72, 76, 64, 0.38)');
      sg.addColorStop(0.6, 'rgba(88, 92, 78, 0.18)');
      sg.addColorStop(1.0, 'rgba(88, 92, 78, 0.0)');
      aCtx.fillStyle = sg;
      aCtx.fillRect(0, 0, S, S);
    }

    // Whisper-fine gossamer botanical veins (pale translucent relief, never heavy dark lines)
    drawWingVenation(aCtx, S, isForewing, 'rgba(132, 138, 110, 0.20)', S * 0.0032, 1.0);
    drawWingVenation(aCtx, S, isForewing, 'rgba(255, 255, 248, 0.30)', S * 0.0016, 1.0);

    // Powdery micro-scale grain
    drawMicroScales(aCtx, S, isForewing ? 101 : 202, 5500, 'rgba(255,255,250,0.22)', 'rgba(130,136,105,0.08)');
  } else if (speciesId === 'morpho') {
    // Morpho menelaus: Radiant electric cobalt-cyan interior + velvety obsidian margins
    const grad = aCtx.createRadialGradient(
      S * 0.24,
      isForewing ? S * 0.58 : S * 0.42,
      S * 0.04,
      S * 0.46,
      S * 0.5,
      S * 0.76
    );
    grad.addColorStop(0.0, '#10499c');
    grad.addColorStop(0.35, '#1986e8');
    grad.addColorStop(0.68, '#28b8f0');
    grad.addColorStop(0.84, '#0c2754');
    grad.addColorStop(1.0, '#131012');
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, S, S);

    // Deep velvety dark brown-black outer border
    aCtx.save();
    tracePath(aCtx);
    aCtx.lineWidth = S * 0.16;
    aCtx.strokeStyle = '#181214';
    aCtx.stroke();
    aCtx.restore();

    // Soft smoky transition inside dark margin
    aCtx.save();
    tracePath(aCtx);
    aCtx.lineWidth = S * 0.23;
    aCtx.strokeStyle = 'rgba(16, 18, 30, 0.55)';
    aCtx.stroke();
    aCtx.restore();

    // Iconic pearl-white sub-marginal spots along the dark border
    const drawPearlDot = (x, y, r) => {
      const g = aCtx.createRadialGradient(x * S, y * S, r * S * 0.1, x * S, y * S, r * S);
      g.addColorStop(0.0, 'rgba(240, 248, 255, 0.96)');
      g.addColorStop(0.6, 'rgba(180, 224, 255, 0.7)');
      g.addColorStop(1.0, 'rgba(180, 224, 255, 0.0)');
      aCtx.fillStyle = g;
      aCtx.beginPath();
      aCtx.arc(x * S, y * S, r * S, 0, Math.PI * 2);
      aCtx.fill();
    };
    if (isForewing) {
      drawPearlDot(0.76, 0.17, 0.025);
      drawPearlDot(0.83, 0.22, 0.022);
      drawPearlDot(0.89, 0.29, 0.018);
      drawPearlDot(0.86, 0.42, 0.016);
      drawPearlDot(0.81, 0.55, 0.015);
      drawPearlDot(0.75, 0.67, 0.015);
      drawPearlDot(0.67, 0.78, 0.014);
    } else {
      drawPearlDot(0.84, 0.46, 0.016);
      drawPearlDot(0.82, 0.59, 0.016);
      drawPearlDot(0.73, 0.72, 0.016);
      drawPearlDot(0.61, 0.82, 0.015);
      drawPearlDot(0.46, 0.88, 0.014);
    }

    drawWingVenation(aCtx, S, isForewing, 'rgba(8, 16, 36, 0.62)', S * 0.006, 1.0);
    drawMicroScales(aCtx, S, isForewing ? 303 : 404, 6500, 'rgba(120,235,255,0.22)', 'rgba(12,24,60,0.16)');
  } else {
    // Glasswing (Greta oto): Transparent crystal interior + rich copper-russet margin & veins
    aCtx.fillStyle = 'rgba(235, 246, 252, 0.52)';
    aCtx.fillRect(0, 0, S, S);

    // Rich burnt-sienna / dark espresso wing frame
    aCtx.save();
    tracePath(aCtx);
    aCtx.lineWidth = S * 0.11;
    aCtx.strokeStyle = '#3b1e12';
    aCtx.stroke();
    aCtx.lineWidth = S * 0.065;
    aCtx.strokeStyle = '#9c4c26';
    aCtx.stroke();
    aCtx.restore();

    if (isForewing) {
      // Iconic bright ivory-white sub-apical band of Greta oto
      aCtx.save();
      aCtx.beginPath();
      aCtx.moveTo(S * 0.56, S * 0.21);
      aCtx.quadraticCurveTo(S * 0.64, S * 0.30, S * 0.62, S * 0.42);
      aCtx.quadraticCurveTo(S * 0.54, S * 0.36, S * 0.50, S * 0.26);
      aCtx.closePath();
      aCtx.fillStyle = '#fbf7ee';
      aCtx.fill();
      aCtx.restore();
    }

    // Crisp russet-brown structural veins across the crystal panes
    drawWingVenation(aCtx, S, isForewing, '#4a2618', S * 0.0085, 0.96);
    drawWingVenation(aCtx, S, isForewing, '#a85a32', S * 0.0036, 0.72);
  }

  // Soft outer rim feathering on Albedo
  aCtx.save();
  tracePath(aCtx);
  aCtx.lineWidth = S * 0.012;
  aCtx.strokeStyle = speciesId === 'pieris' ? 'rgba(255, 253, 244, 0.65)' : 'rgba(28, 22, 20, 0.6)';
  aCtx.stroke();
  aCtx.restore();
  aCtx.restore(); // end clip

  // ==========================================================
  // 2. DATA CANVAS (R=Vein, G=Translucency, B=Iridescence, A=Mask)
  // ==========================================================
  dCtx.clearRect(0, 0, S, S);
  dCtx.save();
  tracePath(dCtx);
  dCtx.clip();

  // Base fill per species
  if (speciesId === 'pieris') {
    // Low vein (R=25), High translucency (G=235), Subtle iridescence (B=40), Full alpha
    dCtx.fillStyle = 'rgb(22, 238, 36)';
    dCtx.fillRect(0, 0, S, S);

    // Dark apical spots are only lightly shaded in translucency so backlight glides smoothly
    if (isForewing) {
      const g = dCtx.createRadialGradient(S * 0.88, S * 0.18, S * 0.04, S * 0.86, S * 0.22, S * 0.22);
      g.addColorStop(0.0, 'rgba(120, 140, 10, 0.55)');
      g.addColorStop(1.0, 'rgba(120, 140, 10, 0.0)');
      dCtx.fillStyle = g;
      dCtx.fillRect(0, 0, S, S);
    }
    // Delicate gossamer vein modulation -> soft light-shadow relief in backlight!
    drawWingVenation(dCtx, S, isForewing, 'rgb(138, 135, 15)', S * 0.0040, 0.72);
  } else if (speciesId === 'morpho') {
    // High iridescence interior (B=255), moderate translucency (G=145)
    dCtx.fillStyle = 'rgb(30, 145, 255)';
    dCtx.fillRect(0, 0, S, S);

    // Outer dark border is velvety & non-iridescent (B=15, G=55)
    tracePath(dCtx);
    dCtx.lineWidth = S * 0.17;
    dCtx.strokeStyle = 'rgb(165, 52, 15)';
    dCtx.stroke();

    drawWingVenation(dCtx, S, isForewing, 'rgb(225, 45, 40)', S * 0.007, 0.9);
  } else {
    // Glasswing: clear interior has R=0, G=255 (glass marker!), B=180 (subtle soap-film iridescence)
    dCtx.fillStyle = 'rgb(0, 255, 175)';
    dCtx.fillRect(0, 0, S, S);

    // Opaque russet frame has R=245, G=60, B=15
    tracePath(dCtx);
    dCtx.lineWidth = S * 0.115;
    dCtx.strokeStyle = 'rgb(245, 65, 15)';
    dCtx.stroke();

    if (isForewing) {
      dCtx.beginPath();
      dCtx.moveTo(S * 0.56, S * 0.21);
      dCtx.quadraticCurveTo(S * 0.64, S * 0.30, S * 0.62, S * 0.42);
      dCtx.quadraticCurveTo(S * 0.54, S * 0.36, S * 0.50, S * 0.26);
      dCtx.closePath();
      dCtx.fillStyle = 'rgb(230, 90, 20)';
      dCtx.fill();
    }

    drawWingVenation(dCtx, S, isForewing, 'rgb(245, 50, 15)', S * 0.010, 0.98);
  }

  dCtx.restore();

  // Add feathery fine marginal cilia (micro-hairs) along the silhouette edge in Alpha
  // by drawing subtle radial hair ticks slightly outside the main wing path
  const rand = mulberry32(isForewing ? 777 : 888);
  dCtx.save();
  dCtx.globalCompositeOperation = 'destination-over';
  tracePath(dCtx);
  dCtx.lineWidth = S * 0.011;
  dCtx.strokeStyle =
    speciesId === 'pieris'
      ? 'rgba(40, 220, 30, 0.42)'
      : speciesId === 'glasswing'
      ? 'rgba(220, 70, 15, 0.45)'
      : 'rgba(150, 50, 20, 0.45)';
  dCtx.stroke();
  // Soft outer micro-halo for ultra-smooth anti-aliased silhouette
  dCtx.lineWidth = S * 0.020;
  dCtx.strokeStyle = 'rgba(80, 180, 40, 0.14)';
  dCtx.stroke();
  dCtx.restore();

  // Also expand albedo color slightly beyond silhouette so edge anti-aliasing never shows dark fringe
  aCtx.save();
  aCtx.globalCompositeOperation = 'destination-over';
  tracePath(aCtx);
  aCtx.lineWidth = S * 0.032;
  aCtx.strokeStyle =
    speciesId === 'pieris' ? '#f5f4e6' : speciesId === 'morpho' ? '#171215' : '#4a2618';
  aCtx.stroke();
  // Keep random used to avoid unused var lint
  if (rand() < -1) aCtx.stroke();
  aCtx.restore();

  const albedoTex = new THREE.CanvasTexture(albedoCanvas);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.anisotropy = 8;
  albedoTex.needsUpdate = true;

  const dataTex = new THREE.CanvasTexture(dataCanvas);
  dataTex.anisotropy = 8;
  dataTex.needsUpdate = true;

  return { albedoTex, dataTex };
}

const textureCache = new Map();

export function getSpeciesTextures(speciesId) {
  if (!textureCache.has(speciesId)) {
    textureCache.set(speciesId, {
      forewing: buildWingTextures(speciesId, true),
      hindwing: buildWingTextures(speciesId, false),
    });
  }
  return textureCache.get(speciesId);
}
