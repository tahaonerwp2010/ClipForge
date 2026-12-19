// "Match a reference look": measure how a reference video / picture is coloured (per channel, at several brightness levels),
// then bend each clip's colours towards it with an ffmpeg curves filter. Idea from the ECC "taste-distillation" skill:
// measure the grade instead of describing it, use medians (quantiles), ignore black bars, never push too far.
const P = require('./paths.cjs');
const { run } = require('./proc.cjs');
const { execFile } = require('child_process');

const QS = [0.03, 0.12, 0.3, 0.5, 0.7, 0.88, 0.97];

function frames(file, start, dur, n) {
  return new Promise((res, rej) => {
    const a = ['-v', 'error'];
    if (start != null) a.push('-ss', String(start), '-t', String(Math.max(0.5, dur)));
    a.push('-i', file, '-an', '-vf', `fps=${Math.max(0.05, n / Math.max(1, dur || n)).toFixed(4)},scale=72:-2`, '-frames:v', String(n), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-');
    const p = execFile(P.binOrPath('ffmpeg'), a, { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024, windowsHide: true, timeout: 90000 }, (e, out) => e && !(out && out.length) ? rej(e) : res(out));
  });
}
// quantiles of each channel; near-black pixels (letterbox bars) are skipped when there are enough others
function quant(buf) {
  const h = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)]; let n = 0;
  for (let i = 0; i + 2 < buf.length; i += 3) { const r = buf[i], g = buf[i + 1], b = buf[i + 2]; if (r + g + b < 18) continue; h[0][r]++; h[1][g]++; h[2][b]++; n++; }
  if (n < 200) return null;
  return h.map(hist => QS.map(q => { let c = 0; const t = q * n; for (let v = 0; v < 256; v++) { c += hist[v]; if (c >= t) return v / 255; } return 1; }));
}
async function measure(file, start = null, dur = 0) { const b = await frames(file, start, dur, 8); const q = quant(b); if (!q) throw new Error('The reference has no usable picture.'); return { r: q[0], g: q[1], b: q[2] }; }

// ffmpeg curves argument that moves the clip's colour distribution towards the reference. strength 0..100
async function curvesFor({ input, start, end, ref }) {
  const s = Math.max(0, Math.min(100, ref.strength ?? 60)) / 100; if (!s || !ref.q) return '';
  const mine = await measure(input, start, end - start);
  const ch = c => {
    const pts = []; let last = 0;
    QS.forEach((q, i) => { const x = mine[c][i]; let y = ref.q[c][i]; y = x + Math.max(-0.22, Math.min(0.22, (y - x))) * s; if (x > Math.max(0.03, last + 0.03) && x < 0.97 && y >= 0 && y <= 1) { pts.push(`${x.toFixed(3)}/${y.toFixed(3)}`); last = x; } });
    return pts.length >= 1 ? `0/0 ${pts.join(' ')} 1/1` : '0/0 1/1';
  };
  const r = ch('r'), g = ch('g'), b = ch('b'); if (r === '0/0 1/1' && g === r && b === r) return '';
  return `curves=r='${r}':g='${g}':b='${b}'`;
}
module.exports = { measure, curvesFor };
