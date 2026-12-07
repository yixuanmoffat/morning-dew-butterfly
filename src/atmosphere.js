import * as THREE from 'three';

/**
 * 4 curated living atmosphere stops along timeline t in [0, 1].
 * Smoothly interpolated for continuous scrubbing or preset transitions.
 */
export const ATMOSPHERE_STOPS = [
  {
    id: 'dawn',
    t: 0.0,
    label: '晨雾微凉',
    zenith: new THREE.Color('#1a252c'),
    mid: new THREE.Color('#3b4e57'),
    horizon: new THREE.Color('#7a8e96'),
    ground: new THREE.Color('#141d1c'),
    sunColor: new THREE.Color('#e6eff7'),
    ambientColor: new THREE.Color('#6a808a'),
    bokehColor: new THREE.Color('#e2f2f8'),
    sunAzimuth: -2.42,
    sunElevation: 0.20,
    sunIntensity: 0.88,
    sunGlare: 0.45,
    fireflyMix: 0.0,
  },
  {
    id: 'meadow',
    t: 0.34,
    label: '翠影初光',
    zenith: new THREE.Color('#16260f'),
    mid: new THREE.Color('#334d1d'),
    horizon: new THREE.Color('#8ba34d'),
    ground: new THREE.Color('#111c0a'),
    sunColor: new THREE.Color('#fff5d4'),
    ambientColor: new THREE.Color('#5a7342'),
    bokehColor: new THREE.Color('#edf7c8'),
    sunAzimuth: -2.75,
    sunElevation: 0.25,
    sunIntensity: 1.06,
    sunGlare: 0.65,
    fireflyMix: 0.0,
  },
  {
    id: 'sunrise',
    t: 0.68,
    label: '暖金逆光',
    zenith: new THREE.Color('#1b180e'),
    mid: new THREE.Color('#473d22'),
    horizon: new THREE.Color('#b59452'),
    ground: new THREE.Color('#161209'),
    sunColor: new THREE.Color('#ffda91'),
    ambientColor: new THREE.Color('#70603e'),
    bokehColor: new THREE.Color('#ffebc0'),
    sunAzimuth: -2.96,
    sunElevation: 0.14,
    sunIntensity: 1.18,
    sunGlare: 0.95,
    fireflyMix: 0.0,
  },
  {
    id: 'twilight',
    t: 1.0,
    label: '暮夜微萤',
    zenith: new THREE.Color('#050914'),
    mid: new THREE.Color('#0f1b30'),
    horizon: new THREE.Color('#253954'),
    ground: new THREE.Color('#04070e'),
    sunColor: new THREE.Color('#a4c6fa'),
    ambientColor: new THREE.Color('#283c5c'),
    bokehColor: new THREE.Color('#9ec2e6'),
    sunAzimuth: -2.55,
    sunElevation: 0.28,
    sunIntensity: 0.68,
    sunGlare: 0.32,
    fireflyMix: 1.0,
  },
];

export const PRESET_TIMELINE = {
  dawn: 0.0,
  meadow: 0.34,
  sunrise: 0.68,
  twilight: 1.0,
};

const backdropVertexShader = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

/**
 * Procedural out-of-focus macro meadow canopy + atmospheric sky + volumetric solar corona.
 */
