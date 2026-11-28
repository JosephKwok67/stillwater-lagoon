import { clamp } from '../noise.js';

/**
 * Procedural Studio Ghibli Coastal Soundscape (Zero External Audio Files!).
 * Layers:
 *   1. Gentle coastal surf swell (slow LFO-breathing pink noise through warm lowpass/bandpass)
 *   2. Soft meadow & harbor breeze (modulated by weather wind strength)
 *   3. Contextual wildlife calls:
 *      - Morning / Sunny: occasional pentatonic coastal songbird warbles
 *      - Sunset / Night: delicate summer evening cricket chirps
 * Automatically muffled cleanly when stepping indoors via audioEngine.setIndoor().
 */
export function createAmbientBed(audioEngine) {
  let started = false;
  let waveGain = null;
  let waveFilter = null;
  let breezeGain = null;
  let breezeFilter = null;

  let birdTimer = 3.5;
  let cricketTimer = 2.5;
  let currentWeather = 'sunny';
  let isIndoor = false;
  let isOnWater = true;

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

    // Slow breathing LFO (0.14 Hz ≈ 7s natural lagoon wave period)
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

    // 2. Soft Coastal Meadow Breeze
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
  }

  audioEngine.onUnlock(startBed);

  function triggerBirdChirp() {
    const ctx = audioEngine.getContext();
    const bus = audioEngine.getBus('ambient');
    if (!ctx || !bus || !audioEngine.tryAcquireVoice(0.45)) return;

    const now = ctx.currentTime;
    // Cozy coastal pentatonic songbird notes (high, airy, very quiet)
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

  return {
    update(dt, { weatherKey = 'sunny', insideBuilding = false, onWater = true } = {}) {
      currentWeather = weatherKey;
      isIndoor = Boolean(insideBuilding);
      isOnWater = Boolean(onWater);
      audioEngine.setIndoor(isIndoor);

      if (!started) return;
      const ctx = audioEngine.getContext();
      if (!ctx || ctx.state !== 'running') return;

      const now = ctx.currentTime;
      const targetWave = isOnWater ? 0.095 : 0.062;
      const windMul =
        weatherKey === 'overcast' ? 1.55 : weatherKey === 'night' ? 0.65 : weatherKey === 'morning' ? 0.85 : 1.05;
      const targetBreeze = (isOnWater ? 0.032 : 0.044) * windMul;

      waveGain?.gain.setTargetAtTime(targetWave, now, 0.45);
      breezeGain?.gain.setTargetAtTime(targetBreeze, now, 0.45);
      breezeFilter?.frequency.setTargetAtTime(weatherKey === 'overcast' ? 680 : 880, now, 0.5);

      // Gentle occasional birds in morning/sunny outdoors
      if (!isIndoor && (currentWeather === 'morning' || currentWeather === 'sunny')) {
        birdTimer -= clamp(dt, 0, 0.1);
        if (birdTimer <= 0) {
          birdTimer = currentWeather === 'morning' ? 4.2 + Math.random() * 5.0 : 6.5 + Math.random() * 8.0;
          triggerBirdChirp();
        }
      }

      // Gentle summer crickets in sunset/night outdoors
      if (!isIndoor && (currentWeather === 'sunset' || currentWeather === 'night')) {
        cricketTimer -= clamp(dt, 0, 0.1);
        if (cricketTimer <= 0) {
          cricketTimer = currentWeather === 'night' ? 2.8 + Math.random() * 4.2 : 5.0 + Math.random() * 6.5;
          triggerCricketChirp();
        }
      }
    },
  };
}
