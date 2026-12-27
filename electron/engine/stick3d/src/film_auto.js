// ClipForge: a film made from a plan.json (written by electron/engine/stick3d.cjs). Every shot of the story is a stickman scene in a real 3D place:
// the same place and light share one world, people walk in, gesture, talk and react, and the camera glides. No captions here: ClipForge draws them on top.
import { person, act, talk, cloth, blinkAt, dressed, LOOKS, randomLook, walkPose, runPose, stepLen, runLen } from './people.js';
import { flight, clamp01, lerp, kick } from './cam.js';
import { world as campWorld } from './film_yard.js';
import { world as lakeWorld } from './film_dock.js';
import { farmYard } from './film_host.js';
import { buildPlace, PLACE_IDS, setCustom, cleanSpec, makeProp } from './places.js';
import { err } from './custom.js';
import { makeFx } from './effects.js';
import { makeLife, lifeFor, makeEvent, EVENT_KINDS } from './ambient.js';
import { make } from './library.js';
import { at as placeAt } from './world.js';

const plan = await (await fetch('plan.json?' + Date.now())).json();
export const FPS = 30, TOTAL = plan.total, SHOTS = [], CAPS = [], HEADS = [];

// ---- the places. ground(x, z) is the floor height, stage the middle of the action, spots the places people stand (x offsets for 1, 2, 3, 4 people)
const PLACES = {
  camp: { make: o => { const w = campWorld(o); return { s: w.s, ground: w.H, stage: [0, 0], update: (t, c) => w.update(t, c), ahead: 0 }; } },
  lake: { make: o => { const w = lakeWorld(o); return { s: w.s, ground: () => w.D, stage: [0, .62], update: (t, c) => w.update(t, c), narrow: true }; } },
  farm: { make: o => { const w = farmYard({ open: true, sign: ['WELCOME', 'TO THE FARM'] }); return { s: w.s, ground: w.G, stage: [0, 0], update: (t) => w.live(t) }; } },
};
setCustom(plan.custom || {});
const withLife = (id, specs) => { const base = PLACES[id].make; PLACES[id] = { make: o => { const w = base(o), L = makeLife(w.s, w.ground, specs, make), u = w.update; w.update = (t, c) => { u(t, c); L.update(t); }; return w; } }; };
withLife('camp', [{ kind: 'walkers', n: 3, z: [-8, -13] }, { kind: 'fall', shape: 'leaf', n: 26, cols: ['#6aa84f', '#8cc152'], size: .12 }]);
withLife('lake', [{ kind: 'walkers', n: 2, z: [-9, -13] }, { kind: 'fall', shape: 'leaf', n: 18, cols: ['#8cc152', '#d9a441'], size: .11 }]);
withLife('farm', [{ kind: 'wander', names: ['chicken'], n: 4, box: [-5, 5, -4, -2.6] }, { kind: 'wander', names: ['sheep'], n: 2, box: [-7, 7, -8, -6] }]);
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
const BIGPROP = /house|lighthouse|palm|windmill|tower|ship|castle|barn|church|pyramid|tree|ferris|rocket|boat|hut|tent|bridge|statue/i;
const FLYING = /ufo|plane|helicopter|jet|rocket|satellite|balloon|drone|spaceship|airship|kite|saucer/i;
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
Object.assign(ACTS, {
  stretch: (f, t) => { const k = Math.min(1, t * 1.6); return { hands: [[-150, 440 * k], [150, 440 * k]], lean: -.1 * k, tilt: .03 * k }; },
  jump: (f, t) => ({ hands: [[-150, 380], [150, 380]] }), whistle: () => ({ hands: [HANG[0], [40, 300]], tilt: .03 }),
  open_chest: (f, t) => t < 1.3 ? { hands: [[-50, 20 + 50 * t], [50, 20 + 50 * t]], lean: .2 } : { hands: [[-150, 390 + 20 * Math.sin(t * 10)], [150, 390 - 20 * Math.sin(t * 10)]], lean: -.04 },
  kneel: () => ({ hands: [[-60, 10], [60, 10]], lean: .24 }), pick_up: (f, t) => ({ hands: [[-60, 10 + 150 * clamp01(t - .6)], [60, 10 + 150 * clamp01(t - .6)]], lean: .2 * (1 - clamp01(t - .6)) }),
  climb: (f, t) => ({ hands: [[-110, 300 + 90 * Math.sin(t * 6)], [110, 300 - 90 * Math.sin(t * 6)]], lean: .08 }),
  give: () => ({ hands: [[-100, 140], [150, 170]], lean: .04, hold: 'open' }), hold_up: () => ({ hands: [[-70, 340], [70, 340]], hold: 'open' }),
  look_around: (f, t) => ({ hands: HANG, look: .9 * Math.sin(t * 2.2) }), nod: (f, t) => ({ hands: HANG, tilt: .07 * Math.sin(t * 8) }), shake_head: (f, t) => ({ hands: HANG, look: .6 * Math.sin(t * 10) }),
  rub_hands: (f, t) => ({ hands: [[-30, 120 + 12 * Math.sin(t * 20)], [30, 120 - 12 * Math.sin(t * 20)]], lean: .04 }), wipe_brow: (f, t) => ({ hands: [HANG[0], [60 + 10 * Math.sin(t * 8), 330]], lean: .05 }),
  react_shock: (f, t) => ({ hands: [[-120, 260], [120, 260]], lean: -.09 * Math.exp(-t * 3), hold: 'open' }), discover: (f, t) => ({ hands: [[-140, 250], [200, 250 + 30 * Math.sin(t * 6)]], lean: -.07 * Math.exp(-t * 3), hold: ['ball', 'point'] }),
  fall_back: (f, t) => { const u = clamp01((t - .12) / .55), e = 1 - (1 - u) * (1 - u), flail = (1 - e) * Math.sin(t * 26) * 40; return { hipY: 318 - 250 * e, lean: -.12 * clamp01(t * 8) * (1 - e) - 1.5 * e, tilt: -.25 * e, feet: [[-70 * e, 50 * e], [-30 * e, 130 * e]], hands: [[-150 - 40 * e, 260 + flail], [150 + 40 * e, 240 - flail]], air: u > 0 && u < .9 }; },
  push: (f, t) => ({ hands: [[-80, 200], [80, 200]], lean: .12 }), knock: (f, t) => ({ hands: [HANG[0], [140 + 30 * Math.max(0, Math.sin(t * 12)), 250]] }), wave_big: (f, t) => ({ hands: [[-196, 330 + 26 * Math.sin(t * 10)], [196, 330 - 26 * Math.sin(t * 10)]] }),
  lookup: () => ({ hands: HANG, tilt: -.1 }), sit: () => ({ hands: [[-90, 40], [90, 40]], lean: .1 }), hold_cup: () => ({ hands: [HANG[0], [60, 250]], hold: 'open' }),
});
// acts the AI invented for this story (keyframes -> blended pose)
for (const [nm, ca] of Object.entries(plan.customActs || {})) {
  const ks = ca.keys, last = ks[ks.length - 1].t, L = (a, b, u) => a + (b - a) * u, S = u => u * u * (3 - 2 * u);
  ACTS[nm] = (f, t) => {
    const tt = ca.loop && last > 0 ? t % last : Math.min(t, last); let i = 0; while (i < ks.length - 2 && tt > ks[i + 1].t) i++;
    const A = ks[i], B = ks[i + 1], u = B.t > A.t ? S(Math.max(0, Math.min(1, (tt - A.t) / (B.t - A.t)))) : 1, o = {};
    const mix = (k, sub) => { const x = A[k], y = B[k]; if (x && y) o[k] = x.map((p, j) => [L(p[0], y[j][0], u), L(p[1], y[j][1], u)]); else if (x || y) o[k] = x || y; };
    mix('hands'); mix('feet');
    for (const k of ['lean', 'tilt', 'hipY']) { const x = A[k], y = B[k]; if (x !== undefined || y !== undefined) o[k] = L(x ?? (k === 'hipY' ? 318 : 0), y ?? (k === 'hipY' ? 318 : 0), u); }
    return o;
  };
}
Object.assign(ACTFACE, { fall_back: 'shock', stretch: 'happy', jump: 'grin', whistle: 'happy', open_chest: 'happy', climb: 'grit', discover: 'shock', react_shock: 'shock', rub_hands: 'worry', shake_head: 'worry', nod: 'happy', give: 'happy', wave_big: 'happy', wave: 'happy', wipe_brow: 'worry', kneel: 'calm', hold_up: 'happy', cheer: 'grin' });
const UPPER = new Set(['wave', 'wave_big', 'cheer', 'point', 'clap', 'carry', 'drink', 'eat', 'hold_up', 'whistle', 'phone', 'think', 'salute', 'hold_cup', 'give', 'discover', 'celebrate', 'shush', 'rub_hands', 'wipe_brow']);
const ANCH = { center: [0, 0], left: [-2, 0], right: [2, 0], far: [0, -6], farleft: [-2.2, -5], farright: [2.2, -5], near: [0, 2], offleft: [-6.5, 0], offright: [6.5, 0], landmark: [0, -8], mid: [0, -3] };
const rel = (v, d) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) ? [Math.max(-8, Math.min(8, v[0])), Math.max(-14, Math.min(3, v[1]))] : (ANCH[v] || d);
const LOOK = { left: -.8, right: .8, camera: 0, center: 0 };
const ease01 = u => u * u * (3 - 2 * u);
// a slow breath (about 0.28 Hz, 0.5 % of the height) so nobody stands like a statue; no fast wobble, no jitter
const breathe = (f, i) => 4.4 * Math.sin(f / 30 * 2 * Math.PI * .28 + i * 1.7);
const MOVE = { walk: 1, sneak: .7, march: 1.05, crawl: .4, carry: .9, drive: 0, run: 1, dash: 1, panic: 0 }, RUNS = new Set(['run', 'dash']);

