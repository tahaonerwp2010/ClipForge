'use strict';
// "3D Stickman" render engine: clean 2D stickmen standing in real, detailed 3D places (from the stickman-3d-world kit, three.js). Every shot of the story becomes a scene
// (place + light + weather + who is there + what they do + camera), the pictures are drawn one by one in a hidden window and handed to ClipForge, which adds captions and sound.
const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');

const ROOT = path.join(__dirname, 'stick3d');
// story set (fast-mode names) -> 3D place. Every name has a place; unknown names fall back to a park by day.
const MAP = {
  street: 'town_square', rainstreet: 'rainy_city_edge', citynight: 'big_city', highway: 'highway', parking: 'gas_station', garage: 'junkyard', mall: 'market_square', store: 'market_square', supermarket: 'market_square', office: 'city_edge', bank: 'city_edge', hospital: 'city_edge', pharmacy: 'city_edge', police: 'city_edge', firestation: 'city_edge', courtroom: 'city_edge', hotel: 'city_edge', museum: 'city_edge', cinema: 'city_edge', tvstudio: 'city_edge', recording: 'city_edge', artstudio: 'city_edge', barbershop: 'city_edge', bakery: 'market_square', pizzeria: 'market_square', cafe: 'market_square', restaurant: 'market_square', laundromat: 'city_edge', workshop: 'lumber_yard', factory: 'construction', construction: 'construction', junkyard: 'junkyard', rooftop: 'big_city', elevator: 'city_edge',
  bedroom: 'park', livingroom: 'park', kitchen: 'park', bathroom: 'park', attic: 'hay_barn', basement: 'haunted_cabin', nursery: 'park', toyroom: 'park', classroom: 'park', musicroom: 'park', lockerroom: 'park', library: 'park', lab: 'construction', gym: 'park', dojo: 'cherry_blossom', boxing: 'park',
  park: 'park', zoo: 'park', playground: 'park', schoolyard: 'park', soccer: 'racetrack', basketball: 'racetrack', skatepark: 'racetrack', stadium: 'racetrack', carnival: 'funfair', circus: 'funfair', stage: 'festival', candyland: 'spring_garden', cloudland: 'dawn_meadow',
  farm: 'farm', village: 'medieval_village', tavern: 'medieval_village', castle: 'castle_grounds', wizardtower: 'castle_grounds', dungeon: 'haunted_cabin', jail: 'old_west', westtown: 'old_west', savanna: 'sunset_field', pyramids: 'pyramids', desert: 'desert', mars: 'alien_planet', aliencity: 'alien_planet', moon: 'moon_surface', space: 'moon_surface',
  forest: 'autumn_forest', jungle: 'rainy_forest', campsite: 'night_camp', treehouse: 'pine_forest', waterfall: 'foggy_forest', cave: 'haunted_forest', mountain: 'mountain_pass', cliff: 'cliff_overlook', snow: 'snow_forest', ski: 'snow_forest', igloo: 'snow_village2',
  spooky: 'haunted_forest', hauntedhouse: 'haunted_cabin', graveyard: 'graveyard', swamp: 'swamp', volcano: 'volcano_land',
  beach: 'tropical_island', pool: 'lake', underwater: 'lake_fog', ship: 'pirate_cove', pirateisland: 'pirate_cove', island: 'tropical_island', harbor: 'lake', lighthouse: 'lighthouse_coast', bridge: 'lake', airplane: 'airfield', airport: 'airfield', train: 'railway_station', trainstation: 'railway_station', subway: 'train_night',
  battle: 'battlefield', war: 'battlefield', ruins: 'ruins', orchard: 'orchard', pumpkin: 'pumpkin_patch', wheat: 'wheat_field', sunflower: 'sunflower_field', meadow: 'meadow', windmill: 'windmill_hills', race: 'racetrack', canyon: 'canyon', lumber: 'lumber_yard', sheep: 'sheep_pasture', chicken: 'chicken_yard', bees: 'beehive_meadow', market: 'market_square', trainyard: 'train_yard', garden: 'spring_garden', lake: 'lake', camp: 'camp',
};
const NIGHT = /haunt|grave|spooky|moon|alien|night|dungeon|cave|cinema|stage|basement|attic|hauntedhouse|space|mars/;
const SUNSET = /beach|desert|pirate|lighthouse|harbor|savanna|westtown|mars|volcano/;
const DAWN = /mountain|cliff|ski|campsite|treehouse/;
const SNOW = /snow|igloo|ski|winter/, RAIN = /rain|swamp|jungle/, FOG = /grave|spooky|haunt|swamp|forest|moon|cave/;
const TIMES = ['day', 'dawn', 'sunset', 'night'];

