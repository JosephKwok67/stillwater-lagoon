import { clamp } from '../noise.js';

/**
 * Procedural Studio Ghibli Coastal Zoned Soundscape v2 (`src/audio/ambientBed.js`).
 * Zero External Audio Files!
 * Layers:
 *   1. Coastal surf swell (stronger on water / South Bay / East Harbor)
 *   2. Meadow & West Valley windmill breeze (boosted in West Valley & breezy_clear weather)
 *   3. Sunshower soft warm rainfall bed (auto-lowpasses to cozy 320Hz rain-on-roof indoors!)
 *   4. Contextual wildlife & zoned coastal chimes:
 *      - Morning / Sunny: coastal pentatonic songbirds
 *      - Sunset / Night (non-snowy): summer/autumn crickets
 *      - East Harbor (`x > 32`): distant brass harbor buoy bell
 *      - Central Plaza (`|x| < 22, z < -34`): gentle wooden wind-chime note
 */
export function createAmbientBed(audioEngine) {
  let started = false;
  let waveGain = null;
  let waveFilter = null;
  let breezeGain = null;
  let breezeFilter = null;
  let rainGain = null;
  let rainFilter = null;

  let birdTimer = 3.5;
  let cricketTimer = 2.5;
  let zoneChimeTimer = 6.5;

  function startBed(ctx) {
    if (started) return;
    const pink = audioEngine.getPinkNoiseBuffer();
    const bus = audioEngine.getBus('ambient');
    if (!pink || !bus) return;
    started = true;

    // 1. Coastal Surf Swell
    const waveSrc = ctx.createBufferSource();
    waveSrc.buffer = pink;
    waveSrc.loop = true;

    waveFilter = ctx.createBiquadFilter();
    waveFilter.type = 'lowpass';
    waveFilter.frequency.value = 340;
    waveFilter.Q.value = 0.7;

    waveGain = ctx.createGain();
    waveGain.gain.value = 0.08;

    const waveLfo = ctx.createOscillator();
    waveLfo.type = 'sine';
    waveLfo.frequency.value = 0.14;
    const waveLfoAmp = ctx.createGain();
    waveLfoAmp.gain.value = 0.042;
    waveLfo.connect(waveLfoAmp);
    waveLfoAmp.connect(waveGain.gain);

    const waveLfoFreq = ctx.createGain();
    waveLfoFreq.gain.value = 140;
    waveLfo.connect(waveLfoFreq);
    waveLfoFreq.connect(waveFilter.frequency);

    waveSrc.connect(waveFilter);
    waveFilter.connect(waveGain);
    waveGain.connect(bus);
    waveSrc.start();
    waveLfo.start();

    // 2. Soft Coastal Meadow & Windmill Breeze
    const breezeSrc = ctx.createBufferSource();
    breezeSrc.buffer = pink;
    breezeSrc.loop = true;
    breezeSrc.playbackRate.value = 1.18;

    breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'bandpass';
    breezeFilter.frequency.value = 820;
    breezeFilter.Q.value = 1.6;

    breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.032;

    const breezeLfo = ctx.createOscillator();
    breezeLfo.type = 'sine';
    breezeLfo.frequency.value = 0.09;
    const breezeLfoAmp = ctx.createGain();
    breezeLfoAmp.gain.value = 0.018;
    breezeLfo.connect(breezeLfoAmp);
    breezeLfoAmp.connect(breezeGain.gain);

    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(bus);
    breezeSrc.start(0, 1.3);
    breezeLfo.start();

    // 3. Sunshower Warm Rainfall Layer (silenced when dry, muffled to 320Hz cozy roof rain indoors!)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = pink;
    rainSrc.loop = true;
    rainSrc.playbackRate.value = 1.45;

    rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 1850;
    rainFilter.Q.value = 0.6;

    rainGain = ctx.createGain();
    rainGain.gain.value = 0.0001;

    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(bus);
    rainSrc.start(0, 0.7);
  }

  audioEngine.onUnlock(startBed);

  function triggerBirdChirp() {
    const ctx = audioEngine.getContext();
    const bus = audioEngine.getBus('ambient');
    if (!ctx || !bus || !audioEngine.tryAcquireVoice(0.45)) return;

    const now = ctx.currentTime;
    const roots = [1760, 1975, 2093, 2349, 2637];
    const base = roots[Math.floor(Math.random() * roots.length)];
    const notes = Math.random() < 0.55 ? [base, base * 1.18] : [base, base * 1.25, base * 1.12];

    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * 0.94, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.06, t0 + 0.06);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.98, t0 + 0.11);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.018, t0 + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.115);

      osc.connect(env);
      env.connect(bus);
      osc.start(t0);
      osc.stop(t0 + 0.13);
    });
  }

  function triggerCricketChirp() {
    const ctx = audioEngine.getContext();
    const bus = audioEngine.getBus('ambient');
    if (!ctx || !bus || !audioEngine.tryAcquireVoice(0.35)) return;

    const now = ctx.currentTime;
    const freq = 3850 + Math.random() * 480;
    const pulses = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < pulses; i++) {
      const t0 = now + i * 0.075;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.0085, t0 + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);

      osc.connect(env);
      env.connect(bus);
      osc.start(t0);
      osc.stop(t0 + 0.065);
    }
  }

  function triggerHarborBuoyBell() {
    const ctx = audioEngine.getContext();
    const bus = audioEngine.getBus('ambient');
    if (!ctx || !bus || !audioEngine.tryAcquireVoice(0.85)) return;

    const now = ctx.currentTime;
    [523.25, 1046.5 * 1.004].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(idx === 0 ? 0.016 : 0.006, now + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, now + (idx === 0 ? 1.15 : 0.65));
      osc.connect(env);
      env.connect(bus);
      osc.start(now);
      osc.stop(now + 1.2);
    });
  }

  function triggerPlazaWindChime() {
    const ctx = audioEngine.getContext();
    const bus = audioEngine.getBus('ambient');
    if (!ctx || !bus || !audioEngine.tryAcquireVoice(0.6)) return;

    const now = ctx.currentTime;
    const pent = [1046.5, 1174.6, 1318.5, 1568.0, 1760.0];
    const freq = pent[Math.floor(Math.random() * pent.length)];
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.011, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
    osc.connect(env);
    env.connect(bus);
    osc.start(now);
    osc.stop(now + 0.72);
  }

  return {
    update(dt, {
      weatherKey = 'sunny',
      insideBuilding = false,
      onWater = true,
      playerX = 0,
      playerZ = 0,
      seasonId = 'spring',
    } = {}) {
      const isIndoor = Boolean(insideBuilding);
      const isOnWater = Boolean(onWater);
      audioEngine.setIndoor(isIndoor);

      if (!started) return;
      const ctx = audioEngine.getContext();
      if (!ctx || ctx.state !== 'running') return;

      // Smooth spatial zone weights (zero hard cutoffs!)
      const harborWeight = clamp((playerX - 24) / 28, 0, 1);
      const valleyWeight = clamp((-24 - playerX) / 32, 0, 1);
      const plazaDist = Math.hypot(playerX, playerZ + 48);
      const plazaWeight = clamp(1 - plazaDist / 26, 0, 1);

      const now = ctx.currentTime;
      const snowHush = weatherKey === 'snowfall' ? 0.68 : 1.0;
      const targetWave = (isOnWater ? 0.095 : 0.056 + harborWeight * 0.032 - valleyWeight * 0.025) * snowHush;

      const windMul =
        weatherKey === 'breezy_clear'
          ? 1.72
          : weatherKey === 'overcast'
          ? 1.45
          : weatherKey === 'sunshower'
          ? 1.15
          : weatherKey === 'night' || weatherKey === 'snowfall'
          ? 0.62
          : weatherKey === 'morning'
          ? 0.85
          : 1.05;
      const targetBreeze = (isOnWater ? 0.030 : 0.040 + valleyWeight * 0.024) * windMul;

      const targetRain = weatherKey === 'sunshower' ? (isIndoor ? 0.048 : 0.072) : 0.0001;
      const targetRainFreq = isIndoor ? 340 : 1900;

      waveGain.gain.setTargetAtTime(targetWave, now, 0.4);
      breezeGain.gain.setTargetAtTime(targetBreeze, now, 0.45);
      breezeFilter.frequency.setTargetAtTime(
        weatherKey === 'breezy_clear' ? 980 : 720 + valleyWeight * 160,
        now,
        0.5
      );
      rainGain.gain.setTargetAtTime(targetRain, now, 0.55);
      rainFilter.frequency.setTargetAtTime(targetRainFreq, now, 0.45);

      if (isIndoor) return;

      // Contextual wildlife & coastal zone chimes
      const safeDt = clamp(dt, 0, 0.1);
      if (
        (weatherKey === 'morning' || weatherKey === 'sunny' || weatherKey === 'breezy_clear') &&
        seasonId !== 'winter'
      ) {
        birdTimer -= safeDt;
        if (birdTimer <= 0) {
          birdTimer = (weatherKey === 'morning' ? 3.8 : 6.4) + Math.random() * 5.2;
          triggerBirdChirp();
        }
      } else if ((weatherKey === 'sunset' || weatherKey === 'night') && seasonId !== 'winter') {
        cricketTimer -= safeDt;
        if (cricketTimer <= 0) {
          cricketTimer = 2.6 + Math.random() * 4.2;
          triggerCricketChirp();
        }
      }

      // East Harbor buoy bell or Central Plaza wooden wind chime
      if (harborWeight > 0.35 || plazaWeight > 0.35) {
        zoneChimeTimer -= safeDt;
        if (zoneChimeTimer <= 0) {
          zoneChimeTimer = 8.5 + Math.random() * 7.5;
          if (harborWeight > plazaWeight) triggerHarborBuoyBell();
          else triggerPlazaWindChime();
        }
      }
    },
  };
}
