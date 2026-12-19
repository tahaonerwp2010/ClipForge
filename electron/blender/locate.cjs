// Finds Blender on this computer (saved path, usual install folders, PATH). Needs 4.2 or newer.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const MIN = [4, 2];
const DOWNLOAD_URL = 'https://www.blender.org/download/';

function savedFile() { try { return path.join(require('../engine/paths.cjs').userDataDir(), 'blender-path.txt'); } catch { return path.join(os.tmpdir(), 'clipforge-blender-path.txt'); } }
function getSaved() { try { return fs.readFileSync(savedFile(), 'utf8').trim(); } catch { return ''; } }
function setSaved(p) { try { fs.writeFileSync(savedFile(), p || ''); } catch {} }

function version(exe) {
  try {
    const r = spawnSync(exe, ['--version'], { encoding: 'utf8', timeout: 25000, windowsHide: true });
    const m = /Blender\s+(\d+)\.(\d+)(?:\.(\d+))?/i.exec((r.stdout || '') + (r.stderr || ''));
    return m ? [+m[1], +m[2], +(m[3] || 0)] : null;
  } catch { return null; }
}
const okVer = v => !!v && (v[0] > MIN[0] || (v[0] === MIN[0] && v[1] >= MIN[1]));

function candidates() {
  const c = []; const s = getSaved(); if (s) c.push(s);
  const plat = process.platform;
  if (plat === 'win32') {
    const roots = [process.env['ProgramFiles'], process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs'), 'C:\\Program Files', 'D:\\Program Files', 'D:\\Blender', 'C:\\Blender'].filter(Boolean);
    for (const r of roots) {
      for (const base of [path.join(r, 'Blender Foundation'), r]) {
        try { for (const d of fs.readdirSync(base)) if (/^Blender/i.test(d)) c.push(path.join(base, d, 'blender.exe')); } catch {}
      }
    }
    try { const r = spawnSync('where', ['blender'], { encoding: 'utf8', windowsHide: true }); (r.stdout || '').split(/\r?\n/).filter(Boolean).forEach(x => c.push(x.trim())); } catch {}
  } else if (plat === 'darwin') {
    c.push('/Applications/Blender.app/Contents/MacOS/Blender', path.join(os.homedir(), 'Applications/Blender.app/Contents/MacOS/Blender'));
    try { const r = spawnSync('which', ['blender'], { encoding: 'utf8' }); if (r.stdout.trim()) c.push(r.stdout.trim()); } catch {}
  } else {
    c.push('/usr/bin/blender', '/usr/local/bin/blender', '/snap/bin/blender', path.join(os.homedir(), 'blender/blender'));
    try { const r = spawnSync('which', ['blender'], { encoding: 'utf8' }); if (r.stdout.trim()) c.push(r.stdout.trim()); } catch {}
  }
  return [...new Set(c)].filter(x => { try { return fs.statSync(x).isFile(); } catch { return false; } });
}

// -> { found, path, version:'4.2.1', ok (new enough), tooOld, minVersion, downloadUrl }
function detect() {
  let best = null, old = null;
  for (const p of candidates()) {
    const v = version(p); if (!v) continue;
    if (okVer(v)) { if (!best || v[0] * 100 + v[1] > best.v[0] * 100 + best.v[1]) best = { p, v }; } else if (!old) old = { p, v };
  }
  const pick = best || old;
  if (best) setSaved(best.p);
  return { found: !!pick, path: pick ? pick.p : '', version: pick ? pick.v.join('.') : '', ok: !!best, tooOld: !best && !!old, minVersion: MIN.join('.'), downloadUrl: DOWNLOAD_URL };
}

function check(p) { const v = version(p); if (!v) return { found: false, ok: false }; if (okVer(v)) setSaved(p); return { found: true, ok: okVer(v), path: p, version: v.join('.'), tooOld: !okVer(v), minVersion: MIN.join('.'), downloadUrl: DOWNLOAD_URL }; }

function dir() { // Blender cannot read inside app.asar, the folder is unpacked at install time
  let d = __dirname; if (/app\.asar([\\/]|$)/.test(d)) d = d.replace(/app\.asar([\\/]|$)/, 'app.asar.unpacked$1'); return d;
}
module.exports = { detect, check, dir, DOWNLOAD_URL, MIN };
