// Edit a finished clip later: only captions + hook (template, size, position, font, colour) change.
// The pipeline saves a small state file next to the clips; this module re-renders ONE clip from it (no transcription, no AI).
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('./paths.cjs');
const R = require('./render.cjs');
const ASS = require('./ass.cjs');
const EMOJI = require('./emoji.cjs');
const FX = require('./fx.cjs');
const BH = require('./behind.cjs');
const HK = require('./hook.cjs');
const CAPSFX = require('./capsfx.cjs');

const stateFile = (outDir) => path.join(outDir, '.clipforge-edit.json');
function saveState(outDir, st) {
  try {
    const b = { ...(st.branding || {}) };
    if (b.watermarkImage) b.watermarkImage = { ...b.watermarkImage, dataUrl: undefined };
    fs.writeFileSync(stateFile(outDir), JSON.stringify({ ...st, branding: b, savedAt: Date.now() }));
  } catch {}
}
function loadState(outDir) { try { return JSON.parse(fs.readFileSync(stateFile(outDir), 'utf8')); } catch { return null; } }
const nn = i => String(i + 1).padStart(2, '0');
// layout of clip i: the project's layout, then this clip's own saved layout, then what the editor sends now
const frOf = (st, i, ov) => ({ ...(st.framing || {}), ...(((st.clips || [])[i] || {}).framing || {}), ...((ov && ov.framing) || {}) });
const editDir = (outDir) => { const d = path.join(outDir, '.edit'); fs.mkdirSync(d, { recursive: true }); return d; };

// Colour rule of the hook the user coloured in the editor -> word colours for ANOTHER clip's hook, by line and word position:
// a whole line coloured -> that line in every clip (however many words it has); first N words coloured -> the first N words of that line.
function ruleColors(text, nLines, rule) {
  if (!Array.isArray(rule) || !rule.length) return null;
  const lines = HK.hookLines(text, '', nLines).split('\n');
  const out = []; 
  lines.forEach((l, li) => {
    const n = l.split(' ').filter(t => t !== '').length, r = rule.find(x => x.line === li);
    for (let j = 0; j < n; j++) out.push(r ? (r.whole || (r.words && r.words[j]) || null) : null);
  });
  return out.some(Boolean) ? out : null;
}
// Everything renderClip needs for clip i (same rules as the main pipeline), with the user's caption/hook changes applied.
async function ctxFor(st, i, ov = {}, work, extra = {}) {
  const shorts = st.kind === 'shorts';
  const fr = frOf(st, i, ov);
  const captions = { ...(st.captions || {}), ...(ov.captions || {}) };
  const hookText0 = ov.hookText != null ? ov.hookText : (st.clips[i].hookText || st.clips[i].title);
  const ovb = ov.branding || {};
  const branding = { ...(st.branding || {}), ...ovb, autoTitle: { ...((st.branding || {}).autoTitle || {}), ...(ovb.autoTitle || {}), ...(ov.autoTitle || {}), title: hookText0,
    wordColors: ov.hookText != null ? ((ov.autoTitle || {}).wordColors || null) : Array.isArray(ov.hookRule) ? ruleColors(hookText0, (ov.autoTitle || {}).lines || ((st.branding || {}).autoTitle || {}).lines, ov.hookRule) : (st.clips[i].hookColors || null) } };       // single-word hook colours belong to ONE clip
  const quality = +st.quality || 1080;
  const [Wd, Ht] = R.dimsFor(st.ratio || '9:16', quality);
  const c = st.clips[i];
  const start = shorts ? 0 : c.start, end = shorts ? st.infos[i].duration : c.end, dur = end - start;
  const cw = shorts ? st.capWords[i] : st.capWords, ow = shorts ? st.words[i] : st.words;
  const hookText = ov.hookText != null ? ov.hookText : (c.hookText || c.title);
  const k = Wd / 1080, capPx = (captions.fontSize || 24) * 3.4 * k, below = ASS.emojiMode(captions.style) === 'below', eSize = Math.round(capPx * (below ? 1.1 : 1.5));
  const emojiBox = { size: eSize, x: Math.round((captions.positionX ?? 50) / 100 * Wd - eSize / 2), y: below ? Math.min(Ht - eSize, Math.round((captions.positionY ?? 72) / 100 * Ht + capPx * 1.05)) : Math.max(0, Math.round((captions.positionY ?? 72) / 100 * Ht - capPx * 0.65 - eSize)) };
  const useEmoji = captions.enabled && captions.showEmoji && !!ASS.emojiMode(captions.style);
  const hkRect = st.split ? null : R.brollRect(fr, Wd, Ht, (shorts ? st.infos[i] : st.info).width / (shorts ? st.infos[i] : st.info).height);
  const assArgs = { rect: hkRect, words: cw, clipStart: start, clipEnd: end, W: Wd, H: Ht, captions, branding, title: hookText, hookText };
  let behind = null;
  if (extra.outDir && extra.deps && (extra.deps.segment || extra.deps.detectFaces) && BH.wants(captions)) {
    const info0 = shorts ? st.infos[i] : st.info;
    behind = await BH.masks({ R, segment: extra.deps.segment, detectFaces: extra.deps.detectFaces, cacheDir: path.join(editDir(extra.outDir), `mask_${nn(i)}`), workDir: path.join(os.tmpdir(), `cf_bh_${process.pid}_${i}`), input: shorts ? st.files[i] : st.input, start, end, ratio: st.ratio || '9:16',
      framing: fr, grading: st.grading, track: (st.tracks || [])[i] || null, srcAspect: info0.width / info0.height, split: st.split || undefined, log: extra.log });
  }
  assArgs.behindBox = behind && behind.box; assArgs.keywords = ((shorts ? st.clips : st.clips) || [])[i] && ((st.clips || [])[i].keywords);
  const ass = ASS.build({ ...assArgs, part: behind ? 'front' : 'all' }), assBehind = behind ? ASS.build({ ...assArgs, part: 'behind' }) : '';
  const emojis = [...(useEmoji ? EMOJI.plan(ow, start, end, emojiBox).map(e => ({ ...e, x: Math.max(0, Math.min(Wd - emojiBox.size, e.x)) })) : []),
    ...ASS.titleEmojis({ title: hookText, branding, W: Wd, H: Ht, dur: dur, rect: hkRect })];
  let watermark = null;
  const wmi = ASS.wmImageOf(branding);
  if (wmi && fs.existsSync(branding.watermarkImage.path)) {
    watermark = { file: branding.watermarkImage.path, ...wmi };
  }
  let music = null; const bm = branding.bgMusic;
  if (bm && bm.path && fs.existsSync(bm.path)) {
    let d = bm.duration || 0; if (!d) { try { d = (await R.probe(bm.path)).duration || 0; } catch {} }
    music = { file: bm.path, startSec: bm.startSec || 0, volumeDb: bm.volumeDb ?? -18, duration: d, fade: bm.fade !== false };
  }
  const info = shorts ? st.infos[i] : st.info;
  return { fr, captions, branding, quality, Wd, Ht, start, end, ass, assBehind, behind, emojis, emojiBox, watermark, music, info, cw, fontFamilies: ASS.fontsUsed({ captions, branding }), input: shorts ? st.files[i] : st.input };
}

