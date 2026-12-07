import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { SPECIES_CONFIG } from './species.js';
import { createButterfly } from './butterfly.js';
import { createAtmosphere, PRESET_TIMELINE } from './atmosphere.js';
import { createEcosystem } from './ecosystem.js';
import { createSoundscape } from './audio.js';

// ==========================================
// 1. Renderer, Scene, Camera & Post-Processing
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  36, // Telephoto macro feel (approx 85–105mm framing)
  window.innerWidth / window.innerHeight,
  0.08,
  80
);
// Hero opening framing: balanced 105mm macro framing with generous breathing room for all species
camera.position.set(2.05, 0.34, 3.25);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true, // Enables crisp instant PNG wallpaper capture
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

// Post-processing: delicate optical bloom for backlit wing rims, sun flare & dewdrop glints
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.26, // delicate optical bloom strength
  0.52, // soft lens flare radius
  0.88  // high threshold so only sun core, dewdrop glints & fireflies bloom (never washing out wings!)
);
composer.addPass(bloomPass);

const outputPass = new OutputPass();
composer.addPass(outputPass);

// ==========================================
// 2. Smooth Damped Orbit Controls
// ==========================================
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.06, 0.14, 0.16);
controls.enableDamping = true;
controls.dampingFactor = 0.045;
controls.enablePan = false;
controls.minDistance = 1.85;
controls.maxDistance = 6.2;
controls.minPolarAngle = Math.PI * 0.24;
controls.maxPolarAngle = Math.PI * 0.74;
controls.rotateSpeed = 0.62;
controls.zoomSpeed = 0.75;
controls.update();

// ==========================================
// 3. Assemble Living Scene Modules
// ==========================================
const atmosphere = createAtmosphere(scene);
const ecosystem = createEcosystem(scene);
const butterfly = createButterfly('pieris', (pos, vel, radius) => {
  ecosystem.spawnFallingDrop(pos, vel, radius);
});
scene.add(butterfly.root);
const soundscape = createSoundscape();

// ==========================================
// 4. Cinematic Choreography & State
// ==========================================
const state = {
  autoOrbit: true,
  autoCycle: false,
  orbitPhase: 0.42, // radians starting in hero 3/4 position
  orbitRadius: 2.95,
  currentSpecies: 'pieris',
  userInteracted: false,
};

// Gently fade hint pill after first interaction or 8 seconds
const hintPill = document.getElementById('hint-pill');
function markInteracted() {
  if (!state.userInteracted) {
    state.userInteracted = true;
    hintPill.classList.add('faded');
  }
}
setTimeout(() => hintPill.classList.add('faded'), 9500);

// Pause auto-orbit smoothly if user drags the camera directly
controls.addEventListener('start', () => {
  markInteracted();
  if (state.autoOrbit) {
    setAutoOrbit(false);
  }
});

// ==========================================
// 5. Interactive Click-to-Flutter & Hover Raycasting
// ==========================================
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };

function updatePointer(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}

renderer.domElement.addEventListener('pointermove', (e) => {
  updatePointer(e);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObject(butterfly.hitMesh, false);
  container.classList.toggle('hover-butterfly', hit.length > 0);
});

renderer.domElement.addEventListener('pointerdown', (e) => {
  pointerDownPos = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('pointerup', (e) => {
  const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  if (dist > 6) return; // Ignore camera orbit drags
  updatePointer(e);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObject(butterfly.hitMesh, false);
  if (hit.length > 0) {
    markInteracted();
    triggerButterflyMoment();
  }
});

function triggerButterflyMoment() {
  butterfly.triggerFlutter(2.7);
  ecosystem.triggerDewBurst(butterfly.root.position);
  soundscape.playFlutterSparkle();
}

// ==========================================
// 6. HUD Controls Binding
// ==========================================
const titleCn = document.getElementById('title-cn');
const titleLatin = document.getElementById('title-latin');
const titleMeta = document.getElementById('title-meta');

const sliderTime = document.getElementById('slider-time');
const valTime = document.getElementById('val-time');
const sliderWind = document.getElementById('slider-wind');
const valWind = document.getElementById('val-wind');
const sliderWing = document.getElementById('slider-wing');
const valWing = document.getElementById('val-wing');
const sliderBloom = document.getElementById('slider-bloom');
const valBloom = document.getElementById('val-bloom');

const btnOrbit = document.getElementById('btn-orbit');
const btnCycle = document.getElementById('btn-cycle');
const btnFlutter = document.getElementById('btn-flutter');
const btnSnapshot = document.getElementById('btn-snapshot');
const btnAudio = document.getElementById('btn-audio');
const btnCollapse = document.getElementById('btn-collapse');
const btnZenRestore = document.getElementById('btn-zen-restore');
const hudPanel = document.getElementById('hud-panel');
const shutterFlash = document.getElementById('shutter-flash');

const speciesButtons = Array.from(document.querySelectorAll('[data-species]'));
const presetButtons = Array.from(document.querySelectorAll('[data-preset]'));

function syncPresetHighlight(t) {
  let closestId = 'sunrise';
  let minDiff = Infinity;
  for (const [id, pt] of Object.entries(PRESET_TIMELINE)) {
    const diff = Math.abs(t - pt);
    if (diff < minDiff) {
      minDiff = diff;
      closestId = id;
    }
  }
  presetButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.preset === closestId);
  });
}

