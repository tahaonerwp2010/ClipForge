// Orchestrates the 9 UI steps with REAL work. emit({type:'step'|'progress'|'log'}).
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('./paths.cjs');
const R = require('./render.cjs');
const VOICE = require('./voiceover.cjs');
const TEASER = require('./teaser.cjs');
const MGC = require('./clipmotion.cjs');
const MASTER = require('./master.cjs');
const W = require('./whisper.cjs');
const A = require('./analyze.cjs');
const GM = require('./gaming.cjs');
const ASS = require('./ass.cjs');
const EMOJI = require('./emoji.cjs');
const RF = require('./reframe.cjs');
const SYNC = require('./sync.cjs');
const SUBJ = require('./subject.cjs');
const TR = require('./translate.cjs');
const AL = require('./align.cjs');
const AI = require('./ai.cjs');
const FX = require('./fx.cjs');
const BH = require('./behind.cjs');
const SFX = require('./sfxlib.cjs');

// The UI sends labels ('Hinglish', 'English', 'As spoken') or a language code; whisper only understands codes.
const HINGLISH_PROMPT = 'Haan toh dosto, aaj hum baat karenge ek bohot important cheez ke baare mein. Matlab, ye kaafi interesting hai, you know, bilkul simple hai.';
function normalizeJob(job) {
  const raw = String(job.language || 'auto').trim(), k = raw.toLowerCase();
  if (k === 'hinglish') { job.language = 'hi'; job.hinglish = true; if (job.captions && job.captions.enabled) job.captions = { ...job.captions, romanScript: true }; }
  else if (k === 'english') job.language = 'en';
  else if (/^[a-z]{2,3}$/.test(k)) job.language = k;
  else job.language = 'auto';
  return job;
}

// A resumed run must never reuse results made with OTHER settings (e.g. clips already rendered with default framing/captions).
// We keep a fingerprint of the settings next to the checkpoints; on resume, anything that depends on a changed setting is thrown away.
const CFG_KEYS = ['language', 'modelId', 'clipLength', 'targetClipsCount', 'aiPrompt', 'shorts', 'ratio', 'quality', 'split', 'framing', 'captions', 'grading', 'branding', 'gaming'];
// A fresh start clears the work folder, but never the saved settings of a project the screen knows nothing about (app restarted).
function wipeWork(job, work) {
  let keep = null; if (job.settingsKnown === false) { try { keep = fs.readFileSync(path.join(work, 'cfg.json'), 'utf8'); } catch {} }
  if (!job.resume) fs.rmSync(work, { recursive: true, force: true });
  if (keep) { try { fs.mkdirSync(work, { recursive: true }); fs.writeFileSync(path.join(work, 'cfg.json'), keep); } catch {} }
}
function guardSettings(job, work, log, outDir) {
  const cfgF = path.join(work, 'cfg.json'), cfgOut = outDir ? path.join(outDir, '.clipforge-settings.json') : null;
  const readCfg = () => { for (const f of [cfgF, cfgOut]) { if (!f) continue; try { const v = JSON.parse(fs.readFileSync(f, 'utf8')); if (v && typeof v === 'object') return v; } catch {} } return null; };
  const saveCfg = () => { const c = {}; for (const k of CFG_KEYS) if (job[k] !== undefined) c[k] = job[k]; const t = JSON.stringify(c); for (const f of [cfgF, cfgOut]) { if (!f) continue; try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); } catch {} } };
  // The app was restarted (power cut, crash, closed while paused): the screen only knows defaults, so this project continues with the settings it was started with,
  // whether it has finished steps to continue from or has to start fresh. Default settings are never used for a project that was started with other ones.
  if (job.settingsKnown === false) {
    const saved = readCfg();
    if (saved) { for (const k of CFG_KEYS) if (saved[k] !== undefined) job[k] = saved[k]; log('System', 'Continuing with the settings this project was started with.', 'info'); saveCfg(); }
    else log('System', 'The settings of this project were not saved by an older version; the current ones are used.', 'warn');
    try { fs.mkdirSync(work, { recursive: true }); } catch {}
    return;       // keep every finished step as it is; nothing to compare against
  }
  saveCfg();      // saved when the user presses Generate: next to the checkpoints and in the project's own folder
  const J = v => JSON.stringify(v === undefined ? null : v);
  const sel = J({ f: job.filePath, files: (job.files || []).map(x => x.path), l: String(job.language || 'auto').toLowerCase(), m: job.modelId, cl: job.clipLength, n: job.targetClipsCount, p: (job.aiPrompt || '').trim(), sp: !!job.shorts });
  const src = J({ f: job.filePath, files: (job.files || []).map(x => x.path) });
  const ren = J({ r: job.ratio, q: job.quality, sp: job.split, fr: job.framing, ca: job.captions, gr: job.grading, br: job.branding });
  const cap = J({ t: job.captions?.translateTo, ro: job.captions?.romanScript, en: job.captions?.enabled });
  const sigF = path.join(work, 'sig.json');
  let prev = null; try { prev = JSON.parse(fs.readFileSync(sigF, 'utf8')); } catch {}
  const prevSrc = prev && prev.src;
  const rm = n => { try { fs.rmSync(path.join(work, n), { force: true, recursive: true }); } catch {} };
  const list = () => { try { return fs.readdirSync(work); } catch { return []; } };
  if (job.resume && fs.existsSync(work)) {
    if (prevSrc && prevSrc !== src) {
      for (const n of list()) rm(n);
      log('System', 'The source video changed, starting this project fresh.', 'info');
    } else if (!prev || prev.ren !== ren || prev.cap !== cap) {
      for (const n of list()) if (/^(res_|track_|fr\d|c\d)/.test(n)) rm(n);
      let meta = null; try { meta = JSON.parse(fs.readFileSync(path.join(work, 'meta.json'), 'utf8')); } catch {}
      if (meta && meta.steps) {
        delete meta.steps[7];
        if (!prev || prev.cap !== cap) { delete meta.steps[3]; delete meta.steps[4]; rm('capwords.json'); }
        try { fs.writeFileSync(path.join(work, 'meta.json'), JSON.stringify(meta)); } catch {}
      }
      log('System', 'Settings changed since the last run, re-rendering clips with your current settings.', 'info');
    }
  }
  try { fs.mkdirSync(work, { recursive: true }); fs.writeFileSync(sigF, JSON.stringify({ sel, ren, cap, src })); } catch {}
}

async function planFx(job, words, s, e, seed, log) {
  const o = job.grading && job.grading.fx;
  if (!o || !o.enabled) return undefined;
  try {
    const f = FX.plan(words, s, e, o, seed);
    if (f && f.sfx && f.sfx.length && !f.cases && o.sfx !== false && o.aiSound !== false) await require('./sfxai.cjs').refine(f, words, job.gemini, log);
    if (f && f.events) log('FFmpeg', `Auto effects: ${f.events} moment${f.events === 1 ? '' : 's'} (${Object.entries(f.kinds || {}).map(([k, v]) => k + (v > 1 ? '×' + v : '')).join(', ')}), ${f.sfx.length} sound effect${f.sfx.length === 1 ? '' : 's'}`);
    if (o.sfx !== false && (!f || !f.sfx.length)) log('FFmpeg', 'No sound effects were added (' + (require('./sfxlib.cjs').list().length ? 'no suitable moments' : 'the sound library was not found') + ')', 'warn');
    return f;
  } catch (err) { log('FFmpeg', 'Auto effects skipped: ' + (err && err.message), 'warn'); return undefined; }
}

// B-roll (user's own videos): plan once per clip, remember the plan so the clip editor can re-render the same cut-aways
let _brPrep = null;

