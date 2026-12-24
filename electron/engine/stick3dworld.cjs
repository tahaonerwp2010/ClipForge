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
  const objects = (ob.match(/^  (\w+): `/gm) || []).map(x => x.trim().split(':')[0]);
  return { places: [...new Set(places)], objects };
}
const LIBPROPS = ['steam engine', 'coal wagon', 'box car', 'flat wagon', 'tank', 'biplane', 'pickup truck', 'soapbox racer', 'water tower', 'engine shed', 'train platform', 'barn', 'windmill', 'city building', 'wooden stage', 'signal', 'telegraph pole', 'sign board', 'fence', 'crate', 'barrel', 'hay bale', 'bucket', 'lantern', 'truck wheel', 'pumpkin', 'tree stump', 'sacks', 'log pile', 'chopping block', 'wheelbarrow', 'milk cans', 'apple basket', 'bottles', 'rope coil', 'sleepers', 'tool rack', 'beehives', 'mushrooms', 'broken cart', 'tent', 'poppies', 'washing line', 'flag', 'campfire', 'chicken', 'sheep', 'crooked cabin', 'old tree', 'landing stage', 'rowing boat', 'paper lantern', 'pine tree', 'leafy tree', 'sunflower', 'wheat', 'wild flowers', 'rocks'];

function prompt(S, inv) {
  const shots = S.shots.map((s, i) => `${i}: [set ${s.set}] ${String(s.text || '').slice(0, 220)}`).join('\n');
  const examples = ['lighthouse', 'house', 'palm'].map(n => `"${n}": ${JSON.stringify(read('objects.js').match(new RegExp('  ' + n + ': `([\\s\\S]*?)`,'))[1].replace(/\n\s+/g, ' '))}`).join('\n');
  return `You are the art director of a 3D cartoon-stickman video. Each shot of the script happens in a 3D place (a stage seen from the front, the camera looks along -z, the actors stand around x=0,z=0 and the middle x within 2.4 m and z from -3.6 to 4.2 must stay EMPTY). Choose for every shot the best place for what is SAID in that shot. Reuse a ready-made place whenever it fits; design a NEW place only when the script needs something the ready-made ones do not show (e.g. a lighthouse, a spaceship, a pyramid, a school, a bakery). Keep the same place for consecutive shots in the same location.

SHOTS:
${shots}

READY-MADE PLACES: ${inv.places.join(', ')}
READY-MADE OBJECTS (use as "obj:name" in props): ${inv.objects.join(', ')}
LIBRARY PROPS (use the name directly in props): ${LIBPROPS.join(', ')}

OUTPUT strict JSON: {"objects": {"name": "code", ...}, "places": {"new_place_id": {spec}, ...}, "shots": [{"i":0,"place":"id","time":"day|dawn|sunset|night","weather":"clear|rain|fog|snow"}, ... one per shot]}
- "place" is a ready-made id or a key of your "places".
- A place spec (all keys optional): {"base":"a ready-made place id to start from","time":"day|dawn|sunset|night","weather":"clear|rain|fog|snow","ground":"grass|lush|dry|autumn|sand|red|snow|dirt|rock|moss|lava|night|gravel|town|blossom","groundCols":["#hex",..up to 4],"amp":0-1 (bumpiness),"hill":30-120 (far hills),"cover":"flowers|wheat|sunflowers|pumpkins|reeds|tufts|sparse","trees":{"k":"leafy|autumn|blossom|snow|dead|moss|lime","n":0-100,"box":[x0,x1,z0,z1]},"pines":{"n":0-100,"box":[..],"cols":"pine|snow|dark"},"rocksN":0-80,"village":[-24,24,-24,20],"fence":[0,-9],"pennants":1,"fire":[x,z],"fly":1 (fireflies),"birds":1,"butter":1,"sea":1,"props":[["obj:lighthouse",8,-14,0,1],["barrel",3.4,-1.4,0.3,1]]}  props are [name, x, z, yaw, scale]. The video is a NARROW VERTICAL frame: at z=-8 only x between about -4 and 4 is visible, at z=-15 about -7..7, at z=-30 about -14..14. So put the main landmark roughly behind the actors (x -4..4, z -10..-25, scaled so it is big), and small props beside them (|x| 2.5-3.5, z -1..-5).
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
module.exports = { design, inventory };