// ---- worlds are built once per place + light and shared by all shots in it
const worlds = {}, wid = s => [s.place, s.time, s.weather].join('|');
const worldFor = sh => worlds[wid(sh)] ||= { P: PLACES[sh.place] || PLACES.camp, par: { time: sh.time === 'auto' ? undefined : sh.time, weather: sh.weather === 'auto' ? undefined : sh.weather }, shots: [], people: {}, id: wid(sh), built: false };
// a world is built when its first frame is needed and thrown away when the film has moved on (a weak PC cannot keep 15 worlds in memory)
const ensure = W => { if (!W.built) { const M = W.P.make(W.par); Object.assign(W, M); W.people = {}; W.sp = {}; W.ev = {}; W.fx = makeFx(W.s); W.built = true; W.last = Math.max(...W.shots.map(q => q.bb || q.b)); } return W; };
const dispose = W => { if (!W.built) return; try { (W.s.scene || W.s).traverse(o => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => { for (const k of Object.keys(x)) if (x[k] && x[k].isTexture) x[k].dispose(); x.dispose && x.dispose(); }); }); } catch (e) { } try { if (window.stage) window.stage.r.renderLists.dispose(); } catch (e) { } for (const k of ['s', 'ground', 'stage', 'update', 'narrow', 'fx']) delete W[k]; W.people = {}; W.sp = {}; W.ev = {}; W.built = false; };
const sweep = f => { for (const W of Object.values(worlds)) if (W.built && f > W.last + 12) dispose(W); };