function placeFor(set, o) {
  const n = String(set || '').toLowerCase();
  const place = MAP[n] || MAP[n.replace(/[^a-z]/g, '')] || 'park';
  let time = NIGHT.test(n) ? 'night' : SUNSET.test(n) ? 'sunset' : DAWN.test(n) ? 'dawn' : 'day';
  if (o && TIMES.includes(o.time)) time = o.time;
  else if (o && /^(night|evening|dusk)$/i.test(o.time || '')) time = 'night';
  const weather = SNOW.test(n) ? 'snow' : RAIN.test(n) ? 'rain' : FOG.test(n) && time === 'night' ? 'fog' : 'clear';
  const own = place === 'farm' || (MAP[n] && !/^(camp|lake)/.test(place));   // places with their own light/weather keep it unless the story says otherwise
  return own ? { place, time: time === 'day' ? 'auto' : time, weather: weather === 'clear' ? 'auto' : weather } : { place, time, weather };
}
const FACE = { neutral: 'calm', happy: 'happy', laugh: 'laugh', sad: 'sad', shock: 'shock', scared: 'worry', angry: 'mad', sleepy: 'calm', smirk: 'smug', shy: 'worry' };
const DRESS = [['#f26fae', '#b13a78', '#ffb4d8'], ['#3fa7a0', '#236a68', '#8fe0d6'], ['#7b52c8', '#48298f', '#b79cf0'], ['#f2bd2e', '#b07d12', '#ffe283']];

function castFor(S) {
  const out = {}; let men = 0, women = 0;
  S.order.forEach((id, i) => {
    const g = (S.cast[id] || {}).gender === 'f' || (S.cast[id] || {}).gender === 'female';
    if (g) out[id] = { who: 'dress', h: 1.54 + (women % 3) * .04, dress: DRESS[women++ % DRESS.length], hair: ['#3a2416', '#c9652a', '#1f1a22', '#d9b25a'][i % 4] };
    else if (i === 0) { men++; out[id] = { who: 'hoodie', h: 1.66 }; }
    else { out[id] = men++ === 1 && S.order.length < 4 ? { who: 'suit', h: 1.62 } : { who: 'hoodie', h: 1.5 + (i % 4) * .06, rand: 5 + i * 13 }; }
  });
  return out;
}

function buildPlan(S, o, total, W, DIR) {
  const cast = castFor(S), frames = Math.max(30, Math.ceil(total * 30)), hero = S.order[0];
  const shots = S.shots.map((s, i) => {
    const ids = (s.chars && s.chars.length ? s.chars : [s.speaker]).filter(id => cast[id]);
    if (s.speaker && cast[s.speaker] && !ids.includes(s.speaker)) ids.unshift(s.speaker);
    const pf = placeFor(s.set, o), face = {}, act = {}, dz = W && W.shots && W.shots[i]; if (dz) Object.assign(pf, dz);
    ids.forEach(id => { face[id] = FACE[(s.emotion || {})[id]] || 'calm'; act[id] = (s.act || {})[id] || 'idle'; });
    const outfit = {}, ho = pf.weather === 'snow' ? 'winter' : pf.weather === 'rain' ? 'rain' : /beach|pool/.test(String(s.set)) ? 'summer' : /camp|forest|jungle|mountain/.test(String(s.set)) ? 'camp' : null;
    if (ho && ids.includes(hero)) outfit[hero] = ho;
    const dr = DIR && DIR[i], who = dr ? dr.who : ids.slice(0, 4); if (dr) who.forEach(id => { face[id] ||= 'calm'; });
    return { a: i === 0 ? 0 : Math.round(s.t0 * 30), set: s.set, ...pf, who, speaker: s.speaker, face, act, outfit, cam: (dr && dr.cam) || s.cam || 'medium', move: (dr && dr.move) || (['push', 'pull', 'pan'].includes(s.move) ? s.move : 'push'), dir: i % 2 ? -1 : 1, shake: (dr ? dr.shake : s.shake) ? 1 : 0, sp: [Math.round(s.a0 * 30), Math.round(s.a1 * 30)], ...(dr ? { beats: dr.beats, fx: dr.fx, spawn: dr.spawn, bg: dr.bg } : {}) };
  });
  shots.forEach((s, i) => { s.b = i + 1 < shots.length ? shots[i + 1].a : frames; if (s.b <= s.a) s.b = s.a + 1; });
  return { total: frames, cast, shots, custom: (W && W.custom) || undefined, customActs: (DIR && DIR.__acts) || undefined };
}