// A clean copy of the clip (framing, face tracking and grading applied, but NO captions / hook / emoji) at a small size. Used for the live preview.
// where the footage sits inside the clip, as fractions of the height (the hook must stay above / below it)
function footageOf(st, i, dims) {
  try {
    if (st.split) return null;
    const inf = st.kind === 'shorts' ? (st.infos || [])[i] : st.info; if (!inf || !inf.width) return null;
    const [Wd, H] = dims; const r = R.brollRect(frOf(st, i), Wd, H, inf.width / inf.height);
    return r.h >= H * 0.97 ? null : { y: r.y / H, h: r.h / H };
  } catch { return null; }
}
async function prepare(outDir, i) {
  const st = loadState(outDir); if (!st) throw new Error('This project was made with an older version, so its clips cannot be edited. Generate it again to enable editing.');
  const f = path.join(editDir(outDir), `base_${nn(i)}.mp4`);
  if (fs.existsSync(f) && fs.statSync(f).size > 1000) return { base: f, dims: R.dimsFor(st.ratio || '9:16', 540), footage: footageOf(st, i, R.dimsFor(st.ratio || '9:16', 540)) };
  const x = await ctxFor(st, i, { captions: { enabled: false } }, null);
  const tmp = f + '.part.mp4';
  const w = path.join(os.tmpdir(), `cf_editprev_${process.pid}_${i}`);
  await R.renderClip({ quality: 540, input: x.input, start: x.start, end: x.end, out: tmp, assText: '', ratio: st.ratio || '9:16', framing: frOf(st, i), grading: { ...(st.grading || {}), fx: undefined },
    workDir: w, track: (st.tracks || [])[i] || null, emojis: [], emojiBox: x.emojiBox, srcAspect: x.info.width / x.info.height, hasAudio: x.info.hasAudio !== false, fontFamilies: [], split: st.split || undefined, fps: Math.round(x.info.fps || 30) || 30 });
  fs.renameSync(tmp, f);
  try { fs.rmSync(w, { recursive: true, force: true }); } catch {}
  return { base: f, dims: R.dimsFor(st.ratio || '9:16', 540), footage: footageOf(st, i, R.dimsFor(st.ratio || '9:16', 540)) };
}