const cast = plan.cast, persona = {};   // one drawn person per (world, character)
const personIn = (W, id) => W.people[id] ||= (() => { const c = cast[id] || { who: 'hoodie' }, L = look(c), p = person(W.s, L, c.h || 1.62); return { p, L, c, x: 0, last: null }; })();

const camFor = (W, sh, f) => {   // cam(f) in this shot
  const lf = f - sh.a, n = sh.who.length, ids = sh.who, spots = (W.narrow ? SPOTS_N : SPOTS)[Math.min(3, n - 1)] || [0];
  // FRAMING (portrait 9:16): work out where everybody (and the props the director put in this shot) stands RIGHT NOW, then stand the camera far enough back that nobody and nothing is cut by the screen edge.
  // "close" now means "the whole body, big", never a face crop; wide / medium add air around them. The camera tracks the group, so a walking person stays in frame.
  const xs = ids.map((id, i) => { if (sh.beats && sh.beats[id]) return posAt(sh, id, lf).x; const sx = spots[i] || 0, A = (sh.act[id] || 'idle'); if (MOVE[A]) { const dur = Math.max(20, Math.min(sh.b - sh.a - 8, 70)), e = ease01(clamp01(lf / dur)); return lerp(-2.7 * (sh.dir || 1) + sx, sx, e); } return sx; });
  let lo = Math.min(...xs) - .62, hi = Math.max(...xs) + .62;
  for (const q of sh.spawn || []) { if (FLYING.test(String(q.name)) || BIGPROP.test(String(q.name)) || q.at[1] < -5 || Math.abs(q.at[0]) > 3.4) continue; lo = Math.min(lo, q.at[0] - .55); hi = Math.max(hi, q.at[0] + .55); }
  if (hi - lo < 1.9) { const m = (hi + lo) / 2; lo = m - .95; hi = m + .95; }
  const fxr = Math.max(-3.5, Math.min(3.5, (lo + hi) / 2)), HW = (hi - lo) / 2;
  const fx = W.stage[0] + fxr, fz = W.stage[1], g = W.ground(fx, fz), nz = W.narrow ? .8 : 1;
  const K0 = { wide: { y: 1.25, ly: .95, fov: 46, fac: 1.7, dmin: 6.2 * nz }, medium: { y: 1.1, ly: .95, fov: 40, fac: 1.3 }, close: { y: 1.25, ly: 1.0, fov: 36, fac: 1.05 }, low: { y: .35, ly: 1.15, fov: 44, fac: 1.35 }, high: { y: 3.1, ly: .9, fov: 40, fac: 1.5 }, over: { y: 1.3, ly: 1.0, fov: 38, fac: 1.05, ox: .3 }, insert: { y: 1.0, ly: 1.0, fov: 34, fac: 1.05 } }[sh.cam] || { y: 1.1, ly: .95, fov: 40, fac: 1.3 };
  const tn = Math.tan(K0.fov * Math.PI / 360), dHor = HW / (tn * .5625), cap = W.narrow ? 8 : 11;
  const K = { ...K0, d: Math.min(cap, Math.max(dHor * K0.fac, 1.15 / tn, K0.dmin || 0)) }, dFloor = Math.min(cap, dHor) * .96;
  // reference camera grammar: glides (never snaps), a slow push on every hold, a punch-in on the key moment, a dutch roll when something dramatic happens, a tilt between sky and hero
  const D0 = Math.max(1, sh.b - sh.a), EA = new Set(['fall_back', 'fall', 'hit', 'scared', 'panic', 'react_shock', 'discover', 'dizzy', 'die', 'faint', 'angry']);
  let dramaF = -1; for (const id of Object.keys(sh.beats || {})) for (const b of sh.beats[id] || []) if (EA.has(b.act) && (dramaF < 0 || b.t0 * D0 < dramaF)) dramaF = b.t0 * D0;
  if (dramaF < 0 && (sh.bg || []).some(b => ['explosion', 'lightning', 'beam'].includes(b.kind))) dramaF = 0;
  let punchF = sh.move === 'punch' ? D0 * .25 : -1; for (const e of sh.fx || []) if (['pop', 'impact'].includes(e.kind) && (punchF < 0 || e.t * D0 < punchF)) punchF = e.t * D0;
  const zoomK = punchF >= 0 ? .08 * ease01(Math.max(0, Math.min(1, (lf - punchF + 2) / 35))) : 0, rollK = dramaF >= 0 ? (sh.dir || 1) * .045 * ease01(Math.max(0, Math.min(1, (lf - dramaF + 2) / 18))) : 0;
  const tiltU = sh.move === 'tilt' ? 1 - ease01(Math.min(1, lf / Math.max(20, D0 * .8))) : sh.move === 'tiltup' ? ease01(Math.min(1, lf / Math.max(20, D0 * .8))) : 0, tiltY = tiltU * (sh.cam === 'low' ? 5.5 : 4);
  const rate = sh.move === 'pull' ? -.0016 : sh.move === 'pan' ? 0 : .0013, ox = K.ox || 0, pan = sh.move === 'pan' ? (lf / Math.max(30, sh.b - sh.a) - .5) * (sh.cam === 'wide' ? 2.2 : 1.3) * (sh.dir || 1) : 0;
  const c = flight([{ f: 0, rate, cam: () => ({ pos: [fx + ox + pan + .25 * (sh.dir || 1), g + K.y, fz + K.d * (1 - zoomK)], look: [fx + pan * .4, g + K.ly + tiltY, fz], fov: K.fov, roll: .014 * (sh.dir || 1) * Math.sin(lf / 60) + rollK, dof: sh.cam === 'close' ? 2.4 : 1.8, focus: K.d }) }], lf);
  { const v = [c.pos[0] - c.look[0], c.pos[1] - c.look[1], c.pos[2] - c.look[2]], len = Math.hypot(...v); if (len < dFloor) { const k = dFloor / len; c.pos = [c.look[0] + v[0] * k, c.look[1] + v[1] * k, c.look[2] + v[2] * k]; } }   // a push-in never goes closer than "everybody fits"
  return sh.shake ? kick(c, lf, 2, .09) : c;
};

