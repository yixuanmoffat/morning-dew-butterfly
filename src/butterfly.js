import * as THREE from 'three';
import { SPECIES_CONFIG, getSpeciesTextures } from './species.js';

/**
 * Custom GLSL Wing Vertex Shader:
 * - Natural 3D cambered curvature
 * - Aeroelastic trailing-edge & wingtip lag during flapping
 * - Gentle wind micro-flutter along thin outer wing margins
 */
const wingVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uFlapVelocity;
  uniform float uWindStrength;
  uniform float uSide;        // +1.0 right wing, -1.0 left wing
  uniform float uIsForewing;  // 1.0 forewing, 0.0 hindwing

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec3 pos = position;
    vec3 norm = normal;

    // Spanwise coordinate (0 at thorax root -> 1 at outer wingtip)
    float span = clamp(uv.x, 0.0, 1.0);
    // Chordwise coordinate (0 trailing edge -> 1 leading costal edge)
    float chord = clamp(uv.y, 0.0, 1.0);
    float trailingSoftness = 1.0 - chord * 0.72;

    // 1. Natural gentle organic camber (slight arch across wing span & chord)
    float camber = sin(span * 3.14159) * 0.042 * (0.45 + 0.55 * sin(chord * 3.14159));
    // Subtle graceful curl near outer tip
    float tipCurl = pow(span, 2.4) * 0.025 * (uIsForewing > 0.5 ? 1.0 : -0.6);

    // 2. Aeroelastic bending lag when flapping (stiff leading edge, flexible trailing tip)
    float flexFactor = pow(span, 1.75) * (0.35 + 0.65 * trailingSoftness);
    float aeroBend = uFlapVelocity * flexFactor * 0.20;

    // 3. Delicate micro-tremor from morning breeze on thin wing membrane
    float microWave = sin(uTime * 5.2 + span * 6.0 + chord * 4.0 + uSide * 1.3)
                    * 0.0085 * pow(span, 1.6) * (0.35 + uWindStrength * 0.85);

    float dispZ = camber + tipCurl + aeroBend + microWave;
    pos.z += dispZ;

    // Approximate perturbed normal from spanwise slope
    float slopeX = (cos(span * 3.14159) * 0.12 - uFlapVelocity * 0.36 * span * trailingSoftness) * uSide;
    norm = normalize(norm + vec3(-slopeX, 0.0, 0.0));

    vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * norm);

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

/**
 * Custom GLSL Wing Fragment Shader:
 * - Double-sided powdery micro-scale wrap diffuse
 * - True backlit Subsurface Scattering (SSS) modulated by botanical vein thickness
 * - Thin-film structural iridescence (Morpho & pearlescent Glasswing)
 * - Crystal membrane Fresnel for Glasswing species
 * - Grazing velvety rim light & atmospheric aerial haze
 */