function serve(planJson) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.json': 'application/json' };
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    if (u === '/plan.json') { r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return r.end(planJson); }
    const f = path.join(ROOT, u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { (srv.missing ||= []).length < 8 && srv.missing.push(u); r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  return new Promise(res => srv.listen(0, '127.0.0.1', () => res(srv)));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** test-draws every custom place/object once in a hidden window. Returns { 'place_id' | 'obj:name': [errors] } for the ones that fail. */
async function checkCustom(custom, log = () => {}) {
  const { BrowserWindow } = require('electron');
  const ids = Object.keys(custom.places), used = new Set(); Object.values(custom.places).forEach(p => (p.props || []).forEach(q => Array.isArray(q) && used.add(String(q[0]))));
  const tests = ids.map(id => ({ id, place: id }));
  for (const n of Object.keys(custom.objects)) if (!used.has('obj:' + n)) { const pid = '__o_' + n; custom = { ...custom, places: { ...custom.places, [pid]: { base: 'park', props: [['obj:' + n, 7, -7, 0, 1]] } } }; tests.push({ id: pid, place: pid }); }
  const cast = { a: { who: 'hoodie', h: 1.66 } };
  const plan = { total: tests.length * 4, cast, shots: tests.map((t, i) => ({ a: i * 4, b: i * 4 + 4, place: t.place, time: 'auto', weather: 'auto', who: ['a'], speaker: 'a', face: {}, act: { a: 'idle' }, outfit: {}, cam: 'wide', move: 'push', dir: 1, shake: 0, sp: [] })), custom };
  const srv = await serve(JSON.stringify(plan)), port = srv.address().port, bad = {};
  const win = new BrowserWindow({ show: false, width: 400, height: 700, webPreferences: { backgroundThrottling: false, contextIsolation: true } });
  const add = (k, m) => { (bad[k] ||= []).push(m); };
  const timeout = (p, ms, what) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error(what + ' took too long')), ms))]);
  try {
    for (let k = 0; k < 4; k++) { try { await win.loadURL(`http://127.0.0.1:${port}/index.html?w=320&film=film_auto&nocap=1`); break; } catch (e) { if (k === 3) throw e; await sleep(800); } }
    for (let i = 0; i < 240; i++) { if (await win.webContents.executeJavaScript('!!window.ready')) break; if (i === 239) throw new Error('scene did not start'); await sleep(250); }
    const note = (m, fallback) => { const q = /^place (\w+): (.*)$/.exec(m), pid = q ? q[1] : fallback, rest = q ? q[2] : m, mm = /^obj:(\w+) - /.exec(rest); if (mm && custom.objects[mm[1]] !== undefined) add('obj:' + mm[1], rest); else add(pid.startsWith('__o_') ? 'obj:' + pid.slice(4) : pid, rest); };
    (await win.webContents.executeJavaScript('window.__stickErrors.slice()')).forEach(m => note(m, ids[0] || 'unknown'));
    for (let i = 0; i < tests.length; i++) {
      const t = tests[i], isObj = t.id.startsWith('__o_');
      try {
        const r = await timeout(win.webContents.executeJavaScript(`(()=>{const E=window.__stickErrors.length;try{renderFrame(${i * 4 + 2},1);return {len:document.querySelector('canvas').toDataURL('image/jpeg',.5).length,errs:window.__stickErrors.slice(E)}}catch(e){return {len:0,errs:['crash: '+e.message]}}})()`), 60000, t.id);
        r.errs.forEach(m => note(m, t.id));
        if (r.len < 5000 && !r.errs.length) add(isObj ? 'obj:' + t.id.slice(4) : t.id, 'the picture was empty');
      } catch (e) { add(isObj ? 'obj:' + t.id.slice(4) : t.id, String(e.message).slice(0, 160)); if (/too long/.test(e.message)) break; }
    }
  } finally { try { win.destroy(); } catch {} try { srv.close(); } catch {} }
  return bad;
}

