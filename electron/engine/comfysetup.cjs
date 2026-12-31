// One-press setup of ComfyUI (portable, NVIDIA) + the Flux Kontext picture model for the Marketer, like the Blender helper:
// check the computer, download everything with progress (resumable), start / stop ComfyUI by itself.
// Windows + NVIDIA graphics card only (that is what the portable build is made for). Everything is free; the model has its own licence.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { run } = require('./proc.cjs');

const SEVENZ = 'https://www.7-zip.org/a/7zr.exe';
const PORTABLE = 'https://github.com/comfyanonymous/ComfyUI/releases/latest/download/ComfyUI_windows_portable_nvidia.7z';
const HF = 'https://huggingface.co';
const MODELS = [
  { id: 'kontext', name: 'Flux Kontext model', sub: 'diffusion_models', file: 'flux1-dev-kontext_fp8_scaled.safetensors', url: `${HF}/Comfy-Org/flux1-kontext-dev_ComfyUI/resolve/main/split_files/diffusion_models/flux1-dev-kontext_fp8_scaled.safetensors`, min: 11e9 },
  { id: 't5', name: 'Text encoder (T5)', sub: 'text_encoders', file: 't5xxl_fp8_e4m3fn.safetensors', url: `${HF}/comfyanonymous/flux_text_encoders/resolve/main/t5xxl_fp8_e4m3fn.safetensors`, min: 4.5e9 },
  { id: 'clip', name: 'Text encoder (CLIP)', sub: 'text_encoders', file: 'clip_l.safetensors', url: `${HF}/comfyanonymous/flux_text_encoders/resolve/main/clip_l.safetensors`, min: 2e8 },
  { id: 'vae', name: 'Picture decoder (VAE)', sub: 'vae', file: 'ae.safetensors', url: `${HF}/black-forest-labs/FLUX.1-schnell/resolve/main/ae.safetensors`, min: 3e8 },
];
const NEED_GB = 32;                                     // archive + unpacked program + models, with some room
let child = null, cancelled = false;

const rootOf = (dir) => path.join(dir, 'ComfyUI_windows_portable');
const pyOf = (dir) => path.join(rootOf(dir), 'python_embeded', 'python.exe');
const mainOf = (dir) => path.join(rootOf(dir), 'ComfyUI', 'main.py');
const modelPath = (dir, m) => path.join(rootOf(dir), 'ComfyUI', 'models', m.sub, m.file);
const size = (f) => { try { return fs.statSync(f).size; } catch { return 0; } };

let gpuCache = null;
async function gpuInfo() {
  if (gpuCache && Date.now() - gpuCache.t < 60000) return gpuCache.v;
  const v = await gpuInfo0(); gpuCache = { t: Date.now(), v }; return v;
}
async function gpuInfo0() {
  if (process.platform !== 'win32') return { ok: false, name: '', vramGB: 0 };
  try {
    const r = await run('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits']);
    const l = String(r.stdout || '').trim().split(/\r?\n/)[0].split(',').map(s => s.trim());
    const vram = Math.round((parseFloat(l[1]) || 0) / 1024 * 10) / 10;
    return l[0] ? { ok: true, name: l[0], vramGB: vram } : { ok: false, name: '', vramGB: 0 };
  } catch { return { ok: false, name: '', vramGB: 0 }; }
}
function freeGB(dir) {
  let d = dir; while (d && !fs.existsSync(d)) { const p = path.dirname(d); if (p === d) break; d = p; }
  try { const s = fs.statfsSync(d); return Math.round(s.bavail * s.bsize / 1e9 * 10) / 10; } catch { return null; }
}
const alive = async (url) => { try { await fetch(String(url || 'http://127.0.0.1:8188').replace(/\/+$/, '') + '/system_stats', { signal: AbortSignal.timeout(2000) }); return true; } catch { return false; } };

async function status(dir, url) {
  const gpu = await gpuInfo(), ramGB = Math.round(os.totalmem() / 1e9 * 10) / 10, disk = freeGB(dir);
  const installed = fs.existsSync(pyOf(dir)) && fs.existsSync(mainOf(dir));
  const models = MODELS.map(m => ({ id: m.id, name: m.name, ok: size(modelPath(dir, m)) >= m.min }));
  const win = process.platform === 'win32';
  // fit: what this graphics card can do with the Kontext model
  const fit = !gpu.ok ? 'none' : gpu.vramGB >= 15 ? 'great' : gpu.vramGB >= 11 ? 'ok' : gpu.vramGB >= 7.5 ? 'tight' : 'no';
  return { platform: process.platform, win, gpu, ramGB, diskGB: disk, needGB: NEED_GB, installed, models, ready: installed && models.every(m => m.ok), running: await alive(url), startedByApp: !!child, dir, fit, canInstall: win && gpu.ok && (fit === 'great' || fit === 'ok' || fit === 'tight') };
}