const wingFragmentShader = /* glsl */ `
  uniform sampler2D uAlbedoMap;
  uniform sampler2D uDataMap;

  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uAmbientColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uBacklitTint;
  uniform float uTranslucency;
  uniform float uIridescence;
  uniform float uIridescenceShift;
  uniform float uGlassStrength;
  uniform float uScaleSheen;
  uniform float uSunIntensity;
  uniform float uGlowBoost;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  // Spectral thin-film interference approximation
  vec3 iridescencePalette(float t) {
    vec3 a = vec3(0.08, 0.38, 0.78);
    vec3 b = vec3(0.24, 0.42, 0.36);
    vec3 c = vec3(1.0, 1.0, 1.0);
    vec3 d = vec3(0.55, 0.25, 0.08);
    return clamp(a + b * cos(6.28318 * (c * t + d)), 0.0, 1.0);
  }

  void main() {
    vec4 dataSample = texture2D(uDataMap, vUv);
    float maskAlpha = dataSample.a;
    if (maskAlpha < 0.03) discard;

    vec4 albedoSample = texture2D(uAlbedoMap, vUv);
    vec3 baseColor = albedoSample.rgb;

    float veinThickness = dataSample.r;
    float membraneThinness = dataSample.g;
    float iridMask = dataSample.b;

    vec3 N = normalize(vWorldNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float ndotl = dot(N, L);

    // 1. Airy, delicate wrap-diffuse mimicking gossamer butterfly wing scales (soft, luminous shadow side)
    float wrapDiffuse = clamp((ndotl + 0.58) / 1.58, 0.0, 1.0);
    vec3 litFront = baseColor * (uAmbientColor * 0.78 + uSunColor * wrapDiffuse * (0.58 * uSunIntensity));

    // 2. Powdery velvety micro-sheen (controlled so edge-on wings stay delicately textured, never blown out!)
    float fresnel = pow(1.0 - ndotv, 3.2);
    float grazingDamp = smoothstep(0.0, 0.22, ndotv);
    float sheenTerm = pow(1.0 - ndotv, 2.2) * grazingDamp * clamp(ndotl * 0.5 + 0.5, 0.0, 1.0);
    vec3 sheen = mix(baseColor, vec3(1.0, 0.97, 0.88), 0.45) * sheenTerm * uScaleSheen * 0.20;

    // 3. Backlit Subsurface Scattering (SSS) — softer, whisper-light vein shadows so light glides ethereally!
    vec3 backLightDir = normalize(-L + N * 0.24);
    float forwardScatter = pow(clamp(dot(V, backLightDir), 0.0, 1.0), 2.6);
    float oppositeFace = clamp(-ndotl * 0.65 + 0.35, 0.0, 1.0);
    float veinBlock = 1.0 - veinThickness * 0.44;
    float sssAmount = (forwardScatter * 0.88 + oppositeFace * 0.42) * membraneThinness * veinBlock * uTranslucency;

    vec3 sssTint = mix(baseColor * 1.12, uBacklitTint, 0.58);
    vec3 subsurface = sssTint * uSunColor * sssAmount * (0.64 + uSunIntensity * 0.36) * (0.78 + uGlowBoost * 0.26);

    // 4. Thin-Film Structural Iridescence (dazzling on Morpho, subtle on Glasswing/Pieris)
    vec3 H = normalize(L + V);
    float ndoth = clamp(dot(N, H), 0.0, 1.0);
    float filmPhase = (1.0 - ndotv) * 1.35 + uIridescenceShift + ndoth * 0.35;
    vec3 iridColor = iridescencePalette(filmPhase);
    float iridPower = uIridescence * iridMask * (0.28 + 0.56 * pow(ndoth, 2.4) + fresnel * 0.32);
    vec3 iridescenceContrib = iridColor * iridPower * (0.48 + uSunIntensity * 0.55);

    // On Morpho, structural blue dominates front-facing view while slightly muted on ventral side
    float dorsalFactor = gl_FrontFacing ? 1.0 : 0.38;
    vec3 color = litFront + sheen + subsurface + iridescenceContrib * dorsalFactor;

    // 5. Delicate Grazing Rim Light from Sun (subtle warm edge highlight without radioactive blowout)
    float sunAlign = clamp(dot(V, -L) * 0.5 + 0.5, 0.0, 1.0);
    vec3 rimLight = uSunColor * fresnel * (0.12 + 0.34 * sunAlign) * (0.45 + uGlowBoost * 0.28);
    color += rimLight * (0.35 + 0.65 * (1.0 - veinThickness * 0.5));

    // 6. Glasswing transparent crystal pane handling
    float finalAlpha = maskAlpha;
    if (uGlassStrength > 0.1) {
      float isGlassCell = smoothstep(0.55, 0.92, membraneThinness) * (1.0 - smoothstep(0.15, 0.45, veinThickness));
      float glassFresnel = pow(1.0 - ndotv, 2.6);
      float glassSpec = pow(ndoth, 48.0) * 0.72;
      vec3 glassHighlight = (uSunColor * glassSpec + mix(uHorizonColor, iridColor, 0.45) * glassFresnel * 0.55);
      color = mix(color, color * 0.32 + glassHighlight + subsurface * 0.38, isGlassCell * uGlassStrength);
      float paneAlpha = clamp(0.14 + glassFresnel * 0.38 + glassSpec * 0.32, 0.12, 0.68);
      finalAlpha = mix(maskAlpha, maskAlpha * paneAlpha, isGlassCell * uGlassStrength);
    }

    // Soft photographic highlight roll-off on wings so delicate veins NEVER wash out into flat white!
    color = color / (1.0 + color * 0.24);

    // Soft delicate alpha (slightly sheer gossamer translucency even on Pieris)
    float sheerAlpha = mix(1.0, 0.91, membraneThinness * (1.0 - veinThickness * 0.6) * uTranslucency * (1.0 - uGlassStrength));
    finalAlpha *= sheerAlpha;

    // Gentle aerial blending with ambient haze
    float camDist = length(cameraPosition - vWorldPos);
    float fogFactor = smoothstep(6.0, 22.0, camDist) * 0.35;
    color = mix(color, uHorizonColor, fogFactor);

    gl_FragColor = vec4(color, finalAlpha);
  }
`;

/**
 * Velvety fuzz shader for butterfly thorax & abdomen (catches bright golden rim hair light).
 */
