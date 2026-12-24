// ClipForge: a film made from a plan.json (written by electron/engine/stick3d.cjs). Every shot of the story is a stickman scene in a real 3D place:
// the same place and light share one world, people walk in, gesture, talk and react, and the camera glides. No captions here: ClipForge draws them on top.
import { person, act, talk, cloth, blinkAt, dressed, LOOKS, randomLook, walkPose, runPose, stepLen, runLen } from './people.js';
import { flight, clamp01, lerp, kick } from './cam.js';
import { world as campWorld } from './film_yard.js';
import { world as lakeWorld } from './film_dock.js';
import { farmYard } from './film_host.js';
import { buildPlace, PLACE_IDS, setCustom, cleanSpec } from './places.js';
import { err } from './custom.js';

const plan = await (await fetch('plan.json?' + Date.now())).json();
export const FPS = 30, TOTAL = plan.total, SHOTS = [], CAPS = [], HEADS = [];

// ---- the places. ground(x, z) is the floor height, stage the middle of the action, spots the places people stand (x offsets for 1, 2, 3, 4 people)
const PLACES = {
  camp: { make: o => { const w = campWorld(o); return { s: w.s, ground: w.H, stage: [0, 0], update: (t, c) => w.update(t, c), ahead: 0 }; } },
  lake: { make: o => { const w = lakeWorld(o); return { s: w.s, ground: () => w.D, stage: [0, .62], update: (t, c) => w.update(t, c), narrow: true }; } },
  farm: { make: o => { const w = farmYard({ open: true, sign: ['WELCOME', 'TO THE FARM'] }); return { s: w.s, ground: w.G, stage: [0, 0], update: (t) => w.live(t) }; } },
};
setCustom(plan.custom || {});
for (const id of PLACE_IDS) PLACES[id] = { make: o => buildPlace(id, o) };
for (const [id, sp] of Object.entries((plan.custom || {}).places || {})) PLACES[id] = { make: o => { try { return buildPlace(id, o, cleanSpec(sp)); } catch (e) { err('place ' + id + ': ' + e.message); return buildPlace('park', o); } } };
const dflt = v => !v || v === 'auto' || v === 'day' || v === 'clear', alias = (k, t, w) => { PLACES[k] = { make: o => PLACES.lake.make({ time: dflt(o.time) ? t : o.time, weather: dflt(o.weather) ? w : o.weather }) }; };
alias('lake_dawn', 'dawn', undefined); alias('lake_night', 'night', undefined); alias('lake_fog', 'day', 'fog'); alias('lake_rain', 'day', 'rain');
const SPOTS = [[0], [-.55, .55], [-.95, 0, .95], [-1.3, -.45, .45, 1.3]];
const SPOTS_N = [[0], [-.4, .4], [-.62, 0, .62], [-.8, -.27, .27, .8]];

// ---- how a character looks in a shot
const BASE = { everyday: 'hoodie' }, LOOKNAME = { hoodie: 'hoodie', suit: 'suit', dress: 'dress', green: 'green' };
const look = (c, outfit) => { const who = LOOKNAME[c.who] ? c.who : 'hoodie'; let l = c.rand ? { ...randomLook(c.rand) } : dressed(outfit || 'everyday', who);
  if (c.rand && outfit && outfit !== 'everyday') { const o = dressed(outfit, who); for (const k of ['top', 'body', 'dark', 'lite', 'trim', 'shirt', 'hat', 'hatCol', 'scarf', 'gloves', 'shoes']) if (o[k] !== undefined) l[k] = o[k]; }
  if (who === 'dress') { l.extra = undefined; l.hair = 'swoop'; l.hairCol = c.hair || '#3a2416'; l.hairLite = '#8a5a3c'; if (c.dress) { l.body = c.dress[0]; l.dark = c.dress[1]; l.lite = c.dress[2]; } }
  return l; };
