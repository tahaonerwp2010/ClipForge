// Writes the Town Story Engine staging (plan.json) for a finished Blocky story: one beat per shot, exact spoken text.
const AI = require('./ai.cjs');

const SETS = {
  school_front: 'outside a school, sidewalk, street, bus, arriving/leaving, any outdoor street scene (stage x -30..30, y -4..4)',
  school_hall: 'school hallway with lockers, classroom-like indoor place, library, office, shop, gym-ish indoor (x -50..50, y -5..5)',
  school_hall_night: 'the same hallway at night, spooky indoor, dark corridor (x -50..50, y -5..5)',
  cafeteria: 'cafeteria, restaurant, store, counter, food (x -14..14, y -3..4)',
  bedroom: "bedroom, mirror, alone at home inside (x -6..6, y -8..6)",
  dining_room: 'living room, kitchen, family dinner, house inside (x -10..10, y -2..6)',
  driveway: 'house front yard, driveway, suburb, farm-ish yard (x -8..8, y -20..20)',
  park: 'park, grass, picnic, beach-ish, forest-ish, outdoors for fun (x -20..20, y -3..8)',
  playground: 'playground, carnival-ish, swings, slide (x -20..20, y -3..8)',
  baseplate: 'open bright empty world: anything with no real place (desert, rooftop, mountain, arena, stadium, space) (x -20..20, y -20..20)',
  baseplate_night: 'open world at night, night street (x -20..20, y -20..20)',
  doctor_office: 'doctor office, hospital, lab, clinic (x -8..8, y -3..6)',
  city_street: 'downtown street, city road, skyscrapers, traffic (x -20..20, y -3..8)',
  supermarket: 'supermarket, grocery, shopping aisle (x -20..20, y -3..8)',
  gym: 'gym, workout, fitness, weights (x -20..20, y -3..8)',
  hospital: 'hospital ward, patient room, nurse (x -20..20, y -3..8)',
  bank: 'bank hall, heist, vault, money counter (x -20..20, y -3..8)',
  jail: 'jail cell, prison, bars, arrest (x -20..20, y -3..8)',
  courtroom: 'courtroom, judge, trial, lawyer (x -20..20, y -3..8)',
  lab: 'science lab, scientist, experiment, potions (x -20..20, y -3..8)',
  stadium: 'sports stadium, football pitch, match, crowd (x -20..20, y -3..8)',
  farm: 'farm, barn, cows, countryside (x -20..20, y -3..8)',
  volcano: 'volcano, lava, fire land, eruption (x -20..20, y -3..8)',
  underwater: 'underwater, ocean floor, reef, fish (x -20..20, y -3..8)',
  snow: 'snow, winter, mountains, ice (x -20..20, y -3..8)',
  bridge: 'bridge, river crossing, red bridge (x -20..20, y -3..8)',
  arena: 'fighting arena, colosseum, battle, tournament (x -20..20, y -3..8)',
  spaceship: 'spaceship inside, sci-fi control room, cockpit (x -20..20, y -3..8)',
  haunted: 'haunted house inside, ghost, creepy mansion (x -20..20, y -3..8)',
  circus: 'circus, big top, clown, carnival tent (x -20..20, y -3..8)',
  pirateship: 'pirate ship deck, sea voyage, treasure hunt (x -20..20, y -3..8)',
  trainstation: 'train station platform, railway, travel (x -20..20, y -3..8)',
  airport: 'airport terminal, check-in, flight (x -20..20, y -3..8)',
  library: 'library, books, reading, study (x -20..20, y -3..8)',
  kitchen: 'kitchen, cooking, chef, food prep (x -20..20, y -3..8)',
  policestation: 'police station, detective, officer desk (x -20..20, y -3..8)',
  village: 'village, small town, medieval houses (x -20..20, y -3..8)',
  swamp: 'swamp, bog, mud, spooky wetland (x -20..20, y -3..8)',
  forest: 'forest, woods, camping, hiking, jungle-ish (x -20..20, y -3..8)',
  beach: 'beach, sea shore, island, ship deck-ish, summer (x -20..20, y -6..8)',
  rooftop: 'city rooftop with skyline: chases, fights, night-city feeling (x -20..20, y -8..8)',
  castle: 'castle throne room, kingdom, king, knights (x -16..16, y -6..12)',
  shop: 'store, supermarket, bank, office, counter with shelves (x -16..16, y -4..10)',
  space: 'outer space platform with planets, alien world (x -16..16, y -16..16)',
  cave: 'dark cave, dungeon, mine, volcano, treasure (x -16..16, y -4..8)',
  desert: 'desert dunes, cactus, wild west (x -20..20, y -6..8)',
  graveyard: 'night graveyard, haunted, ghosts, zombies (x -20..20, y -3..8)',
  north_pole: 'snow, winter, christmas, workshop (x -20..20, y -6..6)',
};
const FALLBACK_SET = { street: 'city_street', bedroom: 'bedroom', livingroom: 'dining_room', kitchen: 'kitchen', classroom: 'school_hall', park: 'park', beach: 'beach', forest: 'forest', castle: 'castle', rooftop: 'rooftop', spooky: 'haunted', store: 'supermarket', office: 'shop', gym: 'gym', restaurant: 'cafeteria', library: 'library', lab: 'lab', bank: 'bank', jail: 'jail', hospital: 'hospital', stadium: 'stadium', farm: 'farm', mountain: 'snow', desert: 'desert', snow: 'snow', space: 'space', underwater: 'underwater', volcano: 'volcano', graveyard: 'graveyard', carnival: 'circus', ship: 'pirateship', cave: 'cave',
  bathroom: 'bedroom', garage: 'shop', basement: 'cave', attic: 'bedroom', nursery: 'bedroom', barbershop: 'shop', bakery: 'shop', pizzeria: 'cafeteria', cafe: 'cafeteria', cinema: 'haunted', stage: 'castle', mall: 'supermarket', supermarket: 'supermarket', pharmacy: 'hospital', police: 'policestation', firestation: 'policestation', courtroom: 'courtroom', tvstudio: 'shop', recording: 'shop', artstudio: 'shop', musicroom: 'school_hall', dojo: 'gym', boxing: 'gym', airplane: 'airport', train: 'trainstation', elevator: 'school_hall', hotel: 'castle', museum: 'castle', workshop: 'shop', toyroom: 'bedroom', hauntedhouse: 'haunted', dungeon: 'jail', wizardtower: 'castle', tavern: 'castle', igloo: 'snow', treehouse: 'forest', lockerroom: 'school_hall', laundromat: 'shop', airport: 'airport', trainstation: 'trainstation', subway: 'trainstation', bridge: 'bridge', harbor: 'pirateship', lighthouse: 'beach', ski: 'snow', jungle: 'forest', swamp: 'swamp', savanna: 'desert', zoo: 'park', pyramids: 'desert', westtown: 'desert', village: 'village', pirateisland: 'pirateship', rainstreet: 'city_street', highway: 'city_street', parking: 'city_street', schoolyard: 'school_front', playground: 'playground', soccer: 'stadium', basketball: 'stadium', skatepark: 'playground', pool: 'beach', campsite: 'forest', factory: 'lab', construction: 'baseplate', junkyard: 'baseplate', cliff: 'baseplate', waterfall: 'forest', moon: 'space', mars: 'desert', aliencity: 'space', candyland: 'playground', cloudland: 'baseplate', citynight: 'baseplate_night' };
