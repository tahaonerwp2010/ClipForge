// "Town Story" engine: Roblox-style animated scenes (real avatars, springy animation, detailed sets, auto camera).
// Code ships inside the app (electron/blender/town); the pictures/models (~100 MB) are downloaded once from the engine's GitHub repo.
const fs = require('fs');
const path = require('path');
const https = require('https');
const { spawn, spawnSync } = require('child_process');
const L = require('./locate.cjs');
const { runBlender } = require('./run.cjs');
const { checkCancel } = require('../engine/proc.cjs');

const VERSION = 'v1';
const ZIP_URL = 'https://codeload.github.com/CocajolaOffical/town-story-engine/zip/refs/heads/main';
const REQUIRED = ['avatars_classic', 'cache', 'models', 'anims', 'textures', 'sfx'];

function home() { let b; try { b = require('../engine/paths.cjs').userDataDir(); } catch { b = require('os').tmpdir(); } return path.join(b, 'town-engine'); }
function codeDir() { return path.join(L.dir(), 'town'); }
function root() { return path.join(home(), VERSION); }

function copyDir(a, b) { fs.mkdirSync(b, { recursive: true }); for (const n of fs.readdirSync(a)) { const s = path.join(a, n), d = path.join(b, n); fs.statSync(s).isDirectory() ? copyDir(s, d) : fs.copyFileSync(s, d); } }
function assetsDir() { return path.join(home(), 'assets'); }
function assetsOk() { const a = assetsDir(); try { return REQUIRED.every(n => fs.readdirSync(path.join(a, n)).length > 0) && fs.existsSync(path.join(a, 'avatars_classic', 'red', 'avatar.json')); } catch { return false; } }

// The engine finds its files at <root>/assets: the code folder is copied once per version and assets are linked / copied in.
function ensureCode() {
  const r = root(), mark = path.join(r, '.ok');
  if (!fs.existsSync(mark)) { try { fs.rmSync(r, { recursive: true, force: true }); } catch {} copyDir(codeDir(), r); fs.writeFileSync(mark, new Date().toISOString()); }
  const link = path.join(r, 'assets');
  let ok = false; try { ok = fs.existsSync(path.join(link, 'avatars_classic')); } catch {}
  if (!ok && assetsOk()) {
    try { fs.rmSync(link, { recursive: true, force: true }); } catch {}
    try { fs.symlinkSync(assetsDir(), link, process.platform === 'win32' ? 'junction' : 'dir'); } catch { copyDir(assetsDir(), link); }
  }
  return r;
}

function download(url, dest, onProgress, hops = 0) {
  return new Promise((res, rej) => {
    const req = https.get(url, { headers: { 'User-Agent': 'ClipForge' } }, r => {
      if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && hops < 6) { r.resume(); return download(new URL(r.headers.location, url).toString(), dest, onProgress, hops + 1).then(res, rej); }
      if (r.statusCode !== 200) { r.resume(); return rej(new Error('Download failed (' + r.statusCode + ')')); }
      const tot = +r.headers['content-length'] || 0; let got = 0; const f = fs.createWriteStream(dest);
      r.on('data', d => { got += d.length; onProgress && onProgress(got, tot); });
      r.pipe(f); f.on('finish', () => f.close(() => res(got))); f.on('error', rej); r.on('error', rej);
    });
    req.on('error', rej); req.setTimeout(60000, () => req.destroy(new Error('The download stalled')));
  });
}
function extract(zip, dir) {
  fs.mkdirSync(dir, { recursive: true });
  let r = process.platform === 'linux' ? spawnSync('unzip', ['-q', '-o', zip, '-d', dir], { windowsHide: true }) : spawnSync('tar', ['-xf', zip, '-C', dir], { windowsHide: true });
  if (r.status !== 0 && process.platform === 'win32') r = spawnSync('powershell', ['-NoProfile', '-Command', `Expand-Archive -Force -LiteralPath '${zip}' -DestinationPath '${dir}'`], { windowsHide: true });
  if (r.status !== 0) throw new Error('Could not unpack the engine files: ' + String(r.stderr || r.error || '').slice(0, 200));
}

// Downloads the characters / models once (about 140 MB). Anything already in <userData>/town-engine/assets is kept.
async function ensureAssets({ onProgress, log } = {}) {
  if (assetsOk()) return ensureCode();
  const h = home(); fs.mkdirSync(h, { recursive: true });
  const zip = path.join(h, 'assets.zip'), tmp = path.join(h, 'unpack');
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  log && log('Downloading the animation characters and models (one time, about 110 MB)');
  try { await download(ZIP_URL, zip, (g, t) => onProgress && onProgress(t ? g / t : 0.5, g, t)); }
  catch (e) { throw new Error('The animation characters could not be downloaded (' + e.message + '). Check your internet, or copy the "assets" folder of github.com/CocajolaOffical/town-story-engine into ' + assetsDir() + ' and try again.'); }
  extract(zip, tmp);
  const top = fs.readdirSync(tmp).map(n => path.join(tmp, n)).find(p => fs.existsSync(path.join(p, 'assets', 'avatars_classic')));
  if (!top) throw new Error('The downloaded engine files looked wrong.');
  try { fs.rmSync(assetsDir(), { recursive: true, force: true }); } catch {}
  fs.mkdirSync(assetsDir(), { recursive: true });
  for (const n of fs.readdirSync(path.join(top, 'assets'))) { fs.renameSync(path.join(top, 'assets', n), path.join(assetsDir(), n)); }
  try { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(zip, { force: true }); } catch {}
  if (!assetsOk()) throw new Error('The downloaded engine files were incomplete.');
  return ensureCode();
}

