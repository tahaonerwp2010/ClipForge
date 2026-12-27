// Motion graphics inside a normal Studio clip. The AI reads the clip's words and picks a few moments that can be SHOWN (a number, steps, a comparison, a checklist,
// a key idea); each becomes an animated full-screen scene (same designs as the Motion Explainer / Script to Short, see motion.cjs). The scene covers the picture for
// 2.4-3.8 s while the voice keeps playing. Applied to the finished clip file, before the Starting hook is added, so every time here is clip time.
const fs = require('fs');
const path = require('path');
const P = require('./paths.cjs');
const R = require('./render.cjs');
const AI = require('./ai.cjs');
const MO = require('./motion.cjs');
const { run } = require('./proc.cjs');
const ffmpeg = () => P.binOrPath('ffmpeg');
const ok = g => !!(g && g.motion && g.motion.enabled);
const countOf = g => Math.max(1, Math.min(10, Math.round(+(g && g.motion && g.motion.count) || 3)));
const LEAD = 3.5, TAIL = 1.3, MIN = 2.4, MAX = 3.8, GAP = 1.6;

const SCHEMA = `Scene types (every text short, in the language of the transcript; only REAL content from the transcript, never invented facts):
 {"type":"hero","title":"max 6 words","hi":"1-2 words of the title to highlight","sub":"optional short line"}   - a key idea or claim
 {"type":"stat","value":"$1,000","label":"what it counts"}   - ONLY when the speaker says a real number / amount / percentage
 {"type":"step","n":1,"label":"short action"}   - a how-to step
 {"type":"flow","title":"","center":"the main thing","nodes":["3 to 5 short items around it"]}   - a list of options, parts or causes
 {"type":"compare","left":"Before","right":"After","caption":""}   - two things set against each other
 {"type":"checks","title":"","items":["2 to 4 short points"]}   - benefits or a list of points
 {"type":"icon","label":"one or two words","icon":"emoji or name"}   - one concrete thing that is named
 {"type":"link","text":"Link copied","url":"the real site name"}   - only when a site / link is spoken`;

function localWords(words, start, end) { return (words || []).filter(w => w.start >= start && w.start < end && w.word).map(w => ({ w: String(w.word).trim(), s: +(w.start - start).toFixed(2), e: +(w.end - start).toFixed(2) })); }
function sentencesOf(ws) {
  const out = []; let cur = [];
  for (const w of ws) { const prev = cur[cur.length - 1]; if (prev && (w.s - prev.e > 0.6 || /[.!?…]$/.test(prev.w))) { out.push(cur); cur = []; } cur.push(w); }
  if (cur.length) out.push(cur);
  return out.map(s => ({ s: s[0].s, e: s[s.length - 1].e, text: s.map(x => x.w).join(' ') }));
}
// how many fit: the speaker must stay on screen most of the time
function fit(dur, want) { const room = dur - LEAD - TAIL; return Math.max(0, Math.min(want, Math.floor((room + GAP) / (MIN + GAP)), Math.floor(dur * 0.55 / MIN))); }

// scenes the AI did not give (no key, or it failed): from the numbers and the strongest words of the sentences
function offlineScenes(sents, n) {
  const cand = sents.filter(s => s.s >= LEAD && s.e <= 1e9).map(s => {
    const num = /(\$\s?\d[\d,.]*\s?[kKmMbB]?|\d[\d,.]*\s?(%|percent|million|billion|thousand|k\b|x\b|years?|days?|hours?|minutes?|people|times))/i.exec(s.text);
    return { ...s, num: num ? num[0].trim() : '', score: (num ? 5 : 0) + Math.min(3, s.text.split(' ').length / 6) };
  }).sort((a, b) => b.score - a.score);
  const pickd = []; for (const c of cand) { if (pickd.length >= n) break; if (pickd.every(p => Math.abs(p.s - c.s) > MIN + GAP)) pickd.push(c); }
  return pickd.sort((a, b) => a.s - b.s).map((c, i) => {
    const words = c.text.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').split(/\s+/).filter(Boolean);
    const scene = c.num ? { type: 'stat', value: c.num.replace(/\s+/g, ' '), label: words.filter(w => !/\d/.test(w)).slice(0, 4).join(' ') || 'the number' }
      : { type: 'hero', title: words.slice(0, 6).join(' '), hi: words.slice().sort((a, b) => b.length - a.length)[0] || '', sub: '' };
    return { t0: Math.max(LEAD, c.s - 0.1), scene };
  });
}

