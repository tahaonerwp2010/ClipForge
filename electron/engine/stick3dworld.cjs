'use strict';
// "World designer" for the 3D Stickman engine: the AI reads the script and, shot by shot, picks a ready-made place or DESIGNS a new one (a place recipe and, when the story needs
// something we do not have, the 3D code of new objects). Every custom thing is test-drawn first; what fails is sent back to the AI with the error (2 tries), then dropped.
const fs = require('fs');
const path = require('path');
const AI = require('./ai.cjs');
const SRC = path.join(__dirname, 'stick3d', 'src');

const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
function inventory() {
  const pl = read('places.js'), ob = read('objects.js');
  const places = ['camp', 'lake', 'farm', 'lake_dawn', 'lake_night', 'lake_fog', 'lake_rain', ...(pl.match(/^  (\w+): \{ /gm) || []).map(x => x.trim().split(':')[0])];
  const objects = [...(ob.match(/^  (\w+): `/gm) || []).map(x => x.trim().split(':')[0]), ...(ob.match(/^BUILTIN\.(\w+) =/gm) || []).map(x => x.slice(8).split(' ')[0])];
  return { places: [...new Set(places)], objects };
}
const LIBPROPS = ['steam engine', 'coal wagon', 'box car', 'flat wagon', 'tank', 'biplane', 'pickup truck', 'soapbox racer', 'water tower', 'engine shed', 'train platform', 'barn', 'windmill', 'city building', 'wooden stage', 'signal', 'telegraph pole', 'sign board', 'fence', 'crate', 'barrel', 'hay bale', 'bucket', 'lantern', 'truck wheel', 'pumpkin', 'tree stump', 'sacks', 'log pile', 'chopping block', 'wheelbarrow', 'milk cans', 'apple basket', 'bottles', 'rope coil', 'sleepers', 'tool rack', 'beehives', 'mushrooms', 'broken cart', 'tent', 'poppies', 'washing line', 'flag', 'campfire', 'chicken', 'sheep', 'crooked cabin', 'old tree', 'landing stage', 'rowing boat', 'paper lantern', 'pine tree', 'leafy tree', 'sunflower', 'wheat', 'wild flowers', 'rocks'];

function prompt(S, inv) {
  const shots = S.shots.map((s, i) => `${i}: [set ${s.set}] ${String(s.text || '').slice(0, 220)}`).join('\n');
  const examples = ['lighthouse', 'house', 'palm'].map(n => `"${n}": ${JSON.stringify(read('objects.js').match(new RegExp('  ' + n + ': `([\\s\\S]*?)`,'))[1].replace(/\n\s+/g, ' '))}`).join('\n');
  return `You are the art director of a 3D cartoon-stickman video. Each shot of the script happens in a 3D place (a stage seen from the front, the camera looks along -z, the actors stand around x=0,z=0 and the middle x within 2.4 m and z from -3.6 to 4.2 must stay EMPTY). Choose for every shot the best place for what is SAID in that shot. Reuse a ready-made place whenever it fits; design a NEW place only when the script needs something the ready-made ones do not show (e.g. a lighthouse, a spaceship, a pyramid, a school, a bakery). Keep the same place for consecutive shots in the same location.

HOUSE LOOK (measured from a top stickman channel; every place and object you design must follow it): chunky simple toon shapes with saturated colours (never grey or muddy); a clear warm key light and cool blue/violet shadows; the mood follows the story (day -> golden hour -> night blue for the explanation/twist); leave free ground in the middle for the actors and fill the sides and the far part with story props so no frame looks empty; every thing the script names must exist and read at once as that thing (a UFO looks like a saucer with a dome and lights, a chest has a rounded lid and gold lock); things that fly (UFO, plane, balloon) are NOT put on the ground.

SHOTS:
${shots}

READY-MADE PLACES: ${inv.places.join(', ')}
READY-MADE OBJECTS (use as "obj:name" in props): ${inv.objects.join(', ')}
LIBRARY PROPS (use the name directly in props): ${LIBPROPS.join(', ')}

OUTPUT strict JSON: {"objects": {"name": "code", ...}, "places": {"new_place_id": {spec}, ...}, "shots": [{"i":0,"place":"id","time":"day|dawn|sunset|night","weather":"clear|rain|fog|snow"}, ... one per shot]}
- "place" is a ready-made id or a key of your "places".
- A place spec (all keys optional): {"base":"a ready-made place id to start from","time":"day|dawn|sunset|night","weather":"clear|rain|fog|snow","ground":"grass|lush|dry|autumn|sand|red|snow|dirt|rock|moss|lava|night|gravel|town|blossom","groundCols":["#hex",..up to 4],"amp":0-1 (bumpiness),"hill":30-120 (far hills),"cover":"flowers|wheat|sunflowers|pumpkins|reeds|tufts|sparse","trees":{"k":"leafy|autumn|blossom|snow|dead|moss|lime","n":0-100,"box":[x0,x1,z0,z1]},"pines":{"n":0-100,"box":[..],"cols":"pine|snow|dark"},"rocksN":0-80,"village":[-24,24,-24,20],"fence":[0,-9],"pennants":1,"fire":[x,z],"fly":1 (fireflies),"life":[{"kind":"walkers|vehicle|train|flyer|wander|fall|tumbleweed|ghosts|bats|balloons","name":"pickup truck|biplane|sheep|chicken...","n":4,"shape":"leaf|dot","cols":["#hex"],"speed":1}] (living background: walkers = people walking in the distance, vehicle/train/flyer cross the scene, wander = animals, fall = falling leaves/petals/snow),"birds":1,"butter":1,"sea":1,"props":[["obj:lighthouse",8,-14,0,1],["barrel",3.4,-1.4,0.3,1]]}  props are [name, x, z, yaw, scale]. The video is a NARROW VERTICAL frame: at z=-8 only x between about -4 and 4 is visible, at z=-15 about -7..7, at z=-30 about -14..14. So put the main landmark roughly behind the actors (x -4..4, z -10..-25, scaled so it is big), and small props beside them (|x| 2.5-3.5, z -1..-5).
- "objects": only when a needed thing is not in the READY-MADE OBJECTS or LIBRARY. Each is the BODY of a JavaScript function that returns a group, built ONLY from these helpers (already in scope): box(w,h,d,color,x,y,z,opt) cyl(rTop,rBottom,h,color,x,y,z,opt) cone(r,h,color,x,y,z,opt) sph(r,color,x,y,z,opt) tor(r,tube,color,x,y,z,opt) group(...parts) move(obj,x,y,z,yaw,scale) light(color,intensity,distance,x,y,z) ring(n,(i,angle)=>part) rnd(seed). y is the BOTTOM of the part, the object stands on y=0 at the origin, real size in metres, colours are "#rrggbb". opt: {emit:glow 0-2, rx,ry,rz rotation, sx,sy,sz stretch, seg:detail, metal, rough}. No loops with while, no other globals, no imports, under 25 lines, make it recognisable (windows, doors, roofs, colours). Examples:
${examples}
- At most 6 new places and 8 new objects. Plain JSON only.`;
}

const clean = (raw, inv) => {
  const out = { custom: { objects: {}, places: {} }, shots: {} };
  if (!raw || typeof raw !== 'object') return null;
  const id = s => String(s || '').toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 32);
  for (const [k, v] of Object.entries(raw.objects || {})) if (typeof v === 'string' && v.length < 9000 && Object.keys(out.custom.objects).length < 10) out.custom.objects[id(k)] = v;
  for (const [k, v] of Object.entries(raw.places || {})) if (v && typeof v === 'object' && Object.keys(out.custom.places).length < 8) out.custom.places[id(k)] = v;
  for (const q of Array.isArray(raw.shots) ? raw.shots : []) {
    const i = +q.i, pid = id(q.place); if (!Number.isInteger(i) || i < 0) continue;
    if (!inv.places.includes(pid) && !out.custom.places[pid]) continue;
    out.shots[i] = { place: pid, time: ['day', 'dawn', 'sunset', 'night'].includes(q.time) ? q.time : 'auto', weather: ['clear', 'rain', 'fog', 'snow'].includes(q.weather) ? q.weather : 'auto' };
  }
  return out;
};

/** returns { custom, shots:{index:{place,time,weather}} } or null (then the fixed place table is used). check(custom) -> { placeId: [errors] , '*obj name': ...} */
async function design({ gemini, S, log = () => {}, check }) {
  if (!AI.ready(gemini) || !S.shots.length) return null;
  const inv = inventory(); let res = null;
  try {
    const r = await AI.generate(gemini, { prompt: prompt(S, inv), json: true, timeoutMs: 150000 });
    res = clean(AI.parseJson(r.text), inv);
  } catch (e) { log('The AI could not design places (' + String(e.message || e).slice(0, 120) + '), using the ready-made ones.'); return null; }
  if (!res) return null;
  const nP = Object.keys(res.custom.places).length, nO = Object.keys(res.custom.objects).length;
  log(`Story design: ${Object.keys(res.shots).length} shots placed, ${nP} new place${nP === 1 ? '' : 's'}, ${nO} new object${nO === 1 ? '' : 's'}`);
  if (check && (nP || nO)) {
    for (let round = 0; round < 3; round++) {
      let bad; try { bad = await check(res.custom); } catch (e) { bad = null; log('Test drawing failed (' + String(e.message || e).slice(0, 100) + '); using only ready-made places.'); res.custom = { objects: {}, places: {} }; break; }
      const names = Object.keys(bad || {}); if (!names.length) break;
      if (round === 2) { // give up on what still fails
        for (const n of names) { if (n.startsWith('obj:')) delete res.custom.objects[n.slice(4)]; else delete res.custom.places[n]; }
        log('Some designs could not be fixed and were replaced by ready-made ones: ' + names.join(', ')); break;
      }
      log('Fixing ' + names.length + ' design' + (names.length > 1 ? 's' : '') + ' (try ' + (round + 1) + ')');
      try {
        const fix = `Some of your designs failed when drawn. Fix ONLY these and return strict JSON {"objects":{...},"places":{...}} with the corrected versions (same ids).\nERRORS:\n${names.map(n => `${n}: ${bad[n].join(' | ')}`).join('\n')}\nYOUR PREVIOUS DESIGNS:\n${JSON.stringify({ objects: Object.fromEntries(Object.entries(res.custom.objects)), places: res.custom.places })}\nRules: objects are function bodies using only box, cyl, cone, sph, tor, group, move, light, ring, rnd and returning a group; props are [name,x,z,yaw,scale] with names from: ${inv.objects.map(o => 'obj:' + o).join(', ')}, ${LIBPROPS.join(', ')} or your own "obj:" objects.`;
        const r = await AI.generate(gemini, { prompt: fix, json: true, timeoutMs: 120000 }), j = AI.parseJson(r.text) || {};
        for (const [k, v] of Object.entries(j.objects || {})) if (typeof v === 'string' && v.length < 9000) res.custom.objects[k.toLowerCase().replace(/[^a-z0-9_]/g, '_')] = v;
        for (const [k, v] of Object.entries(j.places || {})) if (v && typeof v === 'object') res.custom.places[k.toLowerCase().replace(/[^a-z0-9_]/g, '_')] = v;
      } catch (e) { for (const n of names) { if (n.startsWith('obj:')) delete res.custom.objects[n.slice(4)]; else delete res.custom.places[n]; } break; }
    }
  }
  // shots that point to a dropped place fall back to the fixed table
  for (const [i, v] of Object.entries(res.shots)) if (!inv.places.includes(v.place) && !res.custom.places[v.place]) delete res.shots[i];
  return res;
}

const ACT_LIST = 'idle, talk, walk, run, sneak, crawl, wave, wave_big, point, shrug, cheer, celebrate, clap, think, facepalm, angry, scared, panic, shiver, cry, sad, laugh, tired, meditate, pray, punch, kick, flex, slash, sword, shoot, throw, salute, bow, hug, propose, dance, spin, guitar, sing, hit, dodge, fall, fall_back, die, faint, sleep, phone, selfie, read, write, shush, peek, eat, drink, carry, stretch, jump, whistle, open_chest, kneel, pick_up, climb, give, hold_up, look_around, nod, shake_head, rub_hands, wipe_brow, react_shock, discover, push, knock, lookup, sit, hold_cup';
const FX_LIST = ['confetti', 'sparkle', 'stars', 'hearts', 'pop', 'dust', 'snow', 'glow', 'smoke', 'splash', 'impact', 'notes', 'zzz', 'sweat', 'speed'];
const FACE_LIST = ['calm', 'smug', 'happy', 'laugh', 'grin', 'grit', 'shock', 'worry', 'mad', 'sad', 'dizzy'];
const ANCHORS = 'left, right, center, far, farleft, farright, near, offleft, offright, landmark, mid';

function directPrompt(S, from, to, placeOf, castInfo) {
  const lines = S.shots.map((s, i) => `${i}: [${placeOf(i)}] ${s.speaker ? '(' + s.speaker + ' speaks) ' : ''}${String(s.text || '').slice(0, 200)}`).join('\n');
  return `You are the animation director of a 3D cartoon-stickman short (like viral "Ricks Clips" videos). The script is a list of shots. Direct shots ${from} to ${to} (inclusive): for EVERY shot say exactly what each visible character DOES, so that every action written in the line is visibly performed (walking to a place, running, waving, opening a chest, saluting, shivering, dancing, finding something...), not just standing and talking. A character who is only mentioned by the line may be in the shot too.

CHARACTERS (id = name): ${castInfo}
ALL SHOTS (for context; the place is in brackets):
${lines}

STAGE: coordinates are metres relative to the stage centre where the actors stand: x -3..3 is on screen (negative = left), z 0 is the stage line, negative z goes away from the camera (z -8 is far), +2 is close to the camera. Anchors you may use instead of numbers: ${ANCHORS}. "offleft"/"offright" are just outside the screen (enter or leave the scene).
BEATS: each character gets 1-4 beats in a shot, times are fractions of the shot (t0 and t1 between 0 and 1): {"t0":0,"t1":0.4,"act":"stretch","face":"happy"}. A beat with "to" is a MOVEMENT (the character walks/runs from where they are to that place): {"t0":0.3,"t1":1,"act":"walk","to":"farright","gait":"walk|run|sneak|crawl","look":"left|right|camera"}. A movement beat may also have an upper-body act (walk + "wave", "whistle", "carry", "cheer", "drink"...). If a character starts the shot far from where they should be, give the FIRST beat a "from" anchor (e.g. enter from "offleft"). If nothing happens for a character, give an idle/talk beat. The speaker talks while acting.
ACTS: ${ACT_LIST}.
FACES: ${FACE_LIST.join(', ')} (the emotion of the beat).
EFFECTS (fx): {"t":0.5,"kind":"${FX_LIST.join('|')}","at":"<character id>|landmark|[x,z]","text":"! or ? (only for pop)"}: use confetti for joy/success/dancing, sparkle for treasure/magic/glowing things, pop with "!" for surprise/discovery and "?" for confusion, hearts for love, dust for running/landing/falling, snow for snow, glow for lights/lanterns/magic, smoke for fire/engines, splash for water, impact for a hit / crash / landing / punch (with shake), notes for singing/music, zzz for sleeping, sweat for nervous/scared/tired, speed for running or something very fast. 0-3 per shot, only where the line calls for it.
SPAWN: things that are needed in the shot but may not be in the place (a treasure chest, a map, a cup, a boat, a bus...): {"name":"obj:chest","at":[2.6,0.4],"ry":0,"k":1}. Names: "obj:" + ready-made (${require('./stick3dworld.cjs').inventory().objects.join(', ')}) or your own objects from the design step, or library names (barrel, crate, hay bale, bucket, lantern, campfire, sign board, flag, tent, rope coil, wheelbarrow, mushrooms...). Put spawned things beside the actors (|x| 2-3.5), never in the middle.
BACKGROUND EVENTS (bg): things that happen around the actors because of the line, only during that shot (repeat them in the next shot if they go on): {"kind":"...","at":"anchor or [x,z]","t0":0,"t1":1, ...options}. Kinds:
 fire (a fire starts/burns; "size" 1-3) | smoke (chimney/steam/smoke column) | explosion ("delay" seconds, "size"; also set the shot's "shake":1) | beam (a light/tractor/laser beam from the sky down onto "at", a spot or a character's place; "delay" seconds, "color") | lightning (storm; use with dark/rainy shots) | crowd ("mode":"gather" people run/walk to the spot and cheer | "flee" people run away in panic | "cheer" people stand and cheer; "n" 3-8, "at" where they gather) | walkers (people walking by, "n") | vehicle ("name":"pickup truck|obj:...", "speed", "dir":1|-1) | train | flyer ("name":"biplane|obj:ufo|obj:rocket...", flies across the sky) | wander (animals: "names":["sheep","chicken"]) | fall (falling "shape":"leaf|dot", "cols":["#hex"]) | ghosts | bats | balloons | tumbleweed | meteor (shooting star) | rainbow.
 Examples: "a fire starts" -> fire at [-2.6,-3]; "crowd cheers" -> crowd mode cheer; "an alien ship appears" -> flyer name obj:ufo; "people panic" -> crowd mode flee; "storm" -> lightning. A UFO that shoots a beam: flyer obj:ufo (t0 0,t1 1) + beam at the target's spot (delay 0.8) + explosion (delay 1.6) + the hit character gets act fall_back (t0 .6) and the shot has shake 1; use cam "low" so the sky is in view. A character blown back or knocked down: act fall_back. 0-3 per shot, always when the line describes something happening around the characters.
CUSTOM ACTS: if NONE of the listed ACTS fits what the line says (e.g. "he does a robot dance", "she shakes with laughter on the floor", "he pulls a rope"), invent one yourself. Put it in a top-level "customActs" object: {"robot_dance":{"loop":true,"keys":[{"t":0,"hands":[[-150,300],[150,200]],"lean":0,"tilt":0},{"t":0.4,"hands":[[-150,200],[150,300]],"lean":0.05,"tilt":0.1}]}}. t = seconds from the start of the beat (0-4, max 8 keys). hands = [left,right] [x,y] in px from the hip (x -260..260, y -50..450; y 300+ is above the head, 100 is at the waist, 0 below the hip); optional lean (-1.6..1.6 rad, negative = backwards), tilt (head), hipY (60..320, lower = crouching, 60 = lying down), feet [[x,y],[x,y]] (x -140..140, y 0..160 lifted). The engine blends between the keys. Then use the name as the "act" of a beat. Prefer listed ACTS when one fits.
HOUSE GRAMMAR (measured from a top channel; follow it): (1) Illustrate every sentence literally: the thing the line names must be on screen and DO something (a fire starts, a ship lands, a chest opens); props carry the joke. (2) Reactions land just BEFORE the word: put the reaction beat a little early (t0 a bit smaller than the moment). (3) When nothing happens for a character, hold still (idle) - no endless waving or hopping; extras only move on cue. (4) Camera: glide, never snap; slow push on holds; "punch" or shake on the key moment; "tilt" for something coming from the sky; wide shots when someone travels, medium for talking, close only for one reaction. (5) Big moments get 2-3 things at once: an action beat + an effect (impact/pop/sweat) + a background event + a camera move + shake. (6) A cause then its effect inside one shot: split the shot into beats (first half: cause, second half: reaction/fall).
CAMERA per shot: "cam": wide|medium|close|low|high|over|insert, "move": push|pull|pan|tilt (starts looking at the sky and glides down to the hero: UFO, plane, rocket, moon, lightning)|tiltup (hero up to the sky)|punch (a fast push-in on the key moment), "shake": 1 only for impacts or explosions. The screen is a tall phone frame, so the camera always stands back far enough to show every character from head to feet plus the props next to them: NEVER write a story that needs a face-only crop. Mix wide (people small in a big world, best when they travel or something huge appears) and medium for most shots, use close only for a reaction of ONE character (it still shows the whole body), insert for a small object next to a character. Neighbouring shots should not use the same size. Put every prop the line names near the characters (x between -2.5 and 2.5, z between -3 and 1) so it is on screen; only huge things (buildings, ships, towers) go far away.

Output strict JSON only: {"customActs":{},"shots":[{"i":${from},"who":["a"],"cam":"medium","move":"push","shake":0,"beats":{"a":[...]},"fx":[...],"spawn":[...],"bg":[...]}, ... one entry per shot ${from}-${to}]}`;
}

const num = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d;
function cleanActs(raw) {
  const acts = {};
  if (raw && raw.customActs && typeof raw.customActs === 'object') for (const [nm, a] of Object.entries(raw.customActs).slice(0, 8)) {
    const name = String(nm).toLowerCase().replace(/[^a-z_]/g, '').slice(0, 20); if (name.length < 3 || !a || !Array.isArray(a.keys)) continue;
    const pair = (v, lo, hi) => Array.isArray(v) && v.length === 2 && v.every(q => Array.isArray(q) && q.length === 2) ? v.map(q => [num(q[0], lo[0], hi[0], 0), num(q[1], lo[1], hi[1], 0)]) : null;
    const keys = a.keys.slice(0, 8).filter(k => k && typeof k === 'object').map(k => ({ t: num(k.t, 0, 8, 0), hands: pair(k.hands, [-260, -50], [260, 450]), feet: pair(k.feet, [-140, 0], [140, 160]), ...(k.lean !== undefined ? { lean: num(k.lean, -1.6, 1.6, 0) } : {}), ...(k.tilt !== undefined ? { tilt: num(k.tilt, -.6, .6, 0) } : {}), ...(k.hipY !== undefined ? { hipY: num(k.hipY, 60, 330, 318) } : {}) })).sort((x, y) => x.t - y.t);
    if (keys.length >= 2) acts[name] = { loop: !!a.loop, keys };
  }
  return acts;
}
function cleanDirection(raw, castIds) {
  const out = {};
  for (const q of Array.isArray(raw && raw.shots) ? raw.shots : []) {
    const i = +q.i; if (!Number.isInteger(i) || i < 0) continue;
    const who = (Array.isArray(q.who) ? q.who : []).filter(id => castIds.includes(id)).slice(0, 4); if (!who.length) continue;
    const beats = {};
    for (const id of who) { const B = (q.beats && q.beats[id]) || []; if (!Array.isArray(B)) continue; beats[id] = B.slice(0, 5).filter(b => b && typeof b === 'object').map(b => ({ t0: num(b.t0, 0, 1, 0), t1: num(b.t1, 0, 1, 1), act: String(b.act || 'idle').toLowerCase().replace(/[^a-z_]/g, '').slice(0, 20), ...(b.to !== undefined && b.to !== null ? { to: b.to } : {}), ...(b.from !== undefined && b.from !== null ? { from: b.from } : {}), ...(['walk', 'run', 'sneak', 'crawl'].includes(b.gait) ? { gait: b.gait } : {}), ...(FACE_LIST.includes(b.face) ? { face: b.face } : {}), ...(['left', 'right', 'camera'].includes(b.look) ? { look: b.look } : {}) })); }
    const fx = (Array.isArray(q.fx) ? q.fx : []).filter(e => e && FX_LIST.includes(e.kind)).slice(0, 4).map(e => ({ t: num(e.t, 0, 1, .5), kind: e.kind, at: e.at, ...(e.text ? { text: String(e.text).slice(0, 2) } : {}) }));
    const spawn = (Array.isArray(q.spawn) ? q.spawn : []).filter(e => e && typeof e.name === 'string' && e.name.length < 40).slice(0, 3).map(e => ({ name: e.name, at: e.at, ry: num(e.ry, -7, 7, 0), k: num(e.k, .2, 6, 1) }));
    const BGK = ['walkers', 'vehicle', 'train', 'flyer', 'wander', 'fall', 'tumbleweed', 'ghosts', 'bats', 'balloons', 'fire', 'explosion', 'beam', 'lightning', 'crowd', 'meteor', 'rainbow', 'smoke'];
    const bg = (Array.isArray(q.bg) ? q.bg : []).filter(b => b && BGK.includes(b.kind)).slice(0, 4).map(b => ({ kind: b.kind, at: b.at, t0: num(b.t0, 0, 1, 0), t1: num(b.t1, 0, 1, 1), ...(b.name ? { name: String(b.name).slice(0, 30) } : {}), ...(b.names ? { names: [].concat(b.names).map(x => String(x).slice(0, 20)).slice(0, 4) } : {}), ...(b.n ? { n: num(b.n, 1, 8, 4) } : {}), ...(['gather', 'flee', 'cheer'].includes(b.mode) ? { mode: b.mode } : {}), ...(b.size ? { size: num(b.size, .5, 4, 1.4) } : {}), ...(b.speed ? { speed: num(b.speed, .2, 12, 1) } : {}), ...(b.dir ? { dir: b.dir < 0 ? -1 : 1 } : {}), ...(b.delay ? { delay: num(b.delay, 0, 5, .3) } : {}), ...(b.shape ? { shape: String(b.shape).slice(0, 8) } : {}), ...(Array.isArray(b.cols) ? { cols: b.cols.filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 5) } : {}) }));
    out[i] = { who, beats, fx, spawn, bg, ...(['wide', 'medium', 'close', 'low', 'high', 'over', 'insert'].includes(q.cam) ? { cam: q.cam } : {}), ...(['push', 'pull', 'pan', 'tilt', 'tiltup', 'punch'].includes(q.move) ? { move: q.move } : {}), shake: q.shake ? 1 : 0 };
  }
  return out;
}

/** the AI directs what every character does in every shot. Returns { index: {who, beats, fx, spawn, cam, move, shake} } or null. */
async function direct({ gemini, S, cast, placeOf, log = () => {} }) {
  if (!AI.ready(gemini) || !S.shots.length) return null;
  const ids = Object.keys(cast), castInfo = ids.map(id => `${id} = ${(cast[id] && cast[id].name) || id}${cast[id] && cast[id].gender === 'f' ? ' (woman)' : ''}`).join(', '), out = {}, N = S.shots.length, B = 10;
  for (let from = 0; from < N; from += B) {
    const to = Math.min(N - 1, from + B - 1);
    for (let k = 0; k < 2; k++) {
      try { const r = await AI.generate(gemini, { prompt: directPrompt(S, from, to, placeOf, castInfo), json: true, timeoutMs: 170000 }); { const pj = AI.parseJson(r.text); Object.assign(out, cleanDirection(pj, ids)); const ca = cleanActs(pj); if (Object.keys(ca).length) out.__acts = Object.assign(out.__acts || {}, ca); } break; }
      catch (e) { if (k) log('Directing shots ' + from + '-' + to + ' failed (' + String(e.message || e).slice(0, 80) + '), using simple acting there.'); }
    }
  }
  const n = Object.keys(out).filter(k => k !== '__acts').length; if (!n) return null;
  log(`Directing: ${n} of ${N} shots acted out`);
  return out;
}

module.exports = { design, direct, inventory };
