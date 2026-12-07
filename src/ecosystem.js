import * as THREE from 'three';

/**
 * Deterministic hero grass stem curve + organic breeze function.
 * Shared by the hero culm geometry, perched butterfly, and clinging dewdrops
 * so every element stays 100% physically locked together in the wind.
 */
export function evaluateHeroStem(t, time, windStrength) {
  // Height from -2.5 (below frame) to +2.7 (gracefully arching tip)
  const y = -2.5 + t * 5.2;
  // Gentle natural botanical curve leaning subtly to the right
  const baseX = -0.18 + Math.pow(t, 1.55) * 0.54 + Math.sin(t * 2.4) * 0.05;
  const baseZ = -0.14 - Math.pow(t, 1.7) * 0.22;

  // Flexible bending wind sway (root stays anchored, upper stalk sways fluidly)
  const flex = Math.pow(t, 1.85);
  const gust =
    Math.sin(time * 1.15) * 0.65 +
    Math.sin(time * 2.35 + 1.1) * 0.25 +
    Math.sin(time * 0.52 + 2.4) * 0.35;
  const amp = 0.04 + windStrength * 0.16;

  const x = baseX + gust * amp * flex;
  const z = baseZ + Math.cos(time * 0.95 + 0.6) * amp * 0.45 * flex;

  return new THREE.Vector3(x, y, z);
}

/**
 * Translucent backlit grass stem shader (glows emerald-gold along edges in backlight).
 */
const grassVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uWindStrength;
  uniform float uSwayAmp;
  uniform float uPhase;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Secondary blades sway via vertex shader; hero stem sets uSwayAmp = 0 (updated on CPU)
    if (uSwayAmp > 0.0001) {
      float flex = pow(clamp(uv.y, 0.0, 1.0), 1.85);
      float sway = (sin(uTime * 1.15 + uPhase) * 0.65 + sin(uTime * 2.3 + uPhase * 1.7) * 0.28)
                 * (0.04 + uWindStrength * 0.18) * uSwayAmp * flex;
      pos.x += sway;
      pos.z += sway * 0.4;
    }

    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const grassFragmentShader = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uTipColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uAmbientColor;
  uniform vec3 uHorizonColor;
  uniform float uSunIntensity;
  uniform float uBlurFade; // 0 = crisp in-focus hero stem, 1 = heavily defocused DOF blade

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vWorldNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    // Botanical longitudinal micro-striations along grass stem
    float fibers = 0.92 + 0.08 * sin(vUv.x * 62.8318);
    vec3 baseCol = mix(uBaseColor, uTipColor, smoothstep(0.1, 0.95, vUv.y)) * fibers;

    float ndotl = clamp((dot(N, L) + 0.35) / 1.35, 0.0, 1.0);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.5);

    // Backlit translucent chlorophyll rim glow
    float backScatter = pow(clamp(dot(V, -L), 0.0, 1.0), 2.5);
    vec3 sss = vec3(0.58, 0.84, 0.28) * uSunColor * (backScatter * 0.85 + fresnel * 0.55) * uSunIntensity;

    vec3 col = baseCol * (uAmbientColor * 0.62 + uSunColor * ndotl * 0.85 * uSunIntensity) + sss;

    // Specular waxy leaf sheen
    vec3 H = normalize(L + V);
    float spec = pow(clamp(dot(N, H), 0.0, 1.0), 32.0) * 0.35 * (1.0 - uBlurFade * 0.7);
    col += uSunColor * spec;

    // Soft optical DOF fade for foreground/background out-of-focus grass blades
    col = mix(col, uHorizonColor * 0.9, uBlurFade * 0.42);
    float edgeSoft = 1.0;
    if (uBlurFade > 0.05) {
      // Soften outer edges of defocused blades like an f/2.8 aperture blur
      edgeSoft = smoothstep(0.0, 0.42 * uBlurFade + 0.02, ndotv);
    }
    float alpha = mix(1.0, (0.34 + 0.52 * edgeSoft) * (1.0 - uBlurFade * 0.35), step(0.05, uBlurFade));

    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Photorealistic Macro Dewdrop Shader:
 * - Inverted refraction sky/ground gradient inside water droplet
 * - Grazing Fresnel mirror rim
 * - Blazing solar specular glint + focused bottom caustic bead!
 */
