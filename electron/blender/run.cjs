// Runs Blender in the background: build the .blend from the story plan, then draw every picture.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const L = require('./locate.cjs');
const os = require('os');
const { checkCancel, track } = require('../engine/proc.cjs');

const free = d => { try { const s = fs.statfsSync(d); return s.bavail * s.bsize; } catch { return -1; } };
// Pictures can take a few hundred MB: use the drive with the most free space (C: is often nearly full).
function pickTemp(baseDir, needBytes) {
  const roots = [baseDir];
  if (process.platform === 'win32') for (const L of 'DEFGHIJ') { const d = L + ':\\'; try { if (fs.existsSync(d)) roots.push(path.join(d, 'ClipForgeTemp')); } catch {} }
  else roots.push(path.join(os.tmpdir(), 'ClipForgeTemp'));
  let best = null;
  for (const d of roots) { try { fs.mkdirSync(d, { recursive: true }); } catch { continue; } const f = free(d); if (f < 0) continue; if (!best || f > best.f) best = { d, f }; }
  if (!best) return { dir: baseDir, free: -1, ok: true };
  return { dir: best.d, free: best.f, ok: best.f >= needBytes };
}
function existingRoot(id, fallback) { // a resumed run looks for its pictures on every drive
  const name = 'creative_bl_' + String(id).replace(/[^\w-]/g, '_'), roots = [];
  roots.push(fallback);
  if (process.platform === 'win32') for (const L of 'CDEFGHIJ') roots.push(path.join(L + ':\\', 'ClipForgeTemp')); else roots.push(path.join(os.tmpdir(), 'ClipForgeTemp'));
  for (const r of roots) { try { if (fs.existsSync(path.join(r, name))) return r; } catch {} }
  return fallback;
}
function cleanup(id) { const name = 'creative_bl_' + String(id).replace(/[^\w-]/g, '_'); const roots = []; if (process.platform === 'win32') for (const L of 'CDEFGHIJ') roots.push(path.join(L + ':\\', 'ClipForgeTemp')); else roots.push(path.join(os.tmpdir(), 'ClipForgeTemp')); for (const r of roots) { try { fs.rmSync(path.join(r, name), { recursive: true, force: true }); } catch {} } }
function sweep(dirs) { // leftovers of crashed / cancelled runs
  for (const base of dirs) { try { for (const n of fs.readdirSync(base)) if (/^blocky_/.test(n)) { const p = path.join(base, n); if (Date.now() - fs.statSync(p).mtimeMs > 3 * 3600 * 1000) fs.rmSync(p, { recursive: true, force: true }); } } catch {} }
}

function runBlender(exe, args, { onLine, cwd } = {}) {
  return new Promise((res, rej) => {
    const p = spawn(exe, args, { windowsHide: true, cwd, stdio: ['ignore', 'pipe', 'pipe'] }); track(p);
    let tail = ''; const feed = d => { const s = String(d); tail = (tail + s).slice(-3000); if (onLine) s.split(/\r?\n/).forEach(l => l && onLine(l)); };
    p.stdout.on('data', feed); p.stderr.on('data', feed);
    p.on('error', rej);
    p.on('close', c => { if (p.__cancelled) rej(new Error('CANCELLED')); else c === 0 ? res(tail) : rej(new Error(/cannot save|No space|disk full/i.test(tail) ? 'The disk is full, so Blender could not save its pictures. Free some space (about 1 GB) and try again.' : 'Blender stopped (code ' + c + '): ' + tail.slice(-500))); });
  });
}

// quality: 'draft' | 'good' | 'best'   -> frames land in <proj>/frames_final/0001.png ...
async function renderStory({ exe, projDir, quality = 'good', total, fps, onProgress, log }) {
  const kit = L.dir();
  await runBlender(exe, ['-b', '--factory-startup', '--python', path.join(kit, 'director.py'), '--', projDir], { onLine: l => { if (/^(WARN|OK|Error|Traceback)/.test(l)) log && log(l.slice(0, 200)); } });
  checkCancel();
  const blend = path.join(projDir, path.basename(projDir) + '.blend');
  if (!fs.existsSync(blend)) throw new Error('Blender could not build the scene.');
  const out = path.join(projDir, 'frames_final'); fs.mkdirSync(out, { recursive: true });
  const totalFrames = Math.max(1, Math.ceil(total * fps));
  // continue after an interruption: keep the pictures that are complete, draw from the first missing one
  let startAt = 1;
  { const have = new Set(fs.readdirSync(out).filter(f => /^\d+\.jpg$/.test(f)).map(f => parseInt(f, 10))); while (have.has(startAt)) startAt++; if (startAt > 1) { try { fs.rmSync(path.join(out, String(startAt - 1).padStart(4, '0') + '.jpg'), { force: true }); } catch {} startAt = Math.max(1, startAt - 1); } }
  if (startAt > totalFrames) startAt = totalFrames + 1;
  const timer = setInterval(() => { try { const n = fs.readdirSync(out).filter(f => /\.(png|jpg)$/.test(f)).length; onProgress && onProgress(Math.min(1, n / totalFrames), n, totalFrames); } catch {} }, 1500);
  try {
    if (startAt <= totalFrames) await runBlender(exe, ['-b', blend, '--python', path.join(kit, 'kit', 'blender', 'render_frames.py'), '--', projDir, quality === 'draft' ? 'preview' : 'final', '--q', quality, ...(startAt > 1 ? ['--start', String(startAt)] : [])], {});
  } finally { clearInterval(timer); }
  const n = fs.readdirSync(out).filter(f => /\.(png|jpg)$/.test(f)).length;
  if (n < totalFrames * 0.98) throw new Error(`Blender drew only ${n} of ${totalFrames} pictures.`);
  return { dir: out, count: n, ext: 'jpg' };
}
module.exports = { renderStory, runBlender, pickTemp, sweep, existingRoot, cleanup };