function setAutoOrbit(enabled) {
  state.autoOrbit = enabled;
  btnOrbit.classList.toggle('active', enabled);
  if (enabled) {
    // Capture current azimuth & radius smoothly so resuming never snaps
    const offset = camera.position.clone().sub(controls.target);
    state.orbitRadius = THREE.MathUtils.clamp(offset.length(), 2.2, 4.0);
    state.orbitPhase = Math.atan2(offset.x, offset.z);
  }
}

// Species Switcher
speciesButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    markInteracted();
    const id = btn.dataset.species;
    if (id === state.currentSpecies) return;
    state.currentSpecies = id;
    speciesButtons.forEach((b) => b.classList.toggle('active', b === btn));

    const sp = SPECIES_CONFIG[id];
    titleCn.textContent = sp.nameCn;
    titleLatin.textContent = sp.latin;
    titleMeta.textContent = sp.meta;

    butterfly.setSpecies(id);
    ecosystem.triggerDewBurst(butterfly.root.position);
    soundscape.playFlutterSparkle();
  });
});

// Atmosphere Presets
presetButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    markInteracted();
    state.autoCycle = false;
    btnCycle.classList.remove('active');
    const id = btn.dataset.preset;
    const t = PRESET_TIMELINE[id];
    atmosphere.setPreset(id);
    sliderTime.value = String(t);
    syncPresetHighlight(t);
  });
});

// Timeline Slider
sliderTime.addEventListener('input', () => {
  markInteracted();
  state.autoCycle = false;
  btnCycle.classList.remove('active');
  const t = parseFloat(sliderTime.value);
  atmosphere.setTimeline(t);
  syncPresetHighlight(t);
});

// Wind Slider
sliderWind.addEventListener('input', () => {
  const v = parseFloat(sliderWind.value);
  atmosphere.env.windStrength = v;
  valWind.textContent = `${Math.round(v * 100)}%`;
});

// Wing Rhythm Slider
sliderWing.addEventListener('input', () => {
  const v = parseFloat(sliderWing.value);
  butterfly.setWingRhythm(v);
  valWing.textContent = `${Math.round(v * 100)}%`;
});

// Bloom & Bokeh Slider
sliderBloom.addEventListener('input', () => {
  const v = parseFloat(sliderBloom.value);
  atmosphere.env.bloomStrength = v;
  valBloom.textContent = `${Math.round(v * 100)}%`;
});

// Action Buttons
btnOrbit.addEventListener('click', () => {
  markInteracted();
  setAutoOrbit(!state.autoOrbit);
});

btnCycle.addEventListener('click', () => {
  markInteracted();
  state.autoCycle = !state.autoCycle;
  btnCycle.classList.toggle('active', state.autoCycle);
});

btnFlutter.addEventListener('click', () => {
  markInteracted();
  triggerButterflyMoment();
});

// One-click HD PNG Wallpaper Snapshot
btnSnapshot.addEventListener('click', () => {
  markInteracted();
  // Trigger subtle camera shutter flash
  shutterFlash.classList.add('flash');
  requestAnimationFrame(() => {
    composer.render();
    const dataUrl = renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `morning-dew-${state.currentSpecies}-${Date.now()}.png`;
    a.click();
    setTimeout(() => shutterFlash.classList.remove('flash'), 60);
  });
});