/** draws every picture of the story. Returns { dir, count, ext, fps } like the other engines. */
async function renderStick({ S, o, gemini, total, fps, projDir, quality = 'good', log = () => {}, onProgress = () => {}, checkCancel = () => {} }) {
  const { BrowserWindow } = require('electron');
  let W = null; const wf = path.join(projDir, 'world.json'); try { W = JSON.parse(fs.readFileSync(wf, 'utf8')); } catch {}
  if (!W) { try { W = await require('./stick3dworld.cjs').design({ gemini, S, log, check: c => checkCustom(c, log) }); } catch (e) { log('Story design skipped: ' + String(e.message || e).slice(0, 120)); } if (W) try { fs.writeFileSync(wf, JSON.stringify(W)); } catch {} }
  if (!W) W = { custom: { objects: {}, places: {} }, shots: {} };
  let DIR = W.dir; if (!DIR) { try { DIR = await require('./stick3dworld.cjs').direct({ gemini, S, cast: S.cast || {}, log, placeOf: i => { const pf = placeFor(S.shots[i].set, o), dz = W && W.shots && W.shots[i]; return (dz && dz.place) || pf.place; } }); } catch (e) { log('Directing skipped: ' + String(e.message || e).slice(0, 120)); } if (DIR) { W.dir = DIR; try { fs.writeFileSync(wf, JSON.stringify(W)); } catch {} } }
  const plan = buildPlan(S, o, total, W, DIR), dir = path.join(projDir, 'frames'); fs.mkdirSync(dir, { recursive: true });
  const N = Math.max(1, Math.ceil(total * fps)), width = quality === 'best' ? 1080 : quality === 'draft' ? 540 : 720;
  const srv = await serve(JSON.stringify(plan)), port = srv.address().port, wins = [];
  const nWin = Math.max(1, Math.min(3, Math.floor(os.cpus().length / 3))), pad = n => String(n).padStart(5, '0');
  try {
    const open = async () => {
      const win = new BrowserWindow({ show: false, width: 640, height: 1080, webPreferences: { backgroundThrottling: false, contextIsolation: true } });
      let errs = []; win.webContents.on('console-message', (e, l, m) => { if ((l >= 2 || /rror|rejected|Failed|WebGL|context/i.test(m)) && !/GPU stall/.test(m) && errs.length < 12) errs.push(String(m).slice(0, 220)); });
      win.webContents.on('render-process-gone', (e, d) => errs.push('the drawing process stopped (' + (d && d.reason) + ')')); win.webContents.on('did-fail-load', (e, c, d, u) => errs.push('could not load ' + String(u).slice(-60) + ' (' + d + ')'));
      await win.loadURL(`http://127.0.0.1:${port}/index.html?w=${width}&film=film_auto&nocap=1`);
      for (let i = 0; i < 400; i++) { if (await win.webContents.executeJavaScript('!!window.ready')) break; if (i === 399) { let gl = '?'; try { gl = await win.webContents.executeJavaScript("(()=>{const c=document.createElement('canvas');return c.getContext('webgl2')?'webgl2 ok':c.getContext('webgl')?'webgl ok':'NO WEBGL'})()"); } catch {} const why = [gl, srv.missing && srv.missing.length ? 'missing files: ' + srv.missing.join(', ') : '', ...errs].filter(Boolean).join(' | '); log('3D scene did not start: ' + why); throw new Error('The 3D scene did not start. ' + why.slice(0, 400)); } await sleep(250); }
      wins.push(win); return win;
    };
    const first = await open(); for (let i = 1; i < nWin; i++) { try { await open(); } catch { break; } }
    log(`3D scene ready, ${wins.length} drawing window${wins.length > 1 ? 's' : ''}, ${width}px wide`);
    let next = 0, done = 0;
    const work = async win => {
      while (true) {
        checkCancel(); const k = next++; if (k >= N) return;
        const file = path.join(dir, pad(k + 1) + '.jpg'); if (fs.existsSync(file) && fs.statSync(file).size > 500) { done++; continue; }
        const f = Math.min(plan.total - 1, k * 30 / fps);
        const d = await win.webContents.executeJavaScript(`(()=>{try{renderFrame(${f.toFixed(3)},1);return document.querySelector('canvas').toDataURL('image/jpeg',.93)}catch(e){return 'ERR '+(e&&e.stack||e)}})()`);
        if (typeof d !== 'string' || d.startsWith('ERR')) throw new Error('A picture could not be drawn: ' + String(d).slice(0, 240));
        fs.writeFileSync(file, Buffer.from(d.split(',')[1], 'base64')); done++; if (done % 3 === 0 || done === N) onProgress(done / N, done, N);
      }
    };
    await Promise.all(wins.map(w => work(w)));
    return { dir, count: N, ext: 'jpg', fps, pad: 5 };
  } finally { for (const w of wins) { try { w.destroy(); } catch {} } try { srv.close(); } catch {} }
}
module.exports = { checkCustom, renderStick, buildPlan, placeFor, castFor };