const FACE = { neutral: 'calm', happy: 'happy', laugh: 'laugh', sad: 'sad', shock: 'shock', scared: 'worry', angry: 'mad', sleepy: 'calm', smirk: 'smug', shy: 'worry', grin: 'grin', grit: 'grit', dizzy: 'dizzy' };
const ACTFACE = { laugh: 'laugh', cry: 'sad', sad: 'sad', angry: 'mad', scared: 'worry', panic: 'shock', shiver: 'worry', cheer: 'grin', celebrate: 'grin', punch: 'grit', kick: 'grit', flex: 'grit', karate: 'grit', slash: 'grit', sword: 'grit', hit: 'shock', die: 'dizzy', faint: 'dizzy', spin: 'dizzy', fall: 'shock', dance: 'happy', sleep: 'calm', tired: 'calm', think: 'calm', facepalm: 'worry', propose: 'happy', hug: 'happy', salute: 'grit', bow: 'calm' };

// ---- gestures: hands are measured from the hip, [x, y up] in drawing units
const HANG = [[-158, 6], [158, 6]], HIPS = [[-120, 92], [120, 92]], OPEN = [[-206, 196], [206, 196]], UP = [[-150, 424], [150, 424]];
const SAY = [{ hands: [[-158, 6], [204, 196]], hold: ['ball', 'open'] }, { hands: OPEN, hold: 'open' }, { hands: [[-158, 6], [206, 232]], hold: ['ball', 'point'] }, { hands: HIPS }, { hands: [[-170, 150], [170, 150]], hold: 'open' }, { hands: [[-120, 92], [196, 210]], hold: ['ball', 'open'] }];
// an action: (local frame, seconds) -> pose changes
const ACTS = {
  wave: (f, t) => ({ hands: [HANG[0], [196, 330 + 26 * Math.sin(t * 10)]] }),
  point: () => ({ hands: [HANG[0], [206, 236]], hold: ['ball', 'point'] }),
  shrug: () => ({ hands: OPEN, hold: 'open', tilt: .06 }),
  cheer: (f, t) => ({ hands: [[-150, 400 + 30 * Math.sin(t * 9)], [150, 400 - 30 * Math.sin(t * 9)]] }),
  celebrate: (f, t) => ACTS.cheer(f, t), clap: (f, t) => ({ hands: [[-70 + 40 * Math.sin(t * 14), 210], [70 - 40 * Math.sin(t * 14), 210]], hold: 'open' }),
  think: () => ({ hands: [HANG[0], [64, 300]], tilt: .08, look: .4 }), facepalm: () => ({ hands: [HANG[0], [30, 330]], tilt: -.08, lean: .05 }),
  angry: (f, t) => ({ hands: HIPS, lean: .03 * Math.sin(t * 20) }), scared: (f, t) => ({ hands: [[-120, 230], [120, 230]], lean: -.04, tilt: .03 * Math.sin(t * 18), hold: 'open' }), panic: (f, t) => ({ hands: [[-150, 400 + 40 * Math.sin(t * 16)], [150, 400 - 40 * Math.sin(t * 16)]] }),
  shiver: (f, t) => ({ hands: [[-90, 150], [90, 150]], tilt: .04 * Math.sin(t * 40) }), cry: (f, t) => ({ hands: [[-50, 300], [50, 300]], tilt: .05, lean: .04 + .01 * Math.sin(t * 8) }), sad: () => ({ hands: HANG, tilt: -.07, lean: .05 }),
  laugh: (f, t) => ({ hands: [[-120, 92], [120, 92]], lean: -.05 * Math.abs(Math.sin(t * 8)), tilt: .05 }), tired: () => ({ hands: HANG, lean: .06, tilt: .06 }), meditate: () => ({ hands: [[-60, 120], [60, 120]] }), pray: () => ({ hands: [[-40, 230], [40, 230]], tilt: -.05 }),
  punch: (f, t) => ({ hands: [[-110, 240], [90 + 150 * Math.max(0, Math.sin(t * 9)), 220]], lean: .06 * Math.max(0, Math.sin(t * 9)) }), kick: (f, t) => ({ hands: [[-150, 200], [150, 200]], lean: .07 * Math.sin(t * 8) }), flex: (f, t) => ({ hands: [[-150, 300], [150, 300]], lean: .02 * Math.sin(t * 6) }),
  slash: (f, t) => ({ hands: [[-120, 120], [150 + 80 * Math.sin(t * 11), 260 + 90 * Math.cos(t * 11)]] }), sword: (f, t) => ACTS.slash(f, t), karate: (f, t) => ACTS.punch(f, t), shoot: () => ({ hands: [[-100, 230], [180, 240]], hold: ['ball', 'point'] }), throw: (f, t) => ({ hands: [[-150, 6], [150 + 60 * Math.sin(t * 7), 280]] }),
  salute: () => ({ hands: [HANG[0], [90, 330]] }), bow: (f, t) => ({ hands: HANG, lean: .16 * Math.max(0, Math.sin(Math.min(1, t * 1.2) * Math.PI)) }), hug: () => ({ hands: [[-100, 220], [100, 220]], lean: .03 }), propose: () => ({ hands: [[-100, 120], [100, 150]], lean: .08 }),
  dance: (f, t) => ({ hands: [[-170, 280 + 90 * Math.sin(t * 8)], [170, 280 - 90 * Math.sin(t * 8)]], tilt: .07 * Math.sin(t * 8), lean: .04 * Math.sin(t * 4) }), spin: (f, t) => ({ hands: OPEN, tilt: .1 * Math.sin(t * 9) }), guitar: (f, t) => ({ hands: [[-80, 120], [100, 100 + 14 * Math.sin(t * 16)]] }), sing: (f, t) => ({ hands: [[-158, 6], [120, 300]], tilt: .05 * Math.sin(t * 3) }),
  hit: (f, t) => ({ hands: [[-120, 200], [120, 200]], lean: -.08 * Math.exp(-t * 3) }), dodge: (f, t) => ({ hands: HIPS, lean: -.1 }), fall: (f, t) => ({ hands: UP, lean: -.1 }), die: (f, t) => ({ hands: HANG, lean: .3 * clamp01(t * 1.5), tilt: -.2 * clamp01(t * 1.5) }), faint: (f, t) => ACTS.die(f, t), sleep: () => ({ hands: HANG, lean: .12, tilt: .12 }),
  phone: () => ({ hands: [HANG[0], [64, 250]], hold: 'open' }), selfie: () => ({ hands: [HANG[0], [200, 300]] }), read: () => ({ hands: [[-70, 190], [70, 190]], tilt: .06 }), write: (f, t) => ({ hands: [[-90, 150], [90 + 8 * Math.sin(t * 10), 160]] }), shush: () => ({ hands: [HANG[0], [50, 300]], hold: ['ball', 'point'] }),
  peek: () => ({ hands: HANG, lean: .12, look: .8 }), sneak: () => ({ hands: HANG, lean: .06 }), eat: (f, t) => ({ hands: [[-158, 6], [50, 270 + 14 * Math.sin(t * 6)]] }), drink: () => ({ hands: [HANG[0], [60, 290]] }), carry: () => ({ hands: [[-100, 160], [100, 160]], hold: 'open' }),
};
const MOVE = { walk: 1, sneak: .7, march: 1.05, crawl: .4, carry: .9, drive: 0, run: 1, dash: 1, panic: 0 }, RUNS = new Set(['run', 'dash']);

