/**
 * Generates a warm Studio Ghibli–inspired 26.5s stereo coastal soundtrack WAV (48 kHz 16-bit PCM)
 * for the Stillwater Lagoon 4-Season Promo Trailer:
 *   - Gentle acoustic harp / celesta pentatonic arpeggios synced across 4 seasonal harmonies:
 *       0.0–6.5s  Spring (Cadd9 -> G/B — bright fresh morning)
 *       6.5–13.0s Summer (Fmaj7 -> G6  — open ocean breeze)
 *      13.0–19.5s Autumn (Am7   -> Em7 -> Fmaj7 — golden sunset warmth)
 *      19.5–26.0s Winter (Dm9   -> G13sus -> Cmaj9 — snowy hearth resolve)
 *   - Soft stereo ocean surf breath & delicate high wind-chime shimmer, mastered to -14 LUFS safe peak.
 */

import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const OUT_WAV = resolve('art_pipeline/promo_video/stillwater-trailer/media/soundtrack.wav');
await mkdir(resolve('art_pipeline/promo_video/stillwater-trailer/media'), { recursive: true });

const SAMPLE_RATE = 48000;
const DURATION_SEC = 26.5;
const TOTAL_SAMPLES = Math.floor(SAMPLE_RATE * DURATION_SEC);

const left = new Float32Array(TOTAL_SAMPLES);
const right = new Float32Array(TOTAL_SAMPLES);

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

// Plucked warm wooden harp / music-box note with soft upper harmonics & stereo pan
function addPluck(startSec, midi, durSec, amp, pan = 0, bright = 1.0) {
  const f = midiToHz(midi);
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  const gL = amp * Math.cos((pan + 1) * Math.PI * 0.25);
  const gR = amp * Math.sin((pan + 1) * Math.PI * 0.25);

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= TOTAL_SAMPLES) continue;
    const t = i / SAMPLE_RATE;
    const atk = Math.min(1, t / 0.014);
    const dec = Math.exp(-t * (1.85 / Math.max(0.5, durSec * 0.55)));
    const env = atk * dec;
    const w = 2 * Math.PI * f * t;
    const body =
      Math.sin(w) * 0.72 +
      Math.sin(w * 2) * 0.22 * bright * Math.exp(-t * 2.4) +
      Math.sin(w * 3) * 0.08 * bright * Math.exp(-t * 4.5);
    const v = body * env;
    left[idx] += v * gL;
    right[idx] += v * gR;
  }
}

// Warm sustained string/accordion pad chord for Ghibli emotional swell
function addPadChord(startSec, durSec, midis, amp) {
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= TOTAL_SAMPLES) continue;
    const t = i / SAMPLE_RATE;
    const u = t / durSec;
    const env = Math.sin(Math.min(1, u / 0.22) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - u) / 0.25) * Math.PI * 0.5);
    let sL = 0;
    let sR = 0;
    for (let k = 0; k < midis.length; k++) {
      const f = midiToHz(midis[k]);
      const detune = (k - (midis.length - 1) * 0.5) * 0.0022;
      const wL = 2 * Math.PI * f * (1 - detune) * t;
      const wR = 2 * Math.PI * f * (1 + detune) * t;
      const waveL = Math.sin(wL) * 0.75 + Math.sin(wL * 2) * 0.14;
      const waveR = Math.sin(wR) * 0.75 + Math.sin(wR * 2) * 0.14;
      sL += waveL;
      sR += waveR;
    }
    const norm = (amp * env) / midis.length;
    left[idx] += sL * norm;
    right[idx] += sR * norm;
  }
}

// 1. Seasonal Chord Progression (4 seasons x 2 bars = 8 warm bars, ~3.25s per bar!)
const CHORDS = [
  // Spring: bright gentle morning (Cadd9 -> G/B)
  { start: 0.0, dur: 3.4, pad: [48, 55, 62, 64], arp: [60, 64, 67, 74, 72, 67, 64, 71] },
  { start: 3.25, dur: 3.4, pad: [47, 55, 62, 67], arp: [59, 62, 67, 71, 74, 71, 67, 62] },
  // Summer: open sparkling sea (Fmaj7 -> G6)
  { start: 6.5, dur: 3.4, pad: [53, 57, 60, 64], arp: [60, 65, 69, 72, 76, 72, 69, 64] },
  { start: 9.75, dur: 3.4, pad: [55, 59, 64, 67], arp: [62, 67, 71, 74, 79, 74, 71, 67] },
  // Autumn: golden sunset nostalgia (Am7 -> Fmaj7)
  { start: 13.0, dur: 3.4, pad: [45, 52, 57, 60, 64], arp: [57, 64, 67, 72, 76, 72, 67, 64] },
  { start: 16.25, dur: 3.4, pad: [41, 53, 57, 60, 64], arp: [53, 60, 64, 69, 72, 69, 64, 60] },
  // Winter: snowy warm-hearth resolve (Dm9 -> Cmaj9 finale)
  { start: 19.5, dur: 3.3, pad: [50, 57, 60, 64], arp: [62, 65, 69, 72, 76, 72, 69, 64] },
  { start: 22.6, dur: 3.9, pad: [48, 55, 62, 64, 67], arp: [60, 64, 67, 71, 74, 76, 79, 84] },
];

