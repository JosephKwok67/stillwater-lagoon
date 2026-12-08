/**
 * Pure Event-Driven Procedural SFX Synthesizer (`src/audio/sfxMap.js`).
 * Subscribes cleanly to `eventBus` with ZERO coupling to Three.js world modules!
 * All sounds are warm, soft, acoustic-inspired Ghibli/Animal Crossing tones.
 */
export function attachSfxListeners(audioEngine, eventBus) {
  function getReady() {
    const ctx = audioEngine.getContext();
    const bus = audioEngine.getBus('sfx');
    if (!ctx || !bus || ctx.state !== 'running') return null;
    return { ctx, bus, now: ctx.currentTime };
  }

  function playCastWhoosh() {
    const r = getReady();
    const wBuf = audioEngine.getWhiteNoiseBuffer();
    if (!r || !wBuf || !audioEngine.tryAcquireVoice(0.32)) return;
    const { ctx, bus, now } = r;

    const src = ctx.createBufferSource();
    src.buffer = wBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(520, now);
    flt.frequency.exponentialRampToValueAtTime(1650, now + 0.14);
    flt.frequency.exponentialRampToValueAtTime(420, now + 0.28);
    flt.Q.value = 2.2;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.29);

    src.connect(flt);
    flt.connect(env);
    env.connect(bus);
    src.start(now, Math.random() * 0.8, 0.32);
  }

  function playWaterPlop(intensity = 1.0) {
    const r = getReady();
    if (!r || !audioEngine.tryAcquireVoice(0.28)) return;
    const { ctx, bus, now } = r;

    // Rounded upward bubble-drop sine
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    const base = 240 + Math.random() * 45;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 2.35, now + 0.11);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.12 * intensity, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    osc.connect(env);
    env.connect(bus);
    osc.start(now);
    osc.stop(now + 0.17);

    // Tiny filtered droplet splash tail
    const wBuf = audioEngine.getWhiteNoiseBuffer();
    if (wBuf) {
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = wBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 1150;
      flt.Q.value = 1.4;
      const nEnv = ctx.createGain();
      nEnv.gain.setValueAtTime(0.0001, now + 0.01);
      nEnv.gain.linearRampToValueAtTime(0.055 * intensity, now + 0.035);
      nEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      nSrc.connect(flt);
      flt.connect(nEnv);
      nEnv.connect(bus);
      nSrc.start(now + 0.01, Math.random() * 0.9, 0.24);
    }
  }

  function playNibbleBloop() {
    const r = getReady();
    if (!r || !audioEngine.tryAcquireVoice(0.16)) return;
    const { ctx, bus, now } = r;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.09);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.075, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(env);
    env.connect(bus);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  function playBiteDingDong() {
    const r = getReady();
    if (!r || !audioEngine.tryAcquireVoice(0.45)) return;
    const { ctx, bus, now } = r;
    const notes = [880, 1174.66]; // A5 -> D6 bright joyful hook bell!
    notes.forEach((freq, i) => {
      const t0 = now + i * 0.085;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.14, t0 + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
      osc.connect(env);
      env.connect(bus);
      osc.start(t0);
      osc.stop(t0 + 0.30);
    });
    playWaterPlop(0.9);
  }

  let lastReelClickMs = 0;
  function playReelClick(tension = 0.2) {
    const nowMs = performance.now();
    const interval = tension > 0.72 ? 105 : 155;
    if (nowMs - lastReelClickMs < interval) return;
    lastReelClickMs = nowMs;

    const r = getReady();
    if (!r || !audioEngine.tryAcquireVoice(0.07)) return;
    const { ctx, bus, now } = r;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    const base = 420 + tension * 340;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.65, now + 0.032);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.042, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
    osc.connect(env);
    env.connect(bus);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  function playCatchFanfare(info = {}) {
    const r = getReady();
    if (!r || !audioEngine.tryAcquireVoice(0.85)) return;
    const { ctx, bus, now } = r;
    const isSpecial = info.grade === '王冠' || info.grade === '大物' || info.isNewSpecies;
    const notes = isSpecial
      ? [523.25, 659.25, 783.99, 1046.5, 1318.51] // C5 E5 G5 C6 E6 radiant fanfare!
      : [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = idx === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.11, t0 + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);
      osc.connect(env);
      env.connect(bus);
      osc.start(t0);
      osc.stop(t0 + 0.45);
    });
  }

  function playReleaseChime() {
    const r = getReady();
    if (!r || !audioEngine.tryAcquireVoice(0.65)) return;
    const { ctx, bus, now } = r;
    [783.99, 659.25, 587.33, 523.25].forEach((freq, idx) => {
      const t0 = now + idx * 0.09;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.075, t0 + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
      osc.connect(env);
      env.connect(bus);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
    playWaterPlop(0.65);
  }

  function playLineSnap() {
    const r = getReady();
    if (!r || !audioEngine.tryAcquireVoice(0.32)) return;
    const { ctx, bus, now } = r;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.22);
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 900;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.075, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(flt);
    flt.connect(env);
    env.connect(bus);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  function playDoorCreak(opened = true) {
    const r = getReady();
    if (!r || !audioEngine.tryAcquireVoice(0.34)) return;
    const { ctx, bus, now } = r;

    // Gentle wooden creak pitch glide + warm timber latch tap
    const osc = ctx.createOscillator();
    const flt = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(opened ? 185 : 240, now);
    osc.frequency.exponentialRampToValueAtTime(opened ? 265 : 155, now + 0.22);
    flt.type = 'bandpass';
    flt.frequency.value = 460;
    flt.Q.value = 2.8;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.085, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    osc.connect(flt);
    flt.connect(env);
    env.connect(bus);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  function playOarStroke() {
    const r = getReady();
    const pBuf = audioEngine.getPinkNoiseBuffer();
    if (!r || !pBuf || !audioEngine.tryAcquireVoice(0.38)) return;
    const { ctx, bus, now } = r;
    const src = ctx.createBufferSource();
    src.buffer = pBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(340, now);
    flt.frequency.exponentialRampToValueAtTime(760, now + 0.16);
    flt.frequency.exponentialRampToValueAtTime(280, now + 0.34);
    flt.Q.value = 1.3;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.075, now + 0.08);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    src.connect(flt);
    flt.connect(env);
    env.connect(bus);
    src.start(now, Math.random() * 2.5, 0.38);
  }

  function playFootstep(surface = 'grass') {
    const r = getReady();
    const pBuf = audioEngine.getPinkNoiseBuffer();
    if (!r || !pBuf || !audioEngine.tryAcquireVoice(0.10)) return;
    const { ctx, bus, now } = r;
    const src = ctx.createBufferSource();
    src.buffer = pBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = surface === 'wood' ? 'bandpass' : 'lowpass';
    flt.frequency.value = surface === 'wood' ? 520 : 620;
    flt.Q.value = surface === 'wood' ? 2.4 : 0.8;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(surface === 'wood' ? 0.048 : 0.036, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    src.connect(flt);
    flt.connect(env);
    env.connect(bus);
    src.start(now, Math.random() * 3.0, 0.09);
  }

  function playCoinChime() {
    const r = getReady();
    if (!r || !audioEngine.tryAcquireVoice(0.32)) return;
    const { ctx, bus, now } = r;
    [660, 880].forEach((freq, idx) => {
      const t0 = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.095, t0 + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      osc.connect(env);
      env.connect(bus);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }

  function playMorningSunriseChord() {
    const r = getReady();
    if (!r || !audioEngine.tryAcquireVoice(1.1)) return;
    const { ctx, bus, now } = r;
    [349.23, 440.0, 523.25, 698.46].forEach((freq, idx) => {
      const t0 = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.065, t0 + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.72);
      osc.connect(env);
      env.connect(bus);
      osc.start(t0);
      osc.stop(t0 + 0.76);
    });
  }

  function playPaperRustle() {
    const r = getReady();
    const wBuf = audioEngine.getWhiteNoiseBuffer();
    if (!r || !wBuf || !audioEngine.tryAcquireVoice(0.16)) return;
    const { ctx, bus, now } = r;
    const src = ctx.createBufferSource();
    src.buffer = wBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 2100;
    flt.Q.value = 1.2;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.032, now + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    src.connect(flt);
    flt.connect(env);
    env.connect(bus);
    src.start(now, Math.random() * 1.2, 0.15);
  }

  function playFarmAction(kind = 'till') {
    const r = getReady();
    if (!r || !audioEngine.tryAcquireVoice(0.45)) return;
    const { ctx, bus, now } = r;

    if (kind === 'till' || kind === 'plant') {
      const pBuf = audioEngine.getPinkNoiseBuffer();
      if (pBuf) {
        const src = ctx.createBufferSource();
        src.buffer = pBuf;
        const flt = ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.value = kind === 'till' ? 420 : 880;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.085, now + 0.015);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        src.connect(flt);
        flt.connect(env);
        env.connect(bus);
        src.start(now, Math.random() * 2.0, 0.16);
      }
      if (kind === 'plant') {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now + 0.03);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.11);
        env.gain.setValueAtTime(0.0001, now + 0.03);
        env.gain.linearRampToValueAtTime(0.06, now + 0.045);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
        osc.connect(env);
        env.connect(bus);
        osc.start(now + 0.03);
        osc.stop(now + 0.15);
      }
      return;
    }

    if (kind === 'water') {
      [580, 740, 660, 860].forEach((freq, idx) => {
        const t0 = now + idx * 0.055;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 0.82, t0);
        osc.frequency.exponentialRampToValueAtTime(freq, t0 + 0.06);
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(0.055, t0 + 0.012);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
        osc.connect(env);
        env.connect(bus);
        osc.start(t0);
        osc.stop(t0 + 0.11);
      });
      return;
    }

    // harvest / fertilize / craft: warm cozy pentatonic marimba sparkle!
    const notes =
      kind === 'harvest'
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === 'craft'
          ? [440, 554.37, 659.25, 880]
          : [587.33, 783.99, 987.77];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.09, t0 + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
      osc.connect(env);
      env.connect(bus);
      osc.start(t0);
      osc.stop(t0 + 0.30);
    });
  }

  function playToolSwing({ toolId = 'axe', hit = true } = {}) {
    if (!hit) {
      playCastWhoosh();
      return;
    }
    if (toolId === 'bucket') {
      playWaterPlop(0.85);
      return;
    }
    const r = getReady();
    if (!r || !audioEngine.tryAcquireVoice(0.24)) return;
    const { ctx, bus, now } = r;
    if (toolId === 'pickaxe') {
      // Crisp bright metallic-stone pickaxe clink
      [1320, 1780].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.018);
        osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.14);
        env.gain.setValueAtTime(0.0001, now + idx * 0.018);
        env.gain.linearRampToValueAtTime(0.11, now + idx * 0.018 + 0.008);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
        osc.connect(env);
        env.connect(bus);
        osc.start(now + idx * 0.018);
        osc.stop(now + 0.19);
      });
      return;
    }
    if (toolId === 'hoe') {
      // Soft earthy hoe thud
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(64, now + 0.12);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.16, now + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      osc.connect(env);
      env.connect(bus);
      osc.start(now);
      osc.stop(now + 0.16);
      return;
    }
    // Crisp cozy woody axe chop thwack + warm chime pop
    const thud = ctx.createOscillator();
    const tEnv = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(215, now);
    thud.frequency.exponentialRampToValueAtTime(72, now + 0.11);
    tEnv.gain.setValueAtTime(0.0001, now);
    tEnv.gain.linearRampToValueAtTime(0.19, now + 0.008);
    tEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    thud.connect(tEnv);
    tEnv.connect(bus);
    thud.start(now);
    thud.stop(now + 0.16);

    const snap = ctx.createOscillator();
    const sEnv = ctx.createGain();
    snap.type = 'sine';
    snap.frequency.setValueAtTime(520, now + 0.035);
    snap.frequency.exponentialRampToValueAtTime(780, now + 0.13);
    sEnv.gain.setValueAtTime(0.0001, now + 0.035);
    sEnv.gain.linearRampToValueAtTime(0.075, now + 0.048);
    sEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    snap.connect(sEnv);
    sEnv.connect(bus);
    snap.start(now + 0.035);
    snap.stop(now + 0.18);
  }

  // Subscribe cleanly to standardized eventBus channels
  const unsubs = [
    eventBus.on('fish:cast', () => playCastWhoosh()),
    eventBus.on('fish:splash', () => playWaterPlop(0.95)),
    eventBus.on('fish:nibble', () => playNibbleBloop()),
    eventBus.on('fish:hooked', () => playBiteDingDong()),
    eventBus.on('fish:lineSnap', () => playLineSnap()),
    eventBus.on('fishing:fightTick', ({ pulling, tension }) => {
      if (pulling) playReelClick(tension);
    }),
    eventBus.on('fishing:caught', (info) => playCatchFanfare(info)),
    eventBus.on('fish:released', () => playReleaseChime()),
    eventBus.on('fish:sold', () => playCoinChime()),
    eventBus.on('crop:sold', () => playCoinChime()),
    eventBus.on('sfx:coin', () => playCoinChime()),
    eventBus.on('sfx:sunriseChord', () => playMorningSunriseChord()),
    eventBus.on('shop:bought', () => playCoinChime()),
    eventBus.on('door:toggled', ({ opened }) => playDoorCreak(opened)),
    eventBus.on('player:modeChanged', ({ next }) => {
      if (next === 'sailing') playWaterPlop(0.75);
      else playFootstep('wood');
    }),
    eventBus.on('boat:oarStroke', () => playOarStroke()),
    eventBus.on('player:step', ({ surface }) => playFootstep(surface)),
    eventBus.on('day:started', ({ fromSleep }) => {
      if (fromSleep) playMorningSunriseChord();
    }),
    eventBus.on('ui:cardOpen', () => playPaperRustle()),
    eventBus.on('farm:sfx', ({ kind }) => playFarmAction(kind)),
    eventBus.on('tool:swing', (payload) => playToolSwing(payload)),
  ];

  return {
    playCoinChime,
    dispose() {
      unsubs.forEach((fn) => fn());
    },
  };
}
