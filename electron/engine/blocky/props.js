// Big, glossy 3D props for "insert" shots (a ringing phone, a cake, a tombstone, a clock...). Built from rounded blocks like the characters.
(function () {
  const B = window.BLK, bx = B.bx, M = B.M;
  const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const faceMat = (map, color) => new THREE.MeshPhysicalMaterial({ map, color: color || '#fff', roughness: 0.5, clearcoat: 0.4 });
  const cyl = (r1, r2, h, color, seg = 24) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), M(color)); m.castShadow = true; m.receiveShadow = true; return m; };
  const FONT = 'Arial Black, Impact, sans-serif';
  // 7-segment digit built from rounded bars (like the big balloon numbers in the reference reels)
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
  function digit(ch, color) {
    const g = new THREE.Group(), on = SEG[ch] || '', t = 0.5, L = 1.7, W = 1.2;
    const bar = (x, y, h, v) => bx(v ? t : 1.55, v ? L : t, t, color, x, y, 0, g);
    const pos = { a: [0, L * 1.0 + t * 0.5, 0], b: [W * 0.6, L * 0.5 + t * 0.25, 1], c: [W * 0.6, -L * 0.5 - t * 0.25, 1], d: [0, -L * 1.0 - t * 0.5, 0], e: [-W * 0.6, -L * 0.5 - t * 0.25, 1], f: [-W * 0.6, L * 0.5 + t * 0.25, 1], g: [0, 0, 0] };
    on.split('').forEach(k => { const p = pos[k]; bar(p[0], p[1], L, p[2]); });
    return g;
  }
  const COL = ['#ffb300', '#ff4f7b', '#35c6ff', '#7ddc4a'];
  const makers = {
    number(text) { const g = new THREE.Group(), s = String(text || '13').slice(0, 3); s.split('').forEach((ch, i) => { const d = digit(ch, COL[(s.length > 1 ? i : 0) % 4 === 0 ? 0 : 1]); d.position.x = (i - (s.length - 1) / 2) * 2.5; g.add(d); }); g.scale.setScalar(1.0); g.position.y = 3.6; return g; },
    phone() {
      const g = new THREE.Group(); bx(3.9, 0.5, 2.4, '#f2f2f2', 0, 0.25, 0, g); bx(3.6, 2.2, 1.7, '#e11d2e', 0, 1.5, 0, g);
      const d = cyl(0.88, 0.88, 0.14, '#f4f4f4'); d.rotation.x = Math.PI / 2; d.position.set(0.7, 1.55, 0.9); g.add(d);
      for (let i = 0; i < 10; i++) { const a = 0.5 + i * 0.52, h = cyl(0.13, 0.13, 0.12, '#4a4a4a', 12); h.rotation.x = Math.PI / 2; h.position.set(0.7 + Math.cos(a) * 0.62, 1.55 + Math.sin(a) * 0.62, 0.99); g.add(h); }
      const hub = cyl(0.3, 0.3, 0.14, '#e11d2e', 16); hub.rotation.x = Math.PI / 2; hub.position.set(0.7, 1.55, 1.0); g.add(hub);
      const sc = bx(1.15, 0.95, 0.12, '#0b120b', -1.0, 1.55, 0.9, g); g.userData.screen = sc;
      bx(3.4, 0.5, 0.75, '#e11d2e', 0, 2.85, 0, g); bx(0.6, 0.75, 0.8, '#c8921a', -1.5, 2.5, 0, g); bx(0.6, 0.75, 0.8, '#c8921a', 1.5, 2.5, 0, g);
      g.userData.ring = true; return g;
    },
    clock(text) {
      const g = new THREE.Group(), f = cyl(1.8, 1.8, 0.35, '#7a4a22', 40); f.rotation.x = Math.PI / 2; g.add(f);
      const face = cyl(1.55, 1.55, 0.4, '#ffffff', 40); face.rotation.x = Math.PI / 2; face.position.z = 0.04; g.add(face);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; bx(0.12, i % 3 ? 0.22 : 0.4, 0.06, '#222', Math.sin(a) * 1.25, Math.cos(a) * 1.25, 0.26, g).rotation.z = -a; }
      const hh = new THREE.Group(), mh = new THREE.Group(); hh.position.z = 0.32; mh.position.z = 0.36; g.add(hh, mh);
      const h1 = bx(0.16, 0.8, 0.08, '#222', 0, 0.4, 0, hh), m1 = bx(0.11, 1.15, 0.08, '#c1121f', 0, 0.57, 0, mh); g.userData.hands = [hh, mh]; g.scale.setScalar(1.2); return g;
    },
    cake() {
      const g = new THREE.Group(); const c1 = cyl(1.8, 1.8, 0.9, '#8a4b2a', 36); c1.position.y = 0.45; g.add(c1); const c2 = cyl(1.82, 1.82, 0.4, '#ffd3e1', 36); c2.position.y = 1.1; g.add(c2);
      const c3 = cyl(1.2, 1.2, 0.7, '#ff7aa8', 32); c3.position.y = 1.65; g.add(c3);
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, x = Math.cos(a) * 0.65, z = Math.sin(a) * 0.65; const cd = cyl(0.07, 0.07, 0.55, ['#35c6ff', '#ffd23f', '#7ddc4a', '#ff4f7b', '#b57cff'][i], 8); cd.position.set(x, 2.25, z); g.add(cd); const fl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffd23f' })); fl.scale.y = 1.5; fl.position.set(x, 2.65, z); fl.userData.flame = true; g.add(fl); }
      g.scale.setScalar(1.1); return g;
    },
    tombstone(text) {
      const g = new THREE.Group(); const t = tex(256, 320, (c, w, h) => { c.fillStyle = '#8b9199'; c.fillRect(0, 0, w, h); c.fillStyle = '#2b2f36'; c.font = `900 78px ${FONT}`; c.textAlign = 'center'; c.fillText('R.I.P.', w / 2, 130); c.font = `900 44px ${FONT}`; c.fillText(String(text || '').toUpperCase().slice(0, 9), w / 2, 205); });
      const m = [M('#8b9199'), M('#8b9199'), M('#a3a9b1'), M('#6d737a'), faceMat(t), M('#8b9199')];
      const s = new THREE.Mesh(B.RB(3, 3.6, 0.8, 0.28), m); s.position.y = 1.8; s.castShadow = true; g.add(s); bx(3.8, 0.4, 1.4, '#6d737a', 0, 0.2, 0, g); return g;
    },
    gift() { const g = new THREE.Group(); bx(2.6, 2.2, 2.6, '#e11d48', 0, 1.1, 0, g); bx(2.7, 0.5, 2.7, '#be123c', 0, 2.3, 0, g); bx(0.5, 2.3, 2.7, '#ffd23f', 0, 1.15, 0, g); bx(2.7, 0.5, 0.5, '#ffd23f', 0, 2.55, 0, g); bx(0.9, 0.7, 0.5, '#ffd23f', -0.55, 3.0, 0, g).rotation.z = 0.5; bx(0.9, 0.7, 0.5, '#ffd23f', 0.55, 3.0, 0, g).rotation.z = -0.5; return g; },
    heart() { const g = new THREE.Group(); const sh = new THREE.Shape(); sh.moveTo(0, -1.6); sh.bezierCurveTo(-2.6, 0.2, -1.5, 2, 0, 0.9); sh.bezierCurveTo(1.5, 2, 2.6, 0.2, 0, -1.6); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.9, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.3, bevelSegments: 6, curveSegments: 20 }), M('#ff2d55')); m.position.z = -0.45; m.position.y = 1.7; m.castShadow = true; g.add(m); return g; },
    money() { const g = new THREE.Group(); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) bx(1.5, 0.45, 0.8, '#2fa84f', (j - 0.5) * 1.7 + (i % 2) * 0.08, 0.25 + i * 0.5, (i % 2) * 0.05, g); bx(0.35, 2.05, 0.95, '#f5e6a8', 0, 1.0, 0, g).visible = false; const c = cyl(0.9, 0.9, 0.18, '#ffd23f', 28); c.rotation.x = Math.PI / 2; c.position.set(1.6, 1.3, 1.0); g.add(c); return g; },
    key() { const g = new THREE.Group(); const r = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.3, 14, 32), M('#ffc400')); r.position.y = 2.6; r.castShadow = true; g.add(r); bx(0.36, 2.4, 0.36, '#ffc400', 0, 1.0, 0, g); bx(0.8, 0.3, 0.3, '#ffc400', 0.4, 0.3, 0, g); bx(0.6, 0.3, 0.3, '#ffc400', 0.3, 0.8, 0, g); return g; },
    letter(text) { const g = new THREE.Group(); const t = tex(256, 160, (c, w, h) => { c.fillStyle = '#fff6df'; c.fillRect(0, 0, w, h); c.fillStyle = '#c1121f'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w / 2, h * 0.62); c.lineTo(w, 0); c.closePath(); c.fill(); c.fillStyle = '#7a5c2a'; c.font = `900 30px ${FONT}`; c.textAlign = 'center'; c.fillText(String(text || '').toUpperCase().slice(0, 12), w / 2, h * 0.88); });
      const m = [M('#fff6df'), M('#fff6df'), M('#fff6df'), M('#fff6df'), faceMat(t), M('#e8d9b0')]; const s = new THREE.Mesh(B.RB(3.6, 2.3, 0.25, 0.1), m); s.position.y = 1.4; s.castShadow = true; g.add(s); return g; },
    door(text) { const g = new THREE.Group(); bx(3.4, 5.2, 0.5, '#5a3a1e', 0, 2.6, 0, g); bx(2.8, 4.7, 0.3, '#8a5a2e', 0, 2.55, 0.2, g); const k = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), M('#ffd23f')); k.position.set(1.0, 2.5, 0.5); g.add(k); g.scale.setScalar(0.85); return g; },
  };
  const TYPES = Object.keys(makers);
  function makeProp(type, text) { const f = makers[type] || makers.gift; const g = f(text); g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); const w = new THREE.Group(); w.add(g); w.userData = { inner: g, type }; return w; }
  // pose = function of time: pop-in with overshoot, a slow turn, a small float; the phone shakes while it rings
  function poseProp(w, tt, t) {
    const g = w.userData.inner, a = Math.min(1, tt / 0.28), pop = a < 1 ? 1 - Math.pow(1 - a, 3) * (1 - Math.sin(a * 6) * 0.0) : 1;
    const over = 1 + 0.12 * Math.sin(Math.min(1, tt / 0.45) * Math.PI) * (1 - Math.min(1, tt / 0.45) * 0.4);
    w.scale.setScalar(Math.max(0.01, pop * over));
    w.rotation.y = Math.sin(t * 0.9) * 0.28 - 0.18; w.position.y = Math.sin(t * 1.7) * 0.08;
    if (g.userData.ring) { g.rotation.z = Math.sin(t * 46) * 0.035; g.position.y = Math.abs(Math.sin(t * 23)) * 0.04; }
    if (g.userData.hands) { g.userData.hands[0].rotation.z = -t * 0.35; g.userData.hands[1].rotation.z = -t * 4.2; }
    g.traverse(o => { if (o.userData.flame) o.scale.y = 1.4 + Math.sin(t * 17 + o.position.x * 9) * 0.35; });
  }
  window.BLK = Object.assign(window.BLK || {}, { makeProp, poseProp, PROP_TYPES: TYPES, PROP_Y: { number: 3.4 }, PROP_DIST: { number: 12.5, phone: 12, clock: 12, cake: 11, tombstone: 12, gift: 11, heart: 11, money: 10.5, key: 11, letter: 11, door: 15 } });
})();