const gesture = (sh, id, lf, isSpeaker) => {   // keys that ease between gestures while someone talks
  const seed = id.length * 7 + sh.a, keys = [], face = sh.face[id] || 'calm', n = Math.ceil((sh.b - sh.a) / (isSpeaker ? 26 : 70));
  for (let i = 0; i < n; i++) { const g = isSpeaker ? SAY[(seed + i * 3) % SAY.length] : (i % 2 ? { hands: HANG } : { hands: HIPS }); keys.push({ f: i * (isSpeaker ? 26 : 70), dur: 11, pose: { ...g, look: ((seed + i) % 5 - 2) * .12, face, tilt: ((i % 3) - 1) * .03, lean: 0 } }); }
  return act(keys, lf);
};

const sets = {};

/** where is character id at local frame lf of shot sh (relative to the stage) and which beat is on */
const posAt = (sh, id, lf) => {
  const D = Math.max(1, sh.b - sh.a), u = Math.max(0, Math.min(1, lf / D)); let [x, z] = sh.start[id], on = null, mv = null;
  for (const b of sh.beats[id] || []) {
    if (u < b.t0) break;
    if (b.to) { if (u >= b.t1) { x = b.to[0]; z = b.to[1]; continue; } const dx = b.to[0] - x, dz = b.to[1] - z, p = ease01((u - b.t0) / Math.max(.001, b.t1 - b.t0)); mv = { dx, dz, len: Math.hypot(dx, dz), p }; x += dx * p; z += dz * p; on = b; break; }
    if (u < b.t1) { on = b; break; }
  }
  return { x, z, on, mv, u };
};
const defaultSpot = (sh, id) => { const i = Math.max(0, sh.who.indexOf(id)), n = sh.who.length; return [(SPOTS[Math.min(3, n - 1)] || [0])[i] || 0, (n > 2 && i % 2 === 0 ? -.25 : 0) + (id === sh.speaker && n > 1 ? .25 : 0)]; };
const build = () => { for (const sh of plan.shots) { const W = worldFor(sh); sh.W = W; W.shots.push(sh); }
  for (const W of Object.values(worlds)) {
    sets[W.id] = { get s() { return ensure(W).s; }, frame(f) { ensure(W); sweep(f); const sh = W.shots.find(q => f >= q.a && f < q.b) || W.shots.filter(q => q.a <= f).pop() || W.shots[0], t = f / 30, cam = camFor(W, sh, f); W.update(t, cam); const lf = f - sh.a, ids = sh.who, n = ids.length, spots = (W.narrow ? SPOTS_N : SPOTS)[Math.min(3, n - 1)] || [0];
      Object.values(W.people).forEach(q => q.p.grp.visible = false);
      ids.forEach((id, i) => { const q = personIn(W, id), isSp = id === sh.speaker, D = Math.max(1, sh.b - sh.a), directed = !!(sh.beats && sh.beats[id]); q.p.grp.visible = true;
        for (const k of Object.keys(q.L)) delete q.L[k]; Object.assign(q.L, look(q.c, sh.outfit[id] || (i === 0 ? sh.hero : undefined)));
        const mouth = isSp ? talk(f, sh.sp[0], sh.sp[1], i + 1) : undefined;
        if (directed) {
          const P = posAt(sh, id, lf), b = P.on, lb = b ? lf - b.t0 * D : 0, lbt = lb / 30, hasAct = b && ACTS[b.act], h = q.c.h || 1.62;
          let base = gesture(sh, id, lf, isSp && !hasAct), face = b && b.face ? b.face : b && ACTFACE[b.act] ? ACTFACE[b.act] : sh.face[id] && sh.face[id] !== 'calm' ? sh.face[id] : base.face, pose = { ...base }, dir = 1;
          if (hasAct) Object.assign(pose, ACTS[b.act](lb, lbt));
          if (b && b.look !== undefined) pose.look = typeof b.look === 'number' ? b.look : LOOK[b.look] ?? pose.look;
          if (P.mv && P.mv.len > .05) { const run = b.gait === 'run' || b.act === 'run', sneak = b.gait === 'sneak' || b.act === 'sneak', len = run ? runLen(h) : stepLen(h) * (sneak ? .8 : 1), ph = P.mv.len * P.mv.p / len + 1; dir = Math.abs(P.mv.dx) > .15 ? Math.sign(P.mv.dx) : 1;
            const wp = (run ? runPose : walkPose)(ph, dir); pose = { ...wp, look: pose.look }; if (sneak) pose.lean = (pose.lean || 0) + .1; if (UPPER.has(b.act) && ACTS[b.act]) { const u = ACTS[b.act](lb, lbt); pose.hands = u.hands; if (u.hold) pose.hold = u.hold; } }
          const ax = W.stage[0] + P.x, az = W.stage[1] + P.z, air = b && ['jump', 'celebrate', 'dance', 'cheer'].includes(b.act) && !(P.mv && P.mv.len > .05) ? Math.abs(Math.sin(lbt * (b.act === 'dance' ? 5 : 6))) * (b.act === 'cheer' ? .08 : .22) : 0, y = W.ground(ax, az) + air;
          q.p.at(ax, y, az).pose({ ...pose, bob: (pose.bob || 0) + breathe(f, i), face, mouth, blink: !['laugh', 'shock', 'dizzy', 'grin'].includes(face) && blinkAt(f, 3 + i), drag: cloth(() => (P.mv ? dir * 400 : 0), f, { wind: .06 }), ...(air ? { air: true } : {}) });
          return;
        }
        const isSp0 = isSp, a = sh.act[id] || 'idle', lt = lf / 30;
        let base = gesture(sh, id, lf, isSp0 && (a === 'idle' || a === 'talk')), face = base.face; const A = ACTS[a];
        if (A) Object.assign(base, A(lf, lt)); if (ACTFACE[a] && !sh.face[id] ) face = ACTFACE[a]; else if (sh.face[id] && sh.face[id] !== 'calm') face = sh.face[id];
        const sx = W.stage[0] + spots[i], sz = W.stage[1] - (n > 2 && i % 2 === 0 ? .25 : 0) + (isSp0 && n > 1 ? .25 : 0); let x = sx, pose = { ...base };
        const sp = MOVE[a]; if (sp) { const run = RUNS.has(a), len = run ? runLen(q.c.h || 1.62) : stepLen(q.c.h || 1.62), per = run ? 7 : 10, dur = Math.max(20, Math.min(sh.b - sh.a - 8, 70)), from = -2.7 * (sh.dir || 1) + sx, u = clamp01(lf / dur), e = u * u * (3 - 2 * u); x = lerp(from, sx, e);
          if (u < 1) { const ph = (x - from) / len + 1; pose = { ...(run ? runPose : walkPose)(ph, sh.dir || 1), look: base.look }; } else pose = { ...base, hands: HANG }; }
        const air = ['jump', 'celebrate', 'dance', 'backflip', 'cheer'].includes(a) ? Math.abs(Math.sin(lt * (a === 'dance' ? 5 : 6))) * (a === 'cheer' ? .08 : .22) : 0, y = W.ground(x, sz) + air;
        q.p.at(x, y, sz).pose({ ...pose, bob: (pose.bob || 0) + breathe(f, i), face: mouth && !['laugh', 'shock', 'grin', 'grit', 'dizzy'].includes(face) ? face : face, mouth, blink: !['laugh', 'shock', 'dizzy', 'grin'].includes(face) && blinkAt(f, 3 + i), drag: cloth(() => (x - sx) / (1.62 / 880), f, { wind: .06 }), ...(air ? { air: true } : {}) }); });
      // things the director put into this shot (a chest, a map, a bus...) and the effects (confetti, sparkles, "!" bubbles)
      for (const q of W.shots) (q.spawn || []).forEach((sp, k) => { const key = q.a + ':' + k, on = q === sh; let g = W.sp[key]; if (on && g === undefined) { try { g = makeProp(sp.name); const fly = FLYING.test(String(sp.name)); let cx = sp.at[0], cz = sp.at[1]; if (!fly && BIGPROP.test(String(sp.name))) { if (Math.abs(cx) < 2.4) cx = (cx < 0 ? -1 : 1) * 2.6; cz = Math.min(cz, -6); } else if (!fly && Math.abs(cx) < 1.4 && cz > -2.5) { cx = (cx < 0 ? -1 : 1) * .95; cz = Math.min(cz, -1.6); } g.scale.setScalar(Math.min(fly ? 1.6 : 1.8, sp.k || (fly ? 1 : 1))); g.userData.fly = fly; g.userData.cx = cx; placeAt(g, W.stage[0] + cx, W.ground(W.stage[0] + cx, W.stage[1] + cz), W.stage[1] + cz, sp.ry || 0); W.s.add(g); } catch (e) { err('prop ' + sp.name + ': ' + e.message); g = null; } W.sp[key] = g; } if (g) { g.visible = on; if (on && g.userData.fly) { const u = Math.max(0, Math.min(1, (f - q.a) / Math.max(1, q.b - q.a))); g.position.set(W.stage[0] + (-3.2 + 5 * u), 6.2 + .35 * Math.sin(t * 2.2), W.stage[1] - 11); g.rotation.z = .08 * Math.sin(t * 1.7); g.rotation.y = t * .6; } } });
      const evs = []; for (const q of W.shots) for (const e of q.fx || []) { const D2 = Math.max(1, q.b - q.a), t0 = (q.a + e.t * D2) / 30; if (t < t0 - .02 || t > t0 + 3) continue; let p = [0, 0];
        if (Array.isArray(e.at)) p = rel(e.at, [0, 0]); else if (e.at === 'landmark') p = [0, -8]; else { const id = q.beats && q.beats[e.at] ? e.at : q.who[0]; if (q.beats && q.beats[id]) { const P = posAt(q, id, Math.round(e.t * D2)); p = [P.x, P.z]; } else p = defaultSpot(q, id); }
        const ax = W.stage[0] + p[0], az = W.stage[1] + p[1]; evs.push({ ...e, t0, pos: [ax, W.ground(ax, az), az], dir: 0 }); }
      W.fx.update(t, evs);
      // what the script makes happen around the actors (a fire, a crowd, an explosion...) lives only while its shot is on
      for (const q of W.shots) (q.bg || []).forEach((b, k) => { const D2 = Math.max(1, q.b - q.a), st = (q.a + b.t0 * D2) / 30, en = (q.a + b.t1 * D2) / 30, on = q === sh && t >= st && t <= en, key = q.a + ':' + k; let ev = W.ev[key];
        if (on && ev === undefined) { try { ev = makeEvent(W.s, W.ground, { ...b, ax: W.stage[0] + b.at[0], az: W.stage[1] + b.at[1] }, makeProp); } catch (e) { err('background ' + b.kind + ': ' + e.message); ev = null; } W.ev[key] = ev; } if (ev) { ev.show(on); if (on) ev.update(t - st); } });
    }, cam: f => { ensure(W); const sh = W.shots.find(q => f >= q.a && f < q.b) || W.shots.filter(q => q.a <= f).pop() || W.shots[0]; return camFor(W, sh, f); } };
  } return sets; };