const POSES = ['neutral', 'rest', 'point', 'both_arms_up', 'hands_on_head', 'hands_on_face', 'shrug', 'arms_crossed', 'hold_forward', 'cover', 'hips', 'facepalm', 'think', 'flex_r', 'flex_l', 'wave', 'tada'];
const STRIKES = ['punch', 'kick', 'slap', 'sword', 'slam', 'beam', 'tackle'];
const CHAN = /^(larm|rarm|torso|head)\.(swing|raise|twist|pitch|roll|nod|turn|tilt)$|^(arms)\.(swing|raise|twist)$/;
const LEGS = /^(lleg|rleg)\.(swing|raise|twist)$/;
const VERBS = ['strike', 'move', 'fly', 'land', 'sink', 'pop', 'walk', 'run', 'scurry', 'carry', 'fall', 'fall_back', 'drop', 'slide', 'backwards', 'get_up', 'help_up', 'jump', 'hop', 'pose', 'look', 'nod', 'shock', 'wave', 'point', 'face', 'turn', 'hide', 'show', 'sit', 'stand', 'sleep', 'eat', 'give', 'hug', 'high_five', 'hold', 'freeze'];
const FACES = ['happy', 'joy', 'grin', 'angry', 'furious', 'worried', 'shock', 'terror', 'scream', 'smug', 'evil', 'sus', 'confused', 'love', 'blushing', 'sad', 'cry', 'sob', 'pain', 'dizzy', 'blank', 'neutral'];
const MAIN_BY_GENDER = { m: ['red', 'theo', 'ben', 'kai', 'jax', 'milo', 'dex', 'remy'], f: ['mia', 'nora', 'zoe', 'lily', 'ivy', 'tess', 'skye', 'rosa'] };

