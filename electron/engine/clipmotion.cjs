'use strict';
// Motion graphics inside a normal Studio clip.
// The AI reads the clip's own words and picks the moments that can be SHOWN. For each one it designs a graphic from the SAME set the Motion Explainer uses
// (140+ scene types: numbers, steps, flows, comparisons, charts, phone chats, code, globe, calendars ... and "custom" drawings when nothing listed fits).
// Every graphic is anchored on the exact words the speaker says, so it appears when the thing is SAID, not before or after. It covers the picture for ~3-4 s, the voice keeps playing.
// Applied to the finished clip file BEFORE the Starting hook is added, so all times here are clip time. `avoid` keeps the Starting-hook sentence clean.
const fs = require('fs');
const path = require('path');
const P = require('./paths.cjs');
const R = require('./render.cjs');
const AI = require('./ai.cjs');
const EXP = require('./explainer.cjs');
const BR = require('./blocky/render.cjs');
const FONTS = require('./fonts.cjs');
const SFX = require('./sfxlib.cjs');
const { run } = require('./proc.cjs');
const ffmpeg = () => P.binOrPath('ffmpeg');
const ok = g => !!(g && g.motion && g.motion.enabled);
const countOf = g => Math.max(1, Math.min(10, Math.round(+(g && g.motion && g.motion.count) || 3)));
const LEAD = 3.2, TAIL = 1.2, GAP = 1.4, MAXD = 4.6, PRE = 0.3;      // seconds: nothing before LEAD, nothing in the last TAIL, gap between graphics, longest graphic, how early a graphic may start before its words

