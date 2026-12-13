// "Motion Explainer": a script/idea -> a word-synced motion-graphics video (HUD, kinetic scenes, counters, charts, doodles, captions).
// Same idea as the code-driven motion workflow: the voice gives every word a time, each idea becomes a scene, every keyword gets a visual and a sound hit.
const fs = require('fs');
const path = require('path');
const P = require('./paths.cjs');
const AI = require('./ai.cjs');
const TTS = require('./tts.cjs');
const R = require('./render.cjs');
const FONTS = require('./fonts.cjs');
const BR = require('./blocky/render.cjs');
const BOARD = require('./blocky/board.cjs');
const MIX = require('./mixkit.cjs');
const MG = require('./musicgen.cjs');
const { shotWords } = require('./blocky.cjs');
const { run, checkCancel } = require('./proc.cjs');
const ffmpeg = () => P.binOrPath('ffmpeg');
const slug = s => String(s || 'explainer').replace(/[^\w\-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'explainer';

const TYPES = ['slam', 'stat', 'stack', 'terminal', 'chart', 'quote', 'doodle', 'cta'];
const MINDUR = { slam: 1.6, stat: 2.6, stack: 2.4, terminal: 3.0, chart: 2.8, quote: 2.4, doodle: 2.6, cta: 3.4 };
const PALETTES = ['signal', 'ice', 'mint', 'paper'];
const LENGTH = { short: [6, 8], medium: [9, 12], long: [13, 17] };
const str = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);

async function plan(g, o) {
  const [mn, mx] = LENGTH[o.length] || LENGTH.medium;
  const prompt = `You turn a script into a short, punchy motion-graphics explainer video (vertical, voice-over, kinetic type, no stock footage).
${o.script ? 'SCRIPT FROM THE USER (keep its meaning, tighten the wording for speech):\n"""' + String(o.script).slice(0, 4000) + '"""' : 'TOPIC: ' + (o.idea ? '"' + String(o.idea).slice(0, 600) + '"' : 'pick a surprising, useful idea that people finish watching') + ' - write the script yourself.'}
LANGUAGE of the spoken text: ${o.langName || 'English'}.
${o.ctaWord ? 'End with a call to action: comment the word "' + o.ctaWord + '" (last scene type "cta").' : 'No call to action scene unless it fits.'}
Write ${mn}-${mx} scenes. Each scene is ONE idea spoken in 1-2 short sentences (max 22 words, simple spoken words). The first scene is a hook that creates curiosity in 3 seconds. Leave the best line for a "slam" scene.
Scene "type" and its "data":
- slam: {"word": "ONE OR TWO WORDS (use \\n for two lines)", "sub": "tiny label"} - a giant word, for hooks and big claims
- stat: {"value": number, "prefix": "$", "suffix": "%|M|K|x", "label": "what it measures"} - only with a real number from the text
- stack: {"items": ["VERB","VERB","VERB"], "tags": ["tiny","tiny","tiny"]} - a 3-step list
- terminal: {"lines": ["command or step", ...3-5 short lines]} - a process or "how it works"
- chart: {"title": "TITLE", "bars": [{"label": "A", "value": 10}, ...3-5 bars]} - only with real comparable numbers
- quote: {"quote": "a short line", "by": "optional"} - the honest, emotional line
- doodle: {"line": "SHORT PHRASE", "word": "the word to circle", "sub": "tiny label"} - hand-drawn circle + underline + arrow on one key word
- cta: {"top": "COMMENT", "word": "KEYWORD", "sub": "what they get"}
Never invent statistics: if the script has no number, do not use stat or chart. Mix scene types (never the same type twice in a row).
Each scene also has "text" (the exact spoken words) and "key": [1-3 important words from the text].
Return ONLY JSON: {"title":"under 28 chars","caption":"post caption with 4 hashtags","scenes":[{"type":"slam","data":{},"text":"","key":[]}]}`;
  const r = await AI.generate(g, { prompt, json: true, timeoutMs: 120000 });
  const j = AI.parseJson(r.text);
  if (!j || !Array.isArray(j.scenes) || j.scenes.length < 3) throw new Error('The AI did not return a usable script. Try again.');
  return j;
}

function clean(j, o) {
  let prev = null;
  const scenes = j.scenes.slice(0, 20).map(s => {
    const text = str(s.text, 300); if (!text) return null; let type = TYPES.includes(s.type) ? s.type : 'slam', d = s.data && typeof s.data === 'object' ? s.data : {};
    if (type === 'stat' && !(isFinite(+d.value) && d.value !== '' && d.value != null)) type = 'slam';
    if (type === 'chart' && !(Array.isArray(d.bars) && d.bars.filter(b => isFinite(+b.value)).length >= 2)) type = 'quote';
    if (type === 'stack' && !(Array.isArray(d.items) && d.items.length >= 2)) type = 'slam';
    if (type === 'terminal' && !(Array.isArray(d.lines) && d.lines.length >= 1)) type = 'slam';
    if (type === prev && type !== 'cta') type = 'slam'; prev = type;
    let data;
    if (type === 'slam') data = { word: str(d.word || text.split(' ').slice(0, 2).join(' '), 30).replace(/\\n/g, '\n'), sub: str(d.sub, 40) };
    else if (type === 'stat') data = { value: +d.value, prefix: str(d.prefix, 3), suffix: str(d.suffix, 3), label: str(d.label, 36) };
    else if (type === 'stack') data = { items: d.items.slice(0, 4).map(x => str(x, 14)), tags: (d.tags || []).slice(0, 4).map(x => str(x, 22)) };
    else if (type === 'terminal') data = { lines: d.lines.slice(0, 6).map(x => str(x, 34)) };
    else if (type === 'chart') data = { title: str(d.title, 30), bars: d.bars.filter(b => isFinite(+b.value)).slice(0, 5).map(b => ({ label: str(b.label, 10), value: +b.value })) };
    else if (type === 'quote') data = { quote: str(d.quote || text, 140), by: str(d.by, 30) };
    else if (type === 'doodle') data = { line: str(d.line || d.word || text, 28), word: str(d.word || (d.line || text).split(' ')[0], 18), sub: str(d.sub, 40) };
    else data = { top: str(d.top || 'COMMENT', 14), word: str(d.word || o.ctaWord || 'GO', 14), sub: str(d.sub, 44) };
    return { type, data, text, key: Array.isArray(s.key) ? s.key.map(x => str(x, 20)) : [], shock: [] };
  }).filter(Boolean);
  if (scenes.length < 3) throw new Error('The script was too short. Try again.');
  return { title: str(j.title || o.idea || 'Explainer', 28), caption: str(j.caption, 400), scenes };
}

async function runExplainer(job, emit) {
  try { TTS.setKeys({ eleven: job.elevenKey }); } catch {}
  const logBuf = []; let logFile = null;
  const log = (src, msg, kind) => { emit({ type: 'log', src, msg, kind: kind || 'info' }); try { const l = `[${new Date().toISOString().slice(11, 19)}] ${kind || 'info'} ${src}: ${msg}\n`; logFile ? fs.appendFileSync(logFile, l) : logBuf.push(l); } catch {} };
  const stage = (st, pct, msg) => emit({ type: 'progress', stage: st, pct: Math.round(pct), msg });
  const o = Object.assign({ idea: '', script: '', ctaWord: '', handle: '', palette: 'signal', length: 'medium', lang: 'en', voice: '', speed: 5, musicMood: 'none', musicVol: 12, sfx: 'lots', storyboard: true, fps: 30, size: 720, endText: '', perChunk: 3, caps: true }, job.options || {});
  if (!AI.ready(job.gemini) && !job.testPlan) throw new Error('Motion Explainer needs the free AI key to write the scenes. Add a free Gemini key in Settings, then try again.');
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  const outDir = path.join(job.clipsBase || path.join(P.userDataDir(), 'out'), 'MotionExplainer', `${slug((o.idea || o.script).split(/\s+/).slice(0, 5).join(' '))}_${stamp}`);
  fs.mkdirSync(outDir, { recursive: true }); logFile = path.join(outDir, 'log.txt'); try { fs.writeFileSync(logFile, logBuf.join('')); } catch {}
  const work = path.join(P.workRoot(), 'expl_' + stamp + '_' + Math.random().toString(36).slice(2, 6)); fs.mkdirSync(work, { recursive: true });
  const t00 = Date.now();
  try {
    stage('Writing', 4, 'Writing the scenes');
    const LN = { en: 'English', hi: 'Hindi (Roman letters)', ur: 'Urdu (Roman letters)', es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese', ar: 'Arabic', tr: 'Turkish', id: 'Indonesian' };
    const narr = o.voice || TTS.voiceFor(o.lang || 'en', 'm', 0); o.langName = LN[narr.split('-')[0]] || LN[o.lang] || 'English';
    const S = clean(job.testPlan || await plan(job.gemini, o), o);
    log('Motion Explainer', `"${S.title}": ${S.scenes.length} scenes`, 'success'); checkCancel();

    const audio = []; let engine = 'edge';
    for (let i = 0; i < S.scenes.length; i++) {
      stage('Voice', 10 + 40 * i / S.scenes.length, `Recording voice ${i + 1} of ${S.scenes.length}`);
      const f = path.join(work, `v${i}.mp3`); const r = await TTS.speak(S.scenes[i].text, { voice: narr, speed: +o.speed, pitch: 0, file: f, log }); engine = r.engine;
      const info = await R.probe(r.file); if (!(info.duration > 0.2)) throw new Error('A voice line came out empty.'); audio.push({ file: r.file, dur: info.duration, bounds: r.words }); checkCancel();
    }
    if (engine === 'sapi') log('Voice', 'Using the offline Windows voice. Word timing is estimated.', 'warn');

    stage('Planning', 52, 'Building the timeline');
    let t = 0.2; const words = [];
    S.scenes.forEach((sc, i) => { const a = audio[i]; sc.t0 = t; sc.a0 = t + 0.18; sc.a1 = sc.a0 + a.dur; sc.t1 = Math.max(t + (MINDUR[sc.type] || 2), sc.a1 + 0.3); t = sc.t1;
      words.push(...shotWords({ text: sc.text, key: sc.key, shock: [] }, a.bounds, a.dur, sc.a0)); });
    const speechEnd = t, endDur = o.endText ? 1.8 : 0, total = +(speechEnd + endDur).toFixed(2);
    const W = o.size === 1080 ? 1080 : 720, H = W === 1080 ? 1920 : 1280, fps = o.fps === 24 ? 24 : 30;

    // voice track: each line starts at its scene's audio start
    const ins = [], parts = []; audio.forEach((a, i) => { ins.push('-i', a.file); const d = (S.scenes[i].t1 - S.scenes[i].t0).toFixed(3); const dl = i === 0 ? 380 : 180; parts.push(`[${i}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${dl}|${dl},apad=whole_dur=${d},atrim=0:${d}[a${i}]`); });
    const voiceFull = path.join(work, 'voice_full.wav');
    // the first scene starts at 0.2 s and its voice at +0.18 s: first line delay 380 ms covers both
    await run(ffmpeg(), ['-y', ...ins, '-filter_complex', `${parts.join(';')};${audio.map((_, i) => `[a${i}]`).join('')}concat=n=${audio.length}:v=0:a=1,apad=whole_dur=${total}[o]`, '-map', '[o]', '-t', String(total), '-c:a', 'pcm_s16le', voiceFull]);
    // note: first scene's own delay (0.38) already includes its 0.2 s lead, later scenes include 0.18 s after their start

    const sfx = [];
    if (o.sfx !== 'none') {
      let lib = null; try { lib = require('./sfxlib.cjs'); } catch {}
      const ev = []; S.scenes.forEach((sc, i) => { if (i) ev.push({ t: sc.t0, role: 'whoosh' }); if (sc.type === 'slam' || sc.type === 'stat') ev.push({ t: sc.t0 + 0.04, role: 'hit' }); if (sc.type === 'cta') ev.push({ t: sc.t0 + 0.2, role: 'reward' }); if (sc.type === 'terminal' || sc.type === 'chart' || sc.type === 'stack') ev.push({ t: sc.t0 + 0.3, role: 'pop' }); if (o.sfx === 'lots' && (sc.type === 'slam' || sc.type === 'doodle')) ev.push({ t: Math.max(0, sc.t0 - 0.9), role: 'riser' }); });
      if (o.sfx === 'lots') words.forEach(w => { if (w.k) ev.push({ t: w.t0, role: 'pop' }); });
      ev.sort((a, b) => a.t - b.t); let last = -9; const cnt = {};
      for (const e of ev) { if (e.t - last < 0.35) continue; last = e.t; try { const l = lib ? lib.byRole(e.role) : []; if (!l.length) continue; const p = l[(cnt[e.role] = (cnt[e.role] || 0) + 1) % l.length]; if (p.path && fs.existsSync(p.path)) sfx.push({ t: e.t, file: p.path, gain: p.gainDb || 0 }); } catch {} }
    }

    const fb = FONTS.bundled(), fu = fam => { try { const b = fb.find(f => f.family === fam); const fp = b && P.fontsDir() ? path.join(P.fontsDir(), b.file) : null; return fp && fs.existsSync(fp) ? require('url').pathToFileURL(fp).toString() : null; } catch { return null; } };
    const fonts = {}; [['XDisplay', 'Archivo Black'], ['XUi', 'Space Grotesk Bold'], ['XMono', 'JetBrains Mono ExtraBold'], ['XSerif', 'Playfair Display Black']].forEach(([k, fam]) => { const u = fu(fam); if (u) fonts[k] = u; });
    const planObj = { page: 'explainer.html', W, H, fps, dur: total, handle: o.handle ? '@' + String(o.handle).replace(/^@/, '') : '', title: S.title, palette: PALETTES.includes(o.palette) ? o.palette : 'signal', fonts, perChunk: +o.perChunk || 3, caps: o.caps !== false,
      scenes: S.scenes.map(s => ({ type: s.type, data: s.data, t0: s.t0, t1: s.t1 })), words, end: o.endText ? { t0: speechEnd, text: str(o.endText, 28) } : null };
    try { fs.writeFileSync(path.join(outDir, 'script.json'), JSON.stringify({ title: S.title, caption: S.caption, scenes: S.scenes.map(s => ({ type: s.type, text: s.text, data: s.data })) }, null, 1)); } catch {}

    if (o.storyboard !== false && !job.noBoard) {
      stage('Storyboard', 53, 'Drawing the storyboard');
      await BOARD.review({ plan: planObj, times: S.scenes.map(s => s.t0 + Math.min(1.5, (s.t1 - s.t0) * 0.7)), labels: S.scenes.map((s, i) => `${i + 1}. [${s.type}] ${s.text}`), outDir: work, keepDir: outDir, emit, ffmpegBin: ffmpeg(), run });
    }
    const out = path.join(outDir, 'explainer.mp4'); const inputs = ['-i', voiceFull]; let ai = 2, mus = null;
    const musFile = job.musicPath && fs.existsSync(job.musicPath) ? job.musicPath : (o.musicMood && o.musicMood !== 'none' ? MG.ensure(o.musicMood, path.join(P.userDataDir(), 'music')) : null);
    if (musFile) { inputs.push('-stream_loop', '-1', '-i', musFile); mus = ai++; }
    const s0 = ai; sfx.forEach(s => { inputs.push('-i', s.file); ai++; });
    const af = MIX.mixFilter({ total, voiceIdx: 1, musicIdx: mus, musicVol: +o.musicVol, sfx: sfx.map((x, k) => ({ idx: s0 + k, t: x.t, gain: x.gain })) });
    stage('Rendering', 55, 'Drawing the animation');
    await BR.renderToFfmpeg({ plan: planObj, ffmpegBin: ffmpeg(), inputsExtra: inputs,
      outArgs: () => ['-filter_complex', `[0:v]scale=${W}:${H}:flags=lanczos,format=yuv420p[v];${af}`, '-map', '[v]', '-map', '[aout]', '-t', String(total), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-r', String(fps), '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out],
      onFrame: (i, n) => stage('Rendering', 55 + 40 * i / n, `Drawing the animation (${Math.round(100 * i / n)}%)`) });
    checkCancel();
    const thumb = path.join(outDir, 'thumbnail.jpg'); try { await run(ffmpeg(), ['-y', '-ss', String(Math.min(total * 0.25, total - 1)), '-i', out, '-frames:v', '1', '-q:v', '2', thumb]); } catch {}
    fs.writeFileSync(path.join(outDir, 'caption.txt'), `${S.title}\n\n${S.caption}\n`);
    log('Motion Explainer', `Video ready (${((Date.now() - t00) / 1000).toFixed(0)} s)`, 'success');
    const result = { outDir, video: out, thumb: fs.existsSync(thumb) ? thumb : null, duration: total, title: S.title, caption: S.caption, shots: S.scenes.length };
    stage('Done', 100, 'Finished'); emit({ type: 'done', result }); return result;
  } finally { try { fs.rmSync(work, { recursive: true, force: true }); } catch {} }
}
module.exports = { runExplainer, clean, PALETTES };
