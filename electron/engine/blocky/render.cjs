// Draws a scene page (Three.js story or 2D explainer) frame by frame in a hidden window.
//  - renderToFfmpeg: pipes the raw pictures straight into ffmpeg together with the sound.
//  - renderStills: saves a few pictures (used for the storyboard preview).
// Main process only (needs Electron). Draw off-screen first; if the window comes out the wrong shape, draw smaller in a
// normal hidden window and let ffmpeg scale evenly (never stretch).
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { checkCancel, track } = require('../proc.cjs');

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function withScene(plan, fn) {
  const { BrowserWindow, screen } = require('electron');
  const html = path.join(__dirname, plan.page || 'scene.html');
  const attempt = async (offscreen, small) => {
    let W = plan.W, H = plan.H;
    if (!offscreen && small) { let hmax = 900; try { hmax = Math.floor(screen.getPrimaryDisplay().workAreaSize.height * 0.85); } catch {} const sc = Math.max(0.2, Math.min(1, hmax / plan.H)); W = Math.round(plan.W * sc / 2) * 2; H = Math.round(plan.H * sc / 2) * 2; }
    const win = new BrowserWindow({ show: false, width: W, height: H, useContentSize: true, frame: false, enableLargerThanScreen: true, backgroundColor: '#000000', webPreferences: { offscreen, backgroundThrottling: false, contextIsolation: true } });
    try {
      await win.loadFile(html);
      const r = await win.webContents.executeJavaScript(`window.init(${JSON.stringify({ ...plan, W, H })}).then(() => 'ok').catch(e => 'ERR ' + (e && e.stack || e))`);
      if (r !== 'ok') throw new Error('the scene could not start (' + String(r).slice(0, 200) + ')');
      const at = async (t) => {
        await win.webContents.executeJavaScript(`Promise.resolve(window.seek(${(+t).toFixed(4)})).then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))`);
        for (let k = 0; k < 40; k++) { const img = await win.webContents.capturePage(); const z = img.getSize(); if (z.width > 0 && z.height > 0) return img; await sleep(100); }
        throw new Error('the drawing window never painted');
      };
      const okShape = (sz) => Math.abs(sz.width / sz.height - plan.W / plan.H) <= 0.02 && sz.width >= 200;
      return await fn(at, okShape);
    } finally { try { win.destroy(); } catch {} }
  };
  try { return await attempt(true); }
  catch (e1) {
    if (/CANCELLED/.test(String(e1.message))) throw e1;
    try { return await attempt(false, false); }               // a normal hidden window at the full size (sharp); only when that is not possible draw smaller
    catch (e2) {
      if (/CANCELLED/.test(String(e2.message))) throw e2;
      try { return await attempt(false, true); }
      catch (e3) { if (/CANCELLED/.test(String(e3.message))) throw e3; throw new Error(`${String(e3.message)}; earlier tries: ${String(e2.message)}; ${String(e1.message)}`); }
    }
  }
}

async function renderToFfmpeg({ plan, ffmpegBin, outArgs, inputsExtra = [], onFrame }) {
  return withScene(plan, async (at, okShape) => {
    const total = Math.max(1, Math.round(plan.dur * plan.fps));
    let ff = null, fferr = '';
    try {
      for (let i = 0; i < total; i++) {
        const img = await at(i / plan.fps); const sz = img.getSize();
        if (i === 0) {
          if (!okShape(sz)) throw new Error(`the drawing window has the wrong shape (${sz.width}x${sz.height})`);
          ff = spawn(ffmpegBin, ['-y', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', `${sz.width}x${sz.height}`, '-framerate', String(plan.fps), '-i', 'pipe:0', ...inputsExtra, ...outArgs(sz)], { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
          track(ff); ff.stderr.on('data', d => { fferr = (fferr + d).slice(-1500); }); ff.stdin.on('error', () => {});
          ff.done = new Promise((res, rej) => { ff.on('close', c => { if (ff.__cancelled) rej(new Error('CANCELLED')); else c === 0 ? res() : rej(new Error('ffmpeg exited ' + c + ': ' + fferr.slice(-600))); }); ff.on('error', rej); });
          ff.done.catch(() => {});
        }
        if (!ff.stdin.write(img.toBitmap())) await Promise.race([new Promise(r => ff.stdin.once('drain', r)), ff.done]);
        if (i % 10 === 0) { checkCancel(); onFrame && onFrame(i + 1, total); }
      }
      ff.stdin.end(); await ff.done; return true;
    } catch (e) { if (ff) { try { ff.kill(); } catch {} } throw e; }
  });
}

// A few pictures at the given times -> PNG files in outDir (stills_0.png ...)
async function renderStills({ plan, times, outDir }) {
  fs.mkdirSync(outDir, { recursive: true });
  return withScene({ ...plan }, async (at, okShape) => {
    const files = [];
    for (let i = 0; i < times.length; i++) {
      const img = await at(times[i]); if (i === 0 && !okShape(img.getSize())) throw new Error('the drawing window has the wrong shape');
      const f = path.join(outDir, `still_${String(i).padStart(2, '0')}.png`); fs.writeFileSync(f, img.toPNG()); files.push(f); checkCancel();
    }
    return files;
  });
}
module.exports = { renderToFfmpeg, renderStills };