const backdropFragmentShader = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunGlare;
  uniform float uTime;
  uniform float uBloomBoost;
  uniform float uNightMix;

  varying vec3 vWorldDir;

  // Smooth value noise for dreamy out-of-focus meadow foliage patches
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.04 + vec3(1.7, -0.9, 1.3);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;

    // 1. Seamless vertical botanical meadow-to-sky gradient (zero horizon seam!)
    float lowBlend = smoothstep(-0.62, 0.06, y);
    float midBlend = smoothstep(-0.04, 0.38, y);
    float topBlend = smoothstep(0.28, 0.88, y);
    vec3 col = mix(uGroundColor, uHorizonColor, lowBlend);
    col = mix(col, uMidColor, midBlend);
    col = mix(col, uZenithColor, topBlend);

    // 2. Soft defocused meadow foliage blobs (like 105mm f/2.8 background bokeh wash)
    vec3 np = dir * 2.8 + vec3(uTime * 0.015, 0.0, -uTime * 0.01);
    float foliage = fbm(np);
    float lightPatch = smoothstep(0.40, 0.78, foliage);
    float darkPatch = smoothstep(0.56, 0.20, foliage);
    col = mix(col, col * 1.28 + uHorizonColor * 0.16, lightPatch * 0.48);
    col = mix(col, uGroundColor * 0.72, darkPatch * 0.44);

    // 3. Atmospheric Mie scattering & warm backlit sun corona
    vec3 sunD = normalize(uSunDir);
    float sunCos = clamp(dot(dir, sunD), 0.0, 1.0);

    // Wide misty atmospheric glow around sun hemisphere
    float wideScatter = pow(sunCos, 3.6) * 0.44 * uSunGlare;
    // Mid golden solar halo
    float midCorona = pow(sunCos, 18.0) * 0.85 * uSunGlare;
    // Soft glowing solar disk (slightly defocused like macro lens background)
    float sunDisk = smoothstep(0.986, 0.9985, sunCos) * 1.65 * uSunGlare;

    // Subtle organic volumetric sun-shaft shimmer radiating from sun
    float angle = atan(dir.y - sunD.y, dir.x - sunD.x);
    float rays = (0.5 + 0.5 * sin(angle * 7.0 + uTime * 0.18)) * pow(sunCos, 7.0) * 0.14 * uSunGlare;

    vec3 sunGlow = uSunColor * (wideScatter + midCorona + rays) * (0.68 + uBloomBoost * 0.45)
                 + mix(uSunColor, vec3(1.0, 0.99, 0.95), 0.65) * sunDisk;

    col += sunGlow;

    // 4. Whisper-faint circular distant twilight starlight pinpoints high in the night sky
    if (uNightMix > 0.05 && y > 0.08) {
      vec3 starPos = dir * 135.0;
      vec3 starGrid = floor(starPos);
      vec3 starCell = fract(starPos) - 0.5;
      float starRand = hash(starGrid);
      float starDot = exp(-dot(starCell, starCell) * 26.0);
      float starMask = smoothstep(0.994, 0.9995, starRand) * smoothstep(0.08, 0.45, y) * starDot;
      float twinkle = 0.50 + 0.50 * sin(uTime * 1.8 + starRand * 80.0);
      col += vec3(0.78, 0.88, 1.0) * starMask * twinkle * uNightMix * 0.72;
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createAtmosphere(scene) {
  // 1. Backdrop Dome
  const domeGeo = new THREE.SphereGeometry(34, 48, 32);
  const domeMat = new THREE.ShaderMaterial({
    vertexShader: backdropVertexShader,
    fragmentShader: backdropFragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color() },
      uMidColor: { value: new THREE.Color() },
      uHorizonColor: { value: new THREE.Color() },
      uGroundColor: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 0.2, -1) },
      uSunColor: { value: new THREE.Color() },
      uSunGlare: { value: 1.0 },
      uTime: { value: 0 },
      uBloomBoost: { value: 0.62 },
      uNightMix: { value: 0.0 },
    },
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.renderOrder = -10;
  scene.add(dome);

  // 2. Scene Lights (for physical meshes like compound eyes, legs, chitin)
  const keyLight = new THREE.DirectionalLight(0xffdfa0, 2.2);
  scene.add(keyLight);

  const hemiLight = new THREE.HemisphereLight(0xd9e8c8, 0x262e1e, 0.85);
  scene.add(hemiLight);

  const fillLight = new THREE.DirectionalLight(0x9ab8c4, 0.55);
  fillLight.position.set(2.5, 1.8, 3.5);
  scene.add(fillLight);

  // 3. Soft Optical Sun-Flare Billboard in the distance (enhances backlit lens bloom)
  const flareCanvas = document.createElement('canvas');
  flareCanvas.width = 256;
  flareCanvas.height = 256;
  const fCtx = flareCanvas.getContext('2d');
  const fg = fCtx.createRadialGradient(128, 128, 2, 128, 128, 126);
  fg.addColorStop(0.0, 'rgba(255, 253, 244, 0.95)');
  fg.addColorStop(0.18, 'rgba(255, 238, 192, 0.62)');
  fg.addColorStop(0.45, 'rgba(255, 214, 138, 0.20)');
  fg.addColorStop(1.0, 'rgba(255, 200, 120, 0.0)');
  fCtx.fillStyle = fg;
  fCtx.fillRect(0, 0, 256, 256);

  const flareTex = new THREE.CanvasTexture(flareCanvas);
  const flareMat = new THREE.SpriteMaterial({
    map: flareTex,
    color: 0xffebb8,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  });
  const sunFlare = new THREE.Sprite(flareMat);
  sunFlare.scale.set(9.5, 9.5, 1);
  scene.add(sunFlare);

  // Interpolated atmosphere state object shared with Butterfly & Ecosystem
  const env = {
    timeline: 0.68,
    targetTimeline: 0.68,
    label: '暖金逆光',
    zenithColor: new THREE.Color(),
    midColor: new THREE.Color(),
    horizonColor: new THREE.Color(),
    groundColor: new THREE.Color(),
    sunColor: new THREE.Color(),
    ambientColor: new THREE.Color(),
    bokehColor: new THREE.Color(),
    sunDir: new THREE.Vector3(),
    sunIntensity: 1.4,
    sunGlare: 1.0,
    fireflyMix: 0.0,
    windStrength: 0.45,
    bloomStrength: 0.62,
  };

  function sampleStops(t) {
    const clamped = THREE.MathUtils.clamp(t, 0, 1);
    let a = ATMOSPHERE_STOPS[0];
    let b = ATMOSPHERE_STOPS[ATMOSPHERE_STOPS.length - 1];
    for (let i = 0; i < ATMOSPHERE_STOPS.length - 1; i++) {
      if (clamped >= ATMOSPHERE_STOPS[i].t && clamped <= ATMOSPHERE_STOPS[i + 1].t) {
        a = ATMOSPHERE_STOPS[i];
        b = ATMOSPHERE_STOPS[i + 1];
        break;
      }
    }
    const span = Math.max(0.0001, b.t - a.t);
    const k = THREE.MathUtils.smoothstep((clamped - a.t) / span, 0, 1);

    env.zenithColor.copy(a.zenith).lerp(b.zenith, k);
    env.midColor.copy(a.mid).lerp(b.mid, k);
    env.horizonColor.copy(a.horizon).lerp(b.horizon, k);
    env.groundColor.copy(a.ground).lerp(b.ground, k);
    env.sunColor.copy(a.sunColor).lerp(b.sunColor, k);
    env.ambientColor.copy(a.ambientColor).lerp(b.ambientColor, k);
    env.bokehColor.copy(a.bokehColor).lerp(b.bokehColor, k);

    const az = THREE.MathUtils.lerp(a.sunAzimuth, b.sunAzimuth, k);
    const el = THREE.MathUtils.lerp(a.sunElevation, b.sunElevation, k);
    env.sunDir.set(
      Math.cos(el) * Math.sin(az),
      Math.sin(el),
      Math.cos(el) * Math.cos(az)
    ).normalize();

    env.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, k);
    env.sunGlare = THREE.MathUtils.lerp(a.sunGlare, b.sunGlare, k);
    env.fireflyMix = THREE.MathUtils.lerp(a.fireflyMix, b.fireflyMix, k);
    env.label = k < 0.5 ? a.label : b.label;
  }

  sampleStops(env.timeline);

  function update(dt, elapsedTime, camera) {
    // Smooth timeline easing
    env.timeline += (env.targetTimeline - env.timeline) * Math.min(1, dt * 4.5);
    sampleStops(env.timeline);

    // Update backdrop dome uniforms
    domeMat.uniforms.uZenithColor.value.copy(env.zenithColor);
    domeMat.uniforms.uMidColor.value.copy(env.midColor);
    domeMat.uniforms.uHorizonColor.value.copy(env.horizonColor);
    domeMat.uniforms.uGroundColor.value.copy(env.groundColor);
    domeMat.uniforms.uSunDir.value.copy(env.sunDir);
    domeMat.uniforms.uSunColor.value.copy(env.sunColor);
    domeMat.uniforms.uSunGlare.value = env.sunGlare;
    domeMat.uniforms.uTime.value = elapsedTime;
    domeMat.uniforms.uBloomBoost.value = env.bloomStrength;
    domeMat.uniforms.uNightMix.value = env.fireflyMix;

    // Update Three.js lights
    keyLight.position.copy(env.sunDir).multiplyScalar(12);
    keyLight.color.copy(env.sunColor);
    keyLight.intensity = env.sunIntensity * 1.9;

    hemiLight.color.copy(env.horizonColor);
    hemiLight.groundColor.copy(env.groundColor);
    hemiLight.intensity = 0.72 + env.sunIntensity * 0.25;

    // Position distant sun flare along sunDir & boost softly when camera looks into backlight
    sunFlare.position.copy(env.sunDir).multiplyScalar(22);
    flareMat.color.copy(env.sunColor);
    const camForward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const lookAtSun = THREE.MathUtils.clamp(camForward.dot(env.sunDir), 0, 1);
    const flareBoost = Math.pow(lookAtSun, 2.2);
    flareMat.opacity = (0.28 + flareBoost * 0.65) * env.sunGlare * (0.65 + env.bloomStrength * 0.55);
    const flareSize = 8.0 + flareBoost * 6.5;
    sunFlare.scale.set(flareSize, flareSize, 1);
  }

  return {
    env,
    setTimeline(t, immediate = false) {
      env.targetTimeline = THREE.MathUtils.clamp(t, 0, 1);
      if (immediate) {
        env.timeline = env.targetTimeline;
        sampleStops(env.timeline);
      }
    },
    setPreset(presetId) {
      if (presetId in PRESET_TIMELINE) {
        env.targetTimeline = PRESET_TIMELINE[presetId];
      }
    },
    update,
  };
}
