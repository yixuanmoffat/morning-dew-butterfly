/**
 * Pure Web Audio API procedural nature soundscape:
 * - Soft filtered morning breeze reacting to Wind slider
 * - Warm ethereal pentatonic pad with slow breathing LFO
 * - Occasional distant gentle morning birdsong / twilight chimes
 * - Delicate crystalline sparkle note on butterfly flutter
 */
export function createSoundscape() {
  let ctx = null;
  let masterGain = null;
  let windGain = null;
  let windFilter = null;
  let enabled = false;
  let birdTimer = null;
  let currentFireflyMix = 0;

  function init() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    ctx = new AudioCtx();

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(ctx.destination);

    // 1. Soft morning breeze (pink-ish filtered noise buffer)
    const bufferLen = ctx.sampleRate * 4;
    const noiseBuffer = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.01) * 0.35;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.7;

    windGain = ctx.createGain();
    windGain.gain.value = 0.12;

    noiseSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    noiseSrc.start();

    // 2. Ultra-gentle ethereal warm ambient pad (D major 9th pentatonic harmonics)
    const freqs = [146.83, 220.0, 293.66, 369.99, 440.0];
    const padGain = ctx.createGain();
    padGain.gain.value = 0.022;
    padGain.connect(masterGain);

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? 'sine' : 'triangle';
      osc.frequency.value = f;

      const oscGain = ctx.createGain();
      oscGain.gain.value = idx < 2 ? 0.35 : 0.14;

      // Slow breathing amplitude LFO per voice
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07 + idx * 0.023;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.08;
      lfo.connect(lfoGain);
      lfoGain.connect(oscGain.gain);
      lfo.start();

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 780;

      osc.connect(lp);
      lp.connect(oscGain);
      oscGain.connect(padGain);
      osc.start();
    });

    scheduleAmbientAccent();
  }

  function playSoftBirdChirp() {
    if (!ctx || !enabled) return;
    const now = ctx.currentTime;
    const notes = currentFireflyMix > 0.55 ? [880, 1174.66, 1318.5, 1760] : [2200, 2650, 2950, 3200];
    const baseFreq = notes[Math.floor(Math.random() * notes.length)];

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const g = ctx.createGain();

    if (currentFireflyMix > 0.55) {
      // Soft twilight crystal chime
      osc.frequency.setValueAtTime(baseFreq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.032, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 1.45);
    } else {
      // Distant delicate double-chirp morning bird
      osc.frequency.setValueAtTime(baseFreq * 0.92, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.98, now + 0.18);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.018, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  }

  function scheduleAmbientAccent() {
    if (birdTimer) clearTimeout(birdTimer);
    birdTimer = setTimeout(() => {
      if (enabled) playSoftBirdChirp();
      scheduleAmbientAccent();
    }, 3600 + Math.random() * 5200);
  }

  function playFlutterSparkle() {
    if (!ctx || !enabled) return;
    const now = ctx.currentTime;
    const pentatonic = [587.33, 739.99, 880.0, 1174.66, 1318.51];
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const f = pentatonic[Math.floor(Math.random() * pentatonic.length)];
      osc.frequency.setValueAtTime(f, now + i * 0.065);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + i * 0.065);
      g.gain.exponentialRampToValueAtTime(0.025, now + i * 0.065 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.065 + 0.75);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.8);
    }
  }

  function setEnabled(nextState) {
    enabled = nextState;
    if (enabled) {
      init();
      if (ctx.state === 'suspended') ctx.resume();
      masterGain.gain.cancelScheduledValues(ctx.currentTime);
      masterGain.gain.setTargetAtTime(0.9, ctx.currentTime, 0.35);
    } else if (ctx && masterGain) {
      masterGain.gain.cancelScheduledValues(ctx.currentTime);
      masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.25);
    }
  }

  function update(windStrength, fireflyMix) {
    currentFireflyMix = fireflyMix;
    if (!ctx || !enabled) return;
    windGain.gain.setTargetAtTime(0.06 + windStrength * 0.16, ctx.currentTime, 0.15);
    windFilter.frequency.setTargetAtTime(320 + windStrength * 420, ctx.currentTime, 0.15);
  }

  return {
    toggle() {
      setEnabled(!enabled);
      return enabled;
    },
    isEnabled: () => enabled,
    playFlutterSparkle,
    update,
  };
}