// ---- worlds are built once per place + light and shared by all shots in it
const worlds = {}, wid = s => [s.place, s.time, s.weather].join('|');
const worldFor = sh => worlds[wid(sh)] ||= { P: PLACES[sh.place] || PLACES.camp, par: { time: sh.time === 'auto' ? undefined : sh.time, weather: sh.weather === 'auto' ? undefined : sh.weather }, shots: [], people: {}, id: wid(sh), built: false };
// a world is built when its first frame is needed and thrown away when the film has moved on (a weak PC cannot keep 15 worlds in memory)
const ensure = W => { if (!W.built) { const M = W.P.make(W.par); Object.assign(W, M); W.people = {}; W.built = true; W.last = Math.max(...W.shots.map(q => q.bb || q.b)); } return W; };
const dispose = W => { if (!W.built) return; try { W.s.traverse(o => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => { for (const k of Object.keys(x)) if (x[k] && x[k].isTexture) x[k].dispose(); x.dispose && x.dispose(); }); }); } catch (e) { } for (const k of ['s', 'ground', 'stage', 'update', 'narrow']) delete W[k]; W.people = {}; W.built = false; };
const sweep = f => { for (const W of Object.values(worlds)) if (W.built && f > W.last + 12) dispose(W); };

const cast = plan.cast, persona = {};   // one drawn person per (world, character)
const personIn = (W, id) => W.people[id] ||= (() => { const c = cast[id] || { who: 'hoodie' }, L = look(c), p = person(W.s, L, c.h || 1.62); return { p, L, c, x: 0, last: null }; })();