// Audio Toggle
const muteL1 = document.getElementById('audio-mute-line1');
const muteL2 = document.getElementById('audio-mute-line2');
const wave1 = document.getElementById('audio-wave1');
const wave2 = document.getElementById('audio-wave2');

btnAudio.addEventListener('click', () => {
  markInteracted();
  const on = soundscape.toggle();
  btnAudio.classList.toggle('active', on);
  muteL1.style.display = on ? 'none' : '';
  muteL2.style.display = on ? 'none' : '';
  wave1.style.display = on ? '' : 'none';
  wave2.style.display = on ? '' : 'none';
});

// Panel Collapse Toggle
btnCollapse.addEventListener('click', () => {
  hudPanel.classList.toggle('collapsed');
});

// Zen Mode (Hide / Restore all UI)
function toggleZenMode() {
  document.body.classList.toggle('zen-mode');
}
btnZenRestore.addEventListener('click', toggleZenMode);

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'h' || e.key === 'H') {
    toggleZenMode();
  } else if (e.code === 'Space') {
    e.preventDefault();
    triggerButterflyMoment();
  }
});

// Resize handler
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.setSize(w, h);
});

// ==========================================
// 7. Main Animation Loop
// ==========================================
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  // Optional slow atmospheric light flow
  if (state.autoCycle) {
    const nextT = (atmosphere.env.targetTimeline + dt * 0.022) % 1.0;
    atmosphere.setTimeline(nextT);
    sliderTime.value = nextT.toFixed(3);
    syncPresetHighlight(nextT);
  }

  // Update living atmosphere & lights
  atmosphere.update(dt, elapsed, camera);
  valTime.textContent = atmosphere.env.label;

  // Modulate Bloom delicately based on slider & night firefly mode
  bloomPass.strength = 0.10 + atmosphere.env.bloomStrength * 0.30 + atmosphere.env.fireflyMix * 0.10;
  bloomPass.threshold = THREE.MathUtils.lerp(0.95, 0.80, atmosphere.env.bloomStrength) - atmosphere.env.fireflyMix * 0.08;

  // Update ecosystem (hero stem sway, gliding/falling dewdrops, god rays, mist, bokeh)
  const { perchPos, perchQuat, stemSwaySpeed } = ecosystem.update(dt, elapsed, atmosphere.env);
  butterfly.root.position.copy(perchPos);
  butterfly.root.quaternion.copy(perchQuat);

  // Update butterfly breathing, aeroelastic wings, antennae & wing-mounted dewdrops
  butterfly.update(dt, elapsed, atmosphere.env, stemSwaySpeed);

  // Update procedural soundscape
  soundscape.update(atmosphere.env.windStrength, atmosphere.env.fireflyMix);

  // Smooth cinematic auto-orbit sweeping between 3/4 profile, dorsal open view & golden backlight!
  if (state.autoOrbit) {
    state.orbitPhase += dt * 0.14;
    // Sweep gracefully across the front/side backlit arc [-1.35 .. +1.35 rad] with lush macro breathing room
    const sweepAzimuth = Math.sin(state.orbitPhase * 0.65) * 1.24;
    const sweepY = 0.24 + Math.sin(state.orbitPhase * 0.48 + 0.6) * 0.44;
    const targetDist = 3.65 + Math.cos(state.orbitPhase * 0.42) * 0.32;

    const desiredX = controls.target.x + Math.sin(sweepAzimuth) * targetDist;
    const desiredZ = controls.target.z + Math.cos(sweepAzimuth) * targetDist;
    const desiredY = controls.target.y + sweepY;

    camera.position.x += (desiredX - camera.position.x) * Math.min(1, dt * 1.4);
    camera.position.y += (desiredY - camera.position.y) * Math.min(1, dt * 1.4);
    camera.position.z += (desiredZ - camera.position.z) * Math.min(1, dt * 1.4);
  }

  // Subtle focus follow on the swaying perch height
  controls.target.y += (perchPos.y + 0.08 - controls.target.y) * Math.min(1, dt * 3.0);
  controls.target.x += (perchPos.x - controls.target.x) * Math.min(1, dt * 3.0);
  controls.update();

  composer.render();
}

// Dismiss loading screen smoothly once first frame renders
const loader = document.getElementById('loader');
requestAnimationFrame(() => {
  animate();
  setTimeout(() => loader.classList.add('hidden'), 320);
});
