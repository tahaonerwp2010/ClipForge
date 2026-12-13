// Storyboard preview: one real picture per shot/scene, shown to the person before the long render starts.
const path = require('path');
const fs = require('fs');
const BR = require('./render.cjs');
const { checkCancel } = require('../proc.cjs');
let pending = null;
const decide = (go) => { if (pending) { const p = pending; pending = null; p(!!go); } };

async function review({ plan, times, labels, outDir, keepDir, emit, ffmpegBin, run }) {
  const files = await BR.renderStills({ plan, times, outDir: path.join(outDir, 'board') });
  const n = files.length, cols = Math.min(5, Math.max(2, Math.ceil(Math.sqrt(n * 1.2)))), rows = Math.ceil(n / cols);
  const sheet = path.join(keepDir, 'storyboard.jpg');
  const tw = plan.W >= plan.H ? 320 : 220;
  await run(ffmpegBin, ['-y', '-framerate', '1', '-i', path.join(outDir, 'board', 'still_%02d.png'), '-vf', `scale=${tw}:-2,tile=${cols}x${rows}:padding=6:color=0x0a1410`, '-frames:v', '1', '-q:v', '3', sheet]);
  let iv = null;
  const wait = new Promise((resolve, reject) => {
    pending = (v) => { clearInterval(iv); resolve(v); };
    iv = setInterval(() => { try { checkCancel(); } catch (e) { clearInterval(iv); pending = null; reject(e); } }, 300);
  });
  emit({ type: 'storyboard', image: sheet, items: labels });
  const go = await wait;
  if (!go) throw new Error('CANCELLED');
}
module.exports = { review, decide };