const camFor = (W, sh, f) => {   // cam(f) in this shot
  const lf = f - sh.a, n = sh.who.length, ids = sh.who, spots = (W.narrow ? SPOTS_N : SPOTS)[Math.min(3, n - 1)] || [0];
  const idx = Math.max(0, ids.indexOf(sh.speaker)), fx = W.stage[0] + (n === 1 ? 0 : (sh.cam === 'close' || sh.cam === 'over' ? spots[idx] : 0)) * 0.9, fz = W.stage[1], g = W.ground(fx, fz), nz = (W.narrow ? .8 : 1) * (n > 2 ? 1.15 : 1);
  const K = { wide: { d: 7.4 * nz, y: 1.25, ly: .95, fov: 46 }, medium: { d: 4.9 * nz, y: 1.1, ly: .92, fov: 40 }, close: { d: 2.7, y: 1.48, ly: 1.46, fov: 34 }, low: { d: 4.7 * nz, y: .35, ly: 1.15, fov: 44 }, high: { d: 5.2 * nz, y: 3.1, ly: .9, fov: 40 }, over: { d: 3.1, y: 1.4, ly: 1.38, fov: 36, ox: .85 }, insert: { d: 2.4, y: 1.0, ly: 1.0, fov: 32, ox: -.3 } }[sh.cam] || { d: 4.9, y: 1.1, ly: .92, fov: 40 };
  const rate = sh.move === 'pull' ? -.0016 : sh.move === 'pan' ? 0 : .0013, ox = K.ox || 0, pan = sh.move === 'pan' ? (lf / Math.max(30, sh.b - sh.a) - .5) * (sh.cam === 'wide' ? 2.2 : 1.3) * (sh.dir || 1) : 0;
  const c = flight([{ f: 0, rate, cam: () => ({ pos: [fx + ox + pan + .25 * (sh.dir || 1), g + K.y, fz + K.d], look: [fx + pan * .4, g + K.ly, fz], fov: K.fov, roll: .014 * (sh.dir || 1) * Math.sin(lf / 60), dof: sh.cam === 'close' ? 2.4 : 1.8, focus: K.d }) }], lf);
  return sh.shake ? kick(c, lf, 2, .09) : c;
};

const gesture = (sh, id, lf, isSpeaker) => {   // keys that ease between gestures while someone talks
  const seed = id.length * 7 + sh.a, keys = [], face = sh.face[id] || 'calm', n = Math.ceil((sh.b - sh.a) / (isSpeaker ? 26 : 70));
  for (let i = 0; i < n; i++) { const g = isSpeaker ? SAY[(seed + i * 3) % SAY.length] : (i % 2 ? { hands: HANG } : { hands: HIPS }); keys.push({ f: i * (isSpeaker ? 26 : 70), dur: 11, pose: { ...g, look: ((seed + i) % 5 - 2) * .12, face, tilt: ((i % 3) - 1) * .03, lean: 0 } }); }
  return act(keys, lf);
};

