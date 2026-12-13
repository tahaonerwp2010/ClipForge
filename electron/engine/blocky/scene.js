// Draws one frame of the blocky story for any moment: window.init(plan) once, then window.seek(t) for every frame.
/* global THREE, BLK */
(function () {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = x => x * x * (3 - 2 * x);
  const easeIO = x => 0.5 - 0.5 * Math.cos(Math.PI * clamp(x, 0, 1));
  let plan, renderer, scene, camera, hemi, sun, rim, scene0 = null, sets = {}, propObjs = {}, chars = {}, extras = [], chunks = [], curChunk = -1, capEl, endEl, handleEl, lastSet = null;
  const INDOOR = new Set(['bedroom', 'livingroom', 'kitchen', 'classroom', 'castle', 'spooky', 'store', 'hallway', 'house', 'school', 'hospital']);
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
    scene.background = new THREE.Color(indoor ? '#1a1a22' : T.sky);
    scene.fog = indoor ? null : new THREE.Fog(new THREE.Color(T.sky), 55, 150);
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
    const pos = {};
    ids.forEach((id, i) => {
      const c = chars[id], sx = slots[i], dir = sx <= 0 ? 1 : -1; let x = sx, z = (id === sh.speaker ? 0.5 : 0), ry = ids.length > 1 ? (sx < 0 ? 0.4 : sx > 0 ? -0.4 : 0) : 0;
      let ttp = tt; let act = (sh.act && sh.act[id]) || ((id === sh.speaker) ? 'talk' : 'idle');
      const talk = !!speaking && id === sh.speaker;
      if (act === 'walk' || act === 'run') {
        const tin = Math.min(2.6, d * 0.85), q = clamp(tt / tin, 0, 1);
        if (q < 1) { x = sx - dir * 9 * (1 - ease(q)); ry = dir * 1.15; } else { act = talk ? 'talk' : 'idle'; ttp = tt - tin; ry = ry + dir * 1.15 * (1 - ease(clamp((tt - tin) / 0.35, 0, 1))); }
      }
      c.position.set(x, 0, z); c.rotation.y = ry; c.visible = true;
      BLK.poseChar(c, act, ttp, talk, (sh.emotion && sh.emotion[id]) || 'neutral', i * 1.3, t);
      pos[id] = { x, z };
    });
    ids.forEach(id => { const c = chars[id], hd = c.userData.head; if (!hd) return; const tg = sh.speaker && sh.speaker !== id && pos[sh.speaker] ? pos[sh.speaker] : (ids.length > 1 ? pos[ids.find(o => o !== id)] : null); hd.rotation.y = tg ? clamp((tg.x - pos[id].x) * 0.1 - c.rotation.y * 0.6, -0.55, 0.55) : Math.sin(t * 0.8 + id.charCodeAt(0)) * 0.06; });
    // 3D prop for "insert" shots
    Object.values(propObjs).forEach(o => { o.visible = false; });
    if (sh.prop && BLK.makeProp) {
      const key = sh.prop.type + '|' + (sh.prop.text || ''); let po = propObjs[key]; if (!po) { po = propObjs[key] = BLK.makeProp(sh.prop.type, sh.prop.text); scene.add(po); }
      po.visible = true; po.position.set(ids.length ? -0.2 : 0, 0, 2.2); BLK.poseProp(po, tt, t);
      if (ids.length) ids.forEach(id => { const c = chars[id]; c.position.z -= 2.4; c.position.x += 2.2; });
    }
    // crowd in the background of wide / medium shots
    if (extras.length && (sh.cam === 'wide' || sh.cam === 'medium')) {
      extras.forEach((c, i) => { const xs = -12 + (i * 5.3) % 24, z = -5 - (i % 3) * 2.6; c.position.set(xs, 0, z); c.rotation.y = (xs > 0 ? -0.35 : 0.35); c.visible = Math.abs(xs - (ids.length ? pos[ids[0]].x : 0)) > 3.2; BLK.poseChar(c, i % 4 === 0 ? 'cheer' : 'idle', tt, false, 'happy', c.userData.ph, t); });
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
    let sx = 0, sy = 0; const sa = (sh.shake || 0) * shakeK * Math.max(0, 1 - tt / 0.9);
    if (sa > 0) { sx = Math.sin(t * 61) * 0.22 * sa; sy = Math.cos(t * 53) * 0.18 * sa; }
    const sideX = sh.cam === 'over' ? 2.4 : 0;
    const eye = new THREE.Vector3(tx + sideX + truck + sx + hx, cy + lift + sy + hy, (sh.cam === 'insert' ? 2.2 : spk.z) + dist), tgt = new THREE.Vector3(tx + truck * 0.6 + sx * 0.4, ty + sy * 0.4, sh.cam === 'insert' ? 2.2 : 0);
    if (theta) { const rel = eye.clone().sub(tgt), c = Math.cos(theta), s2 = Math.sin(theta); eye.set(tgt.x + rel.x * c + rel.z * s2, eye.y, tgt.z - rel.x * s2 + rel.z * c); }
    const roll = Math.sin(t * 0.7) * 0.007 * hh + (sh.dutch ? sh.dutch * 0.09 : 0);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0); camera.position.copy(eye); camera.lookAt(tgt);
    sun.target.position.set(tx, 0, -2); sun.position.set(tx + (TIMES.day.sunPos[0]), 24, 16);
    renderer.render(scene, camera);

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
