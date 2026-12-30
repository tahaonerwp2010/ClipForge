'use strict';
// "Starting hook": the strongest sentence of the clip is played first as a teaser, then a riser / suspense sound and a transition lead into the
// clip from its very beginning. The teaser is cut from the finished clip (so it already has the framing, captions and sound), then the clip follows in full.
const fs = require('fs');
const path = require('path');
const P = require('./paths.cjs');
const R = require('./render.cjs');
const SFX = require('./sfxlib.cjs');
const { run } = require('./proc.cjs');

const ffmpeg = () => P.binOrPath('ffmpeg');
const ok = br => !!(br && br.startHook && br.startHook.enabled);
const TRANS = { flash: 'fadewhite', dip: 'fadeblack', fade: 'fade', zoom: 'zoomin', glitch: 'pixelize', blur: 'hblur', circle: 'circleopen', wipe: 'wipeleft', slide: 'slideleft' };
const STOP = new Set('the and that this with have from they your what when then there their about would could should just like really very because been were will into more than them also only some how for are but not you was can its our out all one get got has had his her she him who why did does doing dont thats youre'.split(' '));
const stems = t => String(t || '').toLowerCase().replace(/[^a-z0-9\u00c0-\uffff\s]/g, ' ').split(/\s+/).filter(w => w.length > 3 && !STOP.has(w));