// Which workers render the clips: 'cpu' (processor), 'gpu' (graphics-card encoder) or both side by side (each takes the next clip whenever it is free)
async function renderWorkers(job, log) {
  const HW = require('./hardware.cjs'), mode = HW.normMode(job.hardware);
  const list = await HW.workerList(mode);
  if (mode !== 'cpu') {
    const enc = await HW.gpuEncoder();
    if (!enc) log('FFmpeg', 'No usable graphics-card video encoder was found, so the processor renders', 'warn');
    else log('FFmpeg', (mode === 'gpu' ? `Rendering on the graphics card (${enc.label})` : `Rendering on the graphics card (${enc.label}) and the processor together`) + (list.length > 2 || (mode === 'gpu' && list.length > 1) ? `, ${list.length} clips at a time` : ''), 'info');
  } else if (list.length > 1) log('FFmpeg', `Rendering ${list.length} clips at a time on the processor`, 'info');
  R.setRenderCount(list.length);
  return list;
}
let _maskLock = Promise.resolve();                  // the cut-out (behind-the-person) models are used by one clip at a time
const withMaskLock = (fn) => { const r = _maskLock.then(fn, fn); _maskLock = r.then(() => {}, () => {}); return r; };
// camera-cut click + light flash (always on); the cut times are remembered for the clip editor
async function cutFx(fx, R2, input, s, dur, broll, hasAudio, outDir, idx, log) {
  try {
    const CF = require('./cutfx.cjs');
    const cuts = await CF.find(R2, input, s, dur);
    try { const d = path.join(outDir, '.edit'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, `cuts_${String(idx + 1).padStart(2, '0')}.json`), JSON.stringify(cuts)); } catch {}
    if (cuts.length) log('FFmpeg', `${cuts.length} camera change${cuts.length === 1 ? '' : 's'}: click sound + light flash added`, 'info');
    return CF.apply(fx, cuts, broll, hasAudio, dur);
  } catch (err) { if (String(err.message) === 'CANCELLED') throw err; return fx; }
}
async function planBroll(job, words, s, e, seed, log, work, outDir, idx) {
  const o = job.grading && job.grading.broll;
  if (!o || !o.enabled || (!(o.files || []).length && !o.auto)) return undefined;
  if (job.split && job.split.mode && job.split.mode !== 'single') { if (idx === 0) log('B-roll', 'B-roll is not used together with split screen', 'warn'); return undefined; }
  try {
    const BR = require('./broll.cjs');
    if (!_brPrep || _brPrep.job !== job) _brPrep = { job, p: BR.prepare(o.files, job.gemini, work, (src, m, k) => log(src, m, k)) };
    let list = await _brPrep.p;
    if (o.auto) {                                                      // auto stock b-roll: stock videos found for THIS clip join the user's own videos
      const BRm = BR; const ST = require('./stock.cjs');
      if (!_brPrep.seen) _brPrep.seen = { q: new Map(), used: new Set() };
      const segs = BRm.segmentsOf(words, s, e).filter(g => g.t >= 1.7 && g.t <= (e - s) - 3); segs.forEach((g, i) => { g.i = i; });
      const extra = (e - s) >= 8 ? await ST.forClip({ segs, dur: e - s, cfg: o, gemini: job.gemini, log: (src, m, k) => log(src, m, k), keys: job.stockKeys, seen: _brPrep.seen }) : [];
      list = [...(list || []), ...extra];
    }
    const plan = await BR.plan(words, s, e, o, seed, job.gemini, (src, m, k) => log(src, m, k), list);
    try { const d = path.join(outDir, '.edit'); fs.mkdirSync(d, { recursive: true }); const f = path.join(d, `broll_${String(idx + 1).padStart(2, '0')}.json`); if (plan) fs.writeFileSync(f, JSON.stringify(plan)); else fs.rmSync(f, { force: true }); } catch {}
    return plan;
  } catch (err) { if (String(err.message) === 'CANCELLED') throw err; log('B-roll', 'B-roll skipped: ' + (err && err.message), 'warn'); return undefined; }
}
const { checkCancel } = require('./proc.cjs');
const CAPSFX = require('./capsfx.cjs');
// Each project gets its own folder; a different project with the same name gets _2, _3 ...
function uniqueDir(base, id) {
  for (let i = 1; i < 200; i++) {
    const d = i === 1 ? base : `${base}_${i}`;
    if (!fs.existsSync(d)) return d;
    try { if (JSON.parse(fs.readFileSync(path.join(d, '.clipforge.json'), 'utf8')).projectId === id) return d; } catch {}
  }
  return base;
}
const fmtDur = s => s < 60 ? `${s.toFixed(1)}s` : s < 3600 ? `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, '0')}s` : `${Math.floor(s / 3600)}h ${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}m`;
const slug = s => String(s || 'project').replace(/[^\w\-]+/g, '_').slice(0, 50) || 'project';

// Caption sync: place every word exactly where it is spoken (needs the small "caption sync" model; otherwise the basic timing stays).
async function syncWords(words, wavPath, log, checkCancel, onProgress) {
  try {
    log('Whisper', 'Syncing captions to the audio…');
    const r = await AL.alignWords(words, wavPath, { checkCancel, onProgress });
    if (r.used) { log('Whisper', `Captions synced word by word (${r.aligned}/${r.total} words${r.failedChunks ? `, ${r.failedChunks} part(s) kept basic timing` : ''})`, 'success'); return r.words; }
    const why = { 'model-missing': 'the caption sync model is not downloaded (Settings → Speech Models). Using basic timing.', script: 'this language script cannot be synced yet. Using basic timing.', engine: 'the sync engine could not start. Using basic timing.', audio: 'the audio format is not supported. Using basic timing.' }[r.reason] || 'using basic timing.';
    log('Whisper', `Caption sync skipped: ${why}`, 'warn');
  } catch (e) { if (String(e.message) === 'CANCELLED') throw e; log('Whisper', 'Caption sync skipped (basic timing used).', 'warn'); }
  return words;
}