const dewVertexShader = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalNormal;

  void main() {
    vLocalNormal = normalize(normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const dewFragmentShader = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform float uSunIntensity;
  uniform float uGlowBoost;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalNormal;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.8);

    // Inverted refraction inside spherical water lens (real water drops invert sky & dark foliage!)
    vec3 refrDir = refract(-V, N, 0.75);
    float invY = clamp(-refrDir.y * 0.5 + 0.5, 0.0, 1.0);
    // Rich photographic contrast: deep refractive top meniscus + luminous bright inverted bottom crescent!
    vec3 deepInterior = uGroundColor * 0.32;
    vec3 brightRefract = mix(uHorizonColor * 1.15, uSunColor * 1.35, 0.45);
    vec3 interior = mix(deepInterior, brightRefract, pow(invY, 1.8));
    // Dark internal total-reflection ring near droplet edge (gives unmistakable crystal glass depth!)
    float darkEdgeRing = smoothstep(0.15, 0.45, ndotv) * (1.0 - smoothstep(0.45, 0.85, ndotv));
    interior *= (1.0 - darkEdgeRing * 0.38);

    // Focused caustic crescent on the bottom/shadow side (light converging through water sphere)
    float caustic = pow(clamp(dot(-N, L) * 0.5 + 0.5, 0.0, 1.0), 6.0) * smoothstep(0.15, 0.8, ndotv);
    float backAlign = pow(clamp(dot(V, -L), 0.0, 1.0), 3.0);
    vec3 causticGlow = mix(uSunColor, vec3(1.0, 0.99, 0.94), 0.4) * (caustic * 0.72 + backAlign * 0.45) * uSunIntensity;

    // Pinprick razor-sharp solar specular glint (triggers crisp star-like Bloom sparkle!)
    vec3 H = normalize(L + V);
    float spec = pow(clamp(dot(N, H), 0.0, 1.0), 160.0) * 5.2 * uSunIntensity;
    // Crisp glassy Fresnel mirror rim with whisper-subtle prismatic sunlight dispersion!
    vec3 prismTint = vec3(
      0.5 + 0.5 * sin(fresnel * 4.2 + 0.0),
      0.5 + 0.5 * sin(fresnel * 4.2 + 1.1),
      0.5 + 0.5 * sin(fresnel * 4.2 + 2.3)
    );
    vec3 rimRefl = mix(mix(uHorizonColor, uSunColor, 0.65), prismTint, 0.14) * fresnel * (0.98 + uGlowBoost * 0.45);

    vec3 col = interior * 0.88 + causticGlow * (0.55 + uGlowBoost * 0.3) + rimRefl + uSunColor * spec;
    float alpha = clamp(0.46 + fresnel * 0.52 + clamp(spec, 0.0, 0.55) + caustic * 0.22, 0.42, 0.98);

    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Optical Macro Aperture Bokeh Disc Shader:
 * Simulates real 105mm f/2.8 out-of-focus specular bokeh balls with authentic
 * slightly brighter spherical-aberration outer rim & soft breathing shimmer.
 */
const bokehVertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aKind; // 0 = optical bokeh orb, 1 = fine pollen/firefly mote

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uWindStrength;
  uniform float uBloomBoost;
  uniform float uFireflyMix;

  varying float vAlpha;
  varying float vKind;
  varying float vSparkle;
  varying vec3 vWorldPos;

  void main() {
    vKind = aKind;
    vec3 pos = position;

    // Gentle buoyant drift
    float driftRate = aKind > 0.5 ? 0.55 : 0.22;
    pos.x += sin(uTime * driftRate + aPhase) * (0.14 + uWindStrength * 0.24);
    pos.y += cos(uTime * driftRate * 0.8 + aPhase * 1.3) * 0.12 + (aKind > 0.5 ? mod(uTime * 0.08 + aPhase, 3.6) - 1.8 : 0.0);
    pos.z += sin(uTime * driftRate * 0.7 + aPhase * 2.1) * 0.12;

    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    vec4 mvPos = viewMatrix * wp;
    float dist = max(0.8, -mvPos.z);

    // Breathing shimmer (kept soft & airy; dedicated firefly system handles subtle night fireflies!)
    float pulse = 0.62 + 0.38 * sin(uTime * (aKind > 0.5 ? 1.5 : 0.9) + aPhase * 3.7);
    vSparkle = pulse;

    // Distance fade so particles never pop abruptly near camera
    float nearFade = smoothstep(0.7, 2.2, dist);
    float nightDim = aKind > 0.5 ? mix(1.0, 0.36, uFireflyMix) : mix(1.0, 0.62, uFireflyMix);
    vAlpha = nearFade * nightDim * (aKind > 0.5 ? 0.78 : (0.28 + 0.38 * uBloomBoost));

    float scaleBoost = aKind > 0.5 ? 1.0 : (1.15 + uBloomBoost * 0.95);
    gl_PointSize = clamp((aSize * scaleBoost * 195.0 * uPixelRatio) / dist, 2.5, 195.0 * uPixelRatio);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const bokehFragmentShader = /* glsl */ `
  uniform vec3 uBokehColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uFireflyMix;

  varying float vAlpha;
  varying float vKind;
  varying float vSparkle;
  varying vec3 vWorldPos;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv) * 2.0; // 0 center .. 1 edge
    if (r > 1.0) discard;

    vec3 viewDir = normalize(vWorldPos - cameraPosition);
    float sunProximity = pow(clamp(dot(viewDir, normalize(uSunDir)), 0.0, 1.0), 3.0);

    vec3 col;
    float shapeAlpha;

    if (vKind < 0.5) {
      // Authentic optical f/2.8 bokeh circle: luminous translucent interior + delicate bright outer ring
      float disc = 1.0 - smoothstep(0.84, 1.0, r);
      float outerRing = smoothstep(0.68, 0.90, r) * (1.0 - smoothstep(0.90, 1.0, r));
      shapeAlpha = (disc * 0.58 + outerRing * 0.52) * vAlpha * vSparkle;
      col = mix(uBokehColor, uSunColor * 1.25, 0.35 + sunProximity * 0.55);
      // Warm bright boost for bokeh near sun backlight
      col *= (1.0 + sunProximity * 0.75);
    } else {
      // Fine sunlit morning pollen / cool moonlit mist dust in night mode
      float core = exp(-r * r * 5.8);
      float halo = exp(-r * r * 1.8) * 0.42;
      shapeAlpha = (core + halo) * vAlpha * vSparkle;
      vec3 pollenCol = mix(uSunColor, vec3(1.0, 0.97, 0.86), 0.5);
      vec3 nightDustCol = vec3(0.68, 0.80, 0.96);
      col = mix(pollenCol, nightDustCol, uFireflyMix);
    }

    gl_FragColor = vec4(col, shapeAlpha);
  }
`;

/**
 * Dedicated Subtle Night Firefly Shader (夜晚微弱萤火虫):
 * Only 16 sparse, delicate bioluminescent fireflies that awaken softly in dark/night light,
 * wandering slowly with gentle asynchronous breathing glows (never harsh or crowded!).
 */
const fireflyVertexShader = /* glsl */ `
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aRadius;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uFireflyMix;
  uniform float uWindStrength;

  varying float vGlow;
  varying float vWarmth;

  void main() {
    vec3 pos = position;
    float t = uTime * aSpeed + aPhase;

    // Lazy organic 3D wandering loop through the dark meadow
    pos.x += sin(t * 0.65) * (0.42 + uWindStrength * 0.25) + cos(t * 0.29 + aPhase) * 0.24;
    pos.y += sin(t * 0.48 + 1.3) * 0.34 + cos(t * 0.22) * 0.16;
    pos.z += cos(t * 0.54 + aPhase * 1.7) * 0.36;

    // Asynchronous biological bioluminescent pulse: dim rest punctuated by soft brief warm glow!
    float breathWave = sin(uTime * (0.55 + aSpeed * 0.45) + aPhase * 4.3);
    float flash = pow(clamp(breathWave * 0.5 + 0.5, 0.0, 1.0), 3.0);
    float nightGate = smoothstep(0.18, 0.92, uFireflyMix);
    vGlow = nightGate * (0.12 + 0.88 * flash);
    vWarmth = fract(aPhase * 1.37);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(1.0, -mvPos.z);
    float sizeScale = 0.72 + 0.58 * flash;
    gl_PointSize = clamp((aRadius * sizeScale * 210.0 * uPixelRatio) / dist, 0.0, 52.0 * uPixelRatio) * step(0.01, nightGate);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const fireflyFragmentShader = /* glsl */ `
  varying float vGlow;
  varying float vWarmth;

  void main() {
    if (vGlow < 0.02) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv) * 2.0;
    if (r > 1.0) discard;

    // Tiny luminous core + faint gossamer bioluminescent halo
    float core = exp(-r * r * 14.0);
    float innerHalo = exp(-r * r * 4.2) * 0.42;
    float outerAura = exp(-r * r * 1.4) * 0.14;

    vec3 limeGold = vec3(0.86, 0.98, 0.52);
    vec3 warmAmber = vec3(1.0, 0.86, 0.46);
    vec3 baseCol = mix(limeGold, warmAmber, vWarmth * 0.55);
    vec3 col = mix(baseCol * 0.85, vec3(1.0, 0.99, 0.88) * 1.35, core);

    float alpha = (core * 0.95 + innerHalo + outerAura) * vGlow * 0.82;
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Creates a tapered, gently swollen-node tubular mesh for the Hero Grass Stem
 * whose vertices can be smoothly updated every frame to match evaluateHeroStem().
 */
function createDynamicHeroStemMesh(material) {
  const heightSegs = 40;
  const radialSegs = 10;
  const geom = new THREE.BufferGeometry();
  const vertCount = (heightSegs + 1) * (radialSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const v = iy / heightSegs;
    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const idx = iy * (radialSegs + 1) + ix;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * (radialSegs + 1) + ix;
      const b = a + 1;
      const c = a + (radialSegs + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);

  const mesh = new THREE.Mesh(geom, material);
  mesh.frustumCulled = false;

  const tmpTangent = new THREE.Vector3();
  const tmpNormal = new THREE.Vector3();
  const tmpBinormal = new THREE.Vector3();
  const upRef = new THREE.Vector3(0, 0, 1);

  function updateGeometry(time, windStrength) {
    const posAttr = geom.attributes.position;
    const normAttr = geom.attributes.normal;
    const centers = [];
    for (let iy = 0; iy <= heightSegs; iy++) {
      centers.push(evaluateHeroStem(iy / heightSegs, time, windStrength));
    }

    for (let iy = 0; iy <= heightSegs; iy++) {
      const v = iy / heightSegs;
      const center = centers[iy];
      const prev = centers[Math.max(0, iy - 1)];
      const next = centers[Math.min(heightSegs, iy + 1)];
      tmpTangent.subVectors(next, prev).normalize();
      tmpBinormal.crossVectors(tmpTangent, upRef).normalize();
      tmpNormal.crossVectors(tmpBinormal, tmpTangent).normalize();

      // Natural botanical taper + subtle swollen culm node around v = 0.34
      const nodeBump = Math.exp(-Math.pow((v - 0.34) / 0.025, 2.0)) * 0.008;
      const radius = THREE.MathUtils.lerp(0.032, 0.009, Math.pow(v, 0.85)) + nodeBump;

      for (let ix = 0; ix <= radialSegs; ix++) {
        const theta = (ix / radialSegs) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        const nx = tmpBinormal.x * cosT + tmpNormal.x * sinT;
        const ny = tmpBinormal.y * cosT + tmpNormal.y * sinT;
        const nz = tmpBinormal.z * cosT + tmpNormal.z * sinT;

        const idx = iy * (radialSegs + 1) + ix;
        posAttr.setXYZ(idx, center.x + nx * radius, center.y + ny * radius, center.z + nz * radius);
        normAttr.setXYZ(idx, nx, ny, nz);
      }
    }
    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
  }

  return { mesh, updateGeometry };
}

/**
 * Creates a sculpted gravity-teardrop geometry for realistic macro dewdrops.
 */
function createTeardropGeometry() {
  const geo = new THREE.SphereGeometry(1.0, 20, 16);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Slightly elongate vertically and taper the top into a clinging water meniscus
    const topPinch = y > 0 ? 1.0 - y * 0.24 : 1.0 + Math.abs(y) * 0.06;
    x *= topPinch * 0.92;
    z *= topPinch * 0.92;
    y *= 1.18;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the entire living macro meadow ecosystem:
 * - Hero swaying grass stem + clinging refractive dewdrops
 * - Foreground & background DOF-blurred grass stalks
 * - Optical f/2.8 aperture bokeh field + floating pollen / fireflies
 * - Interactive sparkling mist-drop burst pool triggered on butterfly flutter
 */
export function createEcosystem(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const sharedUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.4, 0.2, -0.9).normalize() },
    uSunColor: { value: new THREE.Color(1, 0.9, 0.7) },
    uAmbientColor: { value: new THREE.Color(0.5, 0.55, 0.4) },
    uHorizonColor: { value: new THREE.Color(0.7, 0.65, 0.45) },
    uGroundColor: { value: new THREE.Color(0.15, 0.18, 0.1) },
    uBokehColor: { value: new THREE.Color(1.0, 0.92, 0.75) },
    uSunIntensity: { value: 1.3 },
    uWindStrength: { value: 0.45 },
    uGlowBoost: { value: 0.62 },
    uBloomBoost: { value: 0.62 },
    uFireflyMix: { value: 0.0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
  };

  // 1. Hero Grass Stem
  const heroStemMat = new THREE.ShaderMaterial({
    vertexShader: grassVertexShader,
    fragmentShader: grassFragmentShader,
    uniforms: {
      ...sharedUniforms,
      uBaseColor: { value: new THREE.Color('#273b16') },
      uTipColor: { value: new THREE.Color('#6b8532') },
      uSwayAmp: { value: 0.0 },
      uPhase: { value: 0.0 },
      uBlurFade: { value: 0.0 },
    },
  });
  const heroStem = createDynamicHeroStemMesh(heroStemMat);
  heroStem.updateGeometry(0, 0.45);
  group.add(heroStem.mesh);

  // 2. Layered Foreground & Background Out-of-Focus Grass Blades (Depth framing!)
  const secondaryBladesConfig = [
    // Close midground companion stems (crisp-to-soft)
    { x: -1.15, z: -0.65, leanX: -0.45, leanZ: 0.15, h: 5.4, r: 0.024, blur: 0.35, phase: 0.8 },
    { x: 1.28, z: -0.85, leanX: 0.52, leanZ: -0.18, h: 5.8, r: 0.022, blur: 0.42, phase: 1.9 },
    { x: -0.68, z: -1.55, leanX: 0.32, leanZ: -0.25, h: 6.2, r: 0.028, blur: 0.65, phase: 2.7 },
    { x: 0.82, z: -1.85, leanX: -0.28, leanZ: 0.22, h: 6.4, r: 0.026, blur: 0.72, phase: 3.4 },
    // Deep background silhouette stalks
    { x: -2.25, z: -2.8, leanX: 0.75, leanZ: 0.2, h: 7.2, r: 0.038, blur: 0.88, phase: 4.1 },
    { x: -0.15, z: -3.2, leanX: -0.55, leanZ: -0.1, h: 7.4, r: 0.036, blur: 0.92, phase: 5.0 },
    { x: 2.15, z: -2.9, leanX: -0.68, leanZ: 0.15, h: 7.0, r: 0.038, blur: 0.88, phase: 0.4 },
    { x: 3.1, z: -4.1, leanX: -0.9, leanZ: 0.0, h: 8.2, r: 0.052, blur: 0.96, phase: 2.1 },
    { x: -3.2, z: -4.2, leanX: 0.85, leanZ: 0.1, h: 8.4, r: 0.052, blur: 0.96, phase: 3.9 },
    // Softly blurred foreground frame-edge stalks (authentic macro lens depth!)
    { x: -1.78, z: 1.45, leanX: 0.48, leanZ: -0.2, h: 5.0, r: 0.036, blur: 0.84, phase: 1.3 },
    { x: 1.92, z: 1.38, leanX: -0.52, leanZ: -0.15, h: 4.8, r: 0.034, blur: 0.82, phase: 2.8 },
  ];

  const bladeCurves = [];
  for (const cfg of secondaryBladesConfig) {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      pts.push(
        new THREE.Vector3(
          cfg.x + Math.pow(t, 1.55) * cfg.leanX,
          -2.8 + t * cfg.h,
          cfg.z + Math.pow(t, 1.6) * cfg.leanZ
        )
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    bladeCurves.push({ curve, cfg });
    const geo = new THREE.TubeGeometry(curve, 24, cfg.r, 7, false);
    // Taper radius gently from root to tip
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const uVal = uv.getX(i); // TubeGeometry stores length along uv.x
      // Swap uv so uv.y = length along stalk (matching grassVertexShader!)
      const radU = uv.getY(i);
      uv.setXY(i, radU, uVal);
      const center = curve.getPointAt(THREE.MathUtils.clamp(uVal, 0, 1));
      const taper = THREE.MathUtils.lerp(1.1, 0.22, uVal);
      pos.setXYZ(
        i,
        center.x + (pos.getX(i) - center.x) * taper,
        center.y + (pos.getY(i) - center.y) * taper,
        center.z + (pos.getZ(i) - center.z) * taper
      );
    }
    geo.computeVertexNormals();

    const mat = new THREE.ShaderMaterial({
      vertexShader: grassVertexShader,
      fragmentShader: grassFragmentShader,
      transparent: cfg.blur > 0.05,
      depthWrite: cfg.blur < 0.45,
      uniforms: {
        ...sharedUniforms,
        uBaseColor: { value: new THREE.Color('#1f3012') },
        uTipColor: { value: new THREE.Color('#5a752a') },
        uSwayAmp: { value: 1.0 },
        uPhase: { value: cfg.phase },
        uBlurFade: { value: cfg.blur },
      },
    });
    group.add(new THREE.Mesh(geo, mat));
  }

  // 3. Refractive Macro Dewdrops clinging along the Hero Stem & Companion Stems
  //    Supports smooth downward gliding, wind-shake detachment, and slow re-condensation!
  const dewMat = new THREE.ShaderMaterial({
    vertexShader: dewVertexShader,
    fragmentShader: dewFragmentShader,
    transparent: true,
    depthWrite: false,
    uniforms: sharedUniforms,
  });
  const teardropGeo = createTeardropGeometry();

  // Pool of real 3D falling refractive teardrop meshes (fed by stem sway, gliding drops & butterfly wings!)
  const fallingPoolSize = 32;
  const fallingPool = Array.from({ length: fallingPoolSize }, () => {
    const mesh = new THREE.Mesh(teardropGeo, dewMat);
    mesh.visible = false;
    mesh.renderOrder = 5;
    group.add(mesh);
    return {
      mesh,
      active: false,
      vel: new THREE.Vector3(),
      baseSize: 0.025,
    };
  });
  let fallingCursor = 0;

  function spawnFallingDrop(worldPos, initVel, radius) {
    const slot = fallingPool[fallingCursor];
    fallingCursor = (fallingCursor + 1) % fallingPoolSize;
    slot.active = true;
    slot.baseSize = radius;
    slot.mesh.visible = true;
    slot.mesh.position.copy(worldPos);
    slot.mesh.scale.set(radius * 0.92, radius * 1.15, radius * 0.92);
    slot.vel.copy(initVel);
  }

  // Hero stem dewdrop anchors (carefully avoiding butterfly feet around t = 0.46..0.55)
  const heroDropSpecs = [
    { t: 0.19, angle: 0.4, size: 0.036, glideSpeed: 0.012, threshold: 0.72 },
    { t: 0.26, angle: 2.3, size: 0.050, glideSpeed: 0.018, threshold: 0.56 },
    { t: 0.31, angle: -1.1, size: 0.025, glideSpeed: 0.007, threshold: 0.95 },
    { t: 0.34, angle: 0.9, size: 0.058, glideSpeed: 0.016, threshold: 0.48 }, // Plump hero drop on node
    { t: 0.39, angle: -2.4, size: 0.031, glideSpeed: 0.010, threshold: 0.78 },
    { t: 0.43, angle: 1.7, size: 0.022, glideSpeed: 0.005, threshold: 1.05 },
    { t: 0.59, angle: -0.6, size: 0.044, glideSpeed: 0.015, threshold: 0.54 },
    { t: 0.64, angle: 2.1, size: 0.028, glideSpeed: 0.008, threshold: 0.85 },
    { t: 0.69, angle: 0.2, size: 0.054, glideSpeed: 0.020, threshold: 0.44 }, // Prominent sunlit drop above butterfly!
    { t: 0.75, angle: -1.8, size: 0.034, glideSpeed: 0.013, threshold: 0.64 },
    { t: 0.80, angle: 1.2, size: 0.042, glideSpeed: 0.016, threshold: 0.52 },
    { t: 0.85, angle: -0.4, size: 0.026, glideSpeed: 0.009, threshold: 0.82 },
    { t: 0.90, angle: 2.6, size: 0.038, glideSpeed: 0.014, threshold: 0.58 },
    { t: 0.94, angle: 0.8, size: 0.024, glideSpeed: 0.010, threshold: 0.76 },
  ];

  const heroDrops = heroDropSpecs.map((spec, idx) => {
    const mesh = new THREE.Mesh(teardropGeo, dewMat);
    // Stagger initial condensation growth [0.16..0.94] so users immediately observe droplets swelling from small to plump!
    const initGrowth = 0.20 + ((idx * 0.27) % 0.78);
    mesh.scale.setScalar(spec.size * (0.14 + 0.86 * initGrowth));
    mesh.renderOrder = 2;
    group.add(mesh);
    return {
      ...spec,
      baseT: spec.t,
      currentT: spec.t,
      attached: true,
      growth: initGrowth,                      // 0.04 (micro-bead) -> 1.0 (full heavy teardrop)
      growDuration: 7.5 + (idx % 5) * 1.8,     // visibly poetic condensation swelling!
      regrowTimer: 0,
      regrowDelay: 1.4 + Math.random() * 2.4,
      shakeAccum: 0,
      mesh,
    };
  });

  // Companion stem dewdrops (condensing gradually from tiny beads to plump gliding drops!)
  const companionDrops = [];
  for (let bIdx = 0; bIdx < 5; bIdx++) {
    const { curve, cfg } = bladeCurves[bIdx];
    const dropCount = 5;
    for (let j = 0; j < dropCount; j++) {
      const t = 0.20 + j * 0.16 + (bIdx % 2) * 0.04;
      const size = 0.024 + ((bIdx * 7 + j * 3) % 5) * 0.008;
      const initGrowth = 0.16 + (((bIdx * 5 + j * 3) * 0.19) % 0.82);
      const mesh = new THREE.Mesh(teardropGeo, dewMat);
      mesh.scale.setScalar(size * (0.14 + 0.86 * initGrowth));
      mesh.renderOrder = 2;
      group.add(mesh);
      companionDrops.push({
        curve,
        cfg,
        baseT: t,
        t,
        angle: (bIdx * 2.1 + j * 1.9) % (Math.PI * 2),
        size,
        glideSpeed: ((bIdx + j) % 2 === 0 ? 0.015 + (j % 3) * 0.008 : 0.004),
        threshold: 0.48 + ((bIdx * 3 + j) % 5) * 0.14,
        attached: true,
        growth: initGrowth,
        growDuration: 8.0 + ((bIdx + j) % 4) * 2.2,
        regrowTimer: 0,
        regrowDelay: 1.6 + Math.random() * 2.6,
        shakeAccum: 0,
        mesh,
      });
    }
  }

  // 3B. Atmospheric Volumetric Morning God Rays (tilted diagonal sunbeams streaming through mist!)
  const godRayMat = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunColor;
      uniform float uTime;
      uniform float uBloomBoost;
      uniform float uSunIntensity;
      uniform float uFireflyMix;
      varying vec2 vUv;

      void main() {
        // Soft vertical fade (brightest near upper sun entry, dissolving organically below)
        float vFade = smoothstep(0.0, 0.36, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
        // Smooth horizontal Gaussian beam profile
        float xDist = abs(vUv.x - 0.5) * 2.0;
        float hFade = pow(clamp(1.0 - xDist, 0.0, 1.0), 2.1);

        // Internal silky light-curtain streaks drifting slowly
        float streak1 = 0.55 + 0.45 * sin(vUv.x * 18.0 + uTime * 0.22);
        float streak2 = 0.65 + 0.35 * sin(vUv.x * 31.0 - uTime * 0.16 + vUv.y * 2.5);
        float intensity = vFade * hFade * streak1 * streak2;

        // Soft volumetric glow (subtler in twilight moonlight, lush in dawn & golden sunrise)
        float alpha = intensity * (0.045 + uBloomBoost * 0.068) * (0.55 + uSunIntensity * 0.45) * (1.0 - uFireflyMix * 0.55);
        gl_FragColor = vec4(uSunColor * 1.15, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: sharedUniforms,
  });

  const godRaysGroup = new THREE.Group();
  const rayConfigs = [
    { x: -1.9, y: 0.7, z: -2.4, w: 2.2, h: 8.5, rotZ: -0.34 },
    { x: -0.4, y: 0.9, z: -3.2, w: 2.8, h: 9.2, rotZ: -0.30 },
    { x: 1.2, y: 0.6, z: -2.8, w: 2.0, h: 8.2, rotZ: -0.36 },
    { x: -2.6, y: 0.5, z: -4.4, w: 3.4, h: 10.0, rotZ: -0.28 },
    { x: 2.2, y: 0.8, z: -4.1, w: 2.6, h: 9.4, rotZ: -0.32 },
  ];
  for (const rc of rayConfigs) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(rc.w, rc.h), godRayMat);
    plane.position.set(rc.x, rc.y, rc.z);
    plane.rotation.z = rc.rotZ;
    plane.renderOrder = -2;
    godRaysGroup.add(plane);
  }
  group.add(godRaysGroup);

  // 3C. Drifting Translucent Morning Mist Ribbons (layered depth atmosphere!)
  const mistMat = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform float uTime;
      uniform float uWindStrength;
      uniform float uFireflyMix;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm2(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = p * 2.02 + vec2(3.1, -1.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float drift = uTime * (0.045 + uWindStrength * 0.065);
        float n = fbm2(vec2(vUv.x * 3.2 - drift, vUv.y * 2.0 + sin(uTime * 0.08) * 0.25));
        float edgeMask = smoothstep(0.0, 0.28, vUv.x) * smoothstep(1.0, 0.72, vUv.x)
                       * smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.60, vUv.y);
        float wisp = smoothstep(0.32, 0.80, n) * edgeMask;
        vec3 col = mix(uHorizonColor * 1.1, uSunColor, 0.32);
        float alpha = wisp * mix(0.18, 0.11, uFireflyMix);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: sharedUniforms,
  });

  const mistLayers = [
    { x: 0.0, y: -1.15, z: -2.2, w: 11.5, h: 3.6 },
    { x: 0.4, y: -0.35, z: -4.2, w: 14.0, h: 4.5 },
    { x: -0.3, y: -1.55, z: 1.5, w: 8.5, h: 2.5 },
  ];
  for (const ml of mistLayers) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(ml.w, ml.h), mistMat);
    m.position.set(ml.x, ml.y, ml.z);
    m.renderOrder = -1;
    group.add(m);
  }

  // 3D. Delicate Dew-Strung Gossamer Silk Threads between companion grass stems!
  const silkMat = new THREE.LineBasicMaterial({
    color: 0xf7f2df,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const silkThreadSpecs = [
    { bA: 0, tA: 0.66, bB: 2, tB: 0.62, sag: 0.26, beads: 7 },
    { bA: 1, tA: 0.56, bB: 3, tB: 0.52, sag: 0.22, beads: 6 },
    { bA: 0, tA: 0.42, bB: 1, tB: 0.38, sag: 0.38, beads: 9 },
  ];
  const silkThreads = silkThreadSpecs.map((spec) => {
    const pA = bladeCurves[spec.bA].curve.getPointAt(spec.tA);
    const pB = bladeCurves[spec.bB].curve.getPointAt(spec.tB);
    const mid = pA.clone().lerp(pB, 0.5);
    mid.y -= spec.sag;
    const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
    const lineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
    const line = new THREE.Line(lineGeo, silkMat);
    group.add(line);

    // Tiny glistening dew pearls beaded along each silk strand
    const beads = [];
    for (let i = 1; i <= spec.beads; i++) {
      const u = i / (spec.beads + 1);
      const pt = curve.getPointAt(u);
      const bead = new THREE.Mesh(teardropGeo, dewMat);
      const sz = 0.010 + (i % 3) * 0.004;
      bead.scale.setScalar(sz);
      bead.position.copy(pt);
      bead.renderOrder = 2;
      group.add(bead);
      beads.push({ bead, u, baseY: pt.y });
    }
    return { line, beads, spec };
  });

  // 4. Optical f/2.8 Bokeh Orbs + Sunlit Morning Pollen / Twilight Fireflies
  const bokehCount = 155;
  const pollenCount = 125;
  const totalParticles = bokehCount + pollenCount;
  const pPos = new Float32Array(totalParticles * 3);
  const pSize = new Float32Array(totalParticles);
  const pPhase = new Float32Array(totalParticles);
  const pKind = new Float32Array(totalParticles);

  for (let i = 0; i < totalParticles; i++) {
    const isPollen = i >= bokehCount;
    let x, y, z;
    if (!isPollen) {
      // Distribute optical bokeh across background & soft foreground edges
      const isForeground = i < 24;
      const radius = isForeground ? 2.0 + Math.random() * 2.4 : 2.6 + Math.random() * 8.5;
      const theta = Math.random() * Math.PI * 2;
      x = Math.cos(theta) * radius * 1.25;
      y = (Math.random() - 0.45) * (isForeground ? 4.2 : 9.5);
      z = isForeground ? 1.4 + Math.random() * 2.2 : -1.4 - Math.random() * 8.5;
      // Keep direct center around butterfly clear of giant blobs
      if (Math.hypot(x, y) < 1.15 && Math.abs(z) < 1.8) {
        x += (x >= 0 ? 1 : -1) * 1.4;
      }
      pSize[i] = isForeground ? 0.52 + Math.random() * 0.65 : 0.32 + Math.random() * 0.95;
      pKind[i] = 0.0;
    } else {
      // Fine sunlit mist dust / twilight fireflies floating all around
      x = (Math.random() - 0.5) * 9.0;
      y = (Math.random() - 0.5) * 6.5;
      z = (Math.random() - 0.5) * 7.5;
      pSize[i] = 0.055 + Math.random() * 0.085;
      pKind[i] = 1.0;
    }
    pPos[i * 3] = x;
    pPos[i * 3 + 1] = y;
    pPos[i * 3 + 2] = z;
    pPhase[i] = Math.random() * Math.PI * 2;
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  particleGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  particleGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1));
  particleGeo.setAttribute('aKind', new THREE.BufferAttribute(pKind, 1));

  const particleMat = new THREE.ShaderMaterial({
    vertexShader: bokehVertexShader,
    fragmentShader: bokehFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: sharedUniforms,
  });
  const bokehField = new THREE.Points(particleGeo, particleMat);
  bokehField.renderOrder = 5;
  group.add(bokehField);

  // 4B. Dedicated Sparse Night Fireflies (夜晚微弱萤火虫: 16 gentle bioluminescent spirits)
  const fireflyCount = 16;
  const ffPos = new Float32Array(fireflyCount * 3);
  const ffPhase = new Float32Array(fireflyCount);
  const ffSpeed = new Float32Array(fireflyCount);
  const ffRadius = new Float32Array(fireflyCount);

  for (let i = 0; i < fireflyCount; i++) {
    const angle = (i / fireflyCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
    const dist = 0.85 + Math.random() * 2.4;
    ffPos[i * 3] = Math.cos(angle) * dist * 1.15;
    ffPos[i * 3 + 1] = (Math.random() - 0.42) * 3.2;
    ffPos[i * 3 + 2] = -0.35 - Math.random() * 2.8 + (i < 4 ? 1.1 : 0);
    ffPhase[i] = Math.random() * Math.PI * 2;
    ffSpeed[i] = 0.32 + Math.random() * 0.42;
    ffRadius[i] = 0.12 + Math.random() * 0.10;
  }

  const fireflyGeo = new THREE.BufferGeometry();
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  fireflyGeo.setAttribute('aPhase', new THREE.BufferAttribute(ffPhase, 1));
  fireflyGeo.setAttribute('aSpeed', new THREE.BufferAttribute(ffSpeed, 1));
  fireflyGeo.setAttribute('aRadius', new THREE.BufferAttribute(ffRadius, 1));

  const fireflyMat = new THREE.ShaderMaterial({
    vertexShader: fireflyVertexShader,
    fragmentShader: fireflyFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: sharedUniforms,
  });
  const fireflyField = new THREE.Points(fireflyGeo, fireflyMat);
  fireflyField.renderOrder = 6;
  group.add(fireflyField);

  // 5. Interactive Dew-Shake Sparkle Burst Pool (triggered when user clicks the butterfly!)
  const burstCount = 42;
  const burstPositions = new Float32Array(burstCount * 3);
  const burstSizes = new Float32Array(burstCount);
  const burstVelocities = Array.from({ length: burstCount }, () => new THREE.Vector3());
  const burstLife = new Float32Array(burstCount);

  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPositions, 3));
  burstGeo.setAttribute('aSize', new THREE.BufferAttribute(burstSizes, 1));

  const burstMat = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uPixelRatio;
      varying float vVisible;
      void main() {
        vVisible = step(0.001, aSize);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp((aSize * 120.0 * uPixelRatio) / max(0.5, -mv.z), 0.0, 28.0 * uPixelRatio);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunColor;
      varying float vVisible;
      void main() {
        if (vVisible < 0.5) discard;
        float r = length(gl_PointCoord - 0.5) * 2.0;
        if (r > 1.0) discard;
        float alpha = exp(-r * r * 3.8);
        gl_FragColor = vec4(mix(uSunColor, vec3(1.0, 0.99, 0.95), 0.6) * 1.8, alpha * 0.92);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uSunColor: sharedUniforms.uSunColor,
      uPixelRatio: sharedUniforms.uPixelRatio,
    },
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.renderOrder = 6;
  group.add(burstPoints);

  function triggerDewBurst(origin) {
    for (let i = 0; i < burstCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.35 + Math.random() * 0.95;
      burstPositions[i * 3] = origin.x + (Math.random() - 0.5) * 0.35;
      burstPositions[i * 3 + 1] = origin.y + (Math.random() - 0.5) * 0.45;
      burstPositions[i * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.35;
      burstVelocities[i].set(
        Math.cos(angle) * spread * 0.75,
        0.25 + Math.random() * 0.85,
        Math.sin(angle) * spread * 0.75 + 0.25
      );
      burstLife[i] = 0.9 + Math.random() * 1.1;
      burstSizes[i] = 0.06 + Math.random() * 0.09;
    }
    burstGeo.attributes.position.needsUpdate = true;
    burstGeo.attributes.aSize.needsUpdate = true;

    // Also shake loose 2-3 nearby hero stem dewdrops when the butterfly flutters!
    let shaken = 0;
    for (const d of heroDrops) {
      if (d.attached && Math.abs(d.currentT - 0.50) < 0.28 && shaken < 3) {
        d.shakeAccum += d.threshold * 1.2;
        shaken++;
      }
    }
  }

  // Reusable vectors for per-frame perch, wind-velocity & dewdrop updates
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const stemDir = new THREE.Vector3();
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const perchQuat = new THREE.Quaternion();
  const perchPos = new THREE.Vector3();
  const prevTipPos = evaluateHeroStem(0.75, 0, 0.45);
  const currTipPos = new THREE.Vector3();
  const tmpDropVel = new THREE.Vector3();

  function update(dt, elapsedTime, env) {
    sharedUniforms.uTime.value = elapsedTime;
    sharedUniforms.uSunDir.value.copy(env.sunDir);
    sharedUniforms.uSunColor.value.copy(env.sunColor);
    sharedUniforms.uAmbientColor.value.copy(env.ambientColor);
    sharedUniforms.uHorizonColor.value.copy(env.horizonColor);
    sharedUniforms.uGroundColor.value.copy(env.groundColor);
    sharedUniforms.uBokehColor.value.copy(env.bokehColor);
    sharedUniforms.uSunIntensity.value = env.sunIntensity;
    sharedUniforms.uWindStrength.value = env.windStrength;
    sharedUniforms.uGlowBoost.value = env.bloomStrength;
    sharedUniforms.uBloomBoost.value = env.bloomStrength;
    sharedUniforms.uFireflyMix.value = env.fireflyMix;
    sharedUniforms.uPixelRatio.value = Math.min(window.devicePixelRatio, 2);

    // 1. Update swaying hero stem geometry & measure instantaneous stem sway velocity
    heroStem.updateGeometry(elapsedTime, env.windStrength);
    currTipPos.copy(evaluateHeroStem(0.75, elapsedTime, env.windStrength));
    const stemSwaySpeed = currTipPos.distanceTo(prevTipPos) / Math.max(dt, 0.001);
    const swayVelX = (currTipPos.x - prevTipPos.x) / Math.max(dt, 0.001);
    prevTipPos.copy(currTipPos);

    // 2. Hero stem dewdrops: visible condensation growth (tiny bead -> plump teardrop!),
    //    smooth downward gravity glide once heavy, wind-shake detachment & slow re-condensation!
    for (const d of heroDrops) {
      if (d.attached) {
        if (d.growth < 1.0) {
          d.growth = Math.min(1.0, d.growth + dt / d.growDuration);
        }
        const easeG = 1.0 - Math.pow(1.0 - d.growth, 1.55);
        const curSize = d.size * (0.14 + 0.86 * easeG);
        const gravitySag = 0.92 + 0.24 * easeG;
        d.mesh.scale.set(curSize * 0.96, curSize * gravitySag, curSize * 0.96);

        const weightFactor = THREE.MathUtils.smoothstep(d.growth, 0.52, 1.0);
        d.currentT -= dt * d.glideSpeed * (0.10 + 0.95 * weightFactor) * (0.55 + env.windStrength * 0.9);
        const hitLowerEdge = d.currentT < 0.08;
        const hitPerchTop = d.baseT > 0.56 && d.currentT < 0.565;

        const heightFlex = Math.pow(d.currentT, 1.4);
        const windShake = stemSwaySpeed * heightFlex * (0.4 + 0.95 * weightFactor) * (0.65 + env.windStrength * 1.4);
        if (d.growth > 0.65 && windShake > d.threshold * 0.35) {
          d.shakeAccum += dt * (windShake - d.threshold * 0.25);
        } else {
          d.shakeAccum = Math.max(0, d.shakeAccum - dt * 0.14);
        }

        const center = evaluateHeroStem(d.currentT, elapsedTime, env.windStrength);
        const stemRad = THREE.MathUtils.lerp(0.032, 0.009, Math.pow(d.currentT, 0.85));
        const offsetR = stemRad + curSize * 0.72;
        const tremble = d.shakeAccum > d.threshold * 0.55 ? Math.sin(elapsedTime * 42.0) * 0.004 : 0;
        d.mesh.position.set(
          center.x + Math.cos(d.angle) * offsetR + tremble,
          center.y,
          center.z + Math.sin(d.angle) * offsetR
        );

        if (d.shakeAccum > d.threshold || hitLowerEdge || hitPerchTop) {
          d.attached = false;
          d.mesh.visible = false;
          d.regrowTimer = 0;
          d.regrowDelay = 1.4 + Math.random() * 2.6;
          d.shakeAccum = 0;

          tmpDropVel.set(
            swayVelX * 0.65 + Math.cos(d.angle) * 0.14,
            -0.12,
            Math.sin(d.angle) * 0.14
          );
          spawnFallingDrop(d.mesh.position, tmpDropVel, curSize);
        }
      } else {
        d.regrowTimer += dt;
        if (d.regrowTimer > d.regrowDelay) {
          d.attached = true;
          d.currentT = d.baseT;
          d.growth = 0.04;
          d.mesh.visible = true;
        }
      }
    }

    // 3. Companion stem dewdrops: visible condensation swelling, downward glide & wind-gust detachment!
    for (const cd of companionDrops) {
      if (cd.attached) {
        if (cd.growth < 1.0) {
          cd.growth = Math.min(1.0, cd.growth + dt / cd.growDuration);
        }
        const easeG = 1.0 - Math.pow(1.0 - cd.growth, 1.55);
        const curSize = cd.size * (0.14 + 0.86 * easeG);
        cd.mesh.scale.set(curSize * 0.96, curSize * (0.92 + 0.22 * easeG), curSize * 0.96);

        const weightFactor = THREE.MathUtils.smoothstep(cd.growth, 0.55, 1.0);
        cd.t -= dt * cd.glideSpeed * (0.12 + 0.92 * weightFactor) * (0.6 + env.windStrength * 1.1);
        const pt = cd.curve.getPointAt(THREE.MathUtils.clamp(cd.t, 0.05, 0.98));
        const flex = Math.pow(cd.t, 1.85);
        const sway =
          (Math.sin(elapsedTime * 1.15 + cd.cfg.phase) * 0.65 +
            Math.sin(elapsedTime * 2.3 + cd.cfg.phase * 1.7) * 0.28) *
          (0.04 + env.windStrength * 0.18) *
          flex;
        const swayDeriv =
          Math.abs(
            Math.cos(elapsedTime * 1.15 + cd.cfg.phase) * 0.75 +
              Math.cos(elapsedTime * 2.3 + cd.cfg.phase * 1.7) * 0.64
          ) *
          (0.04 + env.windStrength * 0.18) *
          flex *
          3.8;

        if (cd.growth > 0.68 && swayDeriv > cd.threshold * 0.32) {
          cd.shakeAccum += dt * (swayDeriv - cd.threshold * 0.22);
        }

        const stemR = cd.cfg.r * THREE.MathUtils.lerp(1.1, 0.22, cd.t) + curSize * 0.70;
        cd.mesh.position.set(
          pt.x + sway + Math.cos(cd.angle) * stemR,
          pt.y,
          pt.z + sway * 0.4 + Math.sin(cd.angle) * stemR
        );

        if (cd.t < 0.12 || cd.shakeAccum > cd.threshold) {
          cd.attached = false;
          cd.mesh.visible = false;
          cd.regrowTimer = 0;
          cd.regrowDelay = 1.6 + Math.random() * 2.8;
          cd.shakeAccum = 0;
          tmpDropVel.set((Math.random() - 0.5) * 0.22, -0.15, (Math.random() - 0.5) * 0.15);
          spawnFallingDrop(cd.mesh.position, tmpDropVel, curSize);
        }
      } else {
        cd.regrowTimer += dt;
        if (cd.regrowTimer > cd.regrowDelay) {
          cd.attached = true;
          cd.t = cd.baseT;
          cd.growth = 0.04;
          cd.mesh.visible = true;
        }
      }
    }

    // Gentle living condensation shimmer & micro-swelling on spider-silk dew pearls
    for (let sIdx = 0; sIdx < silkThreads.length; sIdx++) {
      const st = silkThreads[sIdx];
      for (let bIdx = 0; bIdx < st.beads.length; bIdx++) {
        const b = st.beads[bIdx];
        const cycle = (elapsedTime * 0.08 + sIdx * 0.33 + bIdx * 0.17) % 1.0;
        const swell = 0.45 + 0.65 * Math.sin(cycle * Math.PI);
        const baseSz = 0.010 + (bIdx % 3) * 0.004;
        b.bead.scale.setScalar(baseSz * swell);
      }
    }

    // 3B. Update real 3D falling refractive teardrops (gravity + vertical stretch + breeze drift)
    for (const f of fallingPool) {
      if (!f.active) continue;
      f.vel.y -= dt * 4.6;
      f.vel.x += Math.sin(elapsedTime * 1.3) * env.windStrength * dt * 0.45;
      f.mesh.position.addScaledVector(f.vel, dt);
      // Elongate teardrop subtly as falling speed increases
      const stretch = 1.0 + Math.min(Math.abs(f.vel.y) * 0.22, 0.85);
      const squeeze = 1.0 / Math.sqrt(stretch);
      f.mesh.scale.set(f.baseSize * squeeze, f.baseSize * stretch * 1.15, f.baseSize * squeeze);
      if (f.mesh.position.y < -3.4) {
        f.active = false;
        f.mesh.visible = false;
      }
    }

    // Subtle shimmer on gossamer silk threads
    silkMat.opacity = (0.14 + env.bloomStrength * 0.16) * (1.0 - env.fireflyMix * 0.4);
    silkMat.color.copy(env.sunColor).lerp(new THREE.Color(0xffffff), 0.45);

    // 4. Update interactive sparkling dew burst particles
    let burstDirty = false;
    for (let i = 0; i < burstCount; i++) {
      if (burstLife[i] > 0) {
        burstDirty = true;
        burstLife[i] -= dt;
        burstVelocities[i].y -= dt * 1.45;
        burstVelocities[i].multiplyScalar(1.0 - dt * 0.8);
        burstPositions[i * 3] += burstVelocities[i].x * dt;
        burstPositions[i * 3 + 1] += burstVelocities[i].y * dt;
        burstPositions[i * 3 + 2] += burstVelocities[i].z * dt;
        burstSizes[i] = Math.max(0, burstLife[i] * 0.095);
      } else if (burstSizes[i] > 0) {
        burstDirty = true;
        burstSizes[i] = 0;
      }
    }
    if (burstDirty) {
      burstGeo.attributes.position.needsUpdate = true;
      burstGeo.attributes.aSize.needsUpdate = true;
    }

    // 5. Return exact butterfly perch transform on the swaying hero stem at t = 0.50
    //    Offset precisely for BUTTERFLY_SCALE = 0.66 so all 6 delicate feet hug the grass culm!
    const perchT = 0.50;
    p0.copy(evaluateHeroStem(perchT - 0.02, elapsedTime, env.windStrength));
    p1.copy(evaluateHeroStem(perchT + 0.02, elapsedTime, env.windStrength));
    stemDir.subVectors(p1, p0).normalize();
    perchQuat.setFromUnitVectors(tmpUp, stemDir);
    perchPos.copy(evaluateHeroStem(perchT, elapsedTime, env.windStrength));
    perchPos.z += 0.092;

    return { perchPos, perchQuat, stemSwaySpeed };
  }

  return {
    group,
    triggerDewBurst,
    spawnFallingDrop,
    update,
  };
}