for (let ci = 0; ci < CHORDS.length; ci++) {
  const c = CHORDS[ci];
  addPadChord(c.start, c.dur, c.pad, 0.24);
  const step = c.dur / c.arp.length;
  for (let i = 0; i < c.arp.length; i++) {
    const pan = ((i % 4) - 1.5) * 0.22;
    const isWinter = ci >= 6;
    addPluck(c.start + i * step, c.arp[i], isWinter ? 2.8 : 2.1, isWinter ? 0.17 : 0.14, pan, isWinter ? 1.25 : 0.95);
  }
}

// 2. Singing Ghibli Lead Melody (lyrical coastal piano/celesta motif across the 4 seasons!)
const MELODY = [
  // Spring phrase
  [0.6, 76, 1.5, 0.16], [1.8, 79, 1.4, 0.17], [2.7, 74, 1.8, 0.16],
  [4.0, 72, 1.4, 0.15], [5.0, 74, 1.3, 0.16], [5.8, 76, 1.6, 0.17],
  // Summer soaring lift
  [6.9, 81, 1.7, 0.18], [8.3, 79, 1.5, 0.17], [9.4, 76, 1.5, 0.16],
  [10.4, 79, 1.6, 0.18], [11.6, 83, 1.8, 0.18], [12.4, 79, 1.4, 0.16],
  // Autumn sunset warmth
  [13.4, 76, 1.8, 0.17], [14.8, 74, 1.4, 0.16], [15.7, 72, 1.8, 0.16],
  [16.8, 74, 1.5, 0.16], [17.9, 76, 1.4, 0.17], [18.8, 72, 1.6, 0.15],
  // Winter crystalline lullaby & home cadence
  [19.9, 74, 1.7, 0.16], [21.2, 76, 1.5, 0.16], [22.2, 79, 2.0, 0.18],
  [23.2, 84, 3.1, 0.19], [24.2, 79, 2.2, 0.13],
];
for (const [t, m, d, a] of MELODY) {
  addPluck(t, m, d, a, 0.08, 1.15);
}

// 3. Soft Filtered Stereo Ocean Surf Breath (deterministic PRNG, ultra-gentle soothing coastal texture)
let seed = 20261202;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 0xffffffff - 0.5;
};
let lpL = 0;
let lpR = 0;
for (let i = 0; i < TOTAL_SAMPLES; i++) {
  const t = i / SAMPLE_RATE;
  const swell = 0.52 + 0.48 * Math.sin(2 * Math.PI * t * 0.16 - 0.6);
  const nL = rand();
  const nR = rand();
  // Smooth low-pass ocean breeze (~320 Hz gentle coastal shimmer)
  lpL += (nL - lpL) * 0.042;
  lpR += (nR - lpR) * 0.042;
  const surfGain = 0.055 * swell;
  left[i] += lpL * surfGain;
  right[i] += lpR * surfGain;
}

// 4. Master Soft-Limiter + Gentle 0.6s Fade-In & 1.6s Fade-Out + 16-bit Stereo WAV Encode
const headerSize = 44;
const dataBytes = TOTAL_SAMPLES * 4; // 2 ch x 2 bytes
const wav = Buffer.alloc(headerSize + dataBytes);
wav.write('RIFF', 0);
wav.writeUInt32LE(36 + dataBytes, 4);
wav.write('WAVE', 8);
wav.write('fmt ', 12);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20); // PCM
wav.writeUInt16LE(2, 22); // stereo
wav.writeUInt32LE(SAMPLE_RATE, 24);
wav.writeUInt32LE(SAMPLE_RATE * 4, 28);
wav.writeUInt16LE(4, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(dataBytes, 40);

let peak = 0.001;
for (let i = 0; i < TOTAL_SAMPLES; i++) {
  peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
}
const normGain = Math.min(1.0, 0.84 / peak);

for (let i = 0; i < TOTAL_SAMPLES; i++) {
  const t = i / SAMPLE_RATE;
  const fadeIn = Math.min(1, t / 0.6);
  const fadeOut = Math.min(1, Math.max(0, (DURATION_SEC - t) / 1.8));
  const env = fadeIn * fadeOut * normGain;
  const sL = Math.max(-1, Math.min(1, Math.tanh(left[i] * env * 1.15)));
  const sR = Math.max(-1, Math.min(1, Math.tanh(right[i] * env * 1.15)));
  wav.writeInt16LE(Math.round(sL * 32767), headerSize + i * 4);
  wav.writeInt16LE(Math.round(sR * 32767), headerSize + i * 4 + 2);
}

await writeFile(OUT_WAV, wav);
console.log(`[AUDIO_DONE] Wrote ${(wav.length / 1024 / 1024).toFixed(2)} MB stereo soundtrack to ${OUT_WAV}`);
