// Final sound pass for every finished clip: even loudness (about -14 LUFS) and a true-peak limiter.
// The teaser, graphics, voice-over and sound-effect steps each mix extra sound into the clip; their sum could go past full scale, which is the
// loud, crackling "glitch" in the finished video. This step measures the clip once and fixes the level with one fixed gain (no pumping), then limits the peaks.
// Only the sound is re-encoded, the picture is copied untouched. Clips that are already clean are left alone.
const fs = require('fs');
const P = require('./paths.cjs');
const { run } = require('./proc.cjs');
const ffmpeg = () => P.binOrPath('ffmpeg');
const TARGET = -14, CEIL = 0.89;                      // 0.89 = -1 dBFS

function parse(txt) {
  const sum = String(txt).split('Summary:').pop() || '';
  const I = /I:\s+(-?[\d.]+|-inf)\s+LUFS/.exec(sum), TP = /Peak:\s+(-?[\d.]+|-inf)\s+dBFS/.exec(sum);
  return { I: I ? parseFloat(I[1]) : NaN, tp: TP ? parseFloat(TP[1]) : NaN };
}
async function apply({ out, log }) {
  const say = (m, k) => { try { log && log(m, k || 'info'); } catch {} };
  let r; try { r = await run(ffmpeg(), ['-nostats', '-i', out, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-']); } catch { return false; }
  const m = parse(r.stderr);
  if (!isFinite(m.I)) return false;                    // no sound (or silence)
  const gain = Math.max(-14, Math.min(8, TARGET - m.I));
  const clean = Math.abs(gain) <= 1.5 && isFinite(m.tp) && m.tp <= -0.9;
  const tmp = out.replace(/\.mp4$/i, '') + '.mst.mp4';
  try {
    await run(ffmpeg(), ['-y', '-i', out, '-map', '0:v', '-map', '0:a', '-c:v', 'copy', '-af', `volume=${(clean ? 0 : gain).toFixed(2)}dB,alimiter=limit=${CEIL}:attack=4:release=60:level=0,areverse,afade=t=in:d=0.12,areverse`, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', tmp]);
    fs.renameSync(tmp, out);
    say(`Sound levelled (${m.I.toFixed(1)} LUFS, peak ${isFinite(m.tp) ? m.tp.toFixed(1) : '?'} dB -> about ${TARGET} LUFS, no clipping)`);
    return true;
  } catch (e) { if (String(e.message) === 'CANCELLED') throw e; try { fs.unlinkSync(tmp); } catch {} return false; }
}
module.exports = { apply, parse };
