// Original, royalty-free background music beds made in code (no samples, no licences to worry about).
// Four moods: calm, tense, upbeat, funny. Each is an 8-bar loop that ffmpeg repeats under the voice.
const fs = require('fs');
const path = require('path');
const SR = 44100;
const mf = n => 440 * Math.pow(2, (n - 69) / 12);           // midi note -> Hz
const MOODS = {
  calm:   { bpm: 76,  prog: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]], bass: -24, wave: 'sine', pad: 0.2,  kick: 0,    hat: 0,    arp: 0,    pluck: 0.1  },
  tense:  { bpm: 68,  prog: [[45, 52, 57, 60], [45, 51, 57, 60], [43, 50, 55, 58], [44, 51, 56, 59]], bass: -24, wave: 'saw',  pad: 0.12, kick: 0.5,  hat: 0,    arp: 0,    pluck: 0,    rise: 1 },
  upbeat: { bpm: 122, prog: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67]], bass: -24, wave: 'saw',  pad: 0.09, kick: 0.55, hat: 0.18, arp: 0.2,  pluck: 0 },
  funny:  { bpm: 112, prog: [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]],                 bass: -24, wave: 'tri',  pad: 0.05, kick: 0.35, hat: 0.1,  arp: 0.26, pluck: 0.3, stac: 1 },
};
const osc = (w, ph) => { const x = ph - Math.floor(ph); return w === 'saw' ? 2 * x - 1 : w === 'tri' ? 4 * Math.abs(x - 0.5) - 1 : Math.sin(2 * Math.PI * x); };
function render(mood) {
  const M = MOODS[mood] || MOODS.calm; const beat = 60 / M.bpm, bar = beat * 4, bars = 8, N = Math.round(bar * bars * SR);
  const L = new Float32Array(N), Rr = new Float32Array(N); let seed = 1234567; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  const add = (t0, dur, f) => { const i0 = Math.round(t0 * SR), n = Math.round(dur * SR); for (let i = 0; i < n && i0 + i < N; i++) { const v = f(i / SR, i / n); L[i0 + i] += v[0]; Rr[i0 + i] += v[1] === undefined ? v[0] : v[1]; } };
  for (let b = 0; b < bars; b++) {
    const ch = M.prog[b % M.prog.length], t0 = b * bar;
    // pad: slow-attack chord, slightly detuned for width
    if (M.pad) add(t0, bar + 0.25, (t, p) => { const env = Math.min(1, t / (bar * 0.35)) * Math.min(1, (1 - p) * 6); let l = 0, r = 0; ch.forEach(n => { l += osc(M.wave, mf(n) * 0.998 * t); r += osc(M.wave, mf(n) * 1.002 * t); }); return [l * M.pad * env / ch.length * 1.6, r * M.pad * env / ch.length * 1.6]; });
    // bass: root note, one octave down, every beat (calm: long)
    const root = ch[0] - 12; for (let k = 0; k < 4; k++) add(t0 + k * beat, M.stac ? beat * 0.4 : beat * 0.95, (t, p) => { const e = Math.min(1, t * 80) * Math.pow(1 - p, M.stac ? 1.5 : 0.7); const v = Math.sin(2 * Math.PI * mf(root) * t) * 0.34 * e; return [v, v]; });
    // arpeggio / plucks on 8ths
    if (M.arp) for (let k = 0; k < 8; k++) add(t0 + k * beat / 2, beat * (M.stac ? 0.3 : 0.55), (t, p) => { const n = ch[(k * (M.stac ? 2 : 1)) % ch.length] + (k % 4 === 3 ? 12 : 12); const e = Math.min(1, t * 200) * Math.pow(1 - p, 2.2); const v = osc(M.stac ? 'tri' : 'saw', mf(n) * t) * M.arp * e * 0.5; return [v * 0.8, v * 1.1]; });
    if (M.pluck && !M.arp) for (let k = 0; k < 4; k++) add(t0 + k * beat, beat * 1.6, (t, p) => { const n = ch[(k + b) % ch.length] + 12; const e = Math.min(1, t * 150) * Math.pow(1 - p, 3); const v = osc('sine', mf(n) * t) * M.pluck * e; return [v, v]; });
    // kick + hat
    if (M.kick) for (let k = 0; k < 4; k++) { if (M.stac && k % 2) continue; add(t0 + k * beat, 0.28, (t, p) => { const f = 48 + 90 * Math.exp(-t * 28); const v = Math.sin(2 * Math.PI * f * t) * M.kick * Math.exp(-t * 9); return [v, v]; }); }
    if (M.hat) for (let k = 0; k < 8; k++) add(t0 + k * beat / 2 + beat / 4 * (k % 2 ? 0 : 0), 0.06, (t, p) => { const v = rnd() * M.hat * Math.exp(-t * 55) * (k % 2 ? 1 : 0.5); return [v, v]; });
    if (M.rise && b % 4 === 3) add(t0, bar, (t, p) => { const v = rnd() * 0.06 * p * p; return [v, -v]; });
  }
  // soft low-pass + normalise to about -3 dBFS peak, tiny fade at the loop point so repeats are click-free
  let lp = [0, 0]; const a = mood === 'calm' || mood === 'tense' ? 0.18 : 0.45; let pk = 0;
  for (let i = 0; i < N; i++) { lp[0] += a * (L[i] - lp[0]); lp[1] += a * (Rr[i] - lp[1]); L[i] = lp[0]; Rr[i] = lp[1]; pk = Math.max(pk, Math.abs(L[i]), Math.abs(Rr[i])); }
  const g = 0.7 / (pk || 1), F = Math.round(0.02 * SR);
  const buf = Buffer.alloc(44 + N * 4); buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) { const fd = i < F ? i / F : i > N - F ? (N - i) / F : 1; buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * g * fd)) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, Rr[i] * g * fd)) * 32767), 46 + i * 4); }
  return buf;
}
const list = () => [{ id: 'calm', name: 'Calm (soft chords)' }, { id: 'tense', name: 'Tense (dark, heartbeat)' }, { id: 'upbeat', name: 'Upbeat (energetic)' }, { id: 'funny', name: 'Funny (bouncy)' }];
function ensure(mood, dir) { if (!MOODS[mood]) return null; const f = path.join(dir, `bed_${mood}_v1.wav`); if (!fs.existsSync(f)) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, render(mood)); } return f; }
module.exports = { list, ensure, render, MOODS };