async function runInner(job, emit, deps = {}) {
  const t0 = Date.now();
  const log = (source, message, kind = 'info') => emit({ type: 'log', source, message, kind });
  AI.forget(); AI.setLogger((m, k) => log('AI', m, k));
  if (!fs.existsSync(job.filePath)) throw new Error(`Source file not found: ${job.filePath}`);
  const outDir = job.outDir || uniqueDir(path.join(job.clipsBase || path.join(os.homedir(), 'Videos', 'ClipForge'), slug(job.name)), String(job.id || job.name));
  fs.mkdirSync(outDir, { recursive: true });
  try { fs.writeFileSync(path.join(outDir, '.clipforge.json'), JSON.stringify({ projectId: String(job.id || job.name) })); } catch {}

  // Stable work dir per project => a paused run can resume from its checkpoints.
  const work = path.join(P.workRoot(), `job_${slug(job.id || job.name)}`);
  wipeWork(job, work);
  guardSettings(job, work, log, outDir);
  fs.mkdirSync(work, { recursive: true });
  const f = n => path.join(work, n);
  const readJson = n => { try { return JSON.parse(fs.readFileSync(f(n), 'utf8')); } catch { return null; } };
  const writeJson = (n, v) => fs.writeFileSync(f(n), JSON.stringify(v));
  const meta = readJson('meta.json') || { steps: {} };
  const saveMeta = () => writeJson('meta.json', meta);

  // ---- progress model: weighted steps, monotonic overall %, ETA ----
  normalizeJob(job);
  const ratio = job.split ? '9:16' : (job.ratio || '9:16');
  const quality = +job.quality || 1080;
  const [Wd, Ht] = R.dimsFor(ratio, quality);
  const pct = new Array(9).fill(0);
  let wantTrack = false;                       // set after probe
  const weights = () => [1, 3, 45, (job.captions?.enabled && job.captions.translateTo) ? 3 : 0, (job.captions?.enabled && job.captions.romanScript) ? 3 : 0, 6, 0, wantTrack ? 14 : 1, 30];
  let best = 0, tWork = null, f0 = 0, lastEmit = 0;
  const overall = () => { const w = weights(), sum = w.reduce((a, b) => a + b, 0); return w.reduce((a, x, i) => a + x * pct[i], 0) / sum; };
  const pushProgress = (force) => {
    const now = Date.now();
    if (!force && now - lastEmit < 350) return;
    lastEmit = now;
    best = Math.max(best, overall());
    let etaSec = null;
    if (tWork && best - f0 > 0.02 && now - tWork > 4000) etaSec = Math.max(0, Math.round((now - tWork) / 1000 * (1 - best) / (best - f0)));
    emit({ type: 'progress', percent: Math.min(100, Math.floor(best * 100)), etaSec });
  };
  const setPct = (i, p, force) => {
    pct[i] = Math.max(pct[i], Math.min(1, p));
    emit({ type: 'stepProgress', index: i, percent: Math.round(pct[i] * 100) });
    pushProgress(force);
  };
  const startWork = () => { if (!tWork) { tWork = Date.now(); f0 = best = Math.max(best, overall()); } };
  const timers = {};
  const begin = (i, name) => { timers[i] = Date.now(); emit({ type: 'step', index: i, status: 'running', name }); };
  const end = (i, detail) => {
    const duration = fmtDur((Date.now() - timers[i]) / 1000);
    meta.steps[i] = { duration, detail }; saveMeta();
    pct[i] = 1; emit({ type: 'stepProgress', index: i, percent: 100 });
    emit({ type: 'step', index: i, status: 'completed', duration, detail }); pushProgress(true);
  };
  const restore = i => {                       // step finished in an earlier run: report it as done instantly
    const m = meta.steps[i] || {};
    pct[i] = 1; emit({ type: 'stepProgress', index: i, percent: 100 });
    emit({ type: 'step', index: i, status: 'completed', duration: m.duration || '', detail: m.detail ? `${m.detail} (resumed)` : 'restored from checkpoint' });
    pushProgress(true);
  };
  if (job.resume) log('System', 'Resuming from the last checkpoint…');

  // 1 probe (always, it is instant)
  begin(0);
  const info = await R.probe(job.filePath);
  const isCustom = job.framing?.mode === 'custom-scale';
  const vf = isCustom ? Math.min(1, 100 / Math.max(30, job.framing.customScale || 100)) : (Wd / Ht) / (info.width / info.height);
  wantTrack = !job.split && !!((job.framing?.mode === 'fill-crop' || isCustom) && (job.framing?.autoReframing || (job.framing?.multiSpeaker && job.framing?.mode === 'fill-crop')) && vf < 0.98 && deps.detectFaces);
  // split screen: describe both sources for the renderer
  let split = null;
  if (job.split) {
    split = { ...job.split, mainDims: [info.width, info.height] };
    if (split.mode === 'single') { if (!split.facecam) throw new Error('Facecam area is not set. Go back and select the facecam area.'); }
    else {
      if (!split.secondPath || !fs.existsSync(split.secondPath)) throw new Error('The second video was not found. Please select it again.');
      const si = await R.probe(split.secondPath);
      split.secondDims = [si.width, si.height]; split.secondHasAudio = si.hasAudio; split.secondDuration = si.duration;
    }
  }
  end(0, `${info.width}×${info.height} @ ${info.fps}fps, ${info.duration.toFixed(1)}s, ${info.vcodec}/${info.acodec || 'no audio'}`);
  log('FFmpeg', `Probed ${path.basename(job.filePath)}`, 'success');
  if (!info.hasAudio && !job.gaming) throw new Error('This video has no audio track, nothing to transcribe.');
  checkCancel();

  // 2 audio
  const wav = f('audio.wav');
  if (job.gaming && !info.hasAudio) { begin(1); end(1, 'no audio track (gameplay is judged by the picture)'); }
  else if (meta.steps[1] && fs.existsSync(wav)) restore(1);
  else {
    startWork(); begin(1);
    await R.extractAudio(job.filePath, wav);
    end(1, '16 kHz mono PCM');
  }
  checkCancel();

  // 3 whisper (chunked, each chunk is a checkpoint)
  let words = readJson('words.json');
  if (job.gaming && !(job.captions && job.captions.enabled) && !words) { words = []; begin(2); end(2, 'not needed for gameplay (no captions)'); }
  else if (meta.steps[2] && words) restore(2);
  else {
    startWork(); begin(2);
    log('Whisper', `Transcribing with model "${job.modelId}" on CPU. This is the slowest step.`);
    words = await W.transcribe(wav, { hardware: job.hardware, log, prompt: job.hinglish ? HINGLISH_PROMPT : '', modelId: job.modelId, language: job.language || 'auto', workDir: work,
      duration: info.duration, chunkSec: +process.env.CF_CHUNK_SEC || 300, slice: R.sliceAudio, onProgress: p => setPct(2, p) });
    if (!words.length) throw new Error('No speech detected in this video.');
    try { words = SYNC.refineWords(words, wav); log('Whisper', 'Word timings aligned to the audio', 'success'); } catch {}
    words = await syncWords(words, wav, log, checkCancel);
    writeJson('words.json', words);
    end(2, `${words.length} words with timestamps`); log('Whisper', `${words.length} words`, 'success');
  }
  checkCancel();

  // 4/5 optional: translate captions / Roman script (Gemini). Original words stay for moment-finding; captions use capWords.
  let capWords = words;
  const wantTr = !!(job.captions?.enabled && job.captions.translateTo), wantRoman = !!(job.captions?.enabled && job.captions.romanScript);
  const gOk = AI.ready(job.gemini);
  const cached = readJson('capwords.json');
  for (const [i, want, label] of [[3, wantTr, 'translate'], [4, wantRoman, 'roman']]) {
    if (!want) { emit({ type: 'step', index: i, status: 'skipped' }); pct[i] = 1; continue; }
    if (meta.steps[i] && cached) { restore(i); capWords = cached; continue; }
    startWork(); begin(i);
    try {
      if (label === 'translate' && !gOk && TR.needsAI(capWords, job.captions.translateTo)) throw new Error('needs AI Boost (add an API key in Settings)');
      if (label === 'translate') capWords = await TR.translate(capWords, job.captions.translateTo, job.gemini, p => setPct(i, p));
      else capWords = await TR.toRoman(capWords, job.gemini, p => setPct(i, p));
      writeJson('capwords.json', capWords);
      end(i, label === 'translate' ? `translated to ${job.captions.translateTo}` : 'converted to Roman letters');
    } catch (e) {
      if (String(e.message) === 'CANCELLED') throw e;
      log('AI', `${label === 'translate' ? 'Translation' : 'Roman conversion'} skipped: ${String(e.message).slice(0, 120)}`, 'warn');
      end(i, `skipped (${String(e.message).slice(0, 40)})`);
    }
  }

  // 6 find moments
  let clips = readJson('clips.json');
  if (meta.steps[5] && clips) restore(5);
  else {
    startWork(); begin(5);
    const clipLen = { '15s': 15, '30s': 30, '45s': 45, '60s': 60, '90s': 90 }[job.clipLength] || 0;      // 0 = Auto: the AI decides the length of every moment
    const r = job.gaming
      ? await GM.findGamingClips({ filePath: job.filePath, wav, duration: info.duration, words, count: job.targetClipsCount || 4, clipLen, gemini: job.gemini, log, workDir: work, hookLines: job.branding?.autoTitle?.lines, userPrompt: (job.aiPrompt || '').trim(), onProgress: p => setPct(5, p * 0.9) })
      : await A.findClips(words, { hookLines: job.branding?.autoTitle?.lines, count: job.targetClipsCount || 4, clipLen, gemini: job.gemini, log, userPrompt: (job.aiPrompt || '').trim(), filePath: job.filePath, workDir: work });
    clips = r.clips;
    if (!clips.length) throw new Error('Could not find any suitable moments.');
    if (!job.gaming) try { clips = SYNC.cutFit(words, wav, clips); log('FFmpeg', 'Cut points placed in silence, accurate to 10 ms', 'info'); } catch {}
    writeJson('clips.json', clips);
    end(5, `${clips.length} clips · moments: ${r.engine === 'gemini' ? 'AI' : 'offline'} · titles: ${r.titleEngine === 'gemini' ? 'AI' : r.titleEngine === 'local' ? 'local' : 'AI + local'}`);
  }
  checkCancel();

  begin(6); end(6, 'cut during render (single pass)');

  // 8 reframe: real face tracking (only for Full Crop + AI reframing ON)
  const tracks = [];
  if (split) { begin(7, 'Building split screen'); end(7, `${split.mode === 'single' ? 'facecam on ' : split.mode === 'two' ? 'facecam + game on ' : 'video + background on '}${split.swap ? 'bottom' : 'top'}`); }
  else if (meta.steps[7]) restore(7);
  else {
    startWork(); begin(7);
    let trackedClips = 0;
    for (let i = 0; i < clips.length; i++) {
      checkCancel();
      const c = clips[i]; tracks[i] = null;
      const cache = readJson(`track_${i}.json`);
      if (cache) { tracks[i] = (cache.expr || cache.duo) ? cache : null; if (cache.expr || cache.duo) trackedClips++; setPct(7, (i + 1) / clips.length); continue; }
      if (wantTrack) {
        try {
          const fps = 3, frames = await R.extractFrames(job.filePath, c.start, c.end - c.start, path.join(work, `fr${i}`), fps);
          checkCancel();
          const dets = await deps.detectFaces(frames);
          let cutTimes = []; try { cutTimes = await R.detectCuts(job.filePath, c.start, c.end - c.start); } catch (e) { if (String(e.message) === 'CANCELLED') throw e; }
          let hints = null;
          if (c.subject && gOk) {
            try { hints = await SUBJ.subjectHints(frames, fps, c.subject, job.gemini); log('AutoReframe', `Clip ${i + 1}: following "${c.subject}"`, 'success'); }
            catch (e) { if (String(e.message) === 'CANCELLED') throw e; log('AutoReframe', `Clip ${i + 1}: could not locate "${c.subject}" (${String(e.message).slice(0, 80)}), using normal tracking`, 'warn'); }
          }
          const speech = frames.map((_, k) => { const t = c.start + k / fps; return words.some(w => t >= w.start - 0.1 && t <= w.end + 0.15); });   // who talks only matters while someone talks
          const kf = job.framing.autoReframing ? RF.buildPath(dets, { fps, vf, style: job.framing.trackingStyle || 'smooth-pan', hints, speech, cutTimes }) : null;
          const duo = job.framing.multiSpeaker && job.framing.mode === 'fill-crop' ? RF.duoLayout(dets) : null;
          if (duo) log('AutoReframe', `Clip ${i + 1}: two speakers found - stacked layout`, 'success');
          if (kf || duo) { tracks[i] = { ...(kf ? { expr: RF.centerExpr(kf) } : {}), ...(duo ? { duo } : {}) }; trackedClips++; }
          else log('AutoReframe', `Clip ${i + 1}: no face found, using centre crop`, 'warn');
          fs.rmSync(path.join(work, `fr${i}`), { recursive: true, force: true });
        } catch (e) {
          if (String(e.message) === 'CANCELLED') throw e;
          log('AutoReframe', `Clip ${i + 1}: face tracking failed (${String(e.message).slice(0, 120)}), using centre crop`, 'warn');
        }
      }
      writeJson(`track_${i}.json`, tracks[i] || {});
      setPct(7, (i + 1) / clips.length, true);
    }
    end(7, wantTrack ? `face tracking on ${trackedClips}/${clips.length} clips (${job.framing.trackingStyle || 'smooth-pan'})`
                     : (job.framing?.mode === 'fill-crop' ? 'manual crop (AI reframing off)' : `layout: ${job.framing?.mode || 'fit-blur'}`));
  }
  for (let i = 0; i < clips.length; i++) { const c = readJson(`track_${i}.json`); tracks[i] = c && (c.expr || c.duo) ? c : null; }

  // 9 render each clip (each finished clip is a checkpoint)
  startWork(); begin(8);
  const result = [];
  const cap = job.captions || {};
  const k = Wd / 1080, capPx = (cap.fontSize || 24) * 3.4 * k, below = ASS.emojiMode(cap.style) === 'below', eSize = Math.round(capPx * (below ? 1.1 : 1.5));
  const emojiBox = { size: eSize, x: Math.round((cap.positionX ?? 50) / 100 * Wd - eSize / 2),
                     y: below ? Math.min(Ht - eSize, Math.round((cap.positionY ?? 72) / 100 * Ht + capPx * 1.05)) : Math.max(0, Math.round((cap.positionY ?? 72) / 100 * Ht - capPx * 0.65 - eSize)) };
  // watermark image (copied into the work dir; .jfif is just a JPEG)
  let watermark = null;
  const br = job.branding || {};
  const wmi = ASS.wmImageOf(br);
  if (wmi && fs.existsSync(br.watermarkImage.path)) {
    const ext = path.extname(br.watermarkImage.path).toLowerCase().replace('.jfif', '.jpg').replace('.jpeg', '.jpg');
    const wf = f(`wm${ext || '.png'}`); fs.copyFileSync(br.watermarkImage.path, wf);
    watermark = { file: wf, ...wmi };
  }
  // background music
  let music = null;
  const bm = br.bgMusic;
  if (bm?.path && fs.existsSync(bm.path)) {
    let dur = bm.duration || 0;
    if (!dur) { try { dur = (await R.probe(bm.path)).duration || 0; } catch {} }
    music = { file: bm.path, startSec: bm.startSec || 0, volumeDb: bm.volumeDb ?? -18, duration: dur, fade: bm.fade !== false };
  }
  const fontFamilies = ASS.fontsUsed({ captions: job.captions, branding: job.branding });
  const useEmoji = cap.enabled && cap.showEmoji && !!ASS.emojiMode(cap.style);
  const slots = []; let doneN = 0;
  await require('./hardware.cjs').pool(clips.length, await renderWorkers(job, log), async (i, hw) => {
    checkCancel();
    const c = clips[i], n = String(i + 1).padStart(2, '0');
    const out = path.join(outDir, `clip_${n}.mp4`);
    const done = readJson(`res_${n}.json`);
    if (done && fs.existsSync(out)) { slots[i] = done; setPct(8, ++doneN / clips.length); return; }
    log('FFmpeg', `Rendering clip ${i + 1}/${clips.length} (${(c.end - c.start).toFixed(0)}s)…`);
    const bh = (BH.wants(job.captions) && (deps.segment || deps.detectFaces)) ? await withMaskLock(() => BH.masks({ R, segment: deps.segment, detectFaces: deps.detectFaces, cacheDir: path.join(outDir, '.edit', `mask_${n}`), workDir: path.join(work, `c${n}`), input: job.filePath, start: c.start, end: c.end, ratio, framing: job.framing, grading: job.grading, track: tracks[i], srcAspect: info.width / info.height, split, log: m => log('Captions', m) })) : null;
    const hkRect = job.split ? null : R.brollRect(job.framing, Wd, Ht, info.width / info.height);
    const assArgs = { rect: hkRect, words: capWords, clipStart: c.start, clipEnd: c.end, W: Wd, H: Ht, captions: job.captions, branding: job.branding, title: c.hookText || c.title, hookText: c.hookText, keywords: c.keywords, behindBox: bh && bh.box };
    const ass = ASS.build({ ...assArgs, part: bh ? 'front' : 'all' }), assBehind = bh ? ASS.build({ ...assArgs, part: 'behind' }) : '';
    if (BH.wants(job.captions)) { const nb = bh ? (assBehind.match(/^Dialogue:/gm) || []).length : 0; log('Captions', bh ? (nb ? `Behind-the-person: ${nb} big word moment${nb === 1 ? '' : 's'}` : 'Behind-the-person: no word in this clip was special enough for the big style') : 'Behind-the-person cut-out was not available for this clip', nb ? 'info' : 'warn'); }
    const emojis = [...(useEmoji ? EMOJI.plan(capWords === words ? words : words, c.start, c.end, emojiBox).map(e => ({ ...e, x: Math.max(0, Math.min(Wd - emojiBox.size, e.x)) })) : []),
      ...ASS.titleEmojis({ title: c.hookText || c.title, branding: job.branding, W: Wd, H: Ht, dur: c.end - c.start, rect: hkRect })];
    const fx = await planFx(job, capWords, c.start, c.end, i + 1, log);
    const broll = await planBroll(job, capWords, c.start, c.end, i + 1, log, path.join(work, 'broll'), outDir, i);
    const fxC = await cutFx(fx, R, job.filePath, c.start, c.end - c.start, broll, info.hasAudio !== false, outDir, i, log);
    const spPre = TEASER.ok(job.branding) ? (() => { try { return TEASER.plan({ words: capWords, start: c.start, end: c.end, hookText: c.hookText, title: c.title, keywords: c.keywords, suggest: c.teaser, seconds: job.branding.startHook.seconds }); } catch { return null; } })() : null;
    const { note } = await R.renderClip({ capSfx: CAPSFX.build({ words: capWords, clipStart: c.start, clipEnd: c.end, captions: job.captions, branding: job.branding, seed: i + 1 }), hw, broll, behind: bh, assBehind, quality, fx: fxC, input: job.filePath, start: c.start, end: c.end, out, assText: ass, ratio, framing: job.framing, grading: job.grading,
      workDir: path.join(work, `c${n}`), track: tracks[i], emojis, emojiBox, srcAspect: info.width / info.height, fontFamilies, watermark, music: spPre ? null : music, outro: require('./outro.cjs').config(br), split, fps: Math.round(info.fps || 30) || 30, onProgress: p => setPct(8, (doneN + p * 0.97) / clips.length) });
    if (note && i === 0) log('FFmpeg', note, 'warn');
    if (MGC.ok(job.grading)) { try { await MGC.apply({ out, words: capWords, start: c.start, end: c.end, grading: job.grading, gemini: job.gemini, workDir: path.join(work, `mg${n}`), cacheFile: path.join(outDir, '.edit', `mg_${n}.json`), avoid: spPre, log: (m, k) => log('Motion graphics', m, k), title: c.hookText || c.title }); } catch (e) { if (String(e.message) === 'CANCELLED') throw e; log('Motion graphics', 'Skipped for this clip: ' + String(e.message).slice(0, 120), 'warn'); } }
    if (TEASER.ok(job.branding)) { try { const sp = spPre; c.teaser = sp || undefined; if (sp) await TEASER.apply({ out, span: sp, branding: job.branding, workDir: path.join(work, `th${n}`), log, music }); else log('Starting hook', 'No strong sentence found for this clip, so it starts normally', 'warn'); } catch (e) { if (String(e.message) === 'CANCELLED') throw e; log('Starting hook', 'Could not add the starting hook: ' + String(e.message).slice(0, 160), 'warn'); } }
    if (VOICE.ok(job.branding)) { try { await VOICE.apply({ out, branding: job.branding, W: Wd, H: Ht, workDir: path.join(work, `v${n}`), log }); } catch (e) { if (String(e.message) === 'CANCELLED') throw e; log('Voice-over', 'Could not add the voice-over: ' + String(e.message).slice(0, 160), 'warn'); } }
    try { await MASTER.apply({ out, log: (m, k) => log('Sound', m, k) }); } catch (e) { if (String(e.message) === 'CANCELLED') throw e; }   // last step: even loudness + no clipping
    let thumb; try { thumb = await R.thumbnail(out, path.join(work, `t${n}.jpg`)); } catch {}
    const item = { ...c, outputPath: out, thumbnailUrl: thumb, words: capWords.filter(w => w.start >= c.start && w.start < c.end) };
    writeJson(`res_${n}.json`, item);
    slots[i] = item;
    setPct(8, ++doneN / clips.length, true);
  });
  slots.forEach(x => { if (x) result.push(x); });
  end(8, `${result.length} clips → ${outDir}`);
  pushProgress(true);
  log('System', `Done in ${((Date.now() - t0) / 1000 / 60).toFixed(1)} min. Saved to ${outDir}`, 'success');
  try { require('./edit.cjs').saveState(outDir, { kind: 'long', input: job.filePath, ratio, quality, info: { width: info.width, height: info.height, fps: info.fps, hasAudio: info.hasAudio !== false },
    clips: clips.map(c => ({ start: c.start, end: c.end, title: c.title, hookText: c.hookText, teaser: c.teaser })), capWords, words, tracks, framing: job.framing, grading: job.grading, branding: job.branding, captions: job.captions, split }); } catch {}
  try { fs.rmSync(work, { recursive: true, force: true }); } catch {}
  return { clips: result, outDir, durationSec: info.duration };
}

