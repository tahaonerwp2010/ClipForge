// Runs Blender in the background: build the .blend from the story plan, then draw every picture.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const L = require('./locate.cjs');
const { checkCancel, track } = require('../engine/proc.cjs');

function runBlender(exe, args, { onLine, cwd } = {}) {
  return new Promise((res, rej) => {
    const p = spawn(exe, args, { windowsHide: true, cwd, stdio: ['ignore', 'pipe', 'pipe'] }); track(p);
    let tail = ''; const feed = d => { const s = String(d); tail = (tail + s).slice(-3000); if (onLine) s.split(/\r?\n/).forEach(l => l && onLine(l)); };
    p.stdout.on('data', feed); p.stderr.on('data', feed);
    p.on('error', rej);
    p.on('close', c => { if (p.__cancelled) rej(new Error('CANCELLED')); else c === 0 ? res(tail) : rej(new Error('Blender stopped (code ' + c + '): ' + tail.slice(-500))); });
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
  const timer = setInterval(() => { try { const n = fs.readdirSync(out).filter(f => f.endsWith('.png')).length; onProgress && onProgress(Math.min(1, n / totalFrames), n, totalFrames); } catch {} }, 1500);
  try {
    await runBlender(exe, ['-b', blend, '--python', path.join(kit, 'kit', 'blender', 'render_frames.py'), '--', projDir, quality === 'draft' ? 'preview' : 'final', '--q', quality], {});
  } finally { clearInterval(timer); }
  const n = fs.readdirSync(out).filter(f => f.endsWith('.png')).length;
  if (n < totalFrames * 0.98) throw new Error(`Blender drew only ${n} of ${totalFrames} pictures.`);
  return { dir: out, count: n };
}
module.exports = { renderStory, runBlender };