const sets = {};
const build = () => { for (const sh of plan.shots) { const W = worldFor(sh); sh.W = W; W.shots.push(sh); }
  for (const W of Object.values(worlds)) {
    sets[W.id] = { get s() { return ensure(W).s; }, frame(f) { ensure(W); sweep(f); const sh = W.shots.find(q => f >= q.a && f < q.b) || W.shots.filter(q => q.a <= f).pop() || W.shots[0], t = f / 30, cam = camFor(W, sh, f); W.update(t, cam); const lf = f - sh.a, ids = sh.who, n = ids.length, spots = (W.narrow ? SPOTS_N : SPOTS)[Math.min(3, n - 1)] || [0];
      Object.values(W.people).forEach(q => q.p.grp.visible = false);
      ids.forEach((id, i) => { const q = personIn(W, id), isSp = id === sh.speaker, a = sh.act[id] || 'idle', lt = lf / 30; q.p.grp.visible = true;
        for (const k of Object.keys(q.L)) delete q.L[k]; Object.assign(q.L, look(q.c, sh.outfit[id] || (i === 0 ? sh.hero : undefined)));
        let base = gesture(sh, id, lf, isSp && (a === 'idle' || a === 'talk')), face = base.face; const A = ACTS[a];
        if (A) Object.assign(base, A(lf, lt)); if (ACTFACE[a] && !sh.face[id] ) face = ACTFACE[a]; else if (sh.face[id] && sh.face[id] !== 'calm') face = sh.face[id];
        const sx = W.stage[0] + spots[i], sz = W.stage[1] - (n > 2 && i % 2 === 0 ? .25 : 0) + (isSp && n > 1 ? .25 : 0); let x = sx, pose = { ...base };
        const sp = MOVE[a]; if (sp) { const run = RUNS.has(a), len = run ? runLen(q.c.h || 1.62) : stepLen(q.c.h || 1.62), per = run ? 7 : 10, dur = Math.max(20, Math.min(sh.b - sh.a - 8, 70)), from = -2.7 * (sh.dir || 1) + sx, u = clamp01(lf / dur), e = u * u * (3 - 2 * u); x = lerp(from, sx, e);
          if (u < 1) { const ph = (x - from) / len + 1; pose = { ...(run ? runPose : walkPose)(ph, sh.dir || 1), look: base.look }; } else pose = { ...base, hands: HANG }; }
        const air = ['jump', 'celebrate', 'dance', 'backflip', 'cheer'].includes(a) ? Math.abs(Math.sin(lt * (a === 'dance' ? 5 : 6))) * (a === 'cheer' ? .08 : .22) : 0, y = W.ground(x, sz) + air;
        const mouth = isSp ? talk(f, sh.sp[0], sh.sp[1], i + 1) : undefined;
        q.p.at(x, y, sz).pose({ ...pose, face: mouth && !['laugh', 'shock', 'grin', 'grit', 'dizzy'].includes(face) ? face : face, mouth, blink: !['laugh', 'shock', 'dizzy', 'grin'].includes(face) && blinkAt(f, 3 + i), drag: cloth(() => (x - sx) / (1.62 / 880), f, { wind: .06 }), ...(air ? { air: true } : {}) }); });
    }, cam: f => { ensure(W); const sh = W.shots.find(q => f >= q.a && f < q.b) || W.shots.filter(q => q.a <= f).pop() || W.shots[0]; return camFor(W, sh, f); } };
  } return sets; };
export { build };
// each shot in the film: when it is drawn, which world. Neighbouring shots in different worlds dissolve into each other for 5 frames.
plan.shots.forEach((sh, i) => { sh.face ||= {}; sh.act ||= {}; sh.outfit ||= {}; sh.who = (sh.who && sh.who.length ? sh.who : [sh.speaker || Object.keys(cast)[0]]).slice(0, 4); });
let prev = null;
plan.shots.forEach(sh => { const W = wid(sh); if (prev && wid(prev) !== W) { prev.bb = sh.a + 5; } prev = sh; });
export const SHOTS_FOR = () => plan.shots.map(sh => ({ set: wid(sh), a: sh.a, b: sh.bb || sh.b }));
SHOTS.push(...plan.shots.map(sh => ({ set: wid(sh), a: sh.a, b: sh.bb || sh.b })));