const fuzzVertexShader = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const fuzzFragmentShader = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uFuzzColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uAmbientColor;
  uniform float uSunIntensity;

  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    float ndotl = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float rim = pow(1.0 - ndotv, 2.2);

    // Subtle anatomical abdomen segment striping
    float seg = 0.88 + 0.12 * sin(vUv.y * 38.0);
    vec3 col = uBaseColor * seg * (uAmbientColor * 0.65 + uSunColor * ndotl * 0.85 * uSunIntensity);

    // Soft backlit fuzz halo along body edges
    float backAlign = clamp(dot(V, -L) * 0.5 + 0.5, 0.0, 1.0);
    col += mix(uFuzzColor, uSunColor, 0.5) * rim * (0.28 + 0.45 * backAlign) * (0.5 + uSunIntensity * 0.35);

    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * Builds a subdivided 3D wing mesh whose local origin (0,0,0) sits exactly at the thorax hinge root.
 * side = +1 (Right wing, extends +X), side = -1 (Left wing, extends -X with clean outward normals).
 */
function createWingGeometry(width, height, rootU, rootV, side) {
  const segX = 36;
  const segY = 28;
  const geom = new THREE.BufferGeometry();
  const positions = [];
  const uvs = [];
  const normals = [];
  const indices = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY; // 0 bottom .. 1 top
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX; // 0 root .. 1 tip
      const x = (u - rootU) * width * side;
      const y = (v - rootV) * height;
      positions.push(x, y, 0);
      uvs.push(u, v);
      normals.push(0, 0, 1);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      if (side > 0) {
        indices.push(a, b, d, a, d, c);
      } else {
        indices.push(a, d, b, a, c, d);
      }
    }
  }

  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setIndex(indices);
  return geom;
}

/**
 * Creates the complete animated procedural 3D Butterfly perched on the hero grass stem,
 * complete with delicate crystal dewdrops resting on her back & wings that shake loose!
 */
export const BUTTERFLY_SCALE = 0.66;