// Windows keeps a file locked while it is open in the preview player / a virus scanner / the explorer: wait and retry instead of failing (EPERM / EBUSY).
// If it stays locked, the new version is saved next to it under a new name, so the edit is never lost.
async function replaceFile(tmp, out) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let k = 0; k < 12; k++) {
    try { try { fs.unlinkSync(out); } catch (e) { if (e.code !== 'ENOENT' && k < 11) throw e; } fs.renameSync(tmp, out); return out; }
    catch (e) { if (!/EPERM|EBUSY|EACCES/.test(String(e.code || e.message))) throw e; await wait(500 + k * 300); }
  }
  const alt = out.replace(/\.mp4$/, '') + `_edit${Date.now().toString(36)}.mp4`;
  fs.renameSync(tmp, alt); return alt;
}
// Re-render clip i with the user's caption / hook changes and replace the old file. The new settings are remembered.
async function rerender(outDir, i, ov, onProgress, deps, hw = 'cpu') {
  const st = loadState(outDir); if (!st) throw new Error('This project was made with an older version, so its clips cannot be edited.');
  const x = await ctxFor(st, i, ov, null, { outDir, deps, log: m => { try { onProgress && onProgress(0); } catch {} } });
  const out = path.join(outDir, `clip_${nn(i)}.mp4`), tmp = path.join(outDir, `clip_${nn(i)}.edit.mp4`);
  const w = path.join(os.tmpdir(), `cf_edit_${process.pid}_${i}`);
  if (ov.fx) st.grading = { ...(st.grading || {}), fx: { ...((st.grading || {}).fx || {}), ...ov.fx } };
  let fx; const o = st.grading && st.grading.fx;
  if (o && o.enabled) { try { fx = FX.plan(x.cw, x.start, x.end, o, i + 1); } catch {} }
  let broll; try { if (st.grading && st.grading.broll && st.grading.broll.enabled && !st.split) broll = JSON.parse(fs.readFileSync(path.join(outDir, '.edit', `broll_${nn(i)}.json`), 'utf8')); } catch {}
  try {   // camera-cut click + flash (same as the first render)
    const CF = require('./cutfx.cjs'); let cuts;
    try { cuts = JSON.parse(fs.readFileSync(path.join(outDir, '.edit', `cuts_${nn(i)}.json`), 'utf8')); } catch { cuts = await CF.find(R, x.input, x.start, x.end - x.start); }
    fx = CF.apply(fx, cuts, broll, x.info.hasAudio !== false, x.end - x.start);
  } catch {}
  await R.renderClip({ capSfx: CAPSFX.build({ words: x.cw, clipStart: x.start, clipEnd: x.end, captions: x.captions, branding: x.branding, seed: i + 1 }), broll, behind: x.behind, assBehind: x.assBehind, quality: x.quality, fx, input: x.input, start: x.start, end: x.end, out: tmp, assText: x.ass, ratio: st.ratio || '9:16', framing: x.fr, grading: st.grading,
    workDir: w, track: (st.tracks || [])[i] || null, emojis: x.emojis, emojiBox: x.emojiBox, srcAspect: x.info.width / x.info.height, hasAudio: x.info.hasAudio !== false, fontFamilies: x.fontFamilies,
    watermark: x.watermark, music: x.music, outro: require('./outro.cjs').config(x.branding), split: st.split || undefined, fps: Math.round(x.info.fps || 30) || 30, hw, onProgress });
  // motion graphics (same plan as the first render, so editing a clip never removes or changes them)
  let spMg = null; try { const TS = require('./teaser.cjs'); if (TS.ok(x.branding)) spMg = TS.plan({ words: x.cw, start: x.start, end: x.end, hookText: x.hookText || st.clips[i].hookText, title: st.clips[i].title, seconds: x.branding.startHook.seconds }) || st.clips[i].teaser || null; } catch {}
  try { const MGC = require('./clipmotion.cjs'); if (MGC.ok(st.grading)) await MGC.apply({ out: tmp, words: x.cw, start: x.start, end: x.end, grading: st.grading, gemini: deps && deps.gemini, workDir: path.join(w, 'mg'), cacheFile: path.join(outDir, '.edit', `mg_${nn(i)}.json`), avoid: spMg, log: () => {}, title: x.hookText || st.clips[i].hookText || st.clips[i].title }); } catch (er) { if (String(er.message) === 'CANCELLED') throw er; }
  try { const TS = require('./teaser.cjs'); if (TS.ok(x.branding)) { const sp = TS.plan({ words: x.cw, start: x.start, end: x.end, hookText: x.hookText || st.clips[i].hookText, title: st.clips[i].title, seconds: x.branding.startHook.seconds }) || st.clips[i].teaser; if (sp) await TS.apply({ out: tmp, span: sp, branding: x.branding, workDir: path.join(w, 'th'), log: () => {} }); } } catch (er) { if (String(er.message) === 'CANCELLED') throw er; }
  try { const V = require('./voiceover.cjs'); if (V.ok(x.branding)) { const [vw, vh] = R.dimsFor(st.ratio || '9:16', x.quality); await V.apply({ out: tmp, branding: x.branding, W: vw, H: vh, workDir: path.join(w, 'vo'), log: () => {} }); } } catch (er) { if (String(er.message) === 'CANCELLED') throw er; }
  try { await require('./master.cjs').apply({ out: tmp, log: () => {} }); } catch (er) { if (String(er.message) === 'CANCELLED') throw er; }
  const finalOut = await replaceFile(tmp, out);
  let thumb; try { thumb = await R.thumbnail(finalOut, path.join(w, 't.jpg')); } catch {}
  try { fs.rmSync(w, { recursive: true, force: true }); } catch {}
  // remember the edit so the next editor session starts from it
  st.captions = x.captions; st.branding = { ...x.branding, autoTitle: { ...x.branding.autoTitle, title: '', wordColors: undefined } };
  if (ov.hookText != null) { st.clips[i].hookText = ov.hookText; const wc = (ov.autoTitle || {}).wordColors; if (Array.isArray(wc) && wc.some(Boolean)) st.clips[i].hookColors = wc; else delete st.clips[i].hookColors; }
  if (ov.hookText == null && Array.isArray(ov.hookRule)) { const wc = ruleColors(st.clips[i].hookText || st.clips[i].title, (ov.autoTitle || {}).lines || ((x.branding || {}).autoTitle || {}).lines, ov.hookRule); if (wc) st.clips[i].hookColors = wc; else delete st.clips[i].hookColors; }
  if (ov.framing) { st.clips[i].framing = { ...(st.clips[i].framing || {}), ...ov.framing }; try { fs.unlinkSync(path.join(editDir(outDir), `base_${nn(i)}.mp4`)); } catch {} }   // this clip's own layout; the preview copy is made again next time
  saveState(outDir, st);
  return { outputPath: finalOut, thumbnailUrl: thumb };
}
// Re-render many clips as ONE job (same worker pool as the first render: graphics card + processor side by side). ctl = { paused, cancel } is controlled from outside.
async function rerenderBatch(outDir, items, { hardware, deps, onEvent, ctl, resetCancel }) {
  const HW = require('./hardware.cjs'), workers = await HW.workerList(HW.normMode(hardware));
  const queue = items.slice(); let failed = null, done = 0;
  const emit = (o) => { try { onEvent && onEvent(o); } catch {} };
  const nap = () => new Promise(r => setTimeout(r, 250));
  emit({ type: 'start', total: items.length, workers: workers.length });
  await Promise.all(workers.map(async (w) => {
    while (!failed && !ctl.cancel) {
      if (ctl.paused) { await nap(); continue; }
      const it = queue.shift(); if (!it) return;
      try {
        const r = await rerender(outDir, it.index, it.overrides || {}, p => emit({ type: 'progress', index: it.index, p }), deps, w);
        done++; emit({ type: 'clip', index: it.index, outputPath: r.outputPath, thumbnailUrl: r.thumbnailUrl, done, total: items.length });
      } catch (e) {
        if (String(e.message || e).includes('CANCELLED')) { if (ctl.paused && !ctl.cancel) { queue.unshift(it); continue; } return; }   // paused: this clip starts again from its beginning on Resume
        failed = failed || e;
      }
    }
  }));
  if (failed) throw failed;
  emit({ type: ctl.cancel ? 'cancelled' : 'done', done, total: items.length });
}
module.exports = { rerenderBatch, saveState, loadState, prepare, rerender };