export { build };
// each shot in the film: when it is drawn, which world. Neighbouring shots in different worlds dissolve into each other for 5 frames.
plan.shots.forEach((sh, i) => { sh.face ||= {}; sh.act ||= {}; sh.outfit ||= {}; sh.who = (sh.who && sh.who.length ? sh.who : [sh.speaker || Object.keys(cast)[0]]).slice(0, 4); });
// the director's beats: tidy them, and work out where everyone starts (where they stood at the end of the shot before, if it is the same place)
{ const last = {}; let pw = null;
  plan.shots.forEach(sh => { const w = wid(sh); sh.start = {}; for (const id of Object.keys(last)) if (!sh.who.includes(id) || pw !== w) delete last[id];
    sh.spawn = (Array.isArray(sh.spawn) ? sh.spawn : []).slice(0, 4).filter(q => q && typeof q.name === 'string').map(q => ({ name: q.name, at: rel(q.at, [2.6, .5]), ry: +q.ry || 0, k: Math.max(.2, Math.min(6, +q.k || 1)) }));
    sh.bg = (Array.isArray(sh.bg) ? sh.bg : []).slice(0, 4).filter(b => b && EVENT_KINDS.includes(b.kind)).map(b => ({ ...b, at: rel(b.at, ANCH.landmark ? [0, -4] : [0, -4]), t0: clamp01(+b.t0 || 0), t1: clamp01(b.t1 === undefined ? 1 : +b.t1) }));
    sh.fx = (Array.isArray(sh.fx) ? sh.fx : []).slice(0, 6).filter(e => e && typeof e.kind === 'string').map(e => ({ ...e, t: clamp01(+e.t || 0) }));
    for (const id of sh.who) { let st = last[id] || defaultSpot(sh, id), cur = st;
      if (sh.beats && Array.isArray(sh.beats[id]) && sh.beats[id].length) { const B = sh.beats[id] = sh.beats[id].filter(b => b && typeof b === 'object').slice(0, 6).map(b => ({ ...b }));
        if (B[0] && B[0].from) st = rel(B[0].from, st); cur = st;
        B.forEach(b => { b.t0 = clamp01(+b.t0 || 0); b.t1 = clamp01(b.t1 === undefined ? 1 : +b.t1); if (b.t1 <= b.t0) b.t1 = Math.min(1, b.t0 + .15); b.to = b.to ? rel(b.to, null) : null; }); B.sort((x, y) => x.t0 - y.t0);
        // a walk / run / sneak with no destination would march on the spot: send him across the stage
        B.forEach(b => { if (!b.to && ['walk', 'run', 'sneak', 'crawl', 'carry', 'march', 'dash'].includes(b.act)) { const dx = (b.act === 'run' || b.act === 'dash' ? 3 : 2.2), sgn = cur[0] > 0 ? -1 : 1; b.to = [Math.max(-3, Math.min(3, cur[0] + sgn * dx)), cur[1]]; } if (b.to) cur = b.to; }); } else if (sh.beats) delete sh.beats[id];
      sh.start[id] = st; last[id] = cur; }
    pw = w; }); }
let prev = null;
plan.shots.forEach(sh => { const W = wid(sh); if (prev && wid(prev) !== W) { prev.bb = sh.a + 5; } prev = sh; });
export const SHOTS_FOR = () => plan.shots.map(sh => ({ set: wid(sh), a: sh.a, b: sh.bb || sh.b }));
SHOTS.push(...plan.shots.map(sh => ({ set: wid(sh), a: sh.a, b: sh.bb || sh.b })));