export function createButterfly(initialSpecies = 'pieris', onDropDetached = null) {
  const root = new THREE.Group();
  root.name = 'ButterflyRoot';
  root.scale.setScalar(BUTTERFLY_SCALE);

  // Inner body group allows micro-hover lift & gentle tilt during flutter burst
  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  const cfg = SPECIES_CONFIG[initialSpecies];
  const textures = getSpeciesTextures(initialSpecies);

  // Shared lighting uniforms updated every frame by atmosphere controller
  const sharedUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.4, 0.3, -0.86).normalize() },
    uSunColor: { value: new THREE.Color(1.0, 0.9, 0.72) },
    uAmbientColor: { value: new THREE.Color(0.45, 0.5, 0.42) },
    uHorizonColor: { value: new THREE.Color(0.55, 0.52, 0.38) },
    uSunIntensity: { value: 1.15 },
    uWindStrength: { value: 0.45 },
    uGlowBoost: { value: 0.62 },
  };

  // Wing ShaderMaterials (4 wings share atmosphere uniforms, individual side & flap velocity)
  const makeWingMaterial = (texPair, side, isForewing) =>
    new THREE.ShaderMaterial({
      vertexShader: wingVertexShader,
      fragmentShader: wingFragmentShader,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        ...sharedUniforms,
        uAlbedoMap: { value: texPair.albedoTex },
        uDataMap: { value: texPair.dataTex },
        uBacklitTint: { value: cfg.backlitColor.clone() },
        uTranslucency: { value: cfg.translucency },
        uIridescence: { value: cfg.iridescence },
        uIridescenceShift: { value: cfg.iridescenceShift },
        uGlassStrength: { value: cfg.glassStrength },
        uScaleSheen: { value: cfg.scaleSheen },
        uFlapVelocity: { value: 0 },
        uSide: { value: side },
        uIsForewing: { value: isForewing ? 1.0 : 0.0 },
      },
    });

  // Wing Geometries
  // Forewing root in canvas: u=0.04, canvasY=0.70 -> Three.js v = 1 - 0.70 = 0.30
  const fwRightGeo = createWingGeometry(1.12, 0.96, 0.045, 0.29, 1);
  const fwLeftGeo = createWingGeometry(1.12, 0.96, 0.045, 0.29, -1);
  // Hindwing root in canvas: u=0.04, canvasY=0.25 -> Three.js v = 1 - 0.25 = 0.75
  const hwRightGeo = createWingGeometry(0.88, 0.92, 0.045, 0.74, 1);
  const hwLeftGeo = createWingGeometry(0.88, 0.92, 0.045, 0.74, -1);

  const fwRightMat = makeWingMaterial(textures.forewing, 1.0, true);
  const fwLeftMat = makeWingMaterial(textures.forewing, -1.0, true);
  const hwRightMat = makeWingMaterial(textures.hindwing, 1.0, false);
  const hwLeftMat = makeWingMaterial(textures.hindwing, -1.0, false);

  const wingMaterials = [fwRightMat, fwLeftMat, hwRightMat, hwLeftMat];

  // Wing Pivots attached to dorsal thorax
  const rightWingPivot = new THREE.Group();
  rightWingPivot.position.set(0.022, 0.08, 0.018);
  const leftWingPivot = new THREE.Group();
  leftWingPivot.position.set(-0.022, 0.08, 0.018);

  const fwRightMesh = new THREE.Mesh(fwRightGeo, fwRightMat);
  fwRightMesh.position.set(0, 0.015, 0.006);
  fwRightMesh.renderOrder = 4;

  const hwRightMesh = new THREE.Mesh(hwRightGeo, hwRightMat);
  hwRightMesh.position.set(0, -0.02, -0.008);
  hwRightMesh.rotation.z = -0.04;
  hwRightMesh.renderOrder = 3;

  const fwLeftMesh = new THREE.Mesh(fwLeftGeo, fwLeftMat);
  fwLeftMesh.position.set(0, 0.015, 0.006);
  fwLeftMesh.renderOrder = 4;

  const hwLeftMesh = new THREE.Mesh(hwLeftGeo, hwLeftMat);
  hwLeftMesh.position.set(0, -0.02, -0.008);
  hwLeftMesh.rotation.z = 0.04;
  hwLeftMesh.renderOrder = 3;

  rightWingPivot.add(fwRightMesh, hwRightMesh);
  leftWingPivot.add(fwLeftMesh, hwLeftMesh);

  const wingsContainer = new THREE.Group();
  wingsContainer.add(rightWingPivot, leftWingPivot);
  bodyRig.add(wingsContainer);

  // ==========================================
  // Anatomical Body (Thorax, Abdomen, Head, Eyes, Proboscis, Antennae, 6 Legs)
  // ==========================================
  const fuzzMat = new THREE.ShaderMaterial({
    vertexShader: fuzzVertexShader,
    fragmentShader: fuzzFragmentShader,
    uniforms: {
      uBaseColor: { value: new THREE.Color(cfg.bodyColor) },
      uFuzzColor: { value: new THREE.Color(cfg.fuzzColor) },
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uAmbientColor: sharedUniforms.uAmbientColor,
      uSunIntensity: sharedUniforms.uSunIntensity,
    },
  });

  // Thorax (plump muscular capsule)
  const thoraxGeo = new THREE.SphereGeometry(0.056, 20, 16);
  thoraxGeo.scale(0.84, 1.95, 0.92);
  const thorax = new THREE.Mesh(thoraxGeo, fuzzMat);
  thorax.position.set(0, 0.06, 0.0);
  bodyRig.add(thorax);

  // Tapered curved Abdomen (LatheGeometry)
  const abdPoints = [];
  const abdSegs = 18;
  for (let i = 0; i <= abdSegs; i++) {
    const t = i / abdSegs;
    const r = Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.042;
    const y = -t * 0.44;
    abdPoints.push(new THREE.Vector2(Math.max(0.002, r), y));
  }
  const abdomenGeo = new THREE.LatheGeometry(abdPoints, 18);
  // Subtle natural ventral curve along abdomen
  const abdPos = abdomenGeo.attributes.position;
  for (let i = 0; i < abdPos.count; i++) {
    const y = abdPos.getY(i);
    const bend = Math.pow(-y / 0.44, 1.8) * 0.045;
    abdPos.setZ(i, abdPos.getZ(i) + bend);
  }
  abdomenGeo.computeVertexNormals();
  const abdomen = new THREE.Mesh(abdomenGeo, fuzzMat);
  abdomen.position.set(0, -0.02, 0.0);
  bodyRig.add(abdomen);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.195, -0.008);
  bodyRig.add(headGroup);

  const headGeo = new THREE.SphereGeometry(0.044, 18, 14);
  headGeo.scale(1.08, 0.92, 0.94);
  const head = new THREE.Mesh(headGeo, fuzzMat);
  headGroup.add(head);

  // Glossy Faceted Compound Eyes (catch bright sunlight specularity!)
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: 0x161c14,
    roughness: 0.14,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const eyeGeo = new THREE.SphereGeometry(0.028, 16, 14);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.036, 0.004, -0.008);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.036, 0.004, -0.008);
  headGroup.add(rightEye, leftEye);

  // Coiled Spiral Proboscis tucked under head
  const probPts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const angle = t * Math.PI * 3.1;
    const radius = 0.024 * (1.0 - t * 0.65);
    probPts.push(new THREE.Vector3(0, -0.038 - Math.cos(angle) * radius, -0.024 - Math.sin(angle) * radius));
  }
  const probCurve = new THREE.CatmullRomCurve3(probPts);
  const probGeo = new THREE.TubeGeometry(probCurve, 28, 0.0042, 6, false);
  const darkChitinMat = new THREE.MeshStandardMaterial({
    color: 0x26241f,
    roughness: 0.45,
    metalness: 0.1,
  });
  const proboscis = new THREE.Mesh(probGeo, darkChitinMat);
  headGroup.add(proboscis);

  // Slender Curved Clubbed Antennae (with subtle independent animation)
  const buildAntenna = (side) => {
    const antGroup = new THREE.Group();
    antGroup.position.set(side * 0.018, 0.028, -0.01);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.055, 0.11, -0.02),
      new THREE.Vector3(side * 0.13, 0.22, -0.01),
      new THREE.Vector3(side * 0.19, 0.31, 0.025),
      new THREE.Vector3(side * 0.215, 0.345, 0.048),
    ]);
    const shaftGeo = new THREE.TubeGeometry(curve, 24, 0.0034, 6, false);
    const shaft = new THREE.Mesh(shaftGeo, darkChitinMat);
    antGroup.add(shaft);

    // Classic clubbed tip
    const clubGeo = new THREE.SphereGeometry(0.0085, 10, 8);
    clubGeo.scale(0.85, 2.3, 0.85);
    const club = new THREE.Mesh(clubGeo, darkChitinMat);
    club.position.set(side * 0.216, 0.348, 0.050);
    club.rotation.z = -side * 0.48;
    club.rotation.x = 0.45;
    antGroup.add(club);

    headGroup.add(antGroup);
    return antGroup;
  };
  const rightAntenna = buildAntenna(1);
  const leftAntenna = buildAntenna(-1);

  // 6 Slender Articulated Legs gripping the hero grass stem snugly at z ≈ -0.135
  const legsGroup = new THREE.Group();
  bodyRig.add(legsGroup);
  const legPairs = [
    { y0: 0.11, yMid: 0.125, yFoot: 0.14, xOut: 0.048 },
    { y0: 0.06, yMid: 0.045, yFoot: 0.025, xOut: 0.058 },
    { y0: 0.01, yMid: -0.045, yFoot: -0.095, xOut: 0.054 },
  ];
  for (const pair of legPairs) {
    for (const side of [-1, 1]) {
      const legCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.020, pair.y0, -0.026),
        new THREE.Vector3(side * pair.xOut, pair.yMid, -0.078),
        new THREE.Vector3(side * 0.022, pair.yFoot, -0.126),
        new THREE.Vector3(side * 0.004, pair.yFoot - 0.014, -0.146),
      ]);
      const legGeo = new THREE.TubeGeometry(legCurve, 14, 0.0036, 5, false);
      legsGroup.add(new THREE.Mesh(legGeo, darkChitinMat));
    }
  }

  // Clickable proxy hitbox (invisible sphere covering wings/body for effortless clicking)
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 12, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 0.12, 0.45);
  hitMesh.name = 'ButterflyHitbox';
  bodyRig.add(hitMesh);

  // ==========================================
  // Delicate Morning Dewdrops Resting on Butterfly Back & Wings!
  // They ride smoothly on the curved wings & thorax, slide slightly under motion,
  // and shake free into real 3D falling droplets when wings flap or wind sways!
  // ==========================================
  const microDewMat = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uAmbientColor;
      uniform float uSunIntensity;
      uniform float uGlowBoost;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.6);
        vec3 H = normalize(L + V);
        float spec = pow(clamp(dot(N, H), 0.0, 1.0), 120.0) * 4.5 * uSunIntensity;
        float caustic = pow(clamp(dot(-N, L) * 0.5 + 0.5, 0.0, 1.0), 5.0) * smoothstep(0.1, 0.85, ndotv);
        vec3 interior = mix(uAmbientColor * 0.45, uHorizonColor * 1.18, smoothstep(0.0, 1.0, -N.y * 0.5 + 0.5));
        vec3 col = interior + uSunColor * (caustic * 0.65 + spec) + mix(uHorizonColor, uSunColor, 0.6) * fresnel * (1.0 + uGlowBoost * 0.4);
        float alpha = clamp(0.48 + fresnel * 0.50 + clamp(spec, 0.0, 0.55), 0.45, 0.98);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    uniforms: sharedUniforms,
  });

  const microDropGeo = new THREE.SphereGeometry(1.0, 14, 12);
  microDropGeo.scale(1.0, 1.08, 0.82); // Slightly flattened bead clinging by surface tension

  // Curated resting positions on dorsal thorax/abdomen and both wings
  const butterflyDropSpecs = [
    // Dorsal thorax & abdomen back droplets (shake off on vigorous wingbeat or strong wind)
    { parent: bodyRig, x: 0.008, y: 0.105, z: 0.056, r: 0.025, threshold: 0.95, kind: 'back', side: 0 },
    { parent: bodyRig, x: -0.012, y: 0.035, z: 0.052, r: 0.019, threshold: 1.15, kind: 'back', side: 0 },
    { parent: bodyRig, x: 0.005, y: -0.085, z: 0.044, r: 0.022, threshold: 0.85, kind: 'back', side: 0 },
    { parent: bodyRig, x: -0.006, y: -0.195, z: 0.042, r: 0.017, threshold: 1.05, kind: 'back', side: 0 },
    // Right forewing & hindwing surface droplets
    { parent: rightWingPivot, x: 0.34, y: 0.14, z: 0.044, r: 0.028, threshold: 0.55, kind: 'wing', side: 1 },
    { parent: rightWingPivot, x: 0.64, y: 0.25, z: 0.042, r: 0.022, threshold: 0.42, kind: 'wing', side: 1 },
    { parent: rightWingPivot, x: 0.48, y: -0.06, z: 0.036, r: 0.019, threshold: 0.62, kind: 'wing', side: 1 },
    { parent: rightWingPivot, x: 0.38, y: -0.26, z: 0.028, r: 0.024, threshold: 0.50, kind: 'wing', side: 1 },
    // Left forewing & hindwing surface droplets
    { parent: leftWingPivot, x: -0.30, y: 0.16, z: 0.044, r: 0.026, threshold: 0.58, kind: 'wing', side: -1 },
    { parent: leftWingPivot, x: -0.60, y: 0.22, z: 0.042, r: 0.021, threshold: 0.45, kind: 'wing', side: -1 },
    { parent: leftWingPivot, x: -0.45, y: -0.10, z: 0.035, r: 0.020, threshold: 0.64, kind: 'wing', side: -1 },
    { parent: leftWingPivot, x: -0.35, y: -0.28, z: 0.028, r: 0.023, threshold: 0.52, kind: 'wing', side: -1 },
  ];

  const wingDewdrops = butterflyDropSpecs.map((spec, idx) => {
    const mesh = new THREE.Mesh(microDropGeo, microDewMat);
    const initGrowth = 0.24 + ((idx * 0.31) % 0.72);
    mesh.position.set(spec.x, spec.y, spec.z);
    mesh.scale.setScalar(spec.r * (0.16 + 0.84 * initGrowth));
    mesh.renderOrder = 5;
    spec.parent.add(mesh);
    return {
      ...spec,
      mesh,
      baseY: spec.y,
      slideOffset: 0,
      attached: true,
      growth: initGrowth,
      growDuration: 8.5 + (idx % 4) * 2.0,
      regrowTimer: 0,
      regrowDelay: 2.2 + Math.random() * 3.2,
      shakeAccum: 0,
    };
  });

  const tmpWorldPos = new THREE.Vector3();
  const tmpWorldVel = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();

  // ==========================================
  // Lifelike Organic Wing-Breathing & Flutter State Machine
  // ==========================================
  const animState = {
    openness: 0.55,
    prevOpenness: 0.55,
    wingVelocity: 0,
    phase: 0.8,
    flutterTimer: 0,       // > 0 during interactive startled flutter burst
    flutterDuration: 2.8,
    rhythmScale: 0.5,      // Controlled by HUD slider (0..1)
    speciesId: initialSpecies,
  };

  function setSpecies(speciesId) {
    if (!SPECIES_CONFIG[speciesId]) return;
    animState.speciesId = speciesId;
    const sp = SPECIES_CONFIG[speciesId];
    const tex = getSpeciesTextures(speciesId);

    fwRightMat.uniforms.uAlbedoMap.value = tex.forewing.albedoTex;
    fwRightMat.uniforms.uDataMap.value = tex.forewing.dataTex;
    fwLeftMat.uniforms.uAlbedoMap.value = tex.forewing.albedoTex;
    fwLeftMat.uniforms.uDataMap.value = tex.forewing.dataTex;
    hwRightMat.uniforms.uAlbedoMap.value = tex.hindwing.albedoTex;
    hwRightMat.uniforms.uDataMap.value = tex.hindwing.dataTex;
    hwLeftMat.uniforms.uAlbedoMap.value = tex.hindwing.albedoTex;
    hwLeftMat.uniforms.uDataMap.value = tex.hindwing.dataTex;

    for (const mat of wingMaterials) {
      mat.uniforms.uBacklitTint.value.copy(sp.backlitColor);
      mat.uniforms.uTranslucency.value = sp.translucency;
      mat.uniforms.uIridescence.value = sp.iridescence;
      mat.uniforms.uIridescenceShift.value = sp.iridescenceShift;
      mat.uniforms.uGlassStrength.value = sp.glassStrength;
      mat.uniforms.uScaleSheen.value = sp.scaleSheen;
    }

    fuzzMat.uniforms.uBaseColor.value.setHex(sp.bodyColor);
    fuzzMat.uniforms.uFuzzColor.value.setHex(sp.fuzzColor);

    wingsContainer.scale.setScalar(sp.wingScale);
    // Gentle celebratory wing spread when switching species
    triggerFlutter(1.4);
  }

  function triggerFlutter(duration = 2.6) {
    animState.flutterTimer = duration;
    animState.flutterDuration = duration;
  }

  function update(dt, elapsedTime, env, stemSwaySpeed = 0) {
    sharedUniforms.uTime.value = elapsedTime;
    sharedUniforms.uSunDir.value.copy(env.sunDir);
    sharedUniforms.uSunColor.value.copy(env.sunColor);
    sharedUniforms.uAmbientColor.value.copy(env.ambientColor);
    sharedUniforms.uHorizonColor.value.copy(env.horizonColor);
    sharedUniforms.uSunIntensity.value = env.sunIntensity;
    sharedUniforms.uWindStrength.value = env.windStrength;
    sharedUniforms.uGlowBoost.value = env.bloomStrength;

    // Advance organic breathing clock
    const speed = 0.25 + animState.rhythmScale * 1.15;
    animState.phase += dt * speed;

    let targetOpenness;
    let bodyLift = 0;
    let bodyPitch = 0;

    if (animState.flutterTimer > 0) {
      // Graceful startled flutter burst: rapid buoyant beats tapering smoothly to bask
      animState.flutterTimer = Math.max(0, animState.flutterTimer - dt);
      const progress = 1.0 - animState.flutterTimer / animState.flutterDuration;
      const envelope = Math.sin(progress * Math.PI);
      const rapidBeats = 0.5 + 0.5 * Math.sin(progress * Math.PI * 11.0);
      targetOpenness = 0.18 + rapidBeats * 0.80 * (0.45 + 0.55 * envelope);
      bodyLift = Math.pow(envelope, 1.4) * 0.14 * (0.65 + 0.35 * rapidBeats);
      bodyPitch = envelope * 0.12;
    } else {
      // Organic sun-basking cycle: slow opening, peaceful hold with micro-breathing, gentle fold
      const p = animState.phase;
      const macroWave = Math.sin(p * 0.62) * 0.5 + 0.5;
      const shaped = macroWave * macroWave * (3.0 - 2.0 * macroWave);
      const microBreath = Math.sin(p * 2.7) * 0.045 + Math.sin(p * 5.9) * 0.012;
      targetOpenness = THREE.MathUtils.clamp(0.06 + shaped * 0.86 + microBreath, 0.03, 0.96);
    }

    // Smooth inertia
    const lerpRate = animState.flutterTimer > 0 ? 14.0 : 5.5;
    animState.prevOpenness = animState.openness;
    animState.openness += (targetOpenness - animState.openness) * Math.min(1, dt * lerpRate);
    const rawVel = (animState.openness - animState.prevOpenness) / Math.max(dt, 0.001);
    const prevVel = animState.wingVelocity;
    animState.wingVelocity += (THREE.MathUtils.clamp(rawVel, -4.5, 4.5) - animState.wingVelocity) * Math.min(1, dt * 10);
    const wingAccel = Math.abs(animState.wingVelocity - prevVel) / Math.max(dt, 0.001);

    // Map openness [0..1] to realistic dorsal fold angle
    const foldAngle = (1.0 - animState.openness) * 1.38 + 0.12;
    rightWingPivot.rotation.y = -foldAngle;
    leftWingPivot.rotation.y = foldAngle;

    // Tiny natural hindwing follow-through
    const hwLag = THREE.MathUtils.clamp(-animState.wingVelocity * 0.03, -0.07, 0.07);
    hwRightMesh.rotation.y = hwLag;
    hwLeftMesh.rotation.y = -hwLag;

    for (const mat of wingMaterials) {
      mat.uniforms.uFlapVelocity.value = animState.wingVelocity;
    }

    // Subtle lift & recoil of body during active flutter burst (stays firmly perched during calm rest)
    bodyRig.position.z = bodyLift;
    bodyRig.position.y = bodyLift * 0.42;
    bodyRig.rotation.x = -0.04 + bodyPitch - animState.openness * 0.015;

    // Independent delicate antennae twitch & breeze sway
    const antWave = Math.sin(elapsedTime * 2.4) * 0.05 + Math.sin(elapsedTime * 6.8) * 0.018;
    rightAntenna.rotation.z = antWave * (0.6 + env.windStrength * 0.6);
    leftAntenna.rotation.z = -antWave * 0.85 * (0.6 + env.windStrength * 0.6);
    rightAntenna.rotation.x = Math.cos(elapsedTime * 1.9) * 0.04;
    leftAntenna.rotation.x = Math.sin(elapsedTime * 2.1) * 0.04;

    // Update butterfly back & wing dewdrops: gentle sliding, shake-off detachment & condensation regrowth!
    const wingShakeForce = Math.abs(animState.wingVelocity) * 0.55 + Math.min(wingAccel, 12.0) * 0.07;
    const isFluttering = animState.flutterTimer > 0;
    root.updateMatrixWorld(true);

    for (const d of wingDewdrops) {
      if (d.attached) {
        // Gradual visible condensation swelling from tiny micro-bead to plump glistening drop!
        if (d.growth < 1.0) {
          d.growth = Math.min(1.0, d.growth + dt / d.growDuration);
        }
        const easeG = 1.0 - Math.pow(1.0 - d.growth, 1.5);
        const curRadius = d.r * (0.14 + 0.86 * easeG);
        d.mesh.scale.set(curRadius, curRadius * (0.94 + 0.18 * easeG), curRadius);

        // Heavier swollen droplets slowly creep & detach more readily under wingbeats
        const weightFactor = THREE.MathUtils.smoothstep(d.growth, 0.45, 1.0);
        const creepRate = (d.kind === 'wing' ? 0.014 : 0.009) * (0.15 + 0.85 * weightFactor) * (0.4 + env.windStrength * 0.9 + Math.abs(animState.wingVelocity) * 0.5);
        d.slideOffset += dt * creepRate;
        d.mesh.position.y = d.baseY - d.slideOffset;

        const localShake =
          (d.kind === 'wing' ? wingShakeForce * (0.55 + Math.abs(d.x)) : wingShakeForce * 0.35) +
          stemSwaySpeed * 0.72 +
          (isFluttering ? 0.95 : 0.0);

        if ((d.growth > 0.50 || isFluttering) && localShake > d.threshold * 0.45) {
          d.shakeAccum += dt * (localShake - d.threshold * 0.35) * (0.35 + 0.75 * weightFactor);
        } else {
          d.shakeAccum = Math.max(0, d.shakeAccum - dt * 0.25);
        }

        if (d.shakeAccum > d.threshold || d.slideOffset > 0.16) {
          d.attached = false;
          d.mesh.visible = false;
          d.regrowTimer = 0;
          d.regrowDelay = 2.0 + Math.random() * 3.5;
          d.shakeAccum = 0;
          d.slideOffset = 0;

          if (onDropDetached) {
            d.mesh.getWorldPosition(tmpWorldPos);
            d.mesh.getWorldQuaternion(tmpQuat);
            const flick = isFluttering ? 0.85 : 0.32;
            tmpWorldVel.set(
              (d.side !== 0 ? d.side * (0.28 + Math.random() * 0.35) : (Math.random() - 0.5) * 0.25) * flick,
              0.08 + Math.random() * 0.16 * flick,
              (0.22 + Math.random() * 0.32) * flick
            );
            onDropDetached(tmpWorldPos, tmpWorldVel, curRadius * BUTTERFLY_SCALE * 1.15);
          }
        }
      } else {
        d.regrowTimer += dt;
        if (d.regrowTimer > d.regrowDelay) {
          d.attached = true;
          d.growth = 0.05;
          d.mesh.visible = true;
          d.mesh.position.y = d.baseY;
          d.mesh.scale.setScalar(d.r * 0.16);
        }
      }
    }
  }

  return {
    root,
    hitMesh,
    setSpecies,
    triggerFlutter,
    setWingRhythm(val) {
      animState.rhythmScale = val;
    },
    update,
  };
}
