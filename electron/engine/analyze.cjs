const HK = require('./hook.cjs');
const G = require('./ai.cjs');
// Viral moments: Gemini (if key) -> offline sentence-aware heuristic.
const HOOK = /\b(secret|mistake|never|always|truth|biggest|nobody|everyone|stop|why|how|worst|best|insane|crazy|million|billion|free|fail|lesson|warning|problem|actually|honestly)\b/i;

// Sentence boundaries. With punctuation in the transcript a sentence ends at . ! ? (or a long pause); without punctuation (some languages / models) only the pauses are available.
let PUNCTED = true;
const setBoundaryMode = (words) => { const n = words.length || 1; PUNCTED = words.filter(w => /[.!?…]["'”’)\]]*$/.test(String(w.word || '').trim())).length / n >= 0.03; };
const isEnd = (w, nx) => !nx || (PUNCTED && /[.!?…]["'”’)\]]*$/.test(String(w.word || '').trim())) || nx.start - w.end > (PUNCTED ? 0.6 : 0.3);
function sentences(words) {
  const out = []; let cur = [];
  words.forEach((w, i) => {
    cur.push(i);
    if (isEnd(w, words[i + 1])) { out.push(cur); cur = []; }
  });
  if (cur.length) out.push(cur);
  return out;
}

const STOP = new Set('the and for with that this from have what when where which clips clip want need show moments moment video part about into their them they you your first seconds second must should would could also more than very some only like make find give take where who whom'.split(' '));
const keywordsOf = p => [...new Set(String(p || '').toLowerCase().split(/[\s.,;:!?"'()\[\]{}<>\/\\|@#$%^&*+=~`،۔؟।、。！？]+/).filter(w => w.length > (/^[a-z0-9]+$/.test(w) ? 3 : 1) && !STOP.has(w)))];
function offline(words, count, clipLen, keywords = []) {
  if (!words.length) return [];
  const sents = sentences(words);
  const auto = !clipLen; if (auto) clipLen = 28;
  const min = auto ? 12 : clipLen * 0.6, max = auto ? 45 : Math.min(90, clipLen * 1.5), cands = [];
  for (let a = 0; a < sents.length; a++) {
    const start = words[sents[a][0]].start;
    for (let b = a; b < sents.length; b++) {
      const last = sents[b][sents[b].length - 1];
      const end = words[last].end, d = end - start;
      if (d < min) continue;
      if (d > max) break;
      const slice = words.slice(sents[a][0], last + 1);
      const text = slice.map(w => w.word).join(' ');
      const density = slice.length / d;
      const lower = text.toLowerCase(), kw = keywords.filter(k => lower.includes(k)).length;
      const score = (auto ? 0 : -Math.abs(d - clipLen) / clipLen * 6) + kw * 7 + density * 10 + (text.match(/[?!]/g) || []).length * 3 + (HOOK.test(text) ? 8 : 0) + (HOOK.test(slice.slice(0, 8).map(w => w.word).join(' ')) ? 6 : 0);
      if (start < 120 && INTRO_RE.test(text.split(/\s+/).slice(0, 45).join(' '))) continue;
      cands.push({ start, end, score: score - (start < 20 ? 4 : 0), text });
    }
  }
  cands.sort((x, y) => y.score - x.score);
  const picked = [];
  for (const c of cands) {
    if (picked.length >= count) break;
    if (picked.every(p => c.end <= p.start || c.start >= p.end)) picked.push(c);
  }
  const maxScore = Math.max(...picked.map(p => p.score), 1);
  return picked.sort((x, y) => x.start - y.start).map(p => {
    const first = p.text.split(/\s+/).slice(0, 6).join(' ').replace(/[.,!?]+$/, '');
    return { start: p.start, end: p.end, title: first.toUpperCase(), hookText: first, reason: 'Dense, punchy speech (offline analysis)',
      viralityScore: Math.max(30, Math.min(88, Math.round(30 + 58 * Math.max(0, p.score) / (maxScore * 1.0)))), category: /[?!]/.test(p.text) ? 'High Energy' : 'Deep Insight' };
  });
}

function transcriptForLLM(words, step = 14) {
  const lines = [];
  for (let i = 0; i < words.length; i += step) {
    const ch = words.slice(i, i + step);
    lines.push(`[${ch[0].start.toFixed(1)}s] ${ch.map((w, k) => ((k === 0 ? i > 0 && w.start - words[i - 1].end : w.start - ch[k - 1].end) > 0.8 ? '| ' : '') + w.word).join(' ')}`);   // "|" = a pause of 0.8 s or more: often the other person starts to speak
  }
  return lines.join('\n');
}

// ---- Gemini moment finding: the transcript is split in time windows so the WHOLE video is searched (not just the start) ----
function chunkWords(words, maxCalls = 8) {
  const total = words[words.length - 1].end;
  if (total <= 300) return [words];
  const chunkSec = Math.max(180, total / maxCalls), n = Math.ceil(total / chunkSec), out = [];
  for (let i = 0; i < n; i++) {
    const a = i * chunkSec - 20, b = (i + 1) * chunkSec + 20;
    const part = words.filter(w => w.end > a && w.start < b);
    if (part.length > 20) out.push(part);
  }
  return out;
}
// ---- the same video is often used again and again: remember which moments were already picked, so every run finds different ones spread over the whole video ----
const HIST_MAX = 80;
function histFile() { try { return require('path').join(require('./paths.cjs').userDataDir(), 'moments_history.json'); } catch { return ''; } }
function histKey(filePath) { try { const st = require('fs').statSync(filePath); return require('path').basename(filePath) + '|' + st.size; } catch { return String(filePath || ''); } }
function histLoad(filePath) { try { const f = histFile(); if (!f || !filePath) return []; const j = JSON.parse(require('fs').readFileSync(f, 'utf8')); return (j[histKey(filePath)] || []).filter(x => x && x.e > x.s); } catch { return []; } }
function histSave(filePath, clips) { try { const f = histFile(); if (!f || !filePath || !clips.length) return; let j = {}; try { j = JSON.parse(require('fs').readFileSync(f, 'utf8')) || {}; } catch {} const k = histKey(filePath); j[k] = [...(j[k] || []), ...clips.map(c => ({ s: +c.start.toFixed(1), e: +c.end.toFixed(1) }))].slice(-HIST_MAX); const keys = Object.keys(j); if (keys.length > 60) delete j[keys[0]]; require('fs').writeFileSync(f, JSON.stringify(j)); } catch {} }
const ovl = (a, b) => Math.max(0, Math.min(a.end, b.e ?? b.end) - Math.max(a.start, b.s ?? b.start));
// pick `count` clips spread over the whole video (one per time slot, slots in random order), best-scored first inside a slot, moments used before are pushed down, a little randomness so runs differ
function spread(cands, count, total, hist = []) {
  const base = c => (c.rank ?? c.viralityScore ?? c.score ?? 50), bs = cands.map(base), range = Math.max(10, Math.max(...bs, 0) - Math.min(...bs, 0));
  const score = c => base(c) + Math.random() * range * 0.3 - (hist.some(h => ovl(c, h) > Math.min(c.end - c.start, h.e - h.s) * 0.25) ? range * 0.9 : 0);
  const pool = cands.map(c => ({ c, v: score(c) })).sort((a, b) => b.v - a.v);
  const picked = [], ok = c => picked.every(p => c.end <= p.start + 0.3 || c.start >= p.end - 0.3);
  const slots = Array.from({ length: count }, (_, i) => i).sort(() => Math.random() - 0.5), t0 = cands.length ? Math.min(...cands.map(c => c.start)) : 0, span = Math.max(1, total - t0);
  for (const i of slots) {
    const a = t0 + span * i / count, b = t0 + span * (i + 1) / count;
    const best = pool.find(x => x.c.start + (x.c.end - x.c.start) / 2 >= a && x.c.start + (x.c.end - x.c.start) / 2 < b && ok(x.c) && !picked.includes(x.c));
    if (best) picked.push(best.c);
  }
  for (const x of pool) { if (picked.length >= count) break; if (ok(x.c) && !picked.includes(x.c)) picked.push(x.c); }
  return picked;
}
async function gemini(words, count, clipLen, g, log = () => {}, userPrompt = '', hist = []) {
  const chunks = chunkWords(words);
  const per = chunks.length === 1 ? Math.min(count * 2, count + 4) : Math.max(2, Math.min(4, Math.ceil(count / chunks.length) + 1));
  const req = userPrompt ? `\nTOP PRIORITY — THE EDITOR'S REQUEST (may be written in ANY language; first understand its exact meaning, the transcript may be in a different language): "${userPrompt}"\nFollow this request STRICTLY. It overrides every other rule below (virality, hooks, variety). Return ONLY moments that clearly satisfy what the request asks for (topic, person, emotion, type of moment, keywords, anything it names). NEVER add a moment just to reach the requested number, and never return an off-topic one because it is exciting. If only 2 match, return 2; if none match, return []. Give every moment a "fit" score 0-10: 10 = exactly what was asked, 7-9 = clearly matches, 5-6 = partly, 0-4 = does not match (do not return those). If the request also says how the hook, title or description must be written, follow that in "title" and "hookText" too. Judge only what is SAID / the topic here (anything about how people look or what is on screen is checked separately).\n` : '';
  const all = []; let used = '';
  for (let ci = 0; ci < chunks.length; ci++) {
    const ch = chunks[ci];
    const where = chunks.length > 1 ? `This is part ${ci + 1} of ${chunks.length} of a longer video (${Math.round(ch[0].start / 60)}–${Math.round(ch[ch.length - 1].end / 60)} min). ` : '';
    const lo = ch[0].start, hi = ch[ch.length - 1].end, usedR = hist.filter(h => h.e > lo && h.s < hi).slice(-8).map(h => `${Math.round(h.s)}-${Math.round(h.e)}s`).join(', ');
    const avoid = usedR ? `\nMOMENTS ALREADY USED IN EARLIER RUNS (do NOT pick these or anything overlapping them, find DIFFERENT moments): ${usedR}.` : '';
    const vary = `\nVARIETY (run ${Math.random().toString(36).slice(2, 7)}): do not just take the most obvious peak. Look through this WHOLE part from beginning to end and spread your picks over different places in it, including strong moments from the middle and the end.`;
    const prompt = `You are a viral short-form video editor. ${where}Transcript with timestamps below.${req}${avoid}${vary}
${userPrompt ? `Pick UP TO ${per} self-contained moments that match the request (fewer or none is fine).` : `Pick the ${per} moments most likely to GO VIRAL and get views as a standalone short. Think like a top short-form editor: what would make a stranger stop scrolling, watch to the end, share or comment?\nPREFER (in this order of importance): a moment that is FUNNY, a reaction people would comment on (a joke, an awkward or shocking line, someone being roasted, "I can't believe he said that"), a relatable moment, a surprising number or money fact; then a bold / surprising / controversial claim or opinion; a strong emotional peak (laughter, anger, shock, vulnerability); a story with a clear setup AND payoff; a surprising number, fact or secret; practical advice that is useful right away; a quotable line; a sharp disagreement or a myth being busted; the most talked-about / most memorable part of the conversation. The first sentence must hook by itself.\nAVOID: intros, greetings, "welcome to the show", sponsor reads, housekeeping, and the TEASER / PREVIEW at the very start of a video where the host or editor plays short snippets of the best moments before the real content begins (those same lines are spoken again in full later: pick the full version later in the video, never the preview or the intro talk around it), rambling context, small talk, anything that needs the rest of the video to be understood, calm filler with no point or payoff, heavy political / policy / election / vaccine debate that needs background (pick it only when it is clearly the best moment). Spread the picks over the whole video (not all from one minute) and rank honestly: the most viral moment gets the highest viralityScore.`} ${clipLen ? `Aim for about ${clipLen} seconds each, but a moment may be anywhere from ${Math.round(clipLen * 0.6)} to ${Math.round(clipLen * 1.5)} seconds when that is what it needs to be complete: finishing the thought properly matters more than hitting ${clipLen} seconds exactly.` : 'There is NO fixed length, but SHORT WINS: the best Shorts are 15 to 35 seconds (a full mini-story: setup, point, payoff), never longer than 45 seconds unless it is one single story that cannot be told shorter. Every moment is exactly as long as it needs to be to make complete sense on its own. Never cut a thought in half and never pad with filler.'} Each moment must make sense without the rest of the video: it starts at the beginning of a sentence or thought (never in the middle of one, never on a leftover word of the previous sentence) and ends right ON the payoff (the punchline, the laugh or reaction, the answer, the twist) on the last word of a sentence: no trailing talk after the payoff, no extra sentence that explains it. Never end on a question that is not answered inside the moment (if a question starts the moment, include its answer; if the speaker answers a question, start at that question). Never start with an answer fragment ("and", "but", "so", "because"...). No overlaps.
Score honestly and strictly on the same scale for every part of the video. viralityScore is how likely this exact clip is to get views as a standalone short (the app shows it as score/10): 90+ only for exceptional moments that would likely be the best in a whole channel, 70-85 strong, 50-69 average, below 50 weak. Most moments are 45-80. Never inflate: a flat or generic moment must get a low score. Return the moments you believe will get the MOST views, strongest first.
STRICT SELECTION RULES (learned from an audit of real Shorts that got almost no views):
1. SPEAKERS: the transcript has no names. A "|" marks a pause where the other person may have started to speak. Pick a clean single-speaker stretch, OR start at the host's short question that sets up the answer so the viewer is never confused about who says what.
2. CLEAN BOUNDARIES: start at the very beginning of a complete, punchy sentence (never "uh / so / yeah / and / but" and never a line that is repeated twice) and end right after the complete punchline or answer, never in the middle of a sentence or thought.
3. SELF-CONTAINED + PAYOFF: reject any moment that needs earlier context (a person, event or "it / that" that is never introduced inside the clip), that dumps many numbers quickly, or that ends on a generic or sad line with no takeaway or answer. The viewer must understand it with zero background and get a payoff at the end.
4. HOOK: the first sentence must create immediate curiosity: a bold claim, a contrast, a shock or an open question.
5. LENGTH: keep to the requested length; shorter and tighter beats longer. The viewer should never wait: cut every slow setup, start as close to the good part as the story allows, and end the moment the payoff lands.
6. Mark sensitive topics (health / medical / vaccines / elections / politics / violence) with "sensitive":true.
7. "teaser": the STARTING HOOK. These words are played in the first 3 seconds of the clip, before anything else, and they are the ONLY thing that decides whether a stranger keeps watching or swipes. Pick the ONE sentence inside the moment that creates a CURIOSITY GAP: it states a shocking fact, a bold or surprising claim, a contradiction, a number that sounds impossible, a confession, or asks a question, and it does NOT give the answer / explanation / punchline itself, so the viewer must watch the whole clip to find out. Good: "I lost 40 thousand dollars in one afternoon." "This is the one mistake that ended his career." "Nobody believed him until they opened the box." Bad: a conclusion or answer ("and that is why it works"), advice that is already complete, a greeting, a filler, a setup that needs the story to be understood, a sentence that explains the previous one. It must be ONE complete sentence said by ONE person, understandable on its own, 2.5 to 5 seconds long (shorter is better), not from the first 1.5 seconds of the moment. Give its exact start and end seconds.
Return ONLY a JSON array of objects: {${userPrompt ? '"fit":0-10,' : ''}"start":number,"end":number,"title":"punchy hook title max 8 words","hookText":"first-3-seconds hook line","viralityScore":1-99,"reason":"short","category":"High Energy|Deep Insight|Storytelling|Shocking Truth","selfContained":true|false,"hookStrength":1-10,"sensitive":true|false,"teaser":{"start":number,"end":number}}

${transcriptForLLM(ch)}`;
    try {
      const r = await G.generate(g, { prompt, json: true, temperature: 1 });
      if (r.providerName) r.model = r.providerName + ' · ' + r.model;
      used = r.model;
      const out = G.parseJson(r.text);
      all.push(...(Array.isArray(out) ? out : (out.clips || out.moments || [])));
    } catch (e) {
      if (ci === 0 && !all.length && chunks.length === 1) throw e;
      log(`Part ${ci + 1}/${chunks.length} failed (${String(e.message).slice(0, 80)})`, 'warn');
      if (e.kind === 'quota' || e.kind === 'invalid_key') break;
    }
  }
  if (!all.length) throw new Error('Gemini returned no moments');
  log(`AI answered with ${used} (${chunks.length} part${chunks.length > 1 ? 's' : ''} of the video searched)`, 'success');
  return all;
}

// never two clips from the same place: keep the best, drop anything that overlaps it
function dedupe(clips, keepFrom = [], words = null) {
  const kept = [...keepFrom];
  const bag = c => { if (c._bag) return c._bag; const b = new Set(); if (words) for (const w of words) if (w.end > c.start && w.start < c.end) { const t = String(w.word || w.text || '').toLowerCase().replace(/[^a-z0-9']/g, ''); if (t.length > 3) b.add(t); } return (c._bag = b); };
  // the same thing said twice (a preview at the start of the video and the full version later, or a repeated line) is one moment
  const same = (a, b) => { const x = bag(a), y = bag(b); if (x.size < 6 || y.size < 6) return false; let n = 0; for (const t of x) if (y.has(t)) n++; return n / Math.min(x.size, y.size) >= 0.6; };
  for (const c of [...clips].sort((x, y) => (y.rank ?? y.viralityScore ?? 0) - (x.rank ?? x.viralityScore ?? 0))) {
    const clash = kept.some(k => Math.min(k.end, c.end) - Math.max(k.start, c.start) > 0.3 || same(k, c));
    if (!clash) kept.push(c);
  }
  for (const c of kept) delete c._bag;
  return kept.filter(k => !keepFrom.includes(k));
}

// Optional visual check (only when the editor wrote a prompt): Gemini looks at the first seconds of each candidate.
async function visualRank(cands, { filePath, workDir, userPrompt, g, log }) {
  const R = require('./render.cjs');
  const parts = [{ text: `The editor wants short clips matching this request: "${userPrompt}"
First decide if the request contains VISUAL conditions (who or what must be visible on screen, or when). If it does not, answer hasVisualCondition=false.
If it does: "subject" = a short description of the person/object to keep in frame (empty string if none), and for every candidate give "match" 0-10 = how well its frames satisfy the visual conditions (for example: the described person is clearly visible in the first 5 seconds).
Return ONLY JSON: {"hasVisualCondition":boolean,"subject":string,"candidates":[{"id":number,"match":number}]}` }];
  for (let i = 0; i < cands.length; i++) {
    const c = cands[i];
    const frames = await R.extractFrames(filePath, c.start, Math.min(5, c.end - c.start), require('path').join(workDir, `vr${i}`), 1);
    parts.push({ text: `Candidate ${i}: its first seconds, one frame per second:` });
    for (const f of frames.slice(0, 5)) parts.push({ inlineData: { mimeType: 'image/jpeg', data: require('fs').readFileSync(f).toString('base64') } });
    try { require('fs').rmSync(require('path').join(workDir, `vr${i}`), { recursive: true, force: true }); } catch {}
  }
  const r = await G.generate(g, { parts, json: true, timeoutMs: 180000 });
  const out = G.parseJson(r.text);
  if (!out || !out.hasVisualCondition) { log('The prompt has no on-screen condition → using it for topic only', 'info'); return { cands, subject: '' }; }
  const match = new Map((out.candidates || []).map(x => [+x.id, Math.max(0, Math.min(10, +x.match || 0))]));
  cands.forEach((c, i) => { c.match = match.has(i) ? match.get(i) : 5; c.rank = (c.fit != null ? c.fit * 6 : 0) + c.match * 5 + (c.viralityScore || 60) * 0.2; });
  log(`Visual check done: ${cands.map(c => c.match).join(', ')} (0-10 per candidate)`, 'success');
  return { cands, subject: String(out.subject || '').slice(0, 120), visual: true };
}

let LIM = { min: 5, max: 150 };                                  // allowed clip length (set per run in findClips)
// A clip always starts on the first word of a sentence and ends on the last word of a sentence. The start / end pair nearest to what the AI asked for is chosen
// (within the allowed length); if no clean pair exists the clip is dropped, a clip that ends in the middle of a sentence is never returned.
const TERM = /[.!?…]["'”’)\]]*$/;
const CONJ = /^(and|but|so|because|which|that|or|also|then|though|although|if|when|while|than|as|nor|yet|cause|cuz)$/i;
const bare = w => String(w.word || '').toLowerCase().replace(/[^a-z']/g, '');
// How bad is it to START a clip at word k / END it at word k (in "seconds-equivalents" added to the distance score).
function startPenalty(words, k) {
  let pen = 0; const w = words[k], pv = words[k - 1];
  if (pv && PUNCTED && !TERM.test(String(pv.word || '').trim())) pen += 16;          // boundary found only by a pause: probably the middle of a sentence
  if (CONJ.test(bare(w))) pen += 14;                                                   // "and / but / so ..." = continues something said before
  if (PUNCTED && /^[a-z]/.test(String(w.word || '').trim()) && pv && !TERM.test(String(pv.word || '').trim())) pen += 6;
  if (pv && TERM.test(String(pv.word || '').trim()) && /\?["'”’)\]]*$/.test(String(pv.word || '').trim()) && w.start - pv.end < 2) pen += 18;   // answer without its question
  let m = 0; for (let j = k; j < words.length; j++) { m++; if (isEnd(words[j], words[j + 1])) break; }
  if (m <= 2) pen += 8;                                                                // tiny fragment
  return pen;
}
function endPenalty(words, k) {
  let pen = 0; const w = words[k], nx = words[k + 1], t = String(w.word || '').trim();
  if (PUNCTED && !TERM.test(t) && nx) pen += 16;                                       // ended by a pause only
  if (/\?["'”’)\]]*$/.test(t)) pen += 30;                                              // never leave the viewer on an unanswered question
  if (nx && CONJ.test(bare(nx)) && nx.start - w.end < 0.5) pen += 6;                   // the thought continues right after the cut
  return pen;
}
function snapSentences(c, words) {
  const N = words.length, d0 = c.end - c.start;
  const starts = [], ends = [];
  for (let k = 0; k < N; k++) {
    if ((k === 0 || isEnd(words[k - 1], words[k])) && words[k].start - c.start <= 10 && c.start - words[k].start <= 18) starts.push(k);
    if (isEnd(words[k], words[k + 1]) && words[k].end - c.end <= 26 && c.end - words[k].end <= 12) ends.push(k);
  }
  const sp = new Map(starts.map(k => [k, startPenalty(words, k)])), ep = new Map(ends.map(k => [k, endPenalty(words, k)]));
  let best = null;
  for (const a of starts) for (const b of ends) {
    if (b <= a) continue;
    const d = words[b].end - words[a].start;
    if (d < LIM.min || d > LIM.max) continue;
    const sc = Math.abs(words[a].start - c.start) + Math.abs(words[b].end - c.end) + Math.abs(d - d0) * 0.5 + sp.get(a) + ep.get(b);
    if (!best || sc < best.sc) best = { sc, a, b };
  }
  return best ? { ...c, start: words[best.a].start, end: words[best.b].end } : null;
}
// Intros and teasers: the first minute(s) of many videos are a greeting, a sponsor read, or a preview montage of the best moments that are repeated in full later. These must never become clips.
const INTRO_RE = /\b(welcome (back )?to|hello (everyone|everybody|guys|friends)|hey (guys|everyone|everybody|folks|y'all)|hi (everyone|everybody|guys|folks)|what'?s up (guys|everyone)|my name is|subscribe|smash (that|the) like|hit the (like|bell)|before we (start|begin|get started|jump)|in today'?s (video|episode|show|podcast)|in this (video|episode|podcast)|on today'?s (show|episode|podcast)|coming up|stay (tuned|with us)|sponsor(ed)?|brought to you|promo code|let'?s get (started|into it)|let'?s jump (in|into)|today we('re| are) (going to|gonna)|thanks for (watching|joining|tuning)|this episode is)\b/i;
const normIW = w => String(w.word || '').toLowerCase().replace(/[^a-z0-9\u00c0-\uffff']/g, '');
function isIntroLike(c, words) {
  const sl = words.filter(w => w.start >= c.start - 0.05 && w.end <= c.end + 0.05);
  if (!sl.length) return false;
  const head = sl.slice(0, 45).map(w => w.word).join(' ');
  const total = words[words.length - 1].end;
  if (c.start < 120 && INTRO_RE.test(head)) return 'intro';
  if (c.start < Math.min(150, total * 0.15)) {                  // a teaser: the same lines are spoken again later in the video
    const toks = sl.map(normIW).filter(Boolean);
    if (toks.length >= 12) {
      const later = new Set(), lw = words.filter(w => w.start > c.end + 25).map(normIW).filter(Boolean);
      for (let i = 0; i + 4 <= lw.length; i++) later.add(lw.slice(i, i + 4).join(' '));
      let hit = 0, n = 0;
      for (let i = 0; i + 4 <= toks.length; i++) { n++; if (later.has(toks.slice(i, i + 4).join(' '))) hit++; }
      if (n && hit / n >= 0.3) return 'teaser';
    }
  }
  return false;
}
// the AI's pick of the most gripping sentence: kept only when it is a real, complete sentence inside the clip (snapped to word boundaries)
function cleanTeaser(t, c, words) {
  try {
    if (!t || !isFinite(+t.start) || !isFinite(+t.end)) return null;
    const ws = words.filter(w => w.start >= c.start - 0.01 && w.end <= c.end + 0.3), a0 = +t.start, b0 = +t.end;
    let inn = ws.filter(w => w.start >= a0 - 0.2 && w.end <= b0 + 0.35); if (inn.length < 6) return null;
    const endsS = w => { const k = ws.indexOf(w), nx = ws[k + 1]; return /[.?!\u2026"')\]]$/.test(String(w.word || '').trim()) || !nx || nx.start - w.end > 0.45; };
    while (inn.length > 6 && !endsS(inn[inn.length - 1])) inn = inn.slice(0, -1);                      // end on the last complete sentence end
    for (let k = 0; k < 4 && inn.length > 6; k++) { const k0 = ws.indexOf(inn[0]), pv = ws[k0 - 1]; if (!pv || endsS(pv)) break; inn = inn.slice(1); }   // start on a sentence start
    if (inn.length < 6 || !endsS(inn[inn.length - 1])) return null;
    const a = inn[0].start, b = inn[inn.length - 1].end, len = b - a;
    if (len < 2.4 || len > 6.5 || a - c.start < 1.5 || c.end - b < 0.8) return null;
    if (/^(uh|um|so|and|but|yeah|well|like)\b/i.test(String(inn[0].word || '').trim())) return null;
    return { start: +a.toFixed(2), end: +b.toFixed(2) };
  } catch { return null; }
}
// weigh the audit fields: needs earlier context -> pushed far down, strong hook -> up
function audit(c) { let r = c.rank ?? c.viralityScore ?? 60; if (c.selfContained === false) r -= 25; if (+c.hookStrength) r += (Math.max(1, Math.min(10, +c.hookStrength)) - 6) * 1.5; c.rank = r; return c; }
// not too many touchy topics in one batch (health / vaccines / elections get a slower start on Shorts): at most a third, the rest are the next best clips
function balanceSensitive(picked, pool, count) {
  const cap = Math.max(1, Math.floor(count / 3)); let sens = picked.filter(c => c.sensitive === true);
  if (sens.length <= cap) return picked;
  const out = picked.filter(c => c.sensitive !== true).concat(sens.slice(0, cap));
  for (const c of [...pool].sort((x, y) => (y.rank ?? 0) - (x.rank ?? 0))) { if (out.length >= count) break; if (c.sensitive !== true && !out.includes(c) && out.every(p => c.end <= p.start + 0.3 || c.start >= p.end - 0.3)) out.push(c); }
  return out.length >= Math.min(count, picked.length) ? out : picked;
}
function sanitize(clips, words) {
  const cats = ['High Energy', 'Deep Insight', 'Storytelling', 'Shocking Truth'];
  return clips.map(c => snapSentences({ ...c, start: Math.max(0, +c.start), end: Math.min(words[words.length - 1].end, +c.end) }, words)).filter(Boolean)
    .filter(c => c.end - c.start >= LIM.min && c.end - c.start <= LIM.max)
    .map(c => ({ ...c, category: cats.includes(c.category) ? c.category : 'Deep Insight',
      viralityScore: Math.max(10, Math.min(99, Math.round(c.viralityScore || 55))), fit: c.fit == null ? undefined : Math.max(0, Math.min(10, +c.fit || 0)),
      title: String(c.title || c.hookText || 'Highlight').slice(0, 70), hookText: String(c.hookText || c.title || ''), teaser: cleanTeaser(c.teaser, c, words) }))
    .filter(c => { const why = isIntroLike(c, words); if (why) { try { console.log('[clips] skipped ' + why + ' at ' + c.start.toFixed(1) + 's'); } catch {} } return !why; });
}


// ---------- LOCAL title generation (no Gemini) ----------
const FILLER = /^(so|and|but|yeah|yes|well|okay|ok|like|um|uh|you know|i mean|right|now|then|because|actually|basically)\b[\s,]*/i;
function titleFromText(text) {
  const sents = text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(x => x.split(' ').length >= 4);
  let best = '', bs = -1;
  for (const x of sents) {
    const sc = (HOOK.test(x) ? 6 : 0) + (/[?!]/.test(x) ? 3 : 0) + (/\d/.test(x) ? 2 : 0) - Math.abs(x.split(' ').length - 7) * 0.4;
    if (sc > bs) { bs = sc; best = x; }
  }
  let t = (best || text).replace(FILLER, '').replace(FILLER, '').replace(/[.,;:]+$/, '');
  const w = t.split(' ');
  if (w.length > 8) t = w.slice(0, 8).join(' ') + '…';
  return t.toUpperCase();
}
async function ollamaModel() {
  try {
    const r = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(1500) });
    const names = ((await r.json()).models || []).map(m => m.name);
    return names.find(n => /qwen2\.5|llama3\.2|gemma|phi|mistral|qwen/i.test(n)) || names[0] || null;
  } catch { return null; }
}
// Local AI (Ollama): same system prompt as Gemini, one clip at a time, JSON answer.
async function ollamaMeta(model, text, n = 2) {
  const system = metaSystem(n).replace('a JSON array with one object per clip, in the same order:', 'ONE JSON object for this clip:');
  const r = await fetch('http://127.0.0.1:11434/api/generate', { method: 'POST', signal: AbortSignal.timeout(180000),
    body: JSON.stringify({ model, system, prompt: `Clip transcript:\n${text.slice(0, 1400)}`, stream: false, format: 'json', options: { num_predict: 400, temperature: 0.7 } }) });
  const j = await r.json();
  const o = G.parseJson(j.response || '{}');
  return Array.isArray(o) ? o[0] : o;
}
const EM = require('./emoji.cjs');
const clipText = (c, words) => words.filter(w => w.start >= c.start && w.end <= c.end + 0.2).map(w => w.word).join(' ');
const hasEmoji = t => EM.splitTitle(t).emojis.length > 0;

// Title step (required): Gemini first; if it fails -> local AI (Ollama) -> built-in heuristic. Every title ends up with >= 1 emoji.
const HOOK_LEN = { 1: '3 to 5 words, ONE short line', 2: '6 to 9 words, written as TWO balanced short lines', 3: '9 to 13 words, written as THREE short lines' };
const META_BASE = `You are a top YouTube Shorts / TikTok / Reels packaging expert writing for creators who want VIEWS from English-speaking viewers, especially in the United States. Using the clip transcript and the context of the whole video, write for each clip: a title, an on-screen hook, a description and hashtags, plus discovery keywords.
TITLE: built to win the click. Open a curiosity gap or promise a payoff: a specific number, a surprising claim, a contradiction, a warning, a confession, "the real reason…", "what nobody tells you about…". Use the clip's own concrete details (names, numbers, stakes, the twist) instead of vague words. 5 to 11 words (about 40 to 65 characters), natural American English, emotional and specific, include 1-2 fitting emojis. It must be TRUE to the clip (never promise something the clip does not deliver, no invented facts) but it should feel like something people cannot scroll past. Never use a plain topic label ("Thoughts on money"), never start with "Watch" / "This video", no generic filler like VIRAL / FYP / USA, avoid ALL CAPS sentences and excessive punctuation.
DESCRIPTION: 2 short punchy sentences (max 250 characters): the first one repeats the promise of the title in different words and the second one gives a reason to watch to the end or to follow; plain text, no hashtags inside it, no emojis spam (0-1 emoji).
HASHTAGS: EXACTLY 11 hashtags (always with #), no spam, all real tags that people actually follow on YouTube/Instagram/TikTok in the US. Mix them so the clip reaches MANY different viewers: 2 broad reach tags (for example #shorts, #fyp, #viral), 3 tags for the clip's exact topic, 3 tags for the related niches and audience interests of people who would enjoy it (different communities, not synonyms), 2 tags for the emotion/format (for example #storytime, #motivation, #facts), 1 tag for the speaker or setting if known. One word each, no spaces.
KEYWORDS: EXACTLY 11 search/discovery keywords or short phrases (2-3 words, lowercase, no #) that different viewers would type or be interested in for this clip: the topic, the story, the problem it solves, related interests and adjacent audiences, so the recommendation system can show it to several kinds of people.
Use the VIDEO CONTEXT only to understand who is speaking and what the story is, but write each item about its OWN clip. Return only the structured JSON.`;
const hookRules = (n) => `
HOOK (field "hookText") is the text shown on screen in the first seconds. Its only job is to make a scrolling viewer stop and keep watching. Length: ${HOOK_LEN[n] || HOOK_LEN[2]}. Write it as EITHER (a) a curiosity question that this exact clip answers, or (b) a bold, specific statement that creates an open loop (a surprising claim, a number, a warning, a contradiction, "nobody tells you…" style), or (c) for a FUNNY / awkward / emotional / shocking clip: the verdict or reaction a viewer would type in the comments, short and casual like the big Shorts channels ("bro gotta stop yapping 💀", "she thought she was flexing 💀", "he really said that on live TV 😭") that frames the clip so the viewer instantly feels the emotion before the explanation). Never a plain summary or a topic label. It must be true to what is said in the clip and make the viewer need the payoff. Use the clip's own strongest words/numbers. Make the very first word count (a number, \"Stop\", \"Nobody\", \"Why\", \"He\"/\"She\" + a shock) and pick the single most surprising or emotional thing said in this clip. Good examples: "Why do 90% of startups die in year one?", "This one habit made him a millionaire", "Stop doing this before it costs you everything", "She lost everything. Then this happened.", "Nobody warned him about this". Bad examples: "A talk about startups", "Interesting thoughts on money", "Watch this video". Add one fitting emoji at the end. Do not use hashtags in the hook.
NEVER copy a sentence or a stretch of words from the clip as the hook, and never write the hook as something the speaker says in first person ("I ...", "We ...", "My ..."). The hook is a TEASER written ABOUT the clip by an editor, in the third person or as a question to the viewer, that the clip then pays off. It must be a complete thought (never ending in "and", "so", "but", "that", "to", "the"). Bad (copied speech): "I always take shots at myself first so they can't." Good: "Why does he insult himself before anyone else can?". Bad: "We had 150 cases a week and it was crazy." Good: "How one small firm juggles 150 court cases a week".`;
const editorRules = (up) => up ? `
EDITOR'S INSTRUCTIONS (HIGHEST PRIORITY. They override every default rule above about style, tone, wording, hook type, length, emojis, language, hashtags, title and description. Follow them literally for EVERY clip. If the editor names a specific kind of hook, a phrase, a format or something that must be included or avoided, do exactly that. They may be written in any language; understand them first. Only the JSON output format must stay as described): "${String(up).slice(0, 4000)}"
` : '';
const metaSystem = (n, up = '') => META_BASE + hookRules(n) + editorRules(up) + `
Output format: a JSON array with one object per clip, in the same order, each with "n" = the clip number given as #n in the input: {"n":0,"title":"...","hookText":"...","description":"...","hashtags":["#a", … 11 items],"keywords":["…", … 11 items]}.` + (n === 1 ? '' : ` Separate the hook lines with a \\n character.`);

// A short digest of the WHOLE video (start + evenly spread pieces), so the writer knows the story without reading a full transcript (keeps the request small).
function videoContext(words, max = 3200) {
  try {
    const all = words.map(w => w.word).join(' ');
    if (all.length <= max) return all;
    const head = all.slice(0, 900), rest = max - head.length, pieces = 6, each = Math.floor(rest / pieces), out = [head];
    for (let i = 1; i <= pieces; i++) { const st = Math.floor(all.length * i / (pieces + 1)); out.push(all.slice(st, st + each)); }
    return out.join(' … ');
  } catch { return ''; }
}
async function geminiTitles(clips, words, g, log, n = 2, up = '') {
  const items = clips.map((c, i) => `#${i} (${Math.round(c.end - c.start)}s): ${clipText(c, words).slice(0, 1800)}`).join('\n\n');
  const ctx = videoContext(words);
  const prompt = `${ctx ? `VIDEO CONTEXT (the whole video, shortened; only to understand the story):\n${ctx}\n\n` : ''}Clip transcripts (write metadata for EACH one, same order):\n\n${items}`;
  const r = await G.generate(g, { system: metaSystem(n, up), prompt, json: true });
  const out = G.parseJson(r.text);
  const arr = Array.isArray(out) ? out : (out.titles || out.clips || []);
  if (arr.length < clips.length) throw new Error('Gemini returned too few titles');
  // match each answer to ITS clip by the number it carries (a model that reorders or skips an item must not shift every title by one)
  const byN = new Array(clips.length).fill(null);
  if (arr.every(o => o && Number.isInteger(Number(o.n)) && o.n !== null && o.n !== '')) {
    for (const o of arr) { const k = Number(o.n); if (k >= 0 && k < clips.length && !byN[k]) byN[k] = o; }
    if (byN.every(Boolean)) return byN;
  }
  return arr.slice(0, clips.length);
}
async function localTitles(clips, words, log, n = 2) {
  const model = await ollamaModel();
  log(model ? `Local AI (Ollama: ${model}) writing title, hook, description and hashtags…` : 'AI providers unavailable and no local AI running → the built-in writer reads each transcript and writes the title, hook, description and hashtags', 'info');
  const LW = require('./localwriter.cjs');
  for (const c of clips) {
    const text = clipText(c, words);
    const base = LW.write(text);                                   // always available, based on what is really said
    let o = null;
    if (model) { try { o = await ollamaMeta(model, text, n); } catch (e) { log(`Ollama failed (${String(e.message).slice(0, 60)}), using the built-in writer`, 'warn'); } }
    const ok = (v, min) => typeof v === 'string' && v.trim().length >= min;
    c.title = (ok(o && o.title, 6) ? o.title.trim() : base.title).slice(0, 90);
    c.hookText = ok(o && o.hookText, 8) ? o.hookText.trim() : base.hookText;
    c.description = ok(o && o.description, 15) ? o.description.trim().slice(0, 300) : base.description;
    c.hashtags = Array.isArray(o && o.hashtags) && o.hashtags.length ? o.hashtags : undefined;      // finalTags fills the rest from the topic
    c.keywords = Array.isArray(o && o.keywords) && o.keywords.length ? o.keywords.map(String).slice(0, 11) : base.keywords;
    c.__topic = base.topic;
  }
}
// ---- description + hashtags (offline helpers) ----
const TAGS = { ai: '#ai', crypto: '#crypto', bitcoin: '#bitcoin', money: '#money', business: '#business', startup: '#startup', startups: '#startup', invest: '#investing', investing: '#investing', stock: '#stockmarket', stocks: '#stockmarket', luck: '#mindset', mindset: '#mindset', success: '#success', motivation: '#motivation', health: '#health', fitness: '#fitness', gym: '#fitness', relationship: '#relationships', career: '#career', school: '#education', learn: '#learning', learning: '#learning', science: '#science', tech: '#tech', technology: '#tech', podcast: '#podcast', marketing: '#marketing', sales: '#sales', education: '#education', politics: '#politics', history: '#history', food: '#food', travel: '#travel', game: '#gaming', gaming: '#gaming', music: '#music', islam: '#islam', quran: '#islam', cricket: '#cricket', football: '#football', decisions: '#decisionmaking', psychology: '#psychology', productivity: '#productivity', leadership: '#leadership', finance: '#finance', future: '#future' };
function finalTags(given, text) {
  const out = [];
  const add = t => { t = '#' + String(t).replace(/^#+/, '').replace(/[^A-Za-z0-9_]/g, '').toLowerCase(); if (/^#[a-z0-9_]{2,30}$/.test(t) && !out.includes(t)) out.push(t); };
  (Array.isArray(given) ? given : []).forEach(add);
  const N = 11;
  const words = String(text).toLowerCase().split(/[^a-z0-9]+/);
  for (const w of words) { if (out.length >= N) break; if (TAGS[w]) add(TAGS[w]); }
  for (const t of ['#shorts', '#fyp', '#viral', '#youtubeshorts', '#trending', '#foryou', '#reels', '#learnontiktok', '#storytime', '#facts', '#podcast', '#motivation']) { if (out.length >= N) break; add(t); }
  const cnt = new Map(); for (const w of words) if (w.length > 4 && !MSTOP.has(w)) cnt.set(w, (cnt.get(w) || 0) + 1);
  for (const [w] of [...cnt].sort((a, b) => b[1] - a[1])) { if (out.length >= N) break; add(w); }
  return out.slice(0, N);
}
function finalKeywords(given, text, tags) {
  const out = [];
  const add = k => { k = String(k || '').toLowerCase().replace(/^#+/, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); if (k.length >= 3 && !out.includes(k)) out.push(k); };
  (Array.isArray(given) ? given : []).forEach(add);
  const cnt = new Map(); for (const w of String(text).toLowerCase().split(/[^a-z0-9]+/)) if (w.length > 4 && !MSTOP.has(w)) cnt.set(w, (cnt.get(w) || 0) + 1);
  for (const [w] of [...cnt].sort((a, b) => b[1] - a[1])) { if (out.length >= 11) break; add(w); }
  for (const t of tags || []) { if (out.length >= 11) break; add(t); }
  return out.slice(0, 11);
}
function localDescription(text) {
  const sents = text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(x => x.split(' ').length >= 5);
  let d = (sents.slice(0, 2).join(' ') || text).slice(0, 180).replace(/[,;:\s]+$/, '');
  return d + (/[.!?]$/.test(d) ? '' : '.');
}

// ---- make sure every answer belongs to ITS clip ----
// A model sometimes shifts or swaps answers inside a batch. Each answer is compared with the real transcript of every clip in the batch;
// if another arrangement clearly fits the transcripts better, the answers are put back where they belong.
const MSTOP = new Set('about above after again also because been before being below between both could does doing down during each from further have having here into just like more most much only other over same should some such than that their them then there these they this those through under until very want were what when where which while will with would your you and the for are but not was can get got his her its our out has had how why who yes say said one two'.split(' '));
const bag = t => { const m = new Map(); for (const w of String(t || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)) if (w.length > 3 && !MSTOP.has(w)) m.set(w, (m.get(w) || 0) + 1); return m; };
function fitScore(ans, txtBag, df) {
  const aw = bag([ans.title, ans.hookText, ans.description, Array.isArray(ans.keywords) ? ans.keywords.join(' ') : ''].join(' '));
  let sc = 0; for (const w of aw.keys()) if (txtBag.has(w)) sc += 1 / (df.get(w) || 1);       // a word that appears in only one clip counts more
  return sc;
}
function permutations(n) { const out = []; const a = [...Array(n).keys()]; (function rec(k) { if (k === n) { out.push(a.slice()); return; } for (let i = k; i < n; i++) { [a[k], a[i]] = [a[i], a[k]]; rec(k + 1); [a[k], a[i]] = [a[i], a[k]]; } })(0); return out; }
function alignAnswers(part, arr, words, log) {
  const n = part.length;
  if (!arr || n < 2 || n > 6) return arr;
  const bags = part.map(c => bag(clipText(c, words)));
  const df = new Map(); bags.forEach(b => { for (const w of b.keys()) df.set(w, (df.get(w) || 0) + 1); });
  const S = part.map((_, i) => arr.map(a => (a ? fitScore(a, bags[i], df) : 0)));        // S[i][j] = how well answer j fits clip i
  const total = perm => perm.reduce((t, j, i) => t + S[i][j], 0);
  const ident = [...Array(n).keys()];
  let best = ident, bestScore = total(ident);
  for (const p of permutations(n)) { const t = total(p); if (t > bestScore + 1e-9) { best = p; bestScore = t; } }
  const gain = bestScore - total(ident);
  if (best !== ident && gain >= 0.9 && gain > total(ident) * 0.35) {
    log(`Fixed the order of ${best.filter((j, i) => j !== i).length} title(s) so each belongs to its own clip`, 'info');
    return best.map(j => arr[j]);
  }
  return arr;
}
// ---- Hook quality check: a hook that is a sentence copied from the clip, a first-person line or an unfinished sentence is thrown out and rewritten ----
const normW = t => String(t || '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
function hookBad(hook, txt) {
  const plain = EM.splitTitle(String(hook || '')).text || String(hook || '');
  const hw = normW(plain);
  if (hw.length < 3) return true;
  if (/^(i|i'm|i've|i'll|i'd|we|we're|we've|my|me|our)\b/i.test(plain.trim()) && !/\?/.test(plain)) return true;
  if (/\b(and|but|so|that|because|to|of|the|a|an|with|for|or|if|then|when|than)\s*[.!?…]*$/i.test(plain.trim())) return true;
  const tw = normW(txt), n = hw.length >= 4 ? 4 : hw.length;
  const grams = new Set(); for (let i = 0; i + n <= tw.length; i++) grams.add(tw.slice(i, i + n).join(' '));
  let tot = 0, hit = 0; for (let i = 0; i + n <= hw.length; i++) { tot++; if (grams.has(hw.slice(i, i + n).join(' '))) hit++; }
  return tot > 0 && hit / tot >= 0.5;
}
function hookFromTitle(title, txt, n) {
  const plain = (EM.splitTitle(String(title || '')).text || '').replace(/[|:]+/g, ' ').trim();
  const maxW = { 1: 5, 2: 9, 3: 13 }[n] || 9; const w = plain.split(/\s+/).filter(Boolean);
  const cut = w.slice(0, maxW + 2).join(' ').replace(/[,;:\-–]+$/, '');
  return cut && !hookBad(cut, txt) ? cut : '';
}
async function fixHooks(bad, words, g, log, n) {
  const CH = 5; let fixed = 0;
  for (let o = 0; o < bad.length; o += CH) {
    const part = bad.slice(o, o + CH);
    const items = part.map((c, i) => `#${i}\nCLIP: ${clipText(c, words).slice(0, 1200)}\nREJECTED HOOK (copied speech or unfinished - do NOT reuse its wording): ${String(c.hookText || '').replace(/\s+/g, ' ')}`).join('\n\n');
    const system = `You write on-screen hooks for YouTube Shorts / TikTok / Reels for English-speaking viewers in the United States. For each clip, write ONE new hook.` + hookRules(n) + `
Output ONLY a JSON array: [{"n":0,"hookText":"..."}]` + (n === 1 ? '' : ' Separate the hook lines with a \\n character.');
    try {
      const r = await G.generate(g, { system, prompt: items, json: true });
      const out = G.parseJson(r.text), arr = Array.isArray(out) ? out : (out.hooks || out.clips || []);
      for (const o2 of arr) { const k = Number(o2 && o2.n); const c = part[k]; const h = o2 && String(o2.hookText || '').trim(); if (c && h && !hookBad(h, clipText(c, words))) { c.hookText = h; fixed++; } }
    } catch (e) { log(`Hook rewrite skipped (${String(e.message).slice(0, 80)})`, 'warn'); }
  }
  if (fixed) log(`Hooks: ${fixed} weak hook${fixed === 1 ? '' : 's'} rewritten`, 'info');
}
async function writeTitles(clips, words, g, log, hookLines = 2, userPrompt = '') {
  const HN = hookLines === 1 || hookLines === 3 ? hookLines : 2;
  let engine = 'local';
  if (G.ready(g)) {
    // Titles are asked in small batches (a single request for 30 clips was too big and failed, which sent everything to the local writer).
    // A failed batch is retried once, and only the clips of a batch that still fails use the local writer.
    const CH = 5; let okN = 0, lastErr = '';
    for (let o = 0; o < clips.length; o += CH) {
      const part = clips.slice(o, o + CH);
      let arr = null;
      for (let attempt = 0; attempt < 2 && !arr; attempt++) {
        try { arr = alignAnswers(part, await geminiTitles(part, words, g, log, HN, userPrompt), words, log); }
        catch (e) { lastErr = String(e.message).slice(0, 100); if (attempt === 0) await new Promise(r => setTimeout(r, 1500)); }
      }
      part.forEach((c, i) => {
        const t = (arr && arr[i]) || {};
        if (t.title && String(t.title).trim().length > 3) {
          c.title = String(t.title).trim().slice(0, 90); if (t.hookText) c.hookText = String(t.hookText).trim();
          if (Array.isArray(t.keywords)) c.keywords = t.keywords.map(k => String(k).trim()).filter(Boolean).slice(0, 11);
          if (t.description) c.description = String(t.description).trim().slice(0, 400);
          if (Array.isArray(t.hashtags)) c.hashtags = t.hashtags;
          okN++;
        } else c.__weak = true;
      });
      log(`Titles ${Math.min(o + CH, clips.length)}/${clips.length}${arr ? '' : ' (AI did not answer this batch)'}`, arr ? 'info' : 'warn');
    }
    if (okN) { engine = 'gemini'; log(`Titles written by AI (${okN}/${clips.length})`, 'success'); }
    else log(`AI title writing failed (${lastErr}) → local fallback`, 'warn');
  } else clips.forEach(c => { c.__weak = true; });
  const weak = clips.filter(c => c.__weak);
  if (weak.length) { await localTitles(weak, words, log, HN); if (weak.length < clips.length) engine = 'gemini+local'; }
  { const bad = clips.filter(c => hookBad(c.hookText, clipText(c, words))); if (bad.length && G.ready(g)) await fixHooks(bad, words, g, log, HN); }
  for (const c of clips) {
    delete c.__weak;
    const txt = clipText(c, words);
    if (hookBad(c.hookText, txt)) { const alt = hookFromTitle(c.title, txt, HN); if (alt) c.hookText = alt; }
    if (!c.description || c.description.length < 15) c.description = localDescription(txt);
    c.hashtags = finalTags(c.hashtags, (c.__topic || '') + ' ' + c.title + ' ' + txt); delete c.__topic;
    c.keywords = finalKeywords(c.keywords, c.title + ' ' + txt, c.hashtags);
    { const he = EM.splitTitle(String(c.hookText || '')).emojis; c.hookText = HK.hookLines(c.hookText, c.title, HN); if (he && he.length) c.hookText += ' ' + he.slice(0, 2).join(''); }
    if (!hasEmoji(c.title)) c.title = `${c.title} ${EM.emojiForText(clipText(c, words) + ' ' + c.title)}`;
  }
  return engine;
}

async function findClips(words, { hookLines = 2, count = 4, clipLen = 30, gemini: g, log = () => {}, userPrompt = '', filePath = '', workDir = '' }) {
  if (!words.length) return { clips: [], engine: 'none' };
  setBoundaryMode(words);
  LIM = clipLen ? { min: Math.max(5, clipLen * 0.6), max: Math.min(90, clipLen * 1.5) } : { min: 8, max: 50 };   // a Short never goes over 90 s; Auto stays short (the viral range is 15-40 s)
  const kws = keywordsOf(userPrompt);
  const hist = histLoad(filePath), total = words[words.length - 1].end;
  const topUp = (picked) => {                                  // fewer than asked (after removing duplicates)? fill from the offline finder, never overlapping
    if (picked.length >= count) return picked;
    const extra = dedupe(sanitize(offline(words, count * 4, clipLen, kws), words), picked, words).slice(0, count - picked.length);
    return [...picked, ...extra];
  };
  if (G.ready(g)) {
    try {
      let cands = sanitize(await gemini(words, count, clipLen, g, (m, k) => log('AI', m, k), userPrompt, hist), words);
      if (clipLen) cands.forEach(c => { c.rank = (c.viralityScore || 60) - Math.abs((c.end - c.start) - clipLen) / clipLen * 12; });   // among equally good moments the one closer to the chosen length wins
      cands.forEach(audit);
      cands = dedupe(cands, [], words);
      let subject = '', strict = false;
      if (userPrompt && cands.some(c => c.fit != null)) {                       // the request comes first: fit decides, virality only breaks ties
        cands.forEach(c => { c.rank = (c.fit ?? 5) * 10 + (c.viralityScore || 60) * 0.2; });
        const good = cands.filter(c => (c.fit ?? 5) >= 6);
        if (good.length) cands = good;
        else { cands = cands.filter(c => (c.fit ?? 0) >= 4).slice(0, 2); log('AI', cands.length ? 'No moment matches your prompt strongly; only the closest ones are kept' : 'No moment matches your prompt', 'warn'); }
        cands.sort((a, b) => b.rank - a.rank);
        strict = true;
        if (cands.length < count && good.length) log('AI', `Only ${cands.length} moment(s) really match your prompt, so only those are returned (nothing unrelated added)`, 'info');
        log('AI', `Your prompt decides the order: ${cands.slice(0, count).map(c => c.fit ?? '?').join(', ')} (fit 0-10)`, 'info');
      }
      if (userPrompt && cands.length && filePath) {
        try {
          const pool = cands.slice(0, Math.min(cands.length, Math.max(count * 2, count + 4), 12));
          const vr = await visualRank(pool, { filePath, workDir, userPrompt, g, log: (m, k) => log('AI', m, k) });
          if (vr.visual) {
            const good = vr.cands.filter(c => c.match >= 5);
            const keep = good.length ? good : vr.cands.filter(c => c.match >= 3).slice(0, 2);
            if (keep.length) cands = keep.sort((a, b) => b.rank - a.rank);
            subject = vr.subject;
          }
        } catch (e) { log('AI', `Visual check skipped (${String(e.message).slice(0, 90)}); the prompt is used for the topic only`, 'warn'); }
      }
      let picked = strict ? cands.slice(0, count) : topUp(spread(cands, count, total, hist));
      if (!strict) picked = balanceSensitive(picked, cands, count);
      picked = picked.slice(0, count);
      if (picked.length) {
        if (subject) picked.forEach(c => { c.subject = subject; });
        picked.sort((a, b) => a.start - b.start); histSave(filePath, picked);
        const te = await writeTitles(picked, words, g, log, hookLines, userPrompt);
        return { clips: picked, engine: 'gemini', titleEngine: te };
      }
      log('Gemini returned no usable clips, using offline analysis', 'warn');
    } catch (e) { log(`AI failed (${e.message}) → offline analysis`, 'warn'); }
  }
  if (userPrompt) log('Offline mode: only the topic words of your prompt are used (on-screen conditions need AI Boost)', 'warn');
  const local = userPrompt ? sanitize(offline(words, count, clipLen, kws), words) : spread(sanitize(offline(words, count * 6, clipLen, kws), words), count, total, hist).sort((a, b) => a.start - b.start); histSave(filePath, local);
  const te = await writeTitles(local, words, g, log, hookLines, userPrompt);
  return { clips: local, engine: 'offline', titleEngine: te };
}
module.exports = { findClips, offline, writeTitles, __t: { snapSentences, setBoundaryMode, setLim: (l) => { LIM = l; } } };
