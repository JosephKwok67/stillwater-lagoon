import { clamp } from '../noise.js';

/**
 * Zero-Dependency WebAudio Mixer Engine for Stillwater Lagoon.
 * - Single shared AudioContext unlocked gracefully on first user gesture
 * - Clean 3-bus routing: Ambient (with indoor lowpass + ducking) / SFX / Voice -> Master
 * - Pre-baked reusable pink & white noise buffers (zero runtime buffer allocation!)
 * - Hard concurrent voice cap (<= 24) per performance budget
 */
const MAX_ACTIVE_VOICES = 24;

export function createAudioEngine(initialSettings = {}) {
  const settings = {
    muted: Boolean(initialSettings.muted),
    master: typeof initialSettings.master === 'number' ? initialSettings.master : 0.85,
    ambient: typeof initialSettings.ambient === 'number' ? initialSettings.ambient : 0.72,
    sfx: typeof initialSettings.sfx === 'number' ? initialSettings.sfx : 0.85,
    voice: typeof initialSettings.voice === 'number' ? initialSettings.voice : 0.80,
  };

  let ctx = null;
  let masterGain = null;
  let ambientBus = null;
  let ambientIndoorFilter = null;
  let ambientDuckGain = null;
  let sfxBus = null;
  let voiceBus = null;
  let pinkNoiseBuffer = null;
  let whiteNoiseBuffer = null;
  let activeVoices = 0;
  let unlocked = false;
  let isIndoor = false;
  let isDucked = false;
  const unlockCallbacks = new Set();

  function buildNoiseBuffers(audioCtx) {
    const sr = audioCtx.sampleRate;
    const len = sr * 4;

    // 4-second looping smooth pink noise (Paul Kellet's filter) for ocean waves & warm breeze
    const pink = audioCtx.createBuffer(1, len, sr);
    const pData = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.095;
      b6 = white * 0.115926;
    }
    // Crossfade loop ends over 0.15s so looping noise NEVER clicks!
    const fade = Math.floor(sr * 0.15);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      pData[len - fade + i] = pData[len - fade + i] * (1 - t) + pData[i] * t;
    }
    pinkNoiseBuffer = pink;

    // 2-second white noise buffer for short water splashes, cast whooshes & paper rustle
    const whiteLen = sr * 2;
    const wBuf = audioCtx.createBuffer(1, whiteLen, sr);
    const wData = wBuf.getChannelData(0);
    for (let i = 0; i < whiteLen; i++) {
      wData[i] = Math.random() * 2 - 1;
    }
    whiteNoiseBuffer = wBuf;
  }

  function applyGains(immediate = false) {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const ramp = immediate ? 0.01 : 0.08;
    const mVal = settings.muted ? 0.0001 : Math.max(0.0001, clamp(settings.master, 0, 1));
    masterGain.gain.setTargetAtTime(mVal, now, ramp);
    ambientBus.gain.setTargetAtTime(clamp(settings.ambient, 0, 1), now, ramp);
    sfxBus.gain.setTargetAtTime(clamp(settings.sfx, 0, 1), now, ramp);
    voiceBus.gain.setTargetAtTime(clamp(settings.voice, 0, 1), now, ramp);
    if (ambientIndoorFilter) {
      ambientIndoorFilter.frequency.setTargetAtTime(isIndoor ? 460 : 18000, now, 0.22);
    }
    if (ambientDuckGain) {
      ambientDuckGain.gain.setTargetAtTime(isDucked ? 0.44 : 1.0, now, 0.14);
    }
  }

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 3;
      comp.attack.value = 0.006;
      comp.release.value = 0.18;

      masterGain = ctx.createGain();
      ambientBus = ctx.createGain();
      ambientIndoorFilter = ctx.createBiquadFilter();
      ambientIndoorFilter.type = 'lowpass';
      ambientIndoorFilter.frequency.value = 18000;
      ambientDuckGain = ctx.createGain();
      ambientDuckGain.gain.value = 1.0;

      sfxBus = ctx.createGain();
      voiceBus = ctx.createGain();

      ambientBus.connect(ambientIndoorFilter);
      ambientIndoorFilter.connect(ambientDuckGain);
      ambientDuckGain.connect(masterGain);
      sfxBus.connect(masterGain);
      voiceBus.connect(masterGain);
      masterGain.connect(comp);
      comp.connect(ctx.destination);

      buildNoiseBuffers(ctx);
      applyGains(true);
      return ctx;
    } catch {
      return null;
    }
  }

  function unlock() {
    const audio = ensureContext();
    if (!audio) return false;
    if (audio.state === 'suspended') {
      audio.resume().catch(() => {});
    }
    if (!unlocked) {
      unlocked = true;
      for (const cb of unlockCallbacks) {
        try {
          cb(audio);
        } catch {
          // ignore
        }
      }
      unlockCallbacks.clear();
    }
    return true;
  }

  // Unlock smoothly on first user interaction anywhere on the page
  const onFirstGesture = () => {
    if (unlock()) {
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
    }
  };
  window.addEventListener('pointerdown', onFirstGesture, true);
  window.addEventListener('keydown', onFirstGesture, true);

  function tryAcquireVoice(durationSec = 0.3) {
    if (settings.muted || !ctx || ctx.state !== 'running') return false;
    if (activeVoices >= MAX_ACTIVE_VOICES) return false;
    activeVoices += 1;
    window.setTimeout(() => {
      activeVoices = Math.max(0, activeVoices - 1);
    }, Math.max(40, Math.ceil((durationSec + 0.05) * 1000)));
    return true;
  }

  return {
    unlock,
    ensureContext,
    isUnlocked: () => unlocked,
    getSettings: () => ({ ...settings }),
    getContext: () => ctx,
    getBus(name) {
      if (!ctx) return null;
      if (name === 'ambient') return ambientBus;
      if (name === 'voice') return voiceBus;
      return sfxBus;
    },
    getPinkNoiseBuffer: () => pinkNoiseBuffer,
    getWhiteNoiseBuffer: () => whiteNoiseBuffer,
    tryAcquireVoice,

    onUnlock(cb) {
      if (unlocked && ctx) {
        cb(ctx);
      } else {
        unlockCallbacks.add(cb);
      }
    },

    setSettings(patch) {
      Object.assign(settings, patch);
      applyGains(false);
    },

    setIndoor(flag) {
      const next = Boolean(flag);
      if (next === isIndoor) return;
      isIndoor = next;
      applyGains(false);
    },

    setDucking(flag) {
      const next = Boolean(flag);
      if (next === isDucked) return;
      isDucked = next;
      applyGains(false);
    },
  };
}