// Which part of the clip (seconds from the clip start) is the powerful sentence? Sentences are scored by how much they say what the hook / title / keywords say,
// by emphasis (?, !, numbers, strong words) and by length. words: [{word|text, start, end}] in source time.
function plan({ words, start, end, hookText, title, keywords, suggest }) {
  const max = 6.5, min = 2.4;                     // a teaser is one short, complete, self-contained sentence (about 3-6 s) - never a ramble
  const ws = (words || []).filter(w => w.start >= start - 0.01 && w.end <= end + 0.3);
  if (ws.length < 6) return null;
  const txt = w => String(w.word != null ? w.word : w.text != null ? w.text : '');
  const sents = []; let cur = [];
  ws.forEach((w, i) => { cur.push(w); const t = txt(w).trim(), nx = ws[i + 1]; if (/[.?!\u2026]$/.test(t) || !nx || nx.start - w.end > 0.45) { sents.push(cur); cur = []; } });
  if (suggest && isFinite(+suggest.start) && isFinite(+suggest.end)) {         // the AI picked the sentence (a complete one, checked in analyze.cjs): use it
    const sw = ws.filter(w => w.start >= suggest.start - 0.05 && w.end <= suggest.end + 0.05);
    if (sw.length >= 5) { const a = sw[0].start, b = sw[sw.length - 1].end, rs = Math.max(0, a - start - 0.1), re = Math.min(end - start, b - start + 0.25); if (re - rs >= 1.6 && re - rs <= 7.5) return { s: +rs.toFixed(2), e: +re.toFixed(2), text: sw.map(txt).join(' ').trim() }; }
  }
  const want = new Set([...stems(hookText), ...stems(title), ...(Array.isArray(keywords) ? keywords.flatMap(stems) : [])]);
  const POWER = /\b(never|always|secret|truth|mistake|biggest|worst|best|million|billion|free|stop|wrong|lie|nobody|everyone|only|real reason|changed|powerful|why|how|zero|nothing|everything)\b/i;
  const FILLER = /^(and|but|so|because|or|which|then|also|well|yeah|yes|no|okay|ok|uh|um|like|right|i mean|you know)\b/i, DANGLE = /^(it|that|this|they|he|she|those|these|them|there)\b/i;
  let best = null;
  for (const s of sents) {
    const a = s[0].start, b = s[s.length - 1].end, len = b - a, text = s.map(txt).join(' ').trim();
    if (a - start < 1.5 || end - b < 1.0 || len < min || len > max + 2.5 || s.length < 6) continue;   // not the very first words (it would repeat at once) and not the very last
    const last = txt(s[s.length - 1]).trim(), nxt = ws[ws.indexOf(s[s.length - 1]) + 1], complete = /[.?!\u2026]$/.test(last) || !nxt || nxt.start - s[s.length - 1].end > 0.45;
    if (!complete || FILLER.test(text)) continue;                                  // must start like a sentence and end like one
    const hits = stems(text).filter(x => want.has(x)).length, strong = (text.match(/[?!]/g) || []).length * 2 + (/\d/.test(text) ? 2 : 0) + (POWER.test(text) ? 3 : 0);
    if (hits < 2 && strong < 2) continue;                                            // a weak, random line is worse than no starting hook
    if (s.length < 7) continue;                                                // nothing in it says why it is a hook
    const RESOLVE = /\b(that'?s why|that is why|which is why|the answer is|the reason is|so in the end|in conclusion|thank you|thanks for|subscribe|see you)\b/i, CURIOUS = /\b(nobody|no one|never|secret|mistake|truth|lost|lie[ds]?|wrong|impossible|shocking|crazy|insane|died|killed|stole|fired|broke|worst|biggest|million|billion|thousand|before (?:he|she|they|it)|until|but then|what happened)\b|\?/i;
    const sc = hits * 3 + strong + (CURIOUS.test(text) ? 2 : 0) - (RESOLVE.test(text) ? 5 : 0) - (DANGLE.test(text) ? 3 : 0) - Math.abs(len - 3.8) * 0.8 + ((a - start) / Math.max(10, end - start) >= 0.3 ? 1.5 : -1.5);
    if (!best || sc > best.sc) best = { sc, s, a, b };
  }
  if (!best) return null;
  let { s, a, b } = best;
  if (b - a > max) { const keep = []; for (const w of s) { if (w.end - a > max) break; keep.push(w); } if (keep.length >= 3) { s = keep; b = keep[keep.length - 1].end; } else b = a + max; }
  const rs = Math.max(0, a - start - 0.1), re = Math.min(end - start, b - start + 0.25);
  return re - rs >= 1.6 ? { s: +rs.toFixed(2), e: +re.toFixed(2), text: s.map(txt).join(' ').trim() } : null;
}

const pick = (role, maxDur) => { const l = SFX.byRole(role).filter(x => (x.dur || 1) <= maxDur).sort((x, y) => (y.dur || 0) - (x.dur || 0)); return l[0] || null; };
const AF = 'aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo';

// the music was left out of the clip (so the teaser has only the voice): put it under the main part (or under the whole clip when there is no teaser after all)
async function musicOnly(out, music, workDir) {
  if (!music || !music.file || !fs.existsSync(music.file)) return false;
  const info = await R.probe(out); if (info.hasAudio === false) return false;
  const tmp = out.replace(/\.mp4$/i, '') + '.mu.mp4';
  await run(ffmpeg(), ['-y', '-i', path.resolve(out), '-i', music.file, '-filter_complex', R.musicChain(1, music, info.duration || 10, '0:a'), '-map', '0:v', '-map', '[aout]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', tmp]);
  fs.renameSync(tmp, out); return true;
}
// Put the cut points of the teaser on the real silences around the sentence (whisper word times are often 0.1-0.3 s off): it starts where the speaker starts and ends when the last word is finished
async function snapSpan(out, s, e, full, workDir) {
  try {
    const a0 = Math.max(0, s - 0.9), a1 = Math.min(full, e + 1.5), raw = path.join(workDir || path.dirname(out), 'snap_' + process.pid + '_' + Date.now() + '.raw');
    await run(ffmpeg(), ['-y', '-hide_banner', '-nostats', '-ss', a0.toFixed(3), '-t', (a1 - a0).toFixed(3), '-i', path.resolve(out), '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', raw]);
    const buf = fs.readFileSync(raw); try { fs.unlinkSync(raw); } catch {}
    const n = Math.floor(buf.length / 2), step = 160, rms = [];                      // 20 ms frames
    for (let i = 0; i + step <= n; i += step) { let a = 0; for (let k = 0; k < step; k++) { const v = buf.readInt16LE((i + k) * 2); a += v * v; } rms.push(Math.sqrt(a / step)); }
    if (rms.length < 20) return { s, e, snapped: false };
    const sorted = rms.slice().sort((x, y) => x - y), loud = sorted[Math.floor(sorted.length * 0.9)], thr = Math.max(60, loud * 0.14);   // a pause = clearly quieter than the speech around it
    const quiet = rms.map(v => v < thr), st = [], en = [];
    for (let i = 0; i < quiet.length;) { if (!quiet[i]) { i++; continue; } let j = i; while (j < quiet.length && quiet[j]) j++; if (j - i >= 4) { st.push(a0 + i * 0.02); en.push(a0 + j * 0.02); } i = j; }   // at least 80 ms
    let ns = s, ne = e, snapped = false;
    const e1 = st.filter(t => Math.abs(t - (e - 0.15)) <= 0.75).sort((x, y) => Math.abs(x - (e - 0.15)) - Math.abs(y - (e - 0.15)))[0];   // the pause nearest to where the sentence ends (the planned end is the last word + 0.25 s)
    if (e1 != null) { ne = e1 + 0.06; snapped = true; }
    const s1 = en.filter(t => t <= s + 0.35 && t >= s - 0.9).sort((x, y) => y - x)[0];            // the last pause before the first word
    if (s1 != null) ns = Math.max(0, s1 - 0.05);
    if (ne - ns >= 1.6 && ne - ns <= 8) return { s: ns, e: ne, snapped };
  } catch (err) { if (String(err.message) === 'CANCELLED') throw err; }
  return { s, e, snapped: false };
}
async function apply({ out, span, branding, workDir, log, music }) {
  const o = (branding && branding.startHook) || {};
  const done = async r => { if (!r && music) { try { await musicOnly(out, music, workDir); } catch (e) { if (log) log('Music', 'Could not add the music: ' + String(e.message).slice(0, 120), 'warn'); } } return r; };
  if (!span || !(span.e - span.s > 1)) return done(false);
  const info = await R.probe(out), hasA = info.hasAudio !== false, fps = Math.round(info.fps || 30) || 30;
  const full = info.duration || 0, tr = Math.min(0.9, Math.max(0.15, +o.transitionSec || 0.35)), trn = TRANS[o.transition] || 'fadewhite';
  try { fs.mkdirSync(workDir, { recursive: true }); } catch {}
  const sn = hasA ? await snapSpan(out, Math.max(0, span.s), Math.min(full - 0.2, span.e), full, workDir) : { s: Math.max(0, span.s), e: Math.min(full - 0.2, span.e) };
  const s = sn.s, e = Math.min(full - tr - 0.05, sn.e), Ts = e - s, T = Ts + tr;           // the sentence (Ts) is spoken completely, THEN the picture blends into the clip (tr): the blend never eats a word
  if (!(Ts > 1) || full < T + 1.5) return done(false);
  const sfxOn = o.sfx !== false && hasA;
  const mine = sfxOn ? SFX.list().find(x => x.name === 'starthook_riser') : null;
  const ris = mine || (sfxOn ? pick('riser', Math.max(0.9, T - 0.1)) : null), hit = mine ? null : sfxOn ? (SFX.list().find(x => x.name === 'impact') || pick('hit', 1.8)) : null;
  fs.mkdirSync(workDir, { recursive: true });
  const tmp = out.replace(/\.mp4$/i, '') + '.sh.mp4', H = 0.45, total = T + full - tr + H, cut = T - tr / 2;
  const vn = `fps=${fps},format=yuv420p,settb=AVTB`;
  let g = `[0:v]split=2[va][vb];[va]trim=${s.toFixed(3)}:${(s + T).toFixed(3)},setpts=PTS-STARTPTS,eq=contrast=1.05:saturation=1.1,${vn}[tv];[vb]setpts=PTS-STARTPTS,${vn},tpad=start_mode=clone:start_duration=${H}[mv];[tv][mv]xfade=transition=${trn}:duration=${tr.toFixed(3)}:offset=${(T - tr).toFixed(3)}[v]`;
  const inputs = ['-i', path.resolve(out)]; let n = 1; const lab = [];
  const hasMus = !!(hasA && music && music.file && fs.existsSync(music.file)), mi = 1; if (hasMus) { inputs.push('-i', music.file); n = 2; }
  if (hasA) {
    g += `;[0:a]${AF},asplit=2[aa][ab];[aa]atrim=${s.toFixed(3)}:${e.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.03,afade=t=out:st=${Math.max(0, Ts - 0.08).toFixed(3)}:d=0.08,apad=whole_dur=${T.toFixed(3)}[ta];[ab]asetpts=PTS-STARTPTS[ma0];${hasMus ? R.musicChain(mi, music, full, 'ma0').replace('[aout]', '[ma]') : '[ma0]anull[ma]'};[ma]adelay=${Math.round(H * 1000)}|${Math.round(H * 1000)},afade=t=in:st=${H}:d=0.25[mad];[ta][mad]acrossfade=d=${tr.toFixed(3)}:c1=tri:c2=tri[am]`;
    lab.push('[am]');
    const add = (x, endAt) => { if (!x) return; const i = n++; inputs.push('-i', x.path); const lead = endAt - (x.dur || 1), ms = Math.max(0, Math.round(lead * 1000)), tr0 = lead < 0 ? `atrim=start=${(-lead).toFixed(3)},asetpts=PTS-STARTPTS,` : ''; g += `;[${i}:a]${AF},${tr0}volume=${(Math.pow(10, ((x.gainDb || 0) + 4) / 20)).toFixed(3)},adelay=${ms}|${ms},apad=whole_dur=${total.toFixed(3)}[s${i}]`; lab.push(`[s${i}]`); };
    add(ris, cut); add(hit, cut + (hit ? Math.min(0.9, hit.dur || 1) : 0));
    g += `;${lab.join('')}amix=inputs=${lab.length}:duration=first:dropout_transition=0,volume=${lab.length}[ao]`;
  }
  await run(ffmpeg(), ['-y', ...inputs, '-filter_complex', g, '-map', '[v]', ...(hasA ? ['-map', '[ao]'] : []), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', ...(hasA ? ['-c:a', 'aac', '-b:a', '192k'] : []), '-movflags', '+faststart', tmp]);
  fs.renameSync(tmp, out);
  if (log) log('Starting hook', `Teaser ${Ts.toFixed(1)}s added at the start${span.text ? ': "' + span.text.slice(0, 60) + '"' : ''}`, 'info');
  return true;
}
module.exports = { plan, apply, ok, TRANS, snapSpan };