function autoAvatar(c, i, taken) {
  const list = MAIN_BY_GENDER[c.gender === 'f' ? 'f' : 'm'];
  for (let k = 0; k < list.length; k++) { const a = list[(i + k) % list.length]; if (!taken.has(a)) return a; }
  return list[0];
}

function prompt(S, o, avatars, from, to, fixedCast, prevSet) {
  const sets = Object.entries(SETS).map(([k, v]) => `- ${k}: ${v}`).join('\n');
  const chars = S.order.map(id => `- ${id}: ${S.cast[id].name || id} (${S.cast[id].gender === 'f' ? 'girl/woman' : 'boy/man'})${S.cast[id].desc ? ' ' + S.cast[id].desc : ''}`).join('\n');
  const av = avatars.map(a => `${a.id} (${a.role})`).join(', ');
  const beats = S.shots.slice(from, to).map((s, k) => { const i = from + k; return `${i}. [${S.cast[s.speaker] ? s.speaker + ' speaks' : 'narrator'}; place hint: ${s.set}; cam: ${s.cam}] ${s.text}`; }).join('\n');
  return `You are the DIRECTOR of a Roblox-style 3D animated short (spring-physics animation, real avatars). A script is already written and voiced. Stage every line.
For EACH numbered line output one beat. The beat "text" must be the line EXACTLY as given.
CHARACTERS of the story (ids):
${chars}
${fixedCast ? 'Avatars are already chosen: ' + JSON.stringify(fixedCast) + ' (output the same "cast"). The previous line took place in set "' + prevSet + '".' : 'Pick one avatar for each character from: ' + av + '. Use kids for kids, adults for adults, keep one avatar per character and never reuse an avatar. Output "cast": {"<character id>": "<avatar>"}.'} Use the character ids as the names in "place"/"do".
SETS (choose the one that fits the place of the line; keep the same set for consecutive lines of one place; "place hint" is only a hint):
${sets}
COORDINATES: studs. Actors stand near x 0; the camera looks from +y toward -y; "yaw" 0 faces the camera, 90 faces left-to-right (+x), -90 faces -x. Keep everyone inside the set's stage and at least 3 studs apart. In school_front use y between -3 and 3. Conversation partners at x -2.5 and 2.5 with yaw 60 / -60 face each other.
BEAT FORMAT: {"text": "<exact line>", "set": "<set>", "place": {"<id>": [x, y, yaw]}, "do": [{"who":"<id>","do":"<verb>","to":[x,y],"at":"w0"}], "shots": [optional], "life": [walkers, idle groups]}
"at": "wN" = the moment the N-th word of the line (0-based) is spoken, "wN+0.3" offsets, or seconds from the start of the line.
VERBS: ${VERBS.join(', ')}. walk/run/scurry/carry need "to":[x,y]; fall needs nothing (the IMPACT lands at "at", use it for shock/comedy: put "face":"shock" 0.3 s before); face needs "face" one of ${FACES.join(', ')}; point needs "xy":[x,y]; turn needs "yaw"; look needs "turn" (degrees) or "nod"; wave "side"; sit "on" ("floor","bench1" in park); hold "item" (controller, mug, knife, soda, toothbrush, ticket, remote, cookie, pizza_slice, homework, tray); give "to" + "item"; hug "to"; high_five "to"; jump "dx","dy","height"; fall_back; get_up; help_up "target".
POSES (verb "pose", "pose": name, optional "face"): ${POSES.join(', ')}. Use poses for reactions: hands_on_head or hands_on_face = shock, facepalm = embarrassed, shrug = confused, arms_crossed = annoyed/smug, both_arms_up/tada = victory, cover = scared, flex_r = strong, think = thinking, hips = confident. fly needs "h" (height 1-8), land lands again; sink needs "to" (depth in studs) for sinking into the ground; pop makes a character burst out of the floor.
FIGHTS AND ACTION: verb "strike": {"who":"a","do":"strike","to":"b","kind":"punch","at":"w3"}; kind is one of ${STRIKES.join(', ')} (beam = energy blast from a distance, slam = both fists down, sword = overhead chop). The attacker winds up, hits, and the target reacts (light kinds stagger, kick/sword/slam/beam/tackle knock the target down and back). For a fight put the two fighters 3 studs apart facing each other (place a: [-1.6,0,90], b: [1.6,0,-90]) and chain strikes with different "at" times, 0.6+ s apart; the winner gets "pose": "tada" or flex_r at the end. Show the loser with face "dizzy" or "cry".
CUSTOM ACTING: verb "move": {"who":"a","do":"move","keys":[{"dt":0,"pose":{"rarm.swing":160,"torso.pitch":-10},"dur":0.1,"face":"evil"},{"dt":0.5,"pose":"neutral"}]}; channels: larm|rarm . swing (0 down, 90 forward, 180 up) | raise | twist, torso . pitch | roll | twist, head . nod | turn | tilt (degrees); legs via "legs":{"rleg.swing":60}. Use it for anything the named verbs cannot do (dancing, casting a spell, flying pose, praying).
${o && o.aiBuild === false ? '' : `READY-MADE THINGS: for these just write {"lib":"name","pos":[x,y,0],"yaw":0,"scale":1,"path":[...],"show":"w5"} (same keys as below, no parts needed): ${require('./townrecipes.cjs').names().join(', ')}. Prefer them when one fits.
CUSTOM THINGS (when a line needs an object, monster, vehicle or creature that is not a character: dragon, tank, rocket, treasure chest, giant robot...): add to the beat "props": [{"recipe":{"name":"dragon","parts":[{"s":"box","pos":[0,0,1.6],"size":[2.4,5,2.2],"color":"#2f9e44"},{"s":"sphere","pos":[0,3.2,2.6],"r":1.1,"color":"#37b24d"},{"s":"cone","pos":[-0.5,3.9,3.9],"r":0.25,"h":1,"color":"#fff3bf"},{"s":"box","pos":[-2.8,0,3.2],"size":[3.2,0.2,2.4],"color":"#f08c00","rot":[0,0,20]}]},"pos":[x,y,0],"yaw":0,"scale":1,"path":[[0,x0,y0,0,0],[3,x1,y1,0,0]],"show":"w5"}]. Build it from 6-30 simple solids (s = box with "size", cyl/cone with "r","h", sphere with "r", all with "pos":[x,y,z] relative to the thing's base, optional "rot":[deg,deg,deg], "emit":1 for glowing parts), blocky Roblox style with bright colours, eyes/teeth/details as small parts, about 3-8 studs big (characters are 5 studs tall). "path" keys are [seconds or "wN", x, y, yaw, z]; the thing faces +y at yaw 0.`}
FACES: ${FACES.join(', ')} (terror/scream = big fear, sus = suspicious, evil = villain, grin = cheeky, cry/sob = crying).
DIRECTING CRAFT (from real viral Roblox shorts):
- FREEZE / PAUSE GAG: when a line says someone is paused, frozen, stopped in time or turned into a statue, use {"who":"<the frozen one>","do":"freeze","face":"shock","at":"<word of the clap/snap/magic>"}: on that exact word the screen flashes with a ding and that character stops dead in the middle of what they were doing while everyone else keeps moving. Make the frozen one do something big just before (run, jump, talk) so the stop is funny. Do not use freeze for normal reactions.
- ALWAYS ALIVE: nobody just stands; every visible character has an action or a face change in each beat (only a frozen one is allowed to be dead still). The person the line is about is in the beat and faces the camera side.
- SHOW IT, THEN TOP IT: first the viewer must see exactly what the line says, then push it further (bigger, funnier, stranger). A big thing is shown big; a scary thing makes everybody react.
- REACTIONS: after every big event, the other characters react differently (one screams, one freezes, one keeps calm) a moment after, not at the same time.
- Everyone has an attitude: use the faces as personality (smug rival, worried friend). Do not use shock faces on everything: save shock/terror/scream for the real turning points.
- Characters face each other when they talk (yaw so each looks at the other), never both staring at the camera. Put the speaker slightly nearer the camera.
- One strong idea per beat. Few places, revisited. No random dancing or empty effects.
- Stay in the story: never add events that are not in the line.
RULES: Every line must SHOW what it says: the action in the line happens on screen at the right word (someone says the line -> speaker gets a face + gesture; someone runs -> run; someone gets scared -> face scared/shock + step backwards; someone falls -> fall). Give every character that matters an expression change ("face") and at least one action in most beats. Never leave a beat as a static line-up. Keep action chains short and physical. The FIRST beat must start with big motion at "w0" (run, fall, jump, crowd). Use "life":[2,1] for extras outdoors in school_front/park/school_hall; [0,0] indoors alone, at night or in bedroom. Do not use "shots" unless needed: the engine cuts automatically every 2 seconds. Do not invent props or verbs. Characters that are not in the beat must not appear in "place".
EXAMPLE (2 beats): {"cast":{"a":"red","b":"mia"},"beats":[{"text":"In this town, every time someone says your name, you fall over.","set":"school_front","place":{"a":[-10,0.5,-90],"b":[8,-1.5,90]},"do":[{"who":"a","do":"run","to":[0,0.5],"at":0},{"who":"b","do":"wave","at":"w5"},{"who":"a","do":"face","face":"shock","at":"w8"},{"who":"a","do":"fall","at":"w10"}],"life":[2,1]},{"text":"Leo hated his name.","set":"school_front","place":{"a":[0,0.5,0]},"do":[{"who":"a","do":"get_up","at":0},{"who":"a","do":"face","face":"angry","at":"w1"}],"life":[2,1]}]}
LINES:
${beats}
Return ONLY JSON: {"cast": {...}, "beats": [one per line, same order, ${to - from} beats]}.`;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
function cleanProp(pr) {                      // an AI-drawn thing: a short list of solids, every number clamped
  let rc = pr && pr.recipe;
  const want = pr && (pr.lib || (typeof rc === 'string' ? rc : (rc && !Array.isArray(rc.parts) ? rc.name : null)));
  if (want) { const f = require('./townrecipes.cjs').find(want); if (f) rc = { name: f.name, parts: f.parts }; }   // ready-made library thing
  if (!rc || typeof rc !== 'object' || !Array.isArray(rc.parts)) return null;
  const parts = rc.parts.slice(0, 48).map(q => {
    if (!q) return null; const sh = ['box', 'cyl', 'cone', 'sphere'].includes(q.s) ? q.s : 'box'; const c = v => Math.max(-30, Math.min(30, num(v, 0)));
    const pos = Array.isArray(q.pos) ? [c(q.pos[0]), c(q.pos[1]), c(q.pos[2])] : [0, 0, 0];
    const o2 = { s: sh, pos, color: HEX.test(q.color) ? q.color : '#a3a2a5' };
    if (sh === 'box') { const z = Array.isArray(q.size) ? q.size : [1, 1, 1]; o2.size = [0, 1, 2].map(i => Math.max(0.05, Math.min(30, num(z[i], 1)))); }
    else { o2.r = Math.max(0.05, Math.min(15, num(q.r, 0.5))); o2.h = Math.max(0.05, Math.min(30, num(q.h, 1))); }
    if (Array.isArray(q.rot)) o2.rot = [0, 1, 2].map(i => Math.max(-360, Math.min(360, num(q.rot[i], 0))));
    if (q.emit) o2.emit = 1.5;
    return o2;
  }).filter(Boolean);
  if (parts.length < 2) return null;
  const out = { recipe: { name: String(rc.name || 'thing').slice(0, 24), parts }, pos: Array.isArray(pr.pos) ? [Math.max(-28, Math.min(28, num(pr.pos[0], 0))), Math.max(-28, Math.min(28, num(pr.pos[1], -4))), Math.max(0, Math.min(20, num(pr.pos[2], 0)))] : [0, -4, 0], yaw: num(pr.yaw, 0), scale: Math.max(0.2, Math.min(4, num(pr.scale, 1))) };
  if (Array.isArray(pr.path)) out.path = pr.path.slice(0, 8).filter(k => Array.isArray(k) && k.length >= 4).map(k => [typeof k[0] === 'string' ? k[0] : num(k[0], 0), num(k[1], 0), num(k[2], 0), num(k[3], 0)].concat(k.length > 4 ? [Math.max(0, Math.min(20, num(k[4], 0)))] : []));
  if (pr.show !== undefined) out.show = pr.show; if (pr.hide !== undefined) out.hide = pr.hide;
  return out;
}
function num(v, d) { v = +v; return Number.isFinite(v) ? v : d; }

function sanitize(raw, S, avatarIds, o) {
  const ids = new Set(S.order), taken = new Set(), cast = {};
  S.order.forEach((id, i) => { let a = raw && raw.cast && raw.cast[id]; if (!avatarIds.has(a) || taken.has(a)) a = autoAvatar(S.cast[id], i, taken); taken.add(a); cast[id] = a; });
  const inb = raw && Array.isArray(raw.beats) ? raw.beats : [];
  let lastSet = 'school_front';
  const beats = S.shots.map((s, i) => {
    const b = inb[i] || {};
    let set = SETS[b.set] ? b.set : (FALLBACK_SET[s.set] || lastSet); lastSet = set;
    const place = {};
    for (const [k, v] of Object.entries(b.place || {})) if (ids.has(k) && Array.isArray(v)) place[k] = [Math.max(-28, Math.min(28, num(v[0], 0))), num(v[1], 0.5), num(v[2], 0)];
    // everybody who talks or acts is on screen
    const want = new Set((b.do || []).map(d => d && d.who).filter(w => ids.has(w))); if (ids.has(s.speaker)) want.add(s.speaker);
    if (!Object.keys(place).length && !want.size) want.add(S.order[0]);
    let n = 0; for (const w of want) if (!place[w]) { place[w] = [(n % 2 ? 2.5 : -2.5) + 0, 0.5, n % 2 ? -60 : 60]; n++; }
    const dos = []; const strikes = [];
    for (const d of (b.do || [])) {
      if (!d || !ids.has(d.who) || !VERBS.includes(d.do)) continue;
      if (!place[d.who]) place[d.who] = [0, 0.5, 0];
      const e = Object.assign({}, d);
      if (['walk', 'run', 'scurry', 'carry'].includes(e.do)) { if (!Array.isArray(e.to)) continue; e.to = [Math.max(-28, Math.min(28, num(e.to[0], 0))), num(e.to[1], 0.5)]; }
      if (e.do === 'point' && !Array.isArray(e.xy)) continue;
      if (['give', 'hug', 'high_five'].includes(e.do) && !ids.has(e.to)) continue;
      if (e.do === 'help_up' && !ids.has(e.target)) continue;
      if (e.do === 'face' && !FACES.includes(e.face)) e.face = 'happy';
      if (e.do === 'pose') { if (!POSES.includes(e.pose)) e.pose = 'shrug'; if (e.face && !FACES.includes(e.face)) delete e.face; }
      if (e.do === 'strike') { if (!ids.has(e.to) || e.to === e.who) continue; if (!STRIKES.includes(e.kind)) e.kind = 'punch'; strikes.push(e); }
      if (e.do === 'move') { const ks = (Array.isArray(e.keys) ? e.keys : []).slice(0, 10).map(k => { if (!k) return null; const o2 = { dt: Math.max(0, Math.min(4, num(k.dt, 0))), dur: Math.max(0.04, Math.min(1, num(k.dur, 0.12))) }; if (typeof k.pose === 'string' && POSES.includes(k.pose)) o2.pose = k.pose; else if (k.pose && typeof k.pose === 'object') { o2.pose = {}; for (const [c, v] of Object.entries(k.pose)) if (CHAN.test(c) && Number.isFinite(+v)) o2.pose[c] = Math.max(-200, Math.min(200, +v)); if (!Object.keys(o2.pose).length) delete o2.pose; } if (k.face && FACES.includes(k.face)) o2.face = k.face; if (k.legs && typeof k.legs === 'object') { o2.legs = {}; for (const [c, v] of Object.entries(k.legs)) if (LEGS.test(c) && Number.isFinite(+v)) o2.legs[c] = Math.max(-120, Math.min(120, +v)); } return o2; }).filter(Boolean); if (!ks.length) continue; e.keys = ks; }
      if (e.do === 'fly') e.h = Math.max(1, Math.min(8, num(e.h, 4)));
      if (e.at === undefined) e.at = 0;
      dos.push(e);
    }
    if (!dos.length) { // no usable staging: the speaker reacts to the line so nothing is a statue
      const who = ids.has(s.speaker) ? s.speaker : Object.keys(place)[0]; if (!place[who]) place[who] = [0, 0.5, 0];
      const face = /!/.test(s.text) ? 'shock' : /\?/.test(s.text) ? 'confused' : 'happy';
      dos.push({ who, do: 'face', face, at: 0 });
      if (i === 0) dos.push({ who, do: 'run', to: [0, 0.5], at: 0 }); else dos.push({ who, do: /!/.test(s.text) ? 'jump' : 'nod', at: 'w1', dx: 0, dy: 0, height: 1.2 });
    }
    const out = { text: s.text, set, place, do: dos };
    if (strikes.length) {                      // fighters face each other close together; camera watches from the side
      const pair = new Set(); strikes.forEach(k => { pair.add(k.who); pair.add(k.to); });
      const arr = [...pair]; const a0 = strikes[0].who, b0 = strikes[0].to;
      const px = place[a0] ? place[a0][0] : -1.6, qx = place[b0] ? place[b0][0] : 1.6;
      if (Math.abs(px - qx) > 4 || Math.abs(px - qx) < 1) { place[a0] = [-1.6, 0, 90]; place[b0] = [1.6, 0, -90]; }
      for (const w of arr) if (!place[w]) place[w] = [0, 0, 0];
      out.shots = [{ at: 0, on: [a0, b0], size: 'wide', az: 90 }];
      strikes.forEach((k, j) => out.shots.push({ at: k.at === undefined ? 0 : k.at, on: [k.who, k.to], size: 'medium', az: j % 2 ? 80 : -80 }));
    }
    const rawProps = (Array.isArray(b.props) ? b.props.slice(0, 3) : []).filter(pr => !(o && o.aiBuild === false) || (pr && (pr.lib || typeof pr.recipe === 'string')));   // library things are always allowed
    const props = rawProps.map(pr => cleanProp(pr)).filter(Boolean);
    if (props.length) out.props = props;
    if (Array.isArray(b.life)) out.life = [Math.max(0, Math.min(5, num(b.life[0], 0))), Math.max(0, Math.min(3, num(b.life[1], 0)))];
    else if (['school_front', 'park', 'school_hall'].includes(set)) out.life = [2, 1];
    return out;
  });
  return { cast, beats };
}

async function planTown({ gemini, S, o, avatars, log }) {
  const avIds = new Set(avatars.map(a => a.id));
  const raw = { cast: null, beats: [] }; const CH = 12;
  for (let from = 0; from < S.shots.length; from += CH) {
    const to = Math.min(S.shots.length, from + CH);
    let part = null;
    for (let tr = 0; tr < 2 && !part; tr++) {
      try { const r = await AI.generate(gemini, { prompt: prompt(S, o, avatars, from, to, raw.cast, raw.beats.length ? (raw.beats[raw.beats.length - 1] || {}).set : null), json: true, timeoutMs: 150000 }); part = AI.parseJson(r.text); if (!part || !Array.isArray(part.beats)) part = null; }
      catch (e) { log && log('The animation director could not be reached (' + String(e.message || e).slice(0, 120) + ').'); if (/No AI key/i.test(String(e.message))) break; }
    }
    if (part && !raw.cast && part.cast) raw.cast = part.cast;
    for (let k = 0; k < to - from; k++) raw.beats.push(part && part.beats[k] ? part.beats[k] : null);
  }
  return sanitize(raw, S, avIds, o);
}

// Our word timings -> the engine's timings.json (words in spoken order)
function timings(S, words, total) {
  const w = [], t = [];
  for (const x of words) { const s = String(x.w || '').trim(); if (!s) continue; w.push(s); t.push([+x.t0, +(x.t1 || x.t0 + 0.2)]); }
  return { words: w, times: t, duration: total };
}
module.exports = { planTown, sanitize, timings, SETS };