const nrm = w => String(w || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const localWords = (words, start, end) => (words || []).filter(w => w.start >= start - 0.01 && w.start < end && String(w.word != null ? w.word : w.text || '').trim()).map(w => ({ w: String(w.word != null ? w.word : w.text).trim(), s: +(w.start - start).toFixed(3), e: +(Math.max(w.end, w.start + 0.08) - start).toFixed(3) }));
function sentencesOf(ws) {
  const out = []; let cur = [];
  for (const w of ws) { const prev = cur[cur.length - 1]; if (prev && (w.s - prev.e > 0.6 || /[.!?…]$/.test(prev.w))) { out.push(cur); cur = []; } cur.push(w); }
  if (cur.length) out.push(cur);
  return out.map(s => ({ s: s[0].s, e: s[s.length - 1].e, text: s.map(x => x.w).join(' ') }));
}
// how many fit: the speaker must stay on screen most of the time
const fit = (dur, want) => Math.max(0, Math.min(want, Math.floor((dur - LEAD - TAIL + GAP) / (3 + GAP)), Math.floor(dur * 0.5 / 3)));

// find the spoken words `anchor` in the clip words: [first index, last index] of the best match, or null
function locate(ws, anchor, near) {
  const toks = String(anchor || '').split(/\s+/).map(nrm).filter(Boolean); if (!toks.length) return null;
  const same = (w, t) => { const x = nrm(w); return x === t || (t.length >= 4 && x.length >= 4 && (x.startsWith(t) || t.startsWith(x))); };
  let best = null;
  for (let i = 0; i < ws.length; i++) {
    if (!same(ws[i].w, toks[0])) continue;                                  // the match starts exactly on the first anchor word
    let hit = 1, last = i, k = 1;
    for (let j = i + 1; j < ws.length && k < toks.length && j <= last + 2; j++) if (same(ws[j].w, toks[k])) { hit++; k++; last = j; }
    const score = hit / toks.length - (isFinite(near) ? Math.min(0.3, Math.abs(ws[i].s - near) / 100) : 0);
    if (hit / toks.length >= 0.6 && (!best || score > best.score + 1e-9)) best = { score, a: i, b: last };
  }
  return best ? [best.a, best.b] : null;
}

async function design({ gemini, sents, n, dur, title }) {
  if (!AI.ready(gemini)) return null;
  const tr = sents.map(s => `[${s.s.toFixed(1)}-${s.e.toFixed(1)}] ${s.text}`).join('\n').slice(0, 7500);
  const prompt = `You are the motion designer of a vertical short video (a talking clip). Below is the transcript of ONE clip (${dur.toFixed(0)} seconds, every line has its start-end second). Pick ${n} moments where an animated graphic would SHOW what is being said, and design each graphic from the catalogue.
Clip title: ${String(title || '').slice(0, 120)}

${tr}

HOW TO CHOOSE
- Choose the moments that are easiest to PICTURE: a number or amount, a list, steps, a before/after, a comparison, a cause and effect, a named place / thing / tool, a warning, a question, a rule. Spread them over the clip. Not before ${LEAD} s, not after ${(dur - TAIL - 3).toFixed(0)} s.
- "anchor" = the EXACT words (1 to 5 words, copied from the transcript) at the moment the speaker says the thing the graphic shows. The graphic appears when those words are spoken.
- "text" = the one sentence from the transcript that the graphic covers (copied).
- The graphic must show what THAT sentence says, with real content from it (real numbers, real names, real items). Never invent a fact, a number or a label that was not said. Keep every label short, in the language of the transcript.
- Pick the catalogue type that best fits what the sentence describes; use at least ${Math.min(n, 4)} different types, never the same type twice in a row. If NO listed type shows it, use "custom" and draw it with shapes. Do not use "cta".
${EXP.SCENE_DOC}
Return ONLY JSON: {"scenes":[{"anchor":"exact spoken words","text":"the sentence","type":"stat","data":{},"key":["1-3 key words"]}]}   (${n} to ${n + 2} scenes, ordered by time)`;
  const r = await AI.generate(gemini, { prompt, json: true, timeoutMs: 120000 });
  const j = AI.parseJson(r.text); const arr = Array.isArray(j) ? j : (j.scenes || []);
  return arr.filter(x => x && x.type && x.anchor);
}

// no AI (or it failed): the numbers and strongest sentences, drawn with the same scene designs
function offlineScenes(sents, n) {
  const cand = sents.filter(s => s.s >= LEAD && s.text.split(' ').length >= 4).map(s => {
    const num = /(\$\s?\d[\d,.]*\s?[kKmMbB]?|\d[\d,.]*\s?(%|percent|million|billion|thousand|k\b|x\b|years?|days?|hours?|minutes?|people|times))/i.exec(s.text);
    return { ...s, num: num ? num[0].trim() : '', score: (num ? 5 : 0) + Math.min(3, s.text.split(' ').length / 6) };
  }).sort((a, b) => b.score - a.score);
  const pick = []; for (const c of cand) { if (pick.length >= n) break; if (pick.every(p => Math.abs(p.s - c.s) > 3 + GAP)) pick.push(c); }
  return pick.sort((a, b) => a.s - b.s).map((c, idx) => {
    const words = c.text.replace(/[^\p{L}\p{N}\s'$%.,-]/gu, ' ').split(/\s+/).filter(Boolean);
    const first = words.slice(0, 2).join(' ');
    if (c.num) { const m = /^(\$?)\s?([\d,.]+)\s?(.*)$/i.exec(c.num.replace(/\s+/g, ' ')); const v = m ? parseFloat(m[2].replace(/,/g, '')) : NaN, suf = m ? m[3].trim().toLowerCase() : '';
      if (isFinite(v)) return { anchor: first, text: c.text, type: 'stat', data: { value: v * (/^(thousand|k)$/.test(suf) ? 1000 : /^million$/.test(suf) ? 1e6 : /^billion$/.test(suf) ? 1e9 : 1), prefix: m[1] || '', suffix: suf === '%' || suf === 'percent' ? '%' : '', label: words.filter(w => !/\d/.test(w)).slice(0, 4).join(' ') }, key: [] }; }
    const key = words.filter(w => w.length > 5).sort((a, b) => b.length - a.length).slice(0, 2);
    const kind = idx % 3;                      // not the same design every time
    if (kind === 1 && key[0]) return { anchor: first, text: c.text, type: 'slam', data: { word: key[0].toUpperCase(), sub: words.slice(0, 5).join(' ') }, key };
    if (kind === 2) return { anchor: first, text: c.text, type: 'quote', data: { quote: words.slice(0, 18).join(' ') }, key };
    return { anchor: first, text: c.text, type: 'highlight', data: { text: words.slice(0, 16).join(' '), words: key }, key };
  });
}

let chain = Promise.resolve();   // clips can be rendered side by side; the drawing window is used by one clip at a time
const apply = a => { const r = chain.then(() => apply1(a)); chain = r.catch(() => {}); return r; };

async function apply1({ out, words, start, end, grading, gemini, workDir, log, title, avoid, palette, cacheFile }) {
  if (!ok(grading)) return false;
  const say = (m, k) => { try { log && log(m, k || 'info'); } catch {} };
  const info = await R.probe(out), dur = info.duration || (end - start);
  const ws = localWords(words, start, end), sents = sentencesOf(ws);
  const n = fit(dur, countOf(grading));
  if (n < 1 || sents.length < 2) { say('This clip is too short for motion graphics, so it stays as it is'); return false; }
  let plan = null, cached = false;
  // an edit re-render shows the SAME graphics as the first render: the designed plan is kept next to the clips
  if (cacheFile) { try { const c = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); if (Array.isArray(c.plan) && c.plan.length) { plan = c.plan; cached = true; } } catch { /* no cache */ } }
  if (!cached) try { plan = await design({ gemini, sents, n, dur, title }); } catch (e) { if (String(e.message) === 'CANCELLED') throw e; say('The AI could not design the graphics (' + String(e.message).slice(0, 80) + '), simple ones are made from the words', 'warn'); }
  const o = { keepTypes: true, minScenes: 1 };
  const fromAi = !!(plan && plan.length);
  if (!fromAi) plan = offlineScenes(sents, n);
  if (cacheFile && !cached) { try { fs.mkdirSync(path.dirname(cacheFile), { recursive: true }); fs.writeFileSync(cacheFile, JSON.stringify({ plan })); } catch { /* not important */ } }
  // validate every scene with the Explainer's own cleaner (unknown type, missing data -> a safe fallback), then place it on the spoken words
  const cand = [];
  for (const p of plan) {
    let sc; try { sc = EXP.clean({ title: 'x', scenes: [{ type: p.type, data: p.data, text: p.text || p.anchor, key: p.key }] }, o).scenes[0]; } catch { sc = null; }
    if (!sc) continue;
    const hit = locate(ws, p.anchor, null) || locate(ws, String(p.text || '').split(/\s+/).slice(0, 4).join(' '), null); if (!hit) continue;
    const a0 = ws[hit[0]].s, a1 = ws[hit[1]].e, min = EXP.MINDUR[sc.type] || 3;
    cand.push({ sc, a0, a1, min, dur: Math.min(MAXD, Math.max(min, a1 - a0 + 1.4, 3)) });
  }
  cand.sort((x, y) => x.a0 - y.a0);
  const items = []; let last = -9;
  const avo = avoid && isFinite(avoid.s) ? [avoid.s - 0.3, avoid.e + 0.9] : null;
  for (const c of cand) {
    let t0 = Math.max(LEAD, c.a0 - PRE); if (t0 < last + GAP) t0 = last + GAP;
    let d = c.dur; const lim = dur - TAIL;
    if (t0 + d > lim) d = lim - t0;
    if (d < Math.max(2.4, c.min - 0.6)) continue;
    if (avo && t0 < avo[1] && t0 + d > avo[0]) continue;           // never over the Starting-hook sentence
    if (t0 > c.a0 + 0.9 || t0 > c.a1 + 0.2) continue;                                   // would show up after the words were said
    items.push({ ...c, t0: +t0.toFixed(2), d: +d.toFixed(2) }); last = t0 + d;
    if (items.length >= n) break;
  }
  if (!items.length) { say('No moment in this clip could be shown as a graphic', 'info'); return false; }
  fs.mkdirSync(workDir, { recursive: true });
  const fb = FONTS.bundled(), fu = fam => { try { const b = fb.find(f => f.family === fam); const fp = b && P.fontsDir() ? path.join(P.fontsDir(), b.file) : null; return fp && fs.existsSync(fp) ? require('url').pathToFileURL(fp).toString() : null; } catch { return null; } };
  const fonts = {}; [['XDisplay', 'Archivo Black'], ['XUi', 'Space Grotesk Bold'], ['XMono', 'JetBrains Mono ExtraBold'], ['XSerif', 'Playfair Display Black']].forEach(([k, fam]) => { const u = fu(fam); if (u) fonts[k] = u; });
  const vw = info.width || 1080, vh = info.height || 1920, fps = Math.round(info.fps || 30) || 30;
  const SW = 1080, SH = 1920, done = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i], file = path.join(workDir, `g${i}.mp4`);
    const keys = new Set((it.sc.key || []).map(nrm).concat((it.sc.data && it.sc.data.words || []).map(nrm)).filter(Boolean));
    const sw = ws.filter(w => w.s >= it.t0 - 0.05 && w.s < it.t0 + it.d).map(w => ({ w: w.w, t0: Math.max(0, w.s - it.t0), t1: Math.max(0, w.e - it.t0), k: keys.has(nrm(w.w)) ? 1 : 0 }));
    const plan2 = { page: 'explainer.html', W: SW, H: SH, fps: 30, dur: it.d, handle: '', title: '', palette: EXP.PALETTES.includes(palette) ? palette : 'signal', safe: 0.82, fonts, perChunk: 3, caps: false, scenes: [{ type: it.sc.type, data: it.sc.data, t0: 0, t1: it.d }], words: sw, end: null };
    try {
      await BR.renderToFfmpeg({ plan: plan2, ffmpegBin: ffmpeg(), outArgs: () => ['-vf', `scale=${SW}:${SH}:flags=lanczos,format=yuv420p`, '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-movflags', '+faststart', file] });
      done.push({ ...it, file });
    } catch (e) { if (String(e.message) === 'CANCELLED') throw e; say(`The "${it.sc.type}" graphic could not be drawn (${String(e.message).slice(0, 90)}), skipped`, 'warn'); }
  }
  if (!done.length) return false;
  // overlay: each graphic fades in/out quickly over the clip at its time; a soft whoosh under each start
  const tmp = out.replace(/\.mp4$/i, '') + '.mg.mp4', hasA = info.hasAudio !== false;
  const fitW = vw / vh > 0.7 ? Math.round(vh * 9 / 16 / 2) * 2 : vw, fitH = vw / vh > 0.7 ? vh : vh;   // a wide clip gets the tall graphic centred, full height
  const inputs = ['-i', path.resolve(out)], parts = []; let cur = '0:v';
  done.forEach((m, j) => {
    inputs.push('-i', m.file);
    const x = fitW === vw ? 0 : Math.round((vw - fitW) / 2), f = 0.14;
    parts.push(`[${j + 1}:v]fps=${fps},scale=${fitW}:${fitH},format=yuva420p,fade=t=in:st=0:d=${f}:alpha=1,fade=t=out:st=${(m.d - f).toFixed(3)}:d=${f}:alpha=1,setpts=PTS-STARTPTS+${m.t0.toFixed(3)}/TB[m${j}]`, `[${cur}][m${j}]overlay=${x}:0:eof_action=pass:repeatlast=0[o${j}]`);
    cur = 'o' + j;
  });
  let af = '', labs = [];
  if (hasA) {
    let w = null; try { const l = SFX.byRole('whoosh'); w = l && l.find(x => x.path && fs.existsSync(x.path)); } catch {}
    if (w) {
      let k = done.length + 1; labs = ['[0:a]'];
      done.forEach((m, j) => { inputs.push('-i', w.path); const ms = Math.max(0, Math.round((m.t0 - 0.05) * 1000)); af += `${af ? ';' : ''}[${k}:a]aresample=44100,aformat=channel_layouts=stereo,volume=${Math.pow(10, ((w.gainDb || 0) - 7) / 20).toFixed(3)},adelay=${ms}|${ms}[w${j}]`; labs.push(`[w${j}]`); k++; });
      af += `;${labs.join('')}amix=inputs=${labs.length}:duration=first:dropout_transition=0,volume=${labs.length}[ao]`;
    }
  }
  const fc = parts.join(';') + `;[${cur}]format=yuv420p[v]` + (af ? ';' + af : '');
  await run(ffmpeg(), ['-y', ...inputs, '-filter_complex', fc, '-map', '[v]', ...(hasA ? ['-map', af ? '[ao]' : '0:a'] : []), '-r', String(fps), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', ...(hasA ? (af ? ['-c:a', 'aac', '-b:a', '192k'] : ['-c:a', 'copy']) : []), '-movflags', '+faststart', tmp]);
  fs.renameSync(tmp, out);
  say(`${done.length} motion graphic${done.length === 1 ? '' : 's'} added: ` + done.map(m => `${m.sc.type} at ${m.t0.toFixed(1)}s ("${String(m.sc.text || '').slice(0, 30)}")`).join(', '), 'success');
  return done.map(m => ({ type: m.sc.type, t0: m.t0, t1: +(m.t0 + m.d).toFixed(2), a0: m.a0 }));
}
module.exports = { apply, ok, fit, offlineScenes, sentencesOf, locate, localWords };
