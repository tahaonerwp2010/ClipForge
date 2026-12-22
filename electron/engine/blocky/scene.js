// Draws one frame of the blocky story for any moment: window.init(plan) once, then window.seek(t) for every frame.
/* global THREE, BLK */
(function () {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = x => x * x * (3 - 2 * x);
  const easeIO = x => 0.5 - 0.5 * Math.cos(Math.PI * clamp(x, 0, 1));
  let plan, renderer, scene, camera, hemi, sun, rim, scene0 = null, sets = {}, propObjs = {}, decoObjs = {}, chars = {}, extras = [], chunks = [], curChunk = -1, capEl, endEl, handleEl, lastSet = null;
  const INDOOR = new Set(['bedroom', 'livingroom', 'kitchen', 'classroom', 'castle', 'spooky', 'store', 'hallway', 'house', 'school', 'hospital', 'office', 'gym', 'gymnasium', 'restaurant', 'cafe', 'restaurant2', 'library', 'lab', 'laboratory', 'bank', 'jail', 'prison', 'police', 'garage', 'courtroom', 'bathroom', 'garage', 'basement', 'attic', 'nursery', 'barbershop', 'bakery', 'pizzeria', 'cafe', 'cinema', 'stage', 'mall', 'supermarket', 'pharmacy', 'police', 'firestation', 'courtroom', 'tvstudio', 'recording', 'artstudio', 'musicroom', 'dojo', 'boxing', 'airplane', 'train', 'elevator', 'hotel', 'museum', 'workshop', 'toyroom', 'hauntedhouse', 'dungeon', 'wizardtower', 'tavern', 'igloo', 'treehouse', 'lockerroom', 'laundromat']);
  const SPECIAL = { space: ['#04061a', 0], moon: ['#04061a', 0], planet: ['#04061a', 0], underwater: ['#0b5d94', 1], ocean: ['#0b5d94', 1], sea: ['#0b5d94', 1], volcano: ['#3a0e06', 1], lava: ['#3a0e06', 1], cave: ['#12101c', 1], dungeon: ['#12101c', 1], mine: ['#12101c', 1], graveyard: ['#10142b', 1], cemetery: ['#10142b', 1], ship: ['#7ec8ff', 0], pirate: ['#7ec8ff', 0], mars: ['#7a3a22', 0], aliencity: ['#1a0b3a', 0], hauntedhouse: ['#10142b', 1], citynight: ['#0a1030', 0], candyland: ['#ffc8e8', 0], cloudland: ['#bfe6ff', 0] };
  const TIMES = {
    day: { sky: '#8fd3ff', hemiS: '#ffffff', hemiG: '#cdb89a', hemiI: 0.95, sun: '#fff1d6', sunI: 2.1, sunPos: [10, 24, 16], lamp: 0 },
    sunset: { sky: '#ff9d6e', hemiS: '#ffc79a', hemiG: '#6b4a5a', hemiI: 0.8, sun: '#ff9f55', sunI: 1.9, sunPos: [-20, 9, 14], lamp: 0.5 },
    night: { sky: '#0c1436', hemiS: '#93a5e8', hemiG: '#2a3050', hemiI: 1.05, sun: '#b4c6ff', sunI: 1.25, sunPos: [8, 22, 14], lamp: 1.4 },
  };
  const MOODS = { warm: '#ff9f5a', cool: '#6aa8ff', faded: '#b0a8a0' };
  const SLOTS = { 1: [0], 2: [-1.9, 1.9], 3: [-3.5, 0, 3.5], 4: [-5.2, -1.75, 1.75, 5.2], 5: [-6.6, -3.3, 0, 3.3, 6.6] };

  function makeSet(name) {
    const g = new THREE.Group(); const f = BLK.SETS[name] || BLK.SETS.street; f(g); g.visible = false; scene.add(g); return g;
  }
  function applyTime() {
    const T = TIMES[(plan.look && plan.look.time) || 'day'] || TIMES.day; const mood = plan.look && plan.look.mood;
    const tint = c => { const col = new THREE.Color(c); if (MOODS[mood]) col.lerp(new THREE.Color(MOODS[mood]), 0.22); return col; };
    hemi.color = tint(T.hemiS); hemi.groundColor = tint(T.hemiG); hemi.intensity = T.hemiI;
    sun.color = tint(T.sun); sun.intensity = T.sunI; sun.position.set(...T.sunPos);
    return T;
  }
  function setLook(name) {
    const T = applyTime(); const indoor = INDOOR.has(name);
    const sp = SPECIAL[name]; scene.background = new THREE.Color(sp ? sp[0] : indoor ? '#1a1a22' : T.sky);
    scene.fog = sp ? (sp[1] ? new THREE.Fog(new THREE.Color(sp[0]), 25, 90) : null) : indoor ? null : new THREE.Fog(new THREE.Color(T.sky), 55, 150);
    if (sp && /graveyard|cemetery|cave|dungeon|mine|volcano|lava|space|moon|planet/.test(name)) { hemi.intensity = Math.max(hemi.intensity, 0.7); }
    if (indoor) { hemi.intensity = Math.max(hemi.intensity, 0.85); sun.intensity *= 0.6; }
    const g = sets[name]; g.traverse(o => { if (o.isPointLight && o.userData.nightOnly) o.intensity = T.lamp; });
  }
  function fitDist(w) { const hf = 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect); return (w / 2) / Math.tan(hf / 2); }

  window.init = async function (p) {
    plan = p;
    document.documentElement.style.setProperty('--u', 'calc(100vw / 1080)');
    if (p.caps && p.caps.fontUrl) { try { const f = new FontFace('RBFont', `url(${p.caps.fontUrl})`); await f.load(); document.fonts.add(f); } catch (e) { /* fallback font */ } }
    renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('stage'), antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1); renderer.setSize(p.W, p.H, false); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
    scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(48, p.W / p.H, 0.1, 400);
    try {                                                  // a soft sky-and-ground environment so the glossy blocks have something to reflect
      const es = new THREE.Scene(), eg = new THREE.SphereGeometry(50, 24, 16), col = [], pos = eg.attributes.position, top = new THREE.Color('#bfe3ff'), mid = new THREE.Color('#fff4e0'), bot = new THREE.Color('#9a7a5a');
      for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 50; const cc = y > 0 ? mid.clone().lerp(top, y) : mid.clone().lerp(bot, -y); col.push(cc.r, cc.g, cc.b); }
      eg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); es.add(new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      const pm = new THREE.PMREMGenerator(renderer); scene0 = pm.fromScene(es, 0.03).texture; pm.dispose();
    } catch (e) { scene0 = null; }
    if (scene0) scene.environment = scene0;
    hemi = new THREE.HemisphereLight('#ffffff', '#888888', 1); scene.add(hemi);
    sun = new THREE.DirectionalLight('#ffffff', 2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 20, bottom: -16, near: 1, far: 90 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; scene.add(sun); scene.add(sun.target);
    rim = new THREE.DirectionalLight('#9fd0ff', 0.75); rim.position.set(-9, 8, -14); scene.add(rim);
    const used = [...new Set(p.shots.map(s => s.set))]; used.forEach(n => { if (!sets[n]) sets[n] = makeSet(n); });
    Object.keys(p.cast).forEach(id => { const c = BLK.makeChar(p.cast[id].look); c.visible = false; scene.add(c); chars[id] = c; });
    const crowdLooks = p.crowdLooks || [];
    for (let i = 0; i < (p.crowd || 0); i++) { const c = BLK.makeChar(crowdLooks[i % Math.max(1, crowdLooks.length)] || {}); c.visible = false; c.userData.ph = i * 1.7; scene.add(c); extras.push(c); }
    capEl = document.getElementById('cap'); endEl = document.getElementById('end'); handleEl = document.getElementById('handle');
    handleEl.textContent = p.handle || '';
    // caption chunks: 1-3 words, never across a sentence end
    const per = Math.max(1, Math.min(4, (p.caps && p.caps.perChunk) || 2)); let cur = [];
    const flush = () => { if (cur.length) { chunks.push({ t0: cur[0].t0, t1: cur[cur.length - 1].t1, words: cur }); cur = []; } };
    (p.words || []).forEach(w => { cur.push(w); if (cur.length >= per || /[.!?…]$/.test(w.w) || /[,;:]$/.test(w.w) && cur.length >= 2) flush(); }); flush();
    chunks.forEach((c, i) => { const nx = chunks[i + 1]; c.hold = nx ? Math.min(nx.t0, c.t1 + 0.4) : c.t1 + 0.4; });
    const cp = p.caps || {};
    capEl.style.bottom = `calc(var(--u) * ${Math.round(1920 * ((cp.bottomPct ?? 24) / 100))})`; capEl.style.fontSize = `calc(var(--u) * ${Math.round(92 * ((cp.size || 100) / 100))})`;
    capEl.style.fontWeight = '900'; capEl.style.textTransform = cp.upper === false ? 'none' : 'uppercase';
    capEl.style.webkitTextStroke = `calc(var(--u) * ${(cp.outline ?? 9)}) #000`; capEl.style.paintOrder = 'stroke fill';
    capEl.style.textShadow = `0 calc(var(--u) * 6) calc(var(--u) * 10) rgba(0,0,0,.55)`;
    if (p.end) { endEl.querySelector('.t').textContent = p.end.text || 'THE END'; endEl.querySelector('.s').textContent = p.end.sub || ''; }
    window.seek(0); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return true;
  };

  function shotAt(t) { const S = plan.shots; for (let i = S.length - 1; i >= 0; i--) if (t >= S[i].t0 - 1e-6) return S[i]; return S[0]; }

  window.seek = function (t) {
    const sh = shotAt(t), d = Math.max(0.2, sh.t1 - sh.t0), p = clamp((t - sh.t0) / d, 0, 1), tt = t - sh.t0;
    if (lastSet !== sh.set) { if (lastSet) sets[lastSet].visible = false; sets[sh.set].visible = true; lastSet = sh.set; setLook(sh.set); }
    Object.values(chars).forEach(c => { c.visible = false; }); extras.forEach(c => { c.visible = false; });
    const ids = sh.chars.filter(id => chars[id]); const slots = SLOTS[Math.min(5, Math.max(1, ids.length))] || [0];
    const speaking = sh.speaker && t >= (sh.a0 ?? sh.t0) && t <= (sh.a1 ?? sh.t1);
    const pos = {}, ov = {}, SINGLE = new Set(['tornado', 'earthquake', 'ufo', 'portal', 'spotlight', 'sparks', 'shield', 'freeze', 'heal', 'emote', 'fireworks', 'disco', 'fire', 'magic', 'sparkle', 'hearts', 'smoke', 'stars']);
    const FXL = []; (sh.fx || []).forEach(f0 => { if (!f0 || !BLK.FX || BLK.FX.DUR[f0.type] == null) return; const f = Object.assign({}, f0); FXL.push(f);
      const COMIC = { blast: 'BOOM!', punch: 'POW!', lightning: 'ZAP!', meteor: 'BOOM!', beam: 'ZAP!' };
      if (f.type === 'meteor') { FXL.push({ type: 'blast', at: (f.at || 0) + 0.85, to: f.to, from: null, kill: f.kill }); FXL.push({ type: 'comic', text: 'BOOM!', at: (f.at || 0) + 0.9, to: f.to }); }
      else if (f.miss) { if (f.type === 'beam' || f.type === 'punch' || f.type === 'kick') FXL.push({ type: 'comic', text: 'WHOOSH!', at: (f.at || 0) + (f.type === 'beam' ? 0.7 : 0.1), to: f.to, from: f.from, _after: true }); }
      else if (COMIC[f.type] && f.comic !== false) FXL.push({ type: 'comic', text: COMIC[f.type], at: (f.at || 0) + (f.type === 'beam' ? 0.65 : 0.05), to: f.to, from: f.from, _after: true }); });
    const slotOf = id => { const i = ids.indexOf(id); return i < 0 ? 0 : slots[i]; };
    FXL.forEach(f => {
      const u = tt - (f.at || 0), dur = Math.min(f.dur || BLK.FX.DUR[f.type], 99), fr = f.from && ids.includes(f.from) ? f.from : null, to = f.to && ids.includes(f.to) ? f.to : (fr ? ids.find(o => o !== fr) || null : null);
      f._fr = fr; f._to = to || ((SINGLE.has(f.type) || f.type === 'comic' || f.type === 'emote') ? (f.to && ids.includes(f.to) ? f.to : (f.from && ids.includes(f.from) ? f.from : (sh.speaker && ids.includes(sh.speaker) ? sh.speaker : ids[0] || null))) : null);
      const ATK = { beam: ['shoot', 0.45, 0.65], blast: ['cast', 0.0, 0.4], lightning: ['cast', 0.0, 0.5], magic: ['cast', 0.3, 0.6], punch: ['punch', 0.0, 0.5], kick: ['kick', 0.0, 0.55] };
      if (fr && ATK[f.type] && u > -0.35 && u < dur + 0.3 && !ov[fr]) { const a = ATK[f.type]; ov[fr] = { act: a[0], start: (f.at || 0) - 0.3, face: to, lunge: (f.type === 'punch' || f.type === 'kick') ? Math.sin(clamp((u + 0.1) / 0.5, 0, 1) * Math.PI) : 0 }; }
      const HIT = { beam: 0.62, blast: 0.06, lightning: 0.06, punch: 0.1, kick: 0.15 };
      if (to && HIT[f.type] != null && f.miss) { const h0 = HIT[f.type] - 0.4; if (u >= h0 && u < h0 + 1.3 && !ov[to]) { const src = fr || null, sxp = src ? slotOf(src) : slotOf(to) + 1, dirx = slotOf(to) >= sxp ? 1 : -1, q = clamp((u - h0) / 0.8, 0, 1); ov[to] = { act: 'dodge', start: (f.at || 0) + h0, dx: dirx * 0.9 * ease(q), dz: 0, hop: Math.sin(q * Math.PI) * 2.0, face: src }; } }
      else if (to && HIT[f.type] != null && u >= HIT[f.type] && !ov[to]) { const src = fr || null, sxp = src ? slotOf(src) : slotOf(to) + 1, dirx = slotOf(to) >= sxp ? 1 : -1, q = clamp((u - HIT[f.type]) / 0.55, 0, 1), far = f.type === 'punch' || f.type === 'kick' ? 2.4 : 4.2; ov[to] = { act: f.kill === false || f.type === 'punch' || f.type === 'kick' ? 'hit' : 'die', start: (f.at || 0) + HIT[f.type], dx: dirx * far * (1 - Math.pow(1 - q, 3)), dz: -0.6 * q, face: src }; }
    });
    ids.forEach((id, i) => {
      const c = chars[id], sx = slots[i], dir = sx <= 0 ? 1 : -1; let x = sx, z = (id === sh.speaker ? 0.5 : 0), ry = ids.length > 1 ? (sx < 0 ? 0.4 : sx > 0 ? -0.4 : 0) : 0;
      let ttp = tt; let act = (sh.act && sh.act[id]) || ((id === sh.speaker) ? 'talk' : 'idle'); const o2 = ov[id];
      const talk = !!speaking && id === sh.speaker;
      if (act === 'walk' || act === 'run') {
        const tin = Math.min(2.6, d * 0.85), q = clamp(tt / tin, 0, 1);
        if (q < 1) { x = sx - dir * 9 * (1 - ease(q)); ry = dir * 1.15; } else { act = talk ? 'talk' : 'idle'; ttp = tt - tin; ry = ry + dir * 1.15 * (1 - ease(clamp((tt - tin) / 0.35, 0, 1))); }
      }
      if (act === 'fly') { const q = ease(clamp(tt / Math.max(1.2, d * 0.95), 0, 1)); x = sx - dir * 7 + dir * 14 * q; ry = dir * Math.PI / 2; }
      if (o2) { act = o2.act; ttp = tt - o2.start; if (o2.face && o2.act !== 'die') { const fx2 = slotOf(o2.face) - sx; ry = Math.atan2(fx2, 3) * 1.6; } if (o2.lunge) { x += Math.sign(slotOf(o2.face) - sx || 1) * 1.7 * o2.lunge; } if (o2.dx != null) { x += o2.dx; z += o2.dz; if (o2.act === 'die') ry = ry * 0.4; } }
      c.position.set(x, (o2 && o2.hop) || 0, z); c.rotation.y = ry; c.visible = true;
      BLK.poseChar(c, act, Math.max(0, ttp), talk && !o2, (sh.emotion && sh.emotion[id]) || 'neutral', i * 1.3, t);
      pos[id] = { x, z, ry };
    });
    ids.forEach(id => { const c = chars[id], hd = c.userData.head; if (!hd) return; const tg = sh.speaker && sh.speaker !== id && pos[sh.speaker] ? pos[sh.speaker] : (ids.length > 1 ? pos[ids.find(o => o !== id)] : null); hd.rotation.y = tg ? clamp((tg.x - pos[id].x) * 0.1 - c.rotation.y * 0.6, -0.55, 0.55) : Math.sin(t * 0.8 + id.charCodeAt(0)) * 0.06; });
    // visual effects + living background
    let shakeFx = 0, flashV = 0;
    if (BLK.FX) {
      BLK.FX.hideAll(); const indoor = INDOOR.has(sh.set), night = ((plan.look && plan.look.time) || 'day') === 'night';
      const specialSet = !!SPECIAL[sh.set] && sh.set !== 'ship' && sh.set !== 'pirate'; BLK.FX.ambient(scene, t, sh.set, !indoor && !specialSet, night);
      if (/underwater|ocean|sea/.test(sh.set) && !FXL.some(f => f.type === 'bubbles')) FXL.push({ type: 'bubbles', at: 0 }, { type: 'fish', at: 0 }); const si = plan.shots.indexOf(sh), cxm = ids.length ? ids.reduce((a, id) => a + pos[id].x, 0) / ids.length : 0;
      FXL.forEach((f, i) => {
        const u = tt - (f.at || 0), dur = f.dur || BLK.FX.DUR[f.type]; if (u < 0 || u > dur + 0.2) return;
        const fp = f._fr ? pos[f._fr] : null, tp = f._to ? pos[f._to] : null, ground = ['blast', 'fire', 'smoke', 'magic', 'sparkle', 'hearts', 'tornado', 'earthquake', 'ufo', 'portal', 'spotlight', 'sparks', 'shield', 'freeze', 'heal', 'emote', 'comic', 'fireworks', 'disco', 'meteor', 'stars'].includes(f.type);
        const P = tp ? { x: tp.x, y: ground ? 0 : 3.3, z: tp.z } : (fp && f.type === 'blast' ? { x: fp.x + (fp.x <= 0 ? 6 : -6), y: 0, z: -1 } : { x: cxm, y: ground ? 0 : 3.3, z: 0 });
        if (f.type === 'lightning' && !tp) P.y = 0;
        if (f.miss && f.type === 'beam' && fp && tp) { P.x += (tp.x >= fp.x ? 1 : -1) * 9; P.y = 0.9; }
        const F = fp ? { x: fp.x + Math.sin(fp.ry || 0) * 1.6, y: 3.4, z: fp.z + Math.cos(fp.ry || 0) * 1.6 } : { x: P.x - 6, y: 4, z: 0 };
        const fo = BLK.FX.getFx(scene, si + '|' + i, f.type); BLK.FX.draw(fo, u, P, F, { color: f.color, dur, size: f.size, text: f.text || f.emote, miss: f.miss }, camera);
        if (f.type === 'blast') { shakeFx = Math.max(shakeFx, clamp(1 - u / 0.9, 0, 1)); flashV = Math.max(flashV, clamp(0.85 - u * 6, 0, 0.85)); }
        if (f.type === 'lightning') { const fl = Math.floor(u * 14); if (fl % 3 !== 2 || u < 0.25) flashV = Math.max(flashV, 0.5 * (u < dur ? 1 : 0)); shakeFx = Math.max(shakeFx, clamp(1 - u / 0.6, 0, 1) * 0.6); }
        if (f.type === 'punch') shakeFx = Math.max(shakeFx, clamp(1 - u / 0.4, 0, 1) * 0.7);
        if (f.type === 'beam' && u > 0.6) shakeFx = Math.max(shakeFx, 0.25); if (f.type === 'earthquake') shakeFx = Math.max(shakeFx, 0.9 * clamp(u / 0.4, 0, 1)); if (f.type === 'tornado') shakeFx = Math.max(shakeFx, 0.3); if (f.type === 'meteor' && u > 0.8) shakeFx = Math.max(shakeFx, 0.8 * (1 - clamp((u - 0.8) / 0.5, 0, 1))); if (f.type === 'ufo') shakeFx = Math.max(shakeFx, 0.1); if (f.type === 'fireworks' && (u % 0.7) < 0.1) flashV = Math.max(flashV, 0.12);
      });
    }
    const fe = document.getElementById('flash'); if (fe) fe.style.opacity = String(flashV);
    // 3D prop for "insert" shots
    Object.values(propObjs).forEach(o => { o.visible = false; });
    if (sh.prop && BLK.makeProp) {
      const key = sh.prop.type + '|' + (sh.prop.text || ''); let po = propObjs[key]; if (!po) { po = propObjs[key] = BLK.makeProp(sh.prop.type, sh.prop.text); scene.add(po); }
      po.visible = true; po.position.set(ids.length ? -0.2 : 0, 0, 2.2); BLK.poseProp(po, tt, t);
      if (ids.length) ids.forEach(id => { const c = chars[id]; c.position.z -= 2.4; c.position.x += 2.2; });
    }
    // background decoration (big gold age numbers, party bunting, a table with cake + phone, a gravestone...): story props that live in the shot behind the cast
    Object.values(decoObjs).forEach(o => { o.visible = false; });
    if (!sh.prop && BLK.makeProp && Array.isArray(sh.deco)) sh.deco.forEach(d => {
      const ty = d.type, indoorOnly = ['bunting', 'table', 'clock'].includes(ty); if (indoorOnly && !INDOOR.has(sh.set)) return;
      const key = ty + '|' + (d.text || ''); let o = decoObjs[key]; if (!o) { o = decoObjs[key] = BLK.makeProp(ty, d.text); o.userData.deco = true; scene.add(o); if (ty === 'number') { const e = BLK.makeProp('number', d.text); e.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.16; m.castShadow = false; } }); e.position.set(1.4, 6.2, -7.5); e.scale.setScalar(1.05); o.add(e); } }
      o.visible = true; const g0 = o.userData.inner, bob = Math.sin(t * 1.3) * 0.12, ap = Math.min(1, tt / 0.35), pop = 1 - Math.pow(1 - ap, 3);
      if (ty === 'number') { o.position.set(0, 5.4 + bob, -5.8); o.scale.setScalar(0.62 * pop); o.rotation.y = Math.sin(t * 0.8) * 0.14; }
      else if (ty === 'bunting') { o.position.set(0, 8.4, -4.6); o.scale.setScalar(0.8); g0.children.forEach(m => { if (m.userData.sway != null) m.rotation.z = Math.sin(t * 2 + m.userData.sway) * 0.12; }); }
      else if (ty === 'table') { o.position.set(ids.length > 1 ? 0 : 3.4, 0, ids.length > 1 ? -3.4 : -1.2); o.scale.setScalar(0.9 * pop); }
      else if (ty === 'tombstone') { o.position.set(ids.length > 1 ? 5.8 : 4.6, 0, -3.8); o.scale.setScalar(0.8 * pop); o.rotation.y = -0.3; }
      else if (ty === 'clock') { o.position.set(-6.4, 7.0, -5.6); o.scale.setScalar(0.62 * pop); o.rotation.y = 0.25; }
      else { o.position.set(5.2, 0, -3.5); o.scale.setScalar(0.8 * pop); }
      if (g0.userData.hands) { g0.userData.hands[0].rotation.z = -t * 0.35; g0.userData.hands[1].rotation.z = -t * 4.2; }
      g0.traverse(m => { if (m.userData && m.userData.flame) m.scale.y = 1.4 + Math.sin(t * 17 + m.position.x * 9) * 0.35; if (m.userData && m.userData.ring) { m.rotation.z = Math.sin(t * 46) * 0.035; } });
    });
    // crowd in the background of wide / medium shots
    if (extras.length && (sh.cam === 'wide' || sh.cam === 'medium')) {
      const stroll = /street|city|park|playground|beach/.test(sh.set); extras.forEach((c, i) => { const dirE = i % 2 ? 1 : -1, xs = stroll ? ((((i * 7.3 + t * (0.9 + (i % 3) * 0.45) * dirE) % 30) + 30) % 30) - 15 : -12 + (i * 5.3) % 24, z = -5 - (i % 3) * 2.6; c.position.set(xs, 0, z); c.rotation.y = stroll ? dirE * Math.PI / 2 : (xs > 0 ? -0.35 : 0.35); c.visible = Math.abs(xs - (ids.length ? pos[ids[0]].x : 0)) > 3.2; BLK.poseChar(c, stroll ? 'walk' : (i % 4 === 0 ? 'cheer' : 'idle'), tt, false, 'happy', c.userData.ph, t); });
    }
    // camera
    const xs = ids.map(id => pos[id].x), minX = Math.min(...xs, 0), maxX = Math.max(...xs, 0), cx = ids.length ? (minX + maxX) / 2 : 0;
    const spk = sh.speaker && pos[sh.speaker] ? pos[sh.speaker] : (ids.length ? pos[ids[0]] : { x: 0, z: 0 });
    const zoomK = ((plan.camera && plan.camera.zoom) ?? 0.5), shakeK = (plan.camera && plan.camera.shake) ?? 0.5;
    let tx = cx, ty = 3.1, cy = 3.9, dist;
    const span = (maxX - minX) + 4.6;
    const FOV = { close: 42, medium: 48, wide: 54, low: 56, high: 50, over: 46, insert: 40 }; const fv = FOV[sh.cam] || 48; if (Math.abs(camera.fov - fv) > 0.01) { camera.fov = fv; camera.updateProjectionMatrix(); }
    switch (sh.cam) {
      case 'insert': tx = 0; ty = (BLK.PROP_Y && sh.prop && BLK.PROP_Y[sh.prop.type]) || 2.1; cy = 3.0; dist = (BLK.PROP_DIST && sh.prop && BLK.PROP_DIST[sh.prop.type]) || 11; break;
      case 'close': tx = spk.x; ty = 4.1; cy = 4.2; dist = Math.max(6.5, fitDist(4.2)); break;
      case 'medium': ty = 3.2; cy = 3.8; dist = Math.max(10, fitDist(span)); break;
      case 'low': cy = 0.9; ty = 4.2; dist = Math.max(10, fitDist(span)); break;
      case 'high': cy = 11; ty = 1.8; dist = Math.max(10, fitDist(span)) * 0.95; break;
      case 'over': tx = spk.x; ty = 3.9; cy = 4.6; dist = Math.max(7.5, fitDist(4.2)); break;
      default: ty = 3.2; cy = 4.6; dist = Math.max(12.5, fitDist(span + 2)); break;     // wide
    }
    const mv = sh.move || 'push', amt = 0.06 + 0.16 * zoomK, e = easeIO(p);
    let theta = 0, lift = 0, truck = 0;
    if (mv === 'push') dist *= 1 - amt * e; else if (mv === 'pull') dist *= 1 - amt + amt * e;
    else if (mv === 'pan') truck = (p - 0.5) * 2.6;
    else if (mv === 'orbit') { theta = (p - 0.5) * 0.7 * (sh.orbitDir || 1); dist *= 1 - amt * 0.4 * e; }
    else if (mv === 'crane') { lift = (e - 0.25) * 2.8; dist *= 1 - amt * 0.5 * e; }
    else if (mv === 'tilt') { ty += (0.5 - e) * 1.4; dist *= 1 - amt * 0.3 * e; }
    else if (mv === 'dolly') { truck = (p - 0.5) * 3.6; theta = (p - 0.5) * 0.14; }
    dist *= 1 + 0.075 * Math.pow(Math.max(0, 1 - tt / 0.3), 2);                      // snappy cut-in: starts a touch wide and settles
    const hh = 0.35 + 0.65 * shakeK;                                                // gentle hand-held sway (never fully still)
    const hx = (Math.sin(t * 1.3) + Math.sin(t * 2.9 + 1.7)) * 0.035 * hh, hy = (Math.sin(t * 1.7 + 0.6) + Math.sin(t * 3.3)) * 0.03 * hh;
    let sx = 0, sy = 0; const sa = Math.max((sh.shake || 0) * shakeK * Math.max(0, 1 - tt / 0.9), shakeFx * (0.4 + shakeK));
    if (sa > 0) { sx = Math.sin(t * 61) * 0.22 * sa; sy = Math.cos(t * 53) * 0.18 * sa; }
    const sideX = sh.cam === 'over' ? 2.4 : 0;
    const eye = new THREE.Vector3(tx + sideX + truck + sx + hx, cy + lift + sy + hy, (sh.cam === 'insert' ? 2.2 : spk.z) + dist), tgt = new THREE.Vector3(tx + truck * 0.6 + sx * 0.4, ty + sy * 0.4, sh.cam === 'insert' ? 2.2 : 0);
    // whip-pan: the camera is already swinging as a new place (or every 4th cut) begins, then snaps onto the subject
    { const wi = plan.shots.indexOf(sh); if (wi > 0 && tt < 0.22 && !sh.shake && (plan.shots[wi - 1].set !== sh.set || wi % 4 === 0)) { const q = 1 - tt / 0.22, w = q * q * q * 9 * (wi % 2 ? 1 : -1); tgt.x += w; eye.x += w * 0.15; } }
    if (theta) { const rel = eye.clone().sub(tgt), c = Math.cos(theta), s2 = Math.sin(theta); eye.set(tgt.x + rel.x * c + rel.z * s2, eye.y, tgt.z - rel.x * s2 + rel.z * c); }
    const roll = Math.sin(t * 0.7) * 0.007 * hh + (sh.dutch ? sh.dutch * 0.09 : 0);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0); camera.position.copy(eye); camera.lookAt(tgt);
    sun.target.position.set(tx, 0, -2); sun.position.set(tx + (TIMES.day.sunPos[0]), 24, 16);
    renderer.render(scene, camera);
    // tilt-shift depth of field: a softly blurred copy fades in over the top and the bottom of the frame (like the reference reels)
    { const dk = (plan.camera && plan.camera.dof != null) ? +plan.camera.dof : 0.55, dc = document.getElementById('dof');
      if (dc) { if (dk <= 0) dc.style.display = 'none'; else { const rw = Math.round(renderer.domElement.width / 3), rh = Math.round(renderer.domElement.height / 3); if (dc.width !== rw) { dc.width = rw; dc.height = rh; } const dx = dc.getContext('2d'); dx.filter = 'blur(' + (1.2 + 2.6 * dk).toFixed(2) + 'px)'; dx.drawImage(renderer.domElement, 0, 0, rw, rh); dc.style.display = 'block'; dc.style.opacity = String(Math.min(1, 0.55 + dk * 0.6)); } } }

    // captions
    const caps = plan.caps || {}; let ci = -1;
    for (let i = 0; i < chunks.length; i++) if (t >= chunks[i].t0 - 0.02 && t < chunks[i].hold) { ci = i; }
    if (!(caps.show === false) && ci !== curChunk) {
      curChunk = ci; capEl.innerHTML = '';
      if (ci >= 0) chunks[ci].words.forEach(w => { const s = document.createElement('span'); s.textContent = w.w; const col = w.k === 2 ? (caps.shock || '#ff3b3b') : w.k === 1 ? (caps.key || '#ffd23f') : (caps.normal || '#ffffff'); s.style.color = col; capEl.appendChild(s); });
    }
    if (ci >= 0 && !(caps.show === false)) {
      const kids = capEl.children;
      for (let i = 0; i < kids.length; i++) { const w = chunks[ci].words[i], a = clamp((t - w.t0) / 0.16, 0, 1); kids[i].style.visibility = t >= w.t0 - 0.01 ? 'visible' : 'hidden'; const sc = caps.pop === false ? 1 : (a < 1 ? 0.55 + 0.6 * ease(a) : 1 + 0.07 * Math.max(0, 1 - (t - w.t0 - 0.16) / 0.12)); kids[i].style.transform = `scale(${sc.toFixed(3)})`; }
    }
    // end screen
    if (plan.end && plan.end.show) { const e = plan.end, o = clamp((t - e.t0) / 0.45, 0, 1); endEl.style.opacity = String(o); capEl.style.opacity = String(1 - o); handleEl.style.opacity = String(0.92 * (1 - o)); }
    return true;
  };
})();