async function download(url, dest, label, emit) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const part = dest + '.part'; let have = size(part);
  for (let attempt = 0; attempt < 4; attempt++) {
    if (cancelled) throw new Error('CANCELLED');
    try {
      have = size(part);
      const res = await fetch(url, { headers: have ? { Range: `bytes=${have}-` } : {}, redirect: 'follow' });
      if (res.status === 416) { fs.renameSync(part, dest); return; }                       // already complete
      if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status}`);
      const resumed = res.status === 206;
      if (!resumed) have = 0;
      const total = (parseInt(res.headers.get('content-length')) || 0) + have;
      const ws = fs.createWriteStream(part, { flags: resumed ? 'a' : 'w' });
      let got = have, last = 0;
      const src = Readable.fromWeb(res.body);
      src.on('data', (c) => { got += c.length; const now = Date.now(); if (now - last > 400) { last = now; emit({ stage: label, pct: total ? got / total : 0, got, total }); } if (cancelled) src.destroy(new Error('CANCELLED')); });
      await pipeline(src, ws);
      if (total && size(part) < total) throw new Error('connection closed early');
      fs.renameSync(part, dest); emit({ stage: label, pct: 1, got, total }); return;
    } catch (e) {
      if (String(e.message) === 'CANCELLED' || cancelled) throw new Error('CANCELLED');
      if (attempt === 3) throw new Error(`${label}: ${String(e.message).slice(0, 140)}`);
      await new Promise(r => setTimeout(r, 2500));
    }
  }
}

async function install(dir, emit = () => {}) {
  cancelled = false;
  const st = await status(dir);
  if (!st.canInstall) throw new Error(!st.win ? 'The automatic setup works on Windows with an NVIDIA graphics card only.' : !st.gpu.ok ? 'No NVIDIA graphics card was found (or its driver is missing).' : 'This graphics card has too little video memory for the Kontext model.');
  if (st.diskGB != null && !st.installed && st.diskGB < NEED_GB) throw new Error(`Not enough free disk space: ${st.diskGB} GB free, about ${NEED_GB} GB are needed. Choose another folder.`);
  fs.mkdirSync(dir, { recursive: true });
  const steps = [];
  if (!st.installed) steps.push('ComfyUI program');
  MODELS.forEach(m => { if (size(modelPath(dir, m)) < m.min) steps.push(m.name); });
  let k = 0; const ev = (o) => emit({ step: k, steps: steps.length, ...o });
  if (!st.installed) {
    const z = path.join(dir, '7zr.exe'), arc = path.join(dir, 'ComfyUI_portable.7z');
    if (!fs.existsSync(z) || size(z) < 1e5) await download(SEVENZ, z, 'Unpacking tool', ev);
    await download(PORTABLE, arc, 'ComfyUI program', ev);
    ev({ stage: 'Unpacking ComfyUI (a few minutes)', pct: -1 });
    await run(z, ['x', '-y', `-o${dir}`, arc]);
    if (!fs.existsSync(mainOf(dir))) throw new Error('Unpacking did not produce ComfyUI. Try again.');
    try { fs.unlinkSync(arc); } catch {}
    k++;
  }
  for (const m of MODELS) {
    if (size(modelPath(dir, m)) >= m.min) continue;
    await download(m.url, modelPath(dir, m), m.name, ev); k++;
  }
  emit({ stage: 'Done', pct: 1, done: true });
  return status(dir);
}
const cancel = () => { cancelled = true; };

async function start(dir, url, emit = () => {}) {
  if (await alive(url)) return true;
  if (!fs.existsSync(pyOf(dir)) || !fs.existsSync(mainOf(dir))) throw new Error('ComfyUI is not installed yet.');
  const port = (() => { try { return new URL(url || 'http://127.0.0.1:8188').port || '8188'; } catch { return '8188'; } })();
  child = spawn(pyOf(dir), ['-s', path.join('ComfyUI', 'main.py'), '--windows-standalone-build', '--disable-auto-launch', '--listen', '127.0.0.1', '--port', port], { cwd: rootOf(dir), stdio: 'ignore', windowsHide: true });
  child.on('exit', () => { child = null; });
  child.on('error', () => { child = null; });
  for (let i = 0; i < 120; i++) {                      // up to 4 minutes (first start loads a lot)
    if (await alive(url)) return true;
    if (!child) throw new Error('ComfyUI closed right after starting. Update the graphics card driver and try again.');
    emit({ stage: 'Starting ComfyUI', pct: -1 });
    await new Promise(r => setTimeout(r, 2000));
  }
  throw new Error('ComfyUI did not start in time.');
}
function stop() { try { if (child) { if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }); else child.kill(); } } catch {} child = null; }
module.exports = { status, install, cancel, start, stop, MODELS, rootOf, _download: download };