async function design({ gemini, ws, sents, n, dur, title, log }) {
  if (!AI.ready(gemini)) return null;
  const tr = sents.map(s => `[${s.s.toFixed(1)}-${s.e.toFixed(1)}] ${s.text}`).join('\n').slice(0, 7000);
  const prompt = `You are the motion designer of a short vertical video. Below is the transcript of ONE clip (${dur.toFixed(0)} seconds, each line has its start-end seconds). Choose exactly ${n} moments where an animated graphic would SHOW what is being said, and design the graphic.\nClip title: ${String(title || '').slice(0, 120)}\n\n${tr}\n\nRules:\n- Each moment starts at a time where the speaker begins the idea (use a sentence start). Not before ${LEAD} s, not after ${(dur - TAIL - MIN).toFixed(1)} s. Moments at least ${(MIN + GAP).toFixed(1)} s apart.\n- "dur" 2.4 to 3.8 seconds: long enough to read, short enough not to hide the speaker.\n- Use real content from those lines only (real numbers, names, steps, options, comparisons). Varied types, never the same type twice in a row. A "stat" ONLY for a real number or amount that is spoken.\n- Prefer the moments that are easiest to picture: numbers, lists, steps, before/after, a named thing.\n${SCHEMA}\nReturn ONLY JSON: {"scenes":[{"t0":12.4,"dur":3,"scene":{"type":"stat","value":"...","label":"..."}}]}`;
  const r = await AI.generate(gemini, { prompt, json: true });
  const j = AI.parseJson(r.text); const arr = Array.isArray(j) ? j : (j.scenes || []);
  return arr.map(x => ({ t0: +x.t0, dur: +x.dur || 3, scene: x.scene })).filter(x => Number.isFinite(x.t0) && x.scene);
}

let chain = Promise.resolve();   // clips can be rendered side by side; the drawing window is used by one clip at a time
const apply = a => { const r = chain.then(() => apply1(a)); chain = r.catch(() => {}); return r; };
async function apply1({ out, words, start, end, grading, gemini, workDir, hooks, log, title, accent }) {
  if (!ok(grading) || !hooks || !hooks.frames) return false;
  const info = await R.probe(out), dur = info.duration || (end - start);
  const ws = localWords(words, start, end), sents = sentencesOf(ws);
  const n = fit(dur, countOf(grading));
  if (n < 1 || sents.length < 2) { log && log('Motion graphics', 'This clip is too short for motion graphics, so it stays as it is', 'info'); return false; }
  let plan = null;
  try { plan = await design({ gemini, ws, sents, n, dur, title, log }); } catch (e) { if (String(e.message) === 'CANCELLED') throw e; log && log('Motion graphics', 'The AI could not design the graphics (' + String(e.message).slice(0, 80) + '), simple ones are made from the words', 'warn'); }
  if (!plan || !plan.length) plan = offlineScenes(sents, n);
  // tidy: valid scene, inside the allowed window, no overlap, at most n
  const items = []; let last = -9;
  for (const p of plan.sort((a, b) => a.t0 - b.t0)) {
    const sc = MO.normalize(p.scene, {}); if (!sc || !MO.FULL.includes(sc.type)) continue;
    let t0 = Math.max(LEAD, p.t0), d = Math.max(MIN, Math.min(MAX, p.dur || 3));
    if (t0 < last + GAP) t0 = last + GAP;
    if (t0 + d > dur - TAIL) d = dur - TAIL - t0;
    if (d < MIN - 0.01) continue;
    items.push({ id: 'k' + items.length, scene: sc, t0: +t0.toFixed(2), t1: +(t0 + d).toFixed(2), dur: +d.toFixed(2) }); last = t0 + d;
    if (items.length >= n) break;
  }
  if (!items.length) return false;
  fs.mkdirSync(workDir, { recursive: true });
  const dark = String(accent || '').toLowerCase() === '#ffffff';
  const acc = MO.hex(accent, '#FFD400');
  let motion = [];
  for (const it of items) {   // one scene at a time: a scene that cannot be drawn is skipped, the others still count
    try { motion.push(...await MO.renderAll([it], { mode: dark ? 'dark' : 'light', accent: acc, accent2: acc, fontsDir: P.fontsDir(), emojiDir: P.emojiDir(), fps: 24 }, hooks, workDir, log || (() => {}), () => {})); }
    catch (e) { if (String(e.message) === 'CANCELLED') throw e; log && log('Motion graphics', 'One graphic could not be drawn (' + String(e.message).slice(0, 90) + '), skipped', 'warn'); }
  }
  motion = motion.filter(m => !m.over && m.dir);
  if (!motion.length) return false;
  const W = info.width, H = info.height, fps = Math.round(info.fps || 30) || 30, tmp = out.replace(/\.mp4$/i, '') + '.mg.mp4';
  const inputs = ['-i', path.resolve(out)], parts = []; let cur = '0:v';
  motion.forEach((m, j) => {
    inputs.push('-framerate', '24', '-i', path.join(m.dir, '%05d.png'));
    parts.push(`[${j + 1}:v]format=rgba,scale=${W}:${H},setpts=PTS-STARTPTS+${m.t0.toFixed(3)}/TB[m${j}]`, `[${cur}][m${j}]overlay=eof_action=pass:repeatlast=0:enable='between(t,${m.t0.toFixed(3)},${m.t1.toFixed(3)})'[o${j}]`);
    cur = 'o' + j;
  });
  await run(ffmpeg(), ['-y', ...inputs, '-filter_complex', parts.join(';') + `;[${cur}]format=yuv420p[v]`, '-map', '[v]', ...(info.hasAudio !== false ? ['-map', '0:a'] : []), '-r', String(fps), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', ...(info.hasAudio !== false ? ['-c:a', 'copy'] : []), '-movflags', '+faststart', tmp]);
  fs.renameSync(tmp, out);
  log && log('Motion graphics', `${motion.length} animated graphic${motion.length === 1 ? '' : 's'} added: ${motion.map(m => m.scene.type).join(', ')}`, 'success');
  return true;
}
module.exports = { apply, ok, fit, offlineScenes, sentencesOf };