// ---------------- Upload-short-clips mode: no moment finding / cutting; each file is one clip ----------------
async function runShortsInner(job, emit, deps = {}) {
  const t0 = Date.now();
  const log = (source, message, kind = 'info') => emit({ type: 'log', source, message, kind });
  AI.forget(); AI.setLogger((m, k) => log('AI', m, k));
  const files = (job.files || []).filter(x => x && x.path);
  if (!files.length) throw new Error('No clips were selected.');
  if (files.length > 50) throw new Error('You can process at most 50 clips at once.');
  for (const x of files) if (!fs.existsSync(x.path)) throw new Error(`Source file not found: ${x.path}`);
  const outDir = job.outDir || uniqueDir(path.join(job.clipsBase || path.join(os.homedir(), 'Videos', 'ClipForge'), slug(job.name)), String(job.id || job.name));
  fs.mkdirSync(outDir, { recursive: true });
  try { fs.writeFileSync(path.join(outDir, '.clipforge.json'), JSON.stringify({ projectId: String(job.id || job.name) })); } catch {}
  const work = path.join(P.workRoot(), `job_${slug(job.id || job.name)}`);
  wipeWork(job, work);
  guardSettings(job, work, log, outDir);
  fs.mkdirSync(work, { recursive: true });
  const f = n => path.join(work, n);
  const readJson = n => { try { return JSON.parse(fs.readFileSync(f(n), 'utf8')); } catch { return null; } };
  const writeJson = (n, v) => fs.writeFileSync(f(n), JSON.stringify(v));
  const meta = readJson('meta.json') || { steps: {} };
  const saveMeta = () => writeJson('meta.json', meta);
  const N = files.length;
  normalizeJob(job);
  const quality = +job.quality || 1080;
  const [Wd, Ht] = R.dimsFor('9:16', quality);
  const ratio = '9:16';
  const pct = new Array(9).fill(0);
  let wantTrackAny = false;
  const wantTr = !!(job.captions?.enabled && job.captions.translateTo), wantRoman = !!(job.captions?.enabled && job.captions.romanScript);
  const weights = () => [1, 3, 45, wantTr ? 3 : 0, wantRoman ? 3 : 0, 6, 0, wantTrackAny ? 14 : 0, 30];
  let best = 0, tWork = null, f0 = 0, lastEmit = 0;
  const overall = () => { const w = weights(), sum = w.reduce((a, b) => a + b, 0); return w.reduce((a, x, i) => a + x * pct[i], 0) / sum; };
  const pushProgress = (force) => {
    const now = Date.now();
    if (!force && now - lastEmit < 350) return;
    lastEmit = now; best = Math.max(best, overall());
    let etaSec = null;
    if (tWork && best - f0 > 0.02 && now - tWork > 4000) etaSec = Math.max(0, Math.round((now - tWork) / 1000 * (1 - best) / (best - f0)));
    emit({ type: 'progress', percent: Math.min(100, Math.floor(best * 100)), etaSec });
  };
  const setPct = (i, p, force) => { pct[i] = Math.max(pct[i], Math.min(1, p)); emit({ type: 'stepProgress', index: i, percent: Math.round(pct[i] * 100) }); pushProgress(force); };
  const startWork = () => { if (!tWork) { tWork = Date.now(); f0 = best = Math.max(best, overall()); } };
  const timers = {};
  const begin = (i, name) => { timers[i] = Date.now(); emit({ type: 'step', index: i, status: 'running', name }); };
  const end = (i, detail) => {
    const duration = fmtDur((Date.now() - timers[i]) / 1000);
    meta.steps[i] = { duration, detail }; saveMeta();
    pct[i] = 1; emit({ type: 'stepProgress', index: i, percent: 100 });
    emit({ type: 'step', index: i, status: 'completed', duration, detail }); pushProgress(true);
  };
  const restore = (i, name) => {
    const m = meta.steps[i] || {};
    pct[i] = 1; emit({ type: 'stepProgress', index: i, percent: 100 });
    emit({ type: 'step', index: i, status: 'completed', name, duration: m.duration || '', detail: m.detail ? `${m.detail} (resumed)` : 'restored from checkpoint' });
    pushProgress(true);
  };
  if (job.resume) log('System', 'Resuming from the last checkpoint…');

  // 1 probe all
  begin(0);
  const infos = [];
  for (const x of files) {
    const info = await R.probe(x.path); infos.push(info);
    if (info.duration > 301) throw new Error(`"${x.name || path.basename(x.path)}" is longer than 5 minutes.`);
  }
  const isCustom = job.framing?.mode === 'custom-scale';
  const vfs = infos.map(info => isCustom ? Math.min(1, 100 / Math.max(30, job.framing.customScale || 100)) : (Wd / Ht) / (info.width / info.height));
  const wantTrack = infos.map((_, i) => !!((job.framing?.mode === 'fill-crop' || isCustom) && (job.framing?.autoReframing || (job.framing?.multiSpeaker && job.framing?.mode === 'fill-crop')) && vfs[i] < 0.98 && deps.detectFaces));
  wantTrackAny = wantTrack.some(Boolean);
  end(0, `${N} clip${N > 1 ? 's' : ''}, ${infos.reduce((a, b) => a + b.duration, 0).toFixed(0)}s total`);
  checkCancel();

  // 2 audio  +  3 whisper (per clip, each one a checkpoint)
  const words = new Array(N).fill(null).map(() => []);
  if (meta.steps[1] && meta.steps[2]) { restore(1); restore(2); for (let i = 0; i < N; i++) words[i] = readJson(`words_${i}.json`) || []; }
  else {
    startWork(); begin(1);
    const wavs = [];
    for (let i = 0; i < N; i++) {
      checkCancel();
      wavs[i] = f(`audio_${i}.wav`);
      if (infos[i].hasAudio && !fs.existsSync(wavs[i])) await R.extractAudio(files[i].path, wavs[i]);
      setPct(1, (i + 1) / N);
    }
    end(1, '16 kHz mono PCM');
    begin(2);
    log('Whisper', `Transcribing ${N} clip${N > 1 ? 's' : ''} with model "${job.modelId}" on CPU. This is the slowest step.`);
    for (let i = 0; i < N; i++) {
      checkCancel();
      const cached = readJson(`words_${i}.json`);
      if (cached) { words[i] = cached; setPct(2, (i + 1) / N); continue; }
      if (!infos[i].hasAudio) { log('Whisper', `Clip ${i + 1} has no audio, skipped`, 'warn'); writeJson(`words_${i}.json`, []); setPct(2, (i + 1) / N); continue; }
      let w = [];
      try {
        const wd = f(`wk${i}`); fs.mkdirSync(wd, { recursive: true });
        w = await W.transcribe(wavs[i], { hardware: job.hardware, log, prompt: job.hinglish ? HINGLISH_PROMPT : '', modelId: job.modelId, language: job.language || 'auto', workDir: wd, duration: infos[i].duration, chunkSec: 300, slice: R.sliceAudio, onProgress: p => setPct(2, (i + p) / N) });
        try { w = SYNC.refineWords(w, wavs[i]); } catch {}
        w = await syncWords(w, wavs[i], log, checkCancel);
      } catch (e) { if (String(e.message) === 'CANCELLED') throw e; log('Whisper', `Clip ${i + 1}: ${String(e.message).slice(0, 120)}`, 'warn'); w = []; }
      if (!w.length) log('Whisper', `Clip ${i + 1}: no speech detected`, 'warn');
      words[i] = w; writeJson(`words_${i}.json`, w); setPct(2, (i + 1) / N, true);
    }
    end(2, `${words.reduce((a, b) => a + b.length, 0)} words with timestamps`);
  }
  checkCancel();

  // 4/5 translate / roman (on the merged word list; cached per project)
  let capWords = words.map(w => w);
  const gOk = AI.ready(job.gemini);
  const cachedCap = readJson('capwords_s.json');
  const flat = words.flatMap((w, i) => w.map(x => ({ ...x, _f: i })));
  let capFlat = flat;
  for (const [i, want, label] of [[3, wantTr, 'translate'], [4, wantRoman, 'roman']]) {
    if (!want) { emit({ type: 'step', index: i, status: 'skipped' }); pct[i] = 1; continue; }
    if (meta.steps[i] && cachedCap) { restore(i); capFlat = cachedCap; continue; }
    startWork(); begin(i);
    try {
      if (label === 'translate' && !gOk && TR.needsAI(capFlat, job.captions.translateTo)) throw new Error('needs AI Boost (add an API key in Settings)');
      if (label === 'translate') capFlat = await TR.translate(capFlat, job.captions.translateTo, job.gemini, p => setPct(i, p));
      else capFlat = await TR.toRoman(capFlat, job.gemini, p => setPct(i, p));
      writeJson('capwords_s.json', capFlat);
      end(i, label === 'translate' ? `translated to ${job.captions.translateTo}` : 'converted to Roman letters');
    } catch (e) {
      if (String(e.message) === 'CANCELLED') throw e;
      log('AI', `${label === 'translate' ? 'Translation' : 'Roman conversion'} skipped: ${String(e.message).slice(0, 120)}`, 'warn');
      end(i, `skipped (${String(e.message).slice(0, 40)})`);
    }
  }
  if (capFlat !== flat && capFlat.every(x => x._f !== undefined)) capWords = words.map((_, i) => capFlat.filter(x => x._f === i));
  else if (capFlat !== flat) { const cw = words.map(() => []); let k = 0; words.forEach((w, i) => w.forEach(() => { if (capFlat[k]) cw[i].push(capFlat[k]); k++; })); capWords = cw; }

  // 6 titles / description / hashtags (merged offset timeline so the existing writer can be reused)
  const names = files.map(x => x.name || path.basename(x.path, path.extname(x.path)));
  let clips = readJson('clips_s.json');
  const TNAME = 'Writing titles & descriptions';
  if (meta.steps[5] && clips) restore(5, TNAME);
  else {
    startWork(); begin(5, TNAME);
    const offs = []; let o = 0; infos.forEach((inf, i) => { offs[i] = o; o += inf.duration + 5; });
    const merged = words.flatMap((w, i) => w.map(x => ({ ...x, start: x.start + offs[i], end: x.end + offs[i] })));
    clips = files.map((x, i) => ({ start: 0, end: infos[i].duration, title: names[i], hookText: names[i], viralityScore: 0, reason: '', category: 'Storytelling', _o: offs[i] }));
    const tl = clips.map((c, i) => ({ ...c, start: c._o, end: c._o + infos[i].duration }));
    let eng = 'local';
    try { eng = await A.writeTitles(tl, merged, job.gemini, (m, k) => log('Titles', m, k), job.branding?.autoTitle?.lines, (job.aiPrompt || '').trim()); } catch (e) { if (String(e.message) === 'CANCELLED') throw e; log('Titles', `Title writing failed: ${String(e.message).slice(0, 100)}`, 'warn'); }
    clips.forEach((c, i) => { const t = tl[i]; c.title = t.title; c.hookText = t.hookText || t.title; c.description = t.description || ''; c.hashtags = t.hashtags || []; c.keywords = t.keywords || []; c.category = t.category || c.category; c.sourceName = names[i]; delete c._o; });
    // a clip with no speech keeps its file name as the title
    clips.forEach((c, i) => { if (!words[i].length) { c.title = names[i]; c.hookText = names[i]; } });
    writeJson('clips_s.json', clips);
    end(5, `${N} titles · ${eng === 'gemini' ? 'AI' : eng === 'local' ? 'local' : 'AI + local'}`);
  }
  checkCancel();
  emit({ type: 'step', index: 6, status: 'skipped' }); pct[6] = 1;

  // 8 reframe only for clips that are not already vertical
  const tracks = new Array(N).fill(null);
  if (meta.steps[7]) restore(7);
  else if (!wantTrackAny) { emit({ type: 'step', index: 7, status: 'skipped' }); pct[7] = 1; }
  else {
    startWork(); begin(7);
    let tracked = 0;
    for (let i = 0; i < N; i++) {
      checkCancel();
      const cache = readJson(`track_${i}.json`);
      if (cache) { tracks[i] = (cache.expr || cache.duo) ? cache : null; if (cache.expr || cache.duo) tracked++; setPct(7, (i + 1) / N); continue; }
      if (wantTrack[i]) {
        try {
          const fps = 3, frames = await R.extractFrames(files[i].path, 0, infos[i].duration, path.join(work, `fr${i}`), fps);
          checkCancel();
          const dets = await deps.detectFaces(frames);
          let cutTimes = []; try { cutTimes = await R.detectCuts(files[i].path, 0, infos[i].duration); } catch (e) { if (String(e.message) === 'CANCELLED') throw e; }
          const speech = frames.map((_, k) => { const t = k / fps; return words[i].some(w => t >= w.start - 0.1 && t <= w.end + 0.15); });
          const kf = job.framing.autoReframing ? RF.buildPath(dets, { fps, vf: vfs[i], style: job.framing.trackingStyle || 'smooth-pan', hints: null, speech, cutTimes }) : null;
          const duo = job.framing.multiSpeaker && job.framing.mode === 'fill-crop' ? RF.duoLayout(dets) : null;
          if (kf || duo) { tracks[i] = { ...(kf ? { expr: RF.centerExpr(kf) } : {}), ...(duo ? { duo } : {}) }; tracked++; }
          else log('AutoReframe', `Clip ${i + 1}: no face found, using centre crop`, 'warn');
          fs.rmSync(path.join(work, `fr${i}`), { recursive: true, force: true });
        } catch (e) { if (String(e.message) === 'CANCELLED') throw e; log('AutoReframe', `Clip ${i + 1}: face tracking failed, using centre crop`, 'warn'); }
      }
      writeJson(`track_${i}.json`, tracks[i] || {});
      setPct(7, (i + 1) / N, true);
    }
    end(7, `face tracking on ${tracked}/${N} non-vertical clips`);
  }
  for (let i = 0; i < N; i++) { const c = readJson(`track_${i}.json`); tracks[i] = c && (c.expr || c.duo) ? c : null; }

  // 9 render
  startWork(); begin(8);
  const result = [];
  const cap = job.captions || {};
  const k = Wd / 1080, capPx = (cap.fontSize || 24) * 3.4 * k, below = ASS.emojiMode(cap.style) === 'below', eSize = Math.round(capPx * (below ? 1.1 : 1.5));
  const emojiBox = { size: eSize, x: Math.round((cap.positionX ?? 50) / 100 * Wd - eSize / 2), y: below ? Math.min(Ht - eSize, Math.round((cap.positionY ?? 72) / 100 * Ht + capPx * 1.05)) : Math.max(0, Math.round((cap.positionY ?? 72) / 100 * Ht - capPx * 0.65 - eSize)) };
  let watermark = null;
  const br = job.branding || {};
  const wmi = ASS.wmImageOf(br);
  if (wmi && fs.existsSync(br.watermarkImage.path)) {
    const ext = path.extname(br.watermarkImage.path).toLowerCase().replace('.jfif', '.jpg').replace('.jpeg', '.jpg');
    const wf = f(`wm${ext || '.png'}`); fs.copyFileSync(br.watermarkImage.path, wf);
    watermark = { file: wf, ...wmi };
  }
  let music = null;
  const bm = br.bgMusic;
  if (bm?.path && fs.existsSync(bm.path)) {
    let dur = bm.duration || 0;
    if (!dur) { try { dur = (await R.probe(bm.path)).duration || 0; } catch {} }
    music = { file: bm.path, startSec: bm.startSec || 0, volumeDb: bm.volumeDb ?? -18, duration: dur, fade: bm.fade !== false };
  }
  const fontFamilies = ASS.fontsUsed({ captions: job.captions, branding: job.branding });
  const useEmoji = cap.enabled && cap.showEmoji && !!ASS.emojiMode(cap.style);
  const slots = []; let doneN = 0;
  await require('./hardware.cjs').pool(N, await renderWorkers(job, log), async (i, hw) => {
    checkCancel();
    const c = clips[i], n = String(i + 1).padStart(2, '0'), dur = infos[i].duration;
    const out = path.join(outDir, `clip_${n}.mp4`);
    const done = readJson(`res_${n}.json`);
    if (done && fs.existsSync(out)) { slots[i] = done; setPct(8, ++doneN / N); return; }
    log('FFmpeg', `Rendering clip ${i + 1}/${N} (${dur.toFixed(0)}s)…`);
    const cw = capWords[i];
    const bh = (BH.wants(job.captions) && (deps.segment || deps.detectFaces)) ? await withMaskLock(() => BH.masks({ R, segment: deps.segment, detectFaces: deps.detectFaces, cacheDir: path.join(outDir, '.edit', `mask_${n}`), workDir: path.join(work, `c${n}`), input: files[i].path, start: 0, end: dur, ratio, framing: job.framing, grading: job.grading, track: tracks[i], srcAspect: infos[i].width / infos[i].height, log: m => log('Captions', m) })) : null;
    const hkRect = job.split ? null : R.brollRect(job.framing, Wd, Ht, infos[i].width / infos[i].height);
    const assArgs = { rect: hkRect, words: cw, clipStart: 0, clipEnd: dur, W: Wd, H: Ht, captions: job.captions, branding: job.branding, title: c.hookText || c.title, hookText: c.hookText, keywords: c.keywords, behindBox: bh && bh.box };
    const ass = ASS.build({ ...assArgs, part: bh ? 'front' : 'all' }), assBehind = bh ? ASS.build({ ...assArgs, part: 'behind' }) : '';
    if (BH.wants(job.captions)) { const nb = bh ? (assBehind.match(/^Dialogue:/gm) || []).length : 0; log('Captions', bh ? (nb ? `Behind-the-person: ${nb} big word moment${nb === 1 ? '' : 's'}` : 'Behind-the-person: no word in this clip was special enough for the big style') : 'Behind-the-person cut-out was not available for this clip', nb ? 'info' : 'warn'); }
    const emojis = [...(useEmoji ? EMOJI.plan(words[i], 0, dur, emojiBox).map(e => ({ ...e, x: Math.max(0, Math.min(Wd - emojiBox.size, e.x)) })) : []),
      ...ASS.titleEmojis({ title: c.hookText || c.title, branding: job.branding, W: Wd, H: Ht, dur, rect: hkRect })];
    const fx = await planFx(job, cw, 0, dur, i + 1, log);
    const broll = await planBroll(job, cw, 0, dur, i + 1, log, path.join(work, 'broll'), outDir, i);
    const fxC = await cutFx(fx, R, files[i].path, 0, dur, broll, infos[i].hasAudio !== false, outDir, i, log);
    const spPre = TEASER.ok(job.branding) ? (() => { try { return TEASER.plan({ words: cw, start: 0, end: dur, hookText: c.hookText, title: c.title, keywords: c.keywords, suggest: c.teaser, seconds: job.branding.startHook.seconds }); } catch { return null; } })() : null;
    const { note } = await R.renderClip({ capSfx: CAPSFX.build({ words: cw, clipStart: 0, clipEnd: dur, captions: job.captions, branding: job.branding, seed: i + 1 }), hw, broll, behind: bh, assBehind, quality, fx: fxC, input: files[i].path, start: 0, end: dur, out, assText: ass, ratio, framing: job.framing, grading: job.grading,
      workDir: path.join(work, `c${n}`), track: tracks[i], emojis, emojiBox, srcAspect: infos[i].width / infos[i].height, hasAudio: infos[i].hasAudio, fontFamilies, watermark, music: spPre ? null : music, outro: require('./outro.cjs').config(br), onProgress: p => setPct(8, (doneN + p * 0.97) / N) });
    if (note && i === 0) log('FFmpeg', note, 'warn');
    if (MGC.ok(job.grading)) { try { await MGC.apply({ out, words: cw, start: 0, end: dur, grading: job.grading, gemini: job.gemini, workDir: path.join(work, `mg${n}`), cacheFile: path.join(outDir, '.edit', `mg_${n}.json`), avoid: spPre, log: (m, k) => log('Motion graphics', m, k), title: c.hookText || c.title }); } catch (e) { if (String(e.message) === 'CANCELLED') throw e; log('Motion graphics', 'Skipped for this clip: ' + String(e.message).slice(0, 120), 'warn'); } }
    if (TEASER.ok(job.branding)) { try { const sp = spPre; c.teaser = sp || undefined; if (sp) await TEASER.apply({ out, span: sp, branding: job.branding, workDir: path.join(work, `th${n}`), log, music }); else log('Starting hook', 'No strong sentence found for this clip, so it starts normally', 'warn'); } catch (e) { if (String(e.message) === 'CANCELLED') throw e; log('Starting hook', 'Could not add the starting hook: ' + String(e.message).slice(0, 160), 'warn'); } }
    if (VOICE.ok(job.branding)) { try { await VOICE.apply({ out, branding: job.branding, W: Wd, H: Ht, workDir: path.join(work, `v${n}`), log }); } catch (e) { if (String(e.message) === 'CANCELLED') throw e; log('Voice-over', 'Could not add the voice-over: ' + String(e.message).slice(0, 160), 'warn'); } }
    try { await MASTER.apply({ out, log: (m, k) => log('Sound', m, k) }); } catch (e) { if (String(e.message) === 'CANCELLED') throw e; }   // last step: even loudness + no clipping
    let thumb; try { thumb = await R.thumbnail(out, path.join(work, `t${n}.jpg`)); } catch {}
    const item = { ...c, start: 0, end: dur, outputPath: out, thumbnailUrl: thumb, words: cw };
    writeJson(`res_${n}.json`, item);
    slots[i] = item;
    setPct(8, ++doneN / N, true);
  });
  slots.forEach(x => { if (x) result.push(x); });
  end(8, `${result.length} clips → ${outDir}`);
  pushProgress(true);
  log('System', `Done in ${((Date.now() - t0) / 1000 / 60).toFixed(1)} min. Saved to ${outDir}`, 'success');
  try { require('./edit.cjs').saveState(outDir, { kind: 'shorts', files: files.map(x => x.path), ratio, quality, infos: infos.map(x => ({ width: x.width, height: x.height, fps: x.fps, hasAudio: x.hasAudio, duration: x.duration })),
    clips: clips.map(c => ({ start: 0, end: c.end, title: c.title, hookText: c.hookText, teaser: c.teaser })), capWords, words, tracks, framing: job.framing, grading: job.grading, branding: job.branding, captions: job.captions }); } catch {}
  try { fs.rmSync(work, { recursive: true, force: true }); } catch {}
  return { clips: result, outDir, durationSec: infos.reduce((a, b) => a + b.duration, 0) };
}
async function runPipeline(job, emit, deps = {}) {
  try { return await (job.shorts ? runShortsInner : runInner)(job, emit, deps); }
  catch (e) {
    // cancelled (paused) => keep checkpoints for resume; real failure => clean up
    // Checkpoints are only thrown away after a real failure that happened before any expensive work was done. A cancel / pause, the app being closed
    // (the window, the hidden helper windows and the converters all stop with odd error messages then) or any later failure keeps them, so the project can be resumed.
    const work = path.join(P.workRoot(), `job_${slug(job.id || job.name)}`);
    let keep = String(e.message) === 'CANCELLED' || /CANCEL|destroyed|killed|SIGTERM|aborted/i.test(String(e.message)) || !!global.__cfQuitting;
    if (!keep) { try { keep = fs.readdirSync(work).some(n => /^res_\d+\.json$/.test(n)); if (!keep) { const m = JSON.parse(fs.readFileSync(path.join(work, 'meta.json'), 'utf8')); keep = !!(m && m.steps && Object.keys(m.steps).some(k => +k >= 2)); } } catch {} }
    if (!keep) { try { fs.rmSync(work, { recursive: true, force: true }); } catch {} }
    throw e;
  }
}
module.exports = { runPipeline, workDirFor: job => path.join(P.workRoot(), `job_${slug(job.id || job.name)}`) };
