// "Blocky Story": an idea -> a Roblox-style animated short (original blocky characters, 3D scenes, free voices, captions, sound).
// Flow: idea -> story plan (AI) -> one voice line per shot (free TTS) -> timeline + caption words -> frames drawn in a hidden window piped to ffmpeg together with voice / music / effects.
const fs = require('fs');
const path = require('path');
const P = require('./paths.cjs');
const AI = require('./ai.cjs');
const TTS = require('./tts.cjs');
const R = require('./render.cjs');
const BR = require('./blocky/render.cjs');
const MIX = require('./mixkit.cjs');
const MG = require('./musicgen.cjs');
const BOARD = require('./blocky/board.cjs');
const FONTS = require('./fonts.cjs');
const { run, checkCancel } = require('./proc.cjs');
const ffmpeg = () => P.binOrPath('ffmpeg');
const slug = s => String(s || 'story').replace(/[^\w\-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'story';

const SETS = ['street', 'bedroom', 'livingroom', 'kitchen', 'classroom', 'park', 'beach', 'forest', 'castle', 'rooftop', 'spooky', 'store'];
const SET_LABEL = { street: 'Street', bedroom: 'Bedroom', livingroom: 'Living room', kitchen: 'Kitchen', classroom: 'Classroom', park: 'Park', beach: 'Beach', forest: 'Forest', castle: 'Castle', rooftop: 'Rooftop', spooky: 'Spooky house', store: 'Store' };
const CAMS = ['wide', 'medium', 'close', 'low', 'high', 'over', 'insert'];
const PROPS = ['phone', 'clock', 'cake', 'tombstone', 'number', 'gift', 'heart', 'money', 'key', 'letter', 'door'];
const EXPR = ['neutral', 'happy', 'laugh', 'sad', 'shock', 'scared', 'angry', 'sleepy', 'smirk', 'shy'];
const ACTS = ['idle', 'talk', 'walk', 'run', 'wave', 'jump', 'cheer', 'scared', 'sad', 'laugh', 'point', 'dance', 'angry', 'shrug', 'fall', 'think'];
const HAIRS = ['short', 'spiky', 'long', 'bun', 'pigtails', 'bald'];
const HATS = ['cap', 'cop', 'wizard', 'chef', 'crown', 'helmet', 'hood', 'beanie', 'headband', 'witch'];
const EXTRAS = ['apron', 'vest', 'tie', 'badge', 'cape', 'labcoat'];
const SFX_ROLES = ['hit', 'whoosh', 'riser', 'pop', 'reward', 'glitch', 'camera', 'fail', 'funny'];
const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#f5cba7'];

// Ready-made cast (original designs). gender picks the voice.
const PRESETS = [
  { id: 'boy', name: 'Boy', gender: 'm', look: { shirt: '#3b82f6', pants: '#334155', hair: 'short', hairColor: '#3a2a1a' } },
  { id: 'girl', name: 'Girl', gender: 'f', look: { shirt: '#ec4899', pants: '#6366f1', hair: 'pigtails', hairColor: '#7c3f12' } },
  { id: 'teen', name: 'Teen', gender: 'm', look: { shirt: '#475569', pants: '#1e293b', hat: 'hood', hatColor: '#475569', hair: 'short' } },
  { id: 'nurse', name: 'Nurse', gender: 'f', look: { shirt: '#7dd3fc', pants: '#e0f2fe', hair: 'bun', hairColor: '#2b1b0e', hat: 'headband', hatColor: '#ef4444' } },
  { id: 'cop', name: 'Cop', gender: 'm', look: { shirt: '#1e3a8a', pants: '#0f172a', hat: 'cop', extra: 'badge', hair: 'short' } },
  { id: 'firefighter', name: 'Firefighter', gender: 'm', look: { shirt: '#b91c1c', pants: '#78350f', hat: 'helmet', hatColor: '#facc15', extra: 'vest' } },
  { id: 'king', name: 'King', gender: 'm', look: { shirt: '#7c3aed', pants: '#4c1d95', hat: 'crown', extra: 'cape', beard: true, hairColor: '#8a8a8a' } },
  { id: 'queen', name: 'Queen', gender: 'f', look: { shirt: '#db2777', pants: '#831843', hat: 'crown', hair: 'long', hairColor: '#f5d142', extra: 'cape' } },
  { id: 'scientist', name: 'Scientist', gender: 'm', look: { shirt: '#e2e8f0', pants: '#334155', extra: 'labcoat', glasses: true, hair: 'spiky', hairColor: '#cbd5e1' } },
  { id: 'thief', name: 'Thief', gender: 'm', look: { shirt: '#111827', pants: '#111827', hat: 'beanie', hatColor: '#111827', mask: true } },
  { id: 'farmer', name: 'Farmer', gender: 'm', look: { shirt: '#16a34a', pants: '#1d4ed8', hat: 'cap', hatColor: '#d97706', extra: 'vest', beard: true } },
  { id: 'wizard', name: 'Wizard', gender: 'm', look: { shirt: '#4c1d95', pants: '#312e81', hat: 'wizard', hatColor: '#5b21b6', extra: 'cape', beard: true, hairColor: '#d1d5db' } },
  { id: 'chef', name: 'Chef', gender: 'm', look: { shirt: '#f8fafc', pants: '#1f2937', hat: 'chef', extra: 'apron', hair: 'short' } },
  { id: 'witch', name: 'Witch', gender: 'f', look: { shirt: '#14532d', pants: '#111827', hat: 'witch', hair: 'long', hairColor: '#111827' } },
  { id: 'teacher', name: 'Teacher', gender: 'f', look: { shirt: '#a855f7', pants: '#1f2937', glasses: true, hair: 'bun', hairColor: '#4a2c17', extra: 'tie' } },
  { id: 'hero', name: 'Hero', gender: 'm', look: { shirt: '#2563eb', pants: '#dc2626', extra: 'cape', hair: 'spiky', hairColor: '#111827', mask: true } },
];
const presetById = id => PRESETS.find(p => p.id === id);
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(String(v || '').trim()) ? String(v).trim() : d);
const pick = (v, list, d) => (list.includes(v) ? v : d);
function cleanLook(raw, preset) {
  const b = Object.assign({}, preset ? preset.look : {}, raw || {}); const out = {};
  out.skin = hex(b.skin, SKINS[0]); out.shirt = hex(b.shirt, '#3b82f6'); out.pants = hex(b.pants, '#334155'); out.hairColor = hex(b.hairColor, '#3a2a1a'); out.hatColor = hex(b.hatColor, '#d33333');
  out.hair = pick(b.hair, HAIRS, 'short'); if (HATS.includes(b.hat)) out.hat = b.hat; if (EXTRAS.includes(b.extra)) out.extra = b.extra;
  if (b.glasses) out.glasses = true; if (b.beard) out.beard = true; if (b.mask) out.mask = true; return out;
}

const KINDS = { scary: 'a scary, creepy suspense story with a dark twist', heartwarming: 'a heartwarming, emotional feel-good story', funny: 'a funny comedy story with a strong punchline', adventure: 'an exciting adventure story with action and surprise' };
const ENDINGS = { happy: 'a happy ending', punchline: 'a funny punchline ending', cliffhanger: 'a cliffhanger ending that leaves people wanting more', bittersweet: 'a bittersweet ending', bad: 'a bad / dark ending where things go wrong' };
const LENGTH = { short: [8, 10], medium: [11, 14], long: [15, 19] };

async function planStory(g, o, log) {
  const [mn, mx] = LENGTH[o.length] || LENGTH.medium;
  const presets = PRESETS.map(p => p.id).join(', ');
  const place = o.place && o.place !== 'auto' && SETS.includes(o.place);
  const prompt = `You write short viral animated stories for TikTok / Reels / Shorts, played by blocky Roblox-style characters.
IDEA FROM THE USER: ${o.idea ? '"' + String(o.idea).slice(0, 1200) + '"' : '(none - invent a fresh, surprising, highly shareable story that people finish watching)'}
${o.kind && o.kind !== 'auto' ? 'STYLE: ' + KINDS[o.kind] + '.' : 'STYLE: pick whatever makes the best story.'}
${o.ending && o.ending !== 'auto' && ENDINGS[o.ending] ? 'ENDING: ' + ENDINGS[o.ending] + '.' : ''}
${o.firstWords ? 'The very first words of the story must be: "' + String(o.firstWords).slice(0, 80) + '".' : 'Open with a hook in the first 3 seconds (a question, a shock, or a strange situation).'}
TELLER: ${o.teller === 'main' ? 'the main character tells it in first person ("I ...")' : 'a narrator tells it in third person; characters can also speak short lines'}.
LANGUAGE of all spoken text: ${o.langName || 'English'}.
${o.follow ? 'The LAST shot must be a short call to action asking viewers to follow for more (spoken text).' : ''}
${o.skipCommon ? 'Avoid story ideas that everyone has already done (no "it was all a dream", no "the monster was the friend").' : ''}
Write ${mn}-${mx} shots. Each shot is ONE spoken sentence, at most ${o.wordsPerShot || 12} words, simple everyday words, natural speech. The story must make sense, have a clear beginning, a rising problem, and a real payoff.
CAST: 1-4 characters. Give each an id (a, b, c, d), a name, gender "m" or "f", and either "preset" (one of: ${presets}) and/or a "look" with hex colours: skin (one of ${SKINS.join(', ')}), shirt, pants, hair (${HAIRS.join('|')}), hairColor, hat (${HATS.join('|')}), extra (${EXTRAS.join('|')}), glasses/beard/mask (true). ${o.main && o.main !== 'auto' && presetById(o.main) ? 'The main character (id "a") must use preset "' + o.main + '".' : ''}
EACH SHOT: {"text": spoken sentence, "set": one of [${SETS.join(', ')}]${place ? ' (use "' + o.place + '" for every shot)' : ''}, "cam": one of [${CAMS.join(', ')}] (vary them; "wide" to show the place, "close" for emotion or the big reveal), "move": "push"|"pull"|"pan", "speaker": character id who says the line aloud, or null if the narrator says it, "chars": ids of the characters visible in this shot (1-4, every character that is speaking must be included), "emotion": {id: one of [${EXPR.join(', ')}]}, "act": {id: one of [${ACTS.join(', ')}]}, "shake": 1 for a shocking moment else 0, "sfx": optional one of [${SFX_ROLES.join(', ')}], "key": [1-2 important words from the text], "shock": [0-1 scary / surprising word from the text]}.
Keep the same place for several shots in a row and change it only when the story moves.
STORYTELLING CRAFT (this is what makes it feel like a real animated short):
- Shot 1 is the hook: show the strangest or most emotional moment first, then the story explains it.
- Use 2-4 "insert" shots: cam "insert" plus "prop": {"type": one of [${PROPS.join(', ')}], "text": optional short text (a number for "number" or "clock", a name for "tombstone", a few words for "letter")}. Show the key object of the story big, right when it is mentioned (the ringing phone, the cake, the number, the gift).
- After every shock or reveal, add a reaction shot: cam "close" on the face (emotion + act) for one short line.
- Use "wide" when the place changes, "over" for a conversation, "low" for power or fear, "high" for a lonely or small moment.
- Escalate: each shot should add a new fact or a bigger problem. The payoff must be clear, then end on a quiet last beat.
- Keep lines short (6-10 words) so the shots change fast.
Also give: "title" (catchy, under 60 chars), "caption" (a post caption with 4 hashtags), "time": "day"|"sunset"|"night" (night for scary stories).
Return ONLY JSON: {"title":"","caption":"","time":"day","cast":[{"id":"a","name":"","gender":"m","preset":"","look":{}}],"shots":[{...}]}`;
  const r = await AI.generate(g, { prompt, json: true, timeoutMs: 120000 });
  const j = AI.parseJson(r.text);
  if (!j || !Array.isArray(j.shots) || j.shots.length < 3) throw new Error('The AI did not return a usable story. Try again.');
  return j;
}

// The "director": every shot gets a camera move that fits it, never the same move twice in a row, with alternating orbit directions.
function direct(shots) {
  const by = { close: ['push', 'orbit', 'tilt'], medium: ['orbit', 'dolly', 'push', 'pan'], wide: ['crane', 'pull', 'dolly', 'pan'], low: ['push', 'tilt', 'orbit'], high: ['crane', 'pull'], over: ['pan', 'push', 'orbit'], insert: ['push', 'orbit', 'pull'] };
  let prev = null, flip = 1;
  shots.forEach((s, i) => {
    const opts = (by[s.cam] || ['push']).filter(m => m !== prev); flip = -flip;
    s.move = opts.includes(s.move) && i % 2 ? s.move : opts[i % opts.length]; prev = s.move; s.orbitDir = flip;
    if (s.shake && i % 2 === 0) s.dutch = flip;
  });
}

function sanitize(j, o) {
  const cast = {}; const order = [];
  (Array.isArray(j.cast) ? j.cast : []).slice(0, 5).forEach((c, i) => {
    const id = String(c.id || String.fromCharCode(97 + i)).slice(0, 8); let pr = presetById(String(c.preset || '').toLowerCase());
    if (i === 0 && o.main && o.main !== 'auto' && presetById(o.main)) pr = presetById(o.main);
    const g = c.gender === 'f' || c.gender === 'm' ? c.gender : (pr ? pr.gender : (i % 2 ? 'f' : 'm'));
    cast[id] = { id, name: String(c.name || (pr && pr.name) || 'Character').slice(0, 24), gender: g, look: cleanLook(c.look, pr) }; order.push(id);
  });
  if (!order.length) { const p = presetById(o.main) || PRESETS[0]; cast.a = { id: 'a', name: p.name, gender: p.gender, look: cleanLook(null, p) }; order.push('a'); }
  const forced = o.place && o.place !== 'auto' && SETS.includes(o.place) ? o.place : null;
  let prevSet = null;
  const shots = j.shots.slice(0, 24).map(s => {
    const text = String(s.text || '').replace(/\s+/g, ' ').trim().slice(0, 260);
    if (!text) return null;
    let set = forced || (SETS.includes(s.set) ? s.set : (prevSet || 'street')); prevSet = set;
    let cam = pick(s.cam, CAMS, 'medium'); if (cam === 'close' && o.closeUps === false) cam = 'medium';
    const pt = s.prop && typeof s.prop === 'object' ? String(s.prop.type || '').toLowerCase() : (typeof s.prop === 'string' ? s.prop.toLowerCase() : '');
    const prop = PROPS.includes(pt) ? { type: pt, text: String((s.prop && s.prop.text) || '').slice(0, 12) } : null;
    if (prop) cam = 'insert'; else if (cam === 'insert') cam = 'medium';
    const chars = [...new Set((Array.isArray(s.chars) ? s.chars : []).map(String).filter(id => cast[id]))].slice(0, 4);
    const speaker = cast[s.speaker] ? String(s.speaker) : null; if (speaker && !chars.includes(speaker)) chars.push(speaker);
    if (!chars.length) chars.push(order[0]);
    const emotion = {}, act = {};
    chars.forEach(id => { emotion[id] = pick(s.emotion && s.emotion[id], EXPR, 'neutral'); act[id] = pick(s.act && s.act[id], ACTS, 'idle'); });
    return { text, set, cam, move: pick(s.move, ['push', 'pull', 'pan'], 'push'), prop, speaker, chars, emotion, act, shake: s.shake ? 1 : 0, sfx: pick(s.sfx, SFX_ROLES, null), key: Array.isArray(s.key) ? s.key.map(String) : [], shock: Array.isArray(s.shock) ? s.shock.map(String) : [] };
  }).filter(Boolean);
  if (shots.length < 3) throw new Error('The story was too short. Try again.');
  direct(shots);
  return { title: String(j.title || o.idea || 'Blocky story').slice(0, 80), caption: String(j.caption || '').slice(0, 400), time: pick(j.time, ['day', 'sunset', 'night'], 'day'), cast, order, shots };
}

const nrm = w => String(w || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
// words with times for one shot. Service times when they match the text word for word, otherwise spread by length over the spoken part.
function shotWords(shot, bounds, adur, off) {
  const toks = shot.text.split(/\s+/).filter(Boolean);
  const keySet = new Set(shot.key.map(nrm).filter(Boolean)), shockSet = new Set(shot.shock.map(nrm).filter(Boolean));
  const kind = w => (shockSet.has(nrm(w)) ? 2 : keySet.has(nrm(w)) || (w.length > 2 && w === w.toUpperCase() && /[A-Z]/.test(w)) || /\d/.test(w) ? 1 : 0);
  let times = null;
  const b = (bounds || []).filter(x => x.w && nrm(x.w));
  if (b.length === toks.length && b.every((x, i) => nrm(x.w) === nrm(toks[i]) || true)) times = b.map(x => [x.t0, Math.max(x.t1, x.t0 + 0.12)]);
  if (!times) {
    const wt = toks.map(w => Math.max(1.5, nrm(w).length) + (/[,;:]$/.test(w) ? 2 : 0) + (/[.!?…]$/.test(w) ? 3 : 0)); const sum = wt.reduce((a, c) => a + c, 0); const span = Math.max(0.4, adur - 0.12); let acc = 0;
    times = toks.map((w, i) => { const t0 = acc / sum * span, t1 = (acc + wt[i]) / sum * span; acc += wt[i]; return [t0, t1]; });
  }
  return toks.map((w, i) => ({ w, t0: off + times[i][0], t1: off + times[i][1], k: kind(w) }));
}

async function runBlocky(job, emit) {
  try { TTS.setKeys({ eleven: job.elevenKey }); } catch {}
  const logBuf = []; let logFile = null;
  const log = (src, msg, kind) => { emit({ type: 'log', src, msg, kind: kind || 'info' }); try { const l = `[${new Date().toISOString().slice(11, 19)}] ${kind || 'info'} ${src}: ${msg}\n`; logFile ? fs.appendFileSync(logFile, l) : logBuf.push(l); } catch {} };
  const stage = (st, pct, msg) => emit({ type: 'progress', stage: st, pct: Math.round(pct), msg });
  const o = Object.assign({ idea: '', kind: 'auto', teller: 'narrator', ending: 'auto', firstWords: '', follow: true, skipCommon: true, length: 'medium', lang: 'en', voice: '', charVoices: true, speed: 0, musicVol: 14, sfx: 'some', time: 'auto', place: 'auto', mood: 'clean', blur: false, crowd: 2, blink: true, main: 'auto', wordsPerShot: 9, closeUps: true, shake: 0.5, zoom: 0.5, fps: 30, size: 720, handle: '', end: true, endText: 'THE END', endSub: '', caps: {} }, job.options || {});
  const cp = Object.assign({ show: true, size: 100, normal: '#ffffff', key: '#ffd23f', shock: '#ff3b3b', outline: 9, upper: true, pop: true, bottomPct: 24, font: 'Lilita One', perChunk: 2 }, o.caps || {});
  if (!AI.ready(job.gemini) && !job.testPlan) throw new Error('Blocky Story needs the free AI key to write the story. Add a free Gemini key in Settings, then try again.');
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  const outDir = path.join(job.clipsBase || path.join(P.userDataDir(), 'out'), 'BlockyStory', `${slug(o.idea.split(/\s+/).slice(0, 5).join(' ') || 'story')}_${stamp}`);
  fs.mkdirSync(outDir, { recursive: true }); logFile = path.join(outDir, 'log.txt'); try { fs.writeFileSync(logFile, logBuf.join('')); } catch {}
  const work = path.join(P.workRoot(), 'blocky_' + stamp + '_' + Math.random().toString(36).slice(2, 6)); fs.mkdirSync(work, { recursive: true });
  const t00 = Date.now();
  try {
    // 1) story
    stage('Writing', 4, 'Writing the story');
    const LN = { en: 'English', hi: 'Hindi (Roman letters, Hinglish)', ur: 'Urdu (Roman letters)', es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese', ar: 'Arabic', tr: 'Turkish', id: 'Indonesian' };
    const vlang = (String(o.voice || '').split('-')[0] || o.lang || 'en'); o.langName = LN[vlang] || LN[o.lang] || 'English';
    let S; { const raw = job.testPlan || await planStory(job.gemini, o, log); S = sanitize(raw, o); }
    log('Blocky Story', `"${S.title}": ${S.shots.length} shots, ${S.order.length} character(s)`, 'success'); checkCancel();

    // 2) voices
    const narr = o.voice || TTS.voiceFor(o.lang || 'en', 'm', 0); const vlg = narr.split('-')[0];
    const vmap = {}; let mi = 0, fi = 0; S.order.forEach(id => { const g = S.cast[id].gender; vmap[id] = TTS.voiceFor(vlg, g, g === 'f' ? fi++ : mi++ + 1); });
    if (o.teller === 'main') vmap[S.order[0]] = narr;
    const audio = []; let engine = 'edge';
    for (let i = 0; i < S.shots.length; i++) {
      stage('Voice', 10 + 40 * i / S.shots.length, `Recording voice ${i + 1} of ${S.shots.length}`);
      const sh = S.shots[i]; const vo = (sh.speaker && o.charVoices && vmap[sh.speaker]) ? vmap[sh.speaker] : narr;
      const f = path.join(work, `v${i}.mp3`); const lineSp = sh.speaker && o.charVoices && vo !== narr ? +o.speed + 0 : +o.speed;
      const r = await TTS.speak(sh.text, { voice: vo, speed: lineSp, pitch: sh.speaker && S.cast[sh.speaker] && S.cast[sh.speaker].gender === 'f' ? 0 : 0, file: f, log });
      engine = r.engine; const info = await R.probe(r.file); const d = info.duration; if (!(d > 0.2)) throw new Error('A voice line came out empty.');
      audio.push({ file: r.file, dur: d, bounds: r.words }); checkCancel();
    }
    if (engine === 'sapi') log('Voice', 'Using the offline Windows voice (no internet voices). Word-by-word caption timing is estimated.', 'warn');

    // 3) timeline
    stage('Planning', 52, 'Building the timeline');
    let t = 0.25; const words = [];
    S.shots.forEach((sh, i) => {
      const a = audio[i]; sh.t0 = t; sh.a0 = t + 0.05; sh.a1 = sh.a0 + a.dur; sh.t1 = Math.max(t + 1.3, sh.a1 + (i === S.shots.length - 1 ? 0.5 : 0.28)); t = sh.t1;
      words.push(...shotWords(sh, a.bounds, a.dur, sh.a0));
    });
    const speechEnd = t; const endOn = !!o.end; const endDur = endOn ? 2.0 : 0; const total = +(speechEnd + endDur).toFixed(2);
    const W = o.size === 1080 ? 1080 : 720, H = W === 1080 ? 1920 : 1280, fps = o.fps === 24 ? 24 : 30;

    // 4) voice track
    const ins = [], parts = []; audio.forEach(a => ins.push('-i', a.file));
    const voicePath = path.join(work, 'voice.wav');
audio.forEach((a, i) => { const d = (S.shots[i].t1 - S.shots[i].t0).toFixed(3); parts.push(`[${i}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=50|50,apad=whole_dur=${d},atrim=0:${d}[a${i}]`); });
    await run(ffmpeg(), ['-y', ...ins, '-filter_complex', `${parts.join(';')};${audio.map((_, i) => `[a${i}]`).join('')}concat=n=${audio.length}:v=0:a=1[o]`, '-map', '[o]', '-c:a', 'pcm_s16le', voicePath]);
    // the first shot starts at 0.25 s: put silence in front so voice and video line up
    const voiceFull = path.join(work, 'voice_full.wav');
    await run(ffmpeg(), ['-y', '-i', voicePath, '-af', `adelay=250|250,apad=whole_dur=${total}`, '-t', String(total), voiceFull]);

    // 5) sound effects
    const sfx = [];
    if (o.sfx !== 'none') {
      let lib = null; try { lib = require('./sfxlib.cjs'); } catch {}
      const ev = []; let prev = null;
      S.shots.forEach((sh, i) => {
        if (sh.sfx) ev.push({ t: sh.t0 + 0.05, role: sh.sfx }); else if (sh.shake) ev.push({ t: sh.t0 + 0.05, role: 'hit' });
        if (o.sfx === 'lots') { if (prev && prev !== sh.set) ev.push({ t: sh.t0, role: 'whoosh' }); if (sh.cam === 'close' && !sh.sfx) ev.push({ t: sh.t0, role: 'pop' }); }
        prev = sh.set;
      });
      if (endOn) ev.push({ t: speechEnd, role: 'reward' });
      ev.sort((a, b) => a.t - b.t); let last = -9; const cnt = {};
      for (const e of ev) { if (e.t - last < 0.5) continue; last = e.t; try { const l = lib ? lib.byRole(e.role) : []; if (!l.length) continue; const p = l[(cnt[e.role] = (cnt[e.role] || 0) + 1) % l.length]; if (p.path && fs.existsSync(p.path)) sfx.push({ t: e.t, file: p.path, gain: p.gainDb || 0 }); } catch {} }
    }

    // 6) look + scene plan
    const T = o.time !== 'auto' ? o.time : S.time;
    const fp = (() => { try { const b = FONTS.bundled().find(f => f.family === cp.font) || FONTS.bundled().find(f => f.family === 'Lilita One') || FONTS.bundled()[0]; return b && P.fontsDir() ? path.join(P.fontsDir(), b.file) : null; } catch { return null; } })();
    const fontUrl = fp && fs.existsSync(fp) ? require('url').pathToFileURL(fp).toString() : null;
    const crowdLooks = PRESETS.filter(p => !S.order.some(id => JSON.stringify(S.cast[id].look) === JSON.stringify(cleanLook(null, p)))).slice(0, 8).map(p => cleanLook(Object.assign({}, p.look, { skin: SKINS[(p.id.length) % SKINS.length] })));
    const plan = {
      W, H, fps, dur: total, handle: o.handle ? '@' + String(o.handle).replace(/^@/, '') : '', cast: Object.fromEntries(S.order.map(id => [id, { look: S.cast[id].look }])), crowd: Math.max(0, Math.min(6, +o.crowd || 0)), crowdLooks,
      shots: S.shots.map(s => ({ t0: s.t0, t1: s.t1, a0: s.a0, a1: s.a1, set: s.set, cam: s.cam, move: s.move, orbitDir: s.orbitDir, dutch: s.dutch, prop: s.prop, chars: s.chars, speaker: s.speaker, emotion: s.emotion, act: s.act, shake: s.shake })), words,
      caps: { show: cp.show !== false, size: +cp.size || 100, normal: cp.normal, key: cp.key, shock: cp.shock, outline: +cp.outline, upper: cp.upper !== false, pop: cp.pop !== false, bottomPct: +cp.bottomPct, perChunk: +cp.perChunk || 2, fontUrl },
      look: { time: T, mood: o.mood }, camera: { zoom: +o.zoom, shake: +o.shake }, end: { show: endOn, t0: speechEnd, text: String(o.endText || 'THE END').slice(0, 40), sub: String(o.endSub || '').slice(0, 60) },
    };
    try { fs.writeFileSync(path.join(outDir, 'story.json'), JSON.stringify({ title: S.title, caption: S.caption, cast: S.cast, shots: S.shots.map(s => ({ text: s.text, set: s.set, cam: s.cam, speaker: s.speaker })) }, null, 1)); } catch {}

    // 7) draw + mux
    const out = path.join(outDir, 'story.mp4');
    const inputs = ['-i', voiceFull]; let ai = 2, mus = -1;
    const musFile = job.musicPath && fs.existsSync(job.musicPath) ? job.musicPath : (o.musicMood && o.musicMood !== 'none' ? MG.ensure(o.musicMood, path.join(P.userDataDir(), 'music')) : null);
    if (musFile) { inputs.push('-stream_loop', '-1', '-i', musFile); mus = ai++; }
    const s0 = ai; sfx.forEach(s => { inputs.push('-i', s.file); ai++; });
    const af = MIX.mixFilter({ total, voiceIdx: 1, musicIdx: mus !== -1 ? mus : null, musicVol: o.musicVol, sfx: sfx.map((x, k) => ({ idx: s0 + k, t: x.t, gain: x.gain })) });
    if (o.storyboard !== false && !job.noBoard) {
      stage('Storyboard', 53, 'Drawing the storyboard');
      await BOARD.review({ plan, times: S.shots.map(s => (s.t0 + Math.min(s.t1, s.a1 + 0.1)) / 2 * 0.6 + s.t0 * 0.4), labels: S.shots.map((s, i) => `${i + 1}. ${s.text}`), outDir: work, keepDir: outDir, emit, ffmpegBin: ffmpeg(), run });
    }
    stage('Rendering', 55, 'Drawing the animation');
    await BR.renderToFfmpeg({
      plan, ffmpegBin: ffmpeg(), inputsExtra: inputs,
      outArgs: (sz) => ['-filter_complex', `[0:v]scale=${W}:${H}:flags=lanczos,format=yuv420p[v];${af}`, '-map', '[v]', '-map', '[aout]', '-t', String(total), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-r', String(fps), '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out],
      onFrame: (i, n) => { stage('Rendering', 55 + 40 * i / n, `Drawing the animation (${Math.round(100 * i / n)}%)`); },
    });
    checkCancel();
    const thumb = path.join(outDir, 'thumbnail.jpg');
    try { await run(ffmpeg(), ['-y', '-ss', String(Math.min(total * 0.3, total - 1)), '-i', out, '-frames:v', '1', '-q:v', '2', thumb]); } catch {}
    fs.writeFileSync(path.join(outDir, 'caption.txt'), `${S.title}\n\n${S.caption}\n`);
    log('Blocky Story', `Video ready (${((Date.now() - t00) / 1000).toFixed(0)} s)`, 'success');
    const result = { outDir, video: out, thumb: fs.existsSync(thumb) ? thumb : null, duration: total, title: S.title, caption: S.caption, shots: S.shots.length };
    stage('Done', 100, 'Finished'); emit({ type: 'done', result });
    return result;
  } finally { try { fs.rmSync(work, { recursive: true, force: true }); } catch {} }
}
module.exports = { runBlocky, PRESETS, SETS, SET_LABEL, sanitize, shotWords };