function cast() { // [{id, role}] for the AI director
  const d = path.join(codeDir(), 'avatars_classic'); const out = [];
  for (const f of fs.readdirSync(d)) { if (!f.endsWith('.json')) continue; try { const j = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); out.push({ id: f.slice(0, -5), role: j.role || '' }); } catch {} }
  return out.filter(c => c.role);
}

const RES = { draft: { res: '540x960', q: 'preview', s: 8 }, good: { res: '720x1280', q: 'preview', s: 12 }, best: { res: '1080x1920', q: 'final', s: 24 } };

// clip = folder with plan.json (+ timings.json). -> { dir: folder of numbered frames, count, ext }
async function renderTown({ exe, clip, quality = 'good', total, fps = 24, onProgress, log }) {
  const r = ensureCode(); const q = RES[quality] || RES.good;
  const ln = l => { if (/^(BAKED|RENDERED|Traceback|\w*Error)/.test(l)) log && log(l.slice(0, 200)); };
  const manP = path.join(clip, 'manifest.json');
  await runBlender(exe, ['-b', '--factory-startup', '--python', path.join(r, 'cf_bake.py'), '--', clip], { onLine: ln, cwd: r });
  checkCancel();
  const man = JSON.parse(fs.readFileSync(manP, 'utf8'));
  if (man.problems && man.problems.length) log && log('Staging notes: ' + man.problems.slice(0, 3).join(' | '));
  if (!man.segs.length) throw new Error('The scene could not be staged.');
  const totalFrames = man.segs.reduce((a, s) => a + s.frames, 0);
  const done = () => { let n = 0; for (const s of man.segs) { try { n += fs.readdirSync(path.join(clip, 'segs', String(s.i), 'frames')).filter(f => /\.png$/.test(f)).length; } catch {} } return n; };
  const timer = setInterval(() => { try { onProgress && onProgress(Math.min(1, done() / totalFrames), done(), totalFrames); } catch {} }, 2500);
  try {
    for (const s of man.segs) {
      checkCancel();
      const fd = path.join(clip, 'segs', String(s.i), 'frames'); fs.mkdirSync(fd, { recursive: true });
      let a = 1; const have = new Set(fs.readdirSync(fd).filter(f => /^\d+\.png$/.test(f)).map(f => parseInt(f, 10))); while (have.has(a)) a++;
      if (a > s.frames) continue;
      if (a > 1) try { fs.rmSync(path.join(fd, String(a).padStart(4, '0') + '.png'), { force: true }); } catch {}
      await runBlender(exe, ['-b', '--factory-startup', '--python', path.join(r, 'bounce', 'render', 'blender_render.py'), '--', path.join(clip, 'segs', String(s.i), 'bake.json'), fd, '--res', q.res, '--samples', String(q.s), '--quality', q.q, '--frames', `${a}-${s.frames}`], { onLine: ln, cwd: r });
    }
  } finally { clearInterval(timer); }
  checkCancel();
  const out = path.join(clip, 'frames_final'); fs.mkdirSync(out, { recursive: true });
  let n = 0;
  for (const s of man.segs) {
    const fd = path.join(clip, 'segs', String(s.i), 'frames');
    const fl = fs.readdirSync(fd).filter(f => /^\d+\.png$/.test(f)).sort();
    for (let k = 0; k < fl.length && k < s.frames; k++) { const d = path.join(out, String(s.f0 + k + 1).padStart(4, '0') + '.png'); if (!fs.existsSync(d)) { try { fs.linkSync(path.join(fd, fl[k]), d); } catch { fs.copyFileSync(path.join(fd, fl[k]), d); } } n = Math.max(n, s.f0 + k + 1); }
  }
  if (n < Math.min(totalFrames, Math.ceil(total * fps)) * 0.97) throw new Error(`The animation engine drew only ${n} of ${totalFrames} pictures.`);
  const fo = man.foley && fs.existsSync(man.foley) ? man.foley : null;
  return { dir: out, count: n, ext: 'png', fps: man.fps, foley: fo };
}
module.exports = { ensureAssets, assetsOk, assetsDir, cast, renderTown, ensureCode, RES };
