// ClipForge: a living background. People walk past, cars and trains cross the scene, planes and birds fly, animals wander, leaves and petals fall, ghosts float...
// Everything is a pure function of time t (the film is drawn in resumable pieces, in any order). specs: [{kind, ...options}]
import { THREE } from './engine.js';
import { person, randomLook, walkPose, runPose, stepLen, runLen } from './people.js';
import * as A from './life.js';

const rnd = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
const wrap = (v, a, b) => { const w = b - a; return ((v - a) % w + w) % w + a; };
const hw = z => (6 + Math.abs(z)) * .2 + 1.6;        // half of the width we can see at depth z
export const LIFE_KINDS = ['walkers', 'vehicle', 'train', 'flyer', 'wander', 'fall', 'tumbleweed', 'ghosts', 'bats', 'balloons'];
/** things the script can make happen in the background of one shot (the Director chooses them) */
export const EVENT_KINDS = [...LIFE_KINDS, 'fire', 'explosion', 'beam', 'lightning', 'crowd', 'meteor', 'rainbow', 'smoke'];

const tx = {}, tex = k => tx[k] ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff';
  if (k === 'leaf') { g.beginPath(); g.ellipse(32, 32, 26, 12, .6, 0, 7); g.fill(); } else if (k === 'ghost') { g.beginPath(); g.arc(32, 26, 18, Math.PI, 0); g.lineTo(50, 58); for (let i = 0; i < 4; i++) g.quadraticCurveTo(46 - i * 9, 48, 41 - i * 9, 58); g.lineTo(14, 26); g.fill(); g.fillStyle = '#223'; g.beginPath(); g.arc(25, 28, 3.5, 0, 7); g.arc(39, 28, 3.5, 0, 7); g.fill(); g.beginPath(); g.ellipse(32, 38, 4, 5, 0, 0, 7); g.fill(); }
  else if (k === 'bat') { g.beginPath(); g.moveTo(32, 30); g.quadraticCurveTo(46, 8, 62, 26); g.quadraticCurveTo(52, 26, 48, 38); g.quadraticCurveTo(40, 30, 32, 44); g.quadraticCurveTo(24, 30, 16, 38); g.quadraticCurveTo(12, 26, 2, 26); g.quadraticCurveTo(18, 8, 32, 30); g.fill(); }
  else if (k === 'puff') { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.45, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
  else if (k === 'bolt') { g.clearRect(0, 0, 64, 64); g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath(); g.moveTo(34, 0); g.lineTo(24, 18); g.lineTo(38, 28); g.lineTo(22, 46); g.lineTo(30, 64); g.stroke(); }
  else { g.beginPath(); g.arc(32, 32, 26, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const sprite = (k, c, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(k), color: c, transparent: true, depthWrite: false, toneMapped: false })); m.scale.set(s, s, 1); return m; };

/** adds the living things of `specs` to scene s. H = ground height fn, mk = (name) => 3D group. Returns { update(t) } */
export const makeLife = (s, H, specs, mk) => {
  const ups = [];
  (specs || []).slice(0, 8).forEach((sp, si) => { try {
    const seed = si * 17 + 3;
    if (sp.kind === 'walkers') {
      const n = Math.min(8, sp.n || 5), z0 = sp.z ? sp.z[0] : -6, z1 = sp.z ? sp.z[1] : -13, P = [];
      for (let i = 0; i < n; i++) { const h = 1.5 + rnd(i, seed) * .32, z = z0 + (z1 - z0) * (i + rnd(i, 4)) / n, p = person(s, randomLook(seed * 7 + i * 3), h); P.push({ p, h, z, v: (.55 + rnd(i, 5) * .55) * (sp.speed || 1), d: rnd(i, 6) > .5 ? 1 : -1, x0: (rnd(i, 7) - .5) * 2 * hw(z) }); }
      ups.push(t => P.forEach(q => { const w = hw(q.z), x = wrap(q.x0 + q.d * q.v * t, -w, w), ph = q.v * t / stepLen(q.h) + 1; q.p.at(x, H(x, q.z), q.z).pose({ ...walkPose(ph, q.d), face: 'calm', blink: false }); }));
    } else if (sp.kind === 'vehicle' || sp.kind === 'train') {
      const parts = sp.kind === 'train' ? (sp.parts || ['steam engine', 'coal wagon', 'box car', 'flat wagon']) : [sp.name || 'pickup truck'], z = sp.z ?? -9, v = sp.speed || (sp.kind === 'train' ? 5 : 6), d = sp.dir || 1, g = new THREE.Group(), gap = sp.kind === 'train' ? 5.2 : 0, span = 150 + gap * parts.length;
      parts.forEach((nm, i) => { try { const o = mk(nm); o.position.x = -i * gap * d; o.rotation.y = d > 0 ? 0 : Math.PI; g.add(o); } catch (e) { } }); g.position.z = z; s.add(g);
      const off = (sp.phase ?? rnd(si, 9)) * span; ups.push(t => { const x = wrap(off + d * v * t, -span / 2, span / 2); g.position.set(x, H(x, z), z); });
    } else if (sp.kind === 'flyer') {
      const o = mk(sp.name || 'biplane'), y = sp.y || 11, z = sp.z ?? -26, v = sp.speed || 7, d = sp.dir || 1; o.rotation.y = d > 0 ? 0 : Math.PI; s.add(o); const span = 200, off = sp.ev ? -d * 9 : rnd(si, 3) * span;
      ups.push(t => { const x = wrap(off + d * v * t, -span / 2, span / 2); o.position.set(x, y + Math.sin(t * .7) * 1.2, z); o.rotation.z = Math.sin(t * .7) * .06; });
    } else if (sp.kind === 'wander') {
      const box = sp.box || [-9, 9, -8, -3], names = sp.names || ['sheep'], list = [];
      for (let i = 0; i < Math.min(8, sp.n || 4); i++) { const o = mk(names[i % names.length]); s.add(o); list.push({ o, cx: box[0] + (box[1] - box[0]) * rnd(i, seed), cz: box[2] + (box[3] - box[2]) * rnd(i, seed + 1), rx: .8 + rnd(i, 3) * 1.4, rz: .4 + rnd(i, 4) * .7, w: .15 + rnd(i, 5) * .18, ph: rnd(i, 6) * 6.28 }); }
      ups.push(t => list.forEach(q => { const a = t * q.w + q.ph, x = q.cx + Math.sin(a) * q.rx, z = q.cz + Math.cos(a * 1.3) * q.rz, dx = Math.cos(a) * q.rx * q.w, dz = -Math.sin(a * 1.3) * q.rz * q.w * 1.3; q.o.position.set(x, H(x, z) + Math.abs(Math.sin(t * 4 + q.ph)) * .03, z); q.o.rotation.y = Math.atan2(dx, dz) - Math.PI / 2 + Math.PI / 2; }));
    } else if (sp.kind === 'fall') {
      const n = Math.min(70, sp.n || 40), k = sp.shape || 'leaf', cols = sp.cols || ['#d9812e', '#c8562e', '#e0a43a'], sc = sp.size || .16, up = sp.up ? -1 : 1, list = [];
      for (let i = 0; i < n; i++) { const m = sprite(k, cols[i % cols.length], sc * (.7 + rnd(i, 3) * .7)); s.add(m); list.push({ m, x: (rnd(i, 1) - .5) * 14, z: -1 + rnd(i, 2) * -9, sp: (.35 + rnd(i, 4) * .5) * (sp.speed || 1), ph: rnd(i, 5) * 6.28, h: sp.h || 6 }); }
      ups.push(t => list.forEach(q => { const y = up > 0 ? q.h - wrap(t * q.sp + q.ph * 3, 0, q.h) : wrap(t * q.sp + q.ph * 3, 0, q.h); q.m.position.set(q.x + Math.sin(t * .8 + q.ph) * .8, y + .1, q.z); q.m.material.rotation = t * 1.5 + q.ph; }));
    } else if (sp.kind === 'tumbleweed') {
      const g = new THREE.Mesh(new THREE.IcosahedronGeometry(.42, 1), new THREE.MeshStandardMaterial({ color: '#8a6a3a', wireframe: true, roughness: 1 })); s.add(g); const z = sp.z ?? -4.6;
      ups.push(t => { const x = wrap(t * 1.4 - 4, -9, 9); g.position.set(x, H(x, z) + .45 + Math.abs(Math.sin(t * 3)) * .15, z); g.rotation.z = -x * 2.4; });
    } else if (sp.kind === 'ghosts') {
      const list = []; for (let i = 0; i < Math.min(5, sp.n || 3); i++) { const m = sprite('ghost', '#dfeaff', 1.2 + rnd(i, 2) * .5); m.material.opacity = .55; s.add(m); list.push({ m, x: (rnd(i, 1) - .5) * 9, z: -4 - rnd(i, 3) * 6, ph: rnd(i, 4) * 6.28 }); }
      ups.push(t => list.forEach(q => { q.m.position.set(q.x + Math.sin(t * .5 + q.ph) * 1.6, 1.3 + Math.sin(t * 1.1 + q.ph) * .35, q.z); q.m.material.opacity = .35 + .25 * Math.sin(t * .9 + q.ph); }));
    } else if (sp.kind === 'bats') {
      const list = []; for (let i = 0; i < Math.min(8, sp.n || 5); i++) { const m = sprite('bat', '#14121c', .5); s.add(m); list.push({ m, r: 2 + rnd(i, 1) * 3, y: 4 + rnd(i, 2) * 3, z: -5 - rnd(i, 3) * 6, w: .5 + rnd(i, 4), ph: rnd(i, 5) * 6.28 }); }
      ups.push(t => list.forEach(q => { const a = t * q.w + q.ph; q.m.position.set(Math.sin(a) * q.r * 1.8, q.y + Math.sin(a * 3) * .5, q.z); q.m.scale.set(.5, .5 * (.4 + .6 * Math.abs(Math.sin(t * 12 + q.ph))), 1); }));
    } else if (sp.kind === 'balloons') {
      const cols = ['#e5342b', '#ffd23c', '#4a6fe0', '#35c46a', '#f07ab0'], list = []; for (let i = 0; i < Math.min(8, sp.n || 5); i++) { const m = sprite('dot', cols[i % 5], .8); const st = sprite('dot', '#ffffff', .02); s.add(m); list.push({ m, x: (rnd(i, 1) - .5) * 12, z: -6 - rnd(i, 3) * 6, v: .5 + rnd(i, 2) * .4, ph: rnd(i, 4) * 6.28 }); }
      ups.push(t => list.forEach(q => { q.m.position.set(q.x + Math.sin(t * .6 + q.ph) * .7, 1.5 + wrap(t * q.v + q.ph * 3, 0, 11), q.z); }));

    } else if (sp.kind === 'fire' || sp.kind === 'smoke') {
      const ax = sp.ax ?? 0, az = sp.az ?? -4, size = sp.size || 1.4, y0 = H(ax, az), fl = [], sm = [], isFire = sp.kind === 'fire';
      if (isFire) for (let i = 0; i < 24; i++) { const m = sprite('puff', '#ffb02e', size * .6); m.material.blending = THREE.AdditiveBlending; s.add(m); fl.push({ m, ph: rnd(i, 1), x: (rnd(i, 2) - .5) * size * .6, sp: 1 + rnd(i, 3) * .8 }); }
      for (let i = 0; i < 9; i++) { const m = sprite('puff', '#8a9098', size * .9); s.add(m); sm.push({ m, ph: rnd(i, 4), x: (rnd(i, 5) - .5) * size * .4 }); }
      const base = isFire ? sprite('puff', '#ff7a1a', size * 1.3) : null, L = isFire ? new THREE.PointLight('#ff8a2a', 0, 14, 1.6) : null; if (base) { base.material.blending = THREE.AdditiveBlending; s.add(base); base.position.set(ax, y0 + size * .5, az + .2); } if (L) { L.position.set(ax, y0 + size, az + 1); s.add(L); }
      ups.push(t => { const grow = Math.min(1, t / 1.6); fl.forEach(q => { const u = (t * .9 * q.sp + q.ph) % 1; q.m.position.set(ax + q.x * (1 - u), y0 + .1 + u * size * 1.7, az + .1); const k = size * (.75 - u * .6) * grow; q.m.scale.set(k, k, 1); q.m.material.opacity = (1 - u) * grow; q.m.material.color.setHSL(.13 - .12 * u, 1, .55); });
        sm.forEach(q => { const u = (t * .35 + q.ph) % 1; q.m.position.set(ax + q.x + Math.sin(t + q.ph * 6) * .3 + u * .5, y0 + size * (isFire ? 1.6 : .4) + u * size * 2.8, az); const k = size * (.5 + u * 1.3) * Math.min(1, t / 2); q.m.scale.set(k, k, 1); q.m.material.opacity = Math.min(1, t / 2) * (isFire ? .22 : .4) * (1 - u); });
        if (base) { base.material.opacity = .3 * grow * (.85 + .15 * Math.sin(t * 17)); } if (L) L.intensity = 7 * grow * (.8 + .2 * Math.sin(t * 23) * Math.sin(t * 9)); });
    } else if (sp.kind === 'explosion') {
      const ax = sp.ax ?? 0, az = sp.az ?? -5, d = sp.delay ?? .3, size = sp.size || 1.6, y0 = H(ax, az) + .5, flash = sprite('puff', '#fff6d0', 8), ball = sprite('puff', '#ff8a2a', 2), deb = [], smk = [], L = new THREE.PointLight('#ffb050', 0, 26, 1.5);
      flash.material.blending = THREE.AdditiveBlending; ball.material.blending = THREE.AdditiveBlending; s.add(flash, ball, L); L.position.set(ax, y0 + 1, az + 1.5);
      for (let i = 0; i < 26; i++) { const m = sprite(i % 3 ? 'dot' : 'leaf', i % 2 ? '#ffb02e' : '#3a3030', .12 + rnd(i, 1) * .1); s.add(m); deb.push({ m, a: rnd(i, 2) * 6.28, v: 2 + rnd(i, 3) * 5, up: 3 + rnd(i, 4) * 6 }); }
      for (let i = 0; i < 10; i++) { const m = sprite('puff', '#3b3b42', 1); s.add(m); smk.push({ m, ph: rnd(i, 5), x: (rnd(i, 6) - .5) * 2 }); }
      ups.push(t => { const u = t - d, on = u > 0; flash.visible = ball.visible = on && u < 2.2; flash.position.set(ax, y0 + 1, az + .5); ball.position.set(ax, y0 + 1 + u * .6, az + .4);
        if (on) { flash.material.opacity = Math.exp(-u * 7); flash.scale.setScalar(5 * size * Math.min(1, u * 8 + .2)); ball.material.opacity = Math.max(0, 1 - u * .6); const k = size * (1.5 + u * 5); ball.scale.set(k, k, 1); ball.material.color.setHSL(.09 - Math.min(.09, u * .06), 1, .5); }
        L.intensity = on ? 45 * Math.exp(-u * 4.5) : 0; deb.forEach(q => { q.m.visible = on && u < 2.4; if (on) q.m.position.set(ax + Math.cos(q.a) * q.v * u * .7, y0 + q.up * u - 5 * u * u, az + Math.sin(q.a) * q.v * u * .25); });
        smk.forEach(q => { q.m.visible = on; if (on) { const w = Math.min(u, 6); q.m.position.set(ax + q.x + w * .35, y0 + .5 + w * (.7 + q.ph), az); const k = size * (1 + w * 1.1); q.m.scale.set(k, k, 1); q.m.material.opacity = Math.max(0, .55 - w * .08) * Math.min(1, u * 3); } }); });
    } else if (sp.kind === 'beam') {
      const ax = sp.ax ?? 0, az = sp.az ?? -2, d = sp.delay ?? .2, size = sp.size || 1, y0 = H(ax, az), top = y0 + 13, col = sp.color || '#8dffd0', hgt = top - y0;
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), cone = new THREE.Mesh(new THREE.CylinderGeometry(.35 * size, 1.15 * size, hgt, 28, 1, true), mat), core = new THREE.Mesh(new THREE.CylinderGeometry(.12 * size, .45 * size, hgt, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), pool = sprite('puff', col, 3 * size), sp2 = [];
      pool.material.blending = THREE.AdditiveBlending; s.add(cone, core, pool); for (let i = 0; i < 14; i++) { const m = sprite('dot', '#d8fff0', .12); m.material.blending = THREE.AdditiveBlending; s.add(m); sp2.push({ m, ph: rnd(i, 1), x: (rnd(i, 2) - .5) * 1.6 * size }); }
      ups.push(t => { const u = t - d, on = u > 0, grow = Math.min(1, Math.max(0, u / .45)), pulse = .8 + .2 * Math.sin(t * 22); cone.visible = core.visible = pool.visible = on;
        const len = hgt * grow; cone.scale.y = core.scale.y = Math.max(.01, grow); cone.position.set(ax, top - len / 2, az); core.position.set(ax, top - len / 2, az); mat.opacity = .2 * pulse * Math.min(1, u * 4); core.material.opacity = .38 * pulse * Math.min(1, u * 4);
        pool.position.set(ax, y0 + .15, az + .1); pool.scale.set(3 * size * (.9 + .15 * Math.sin(t * 14)), 1.1 * size, 1); pool.material.opacity = grow > .95 ? .8 : 0;
        sp2.forEach(q => { q.m.visible = on && grow > .5; const k = (u * .8 + q.ph) % 1; q.m.position.set(ax + q.x * (1 - k * .5), y0 + k * hgt * .75, az + .05); q.m.material.opacity = 1 - k; }); });
    } else if (sp.kind === 'lightning') {
      const bolt = sprite('bolt', '#e8f0ff', 1), L = new THREE.PointLight('#bcd0ff', 0, 60, 1.2); bolt.scale.set(2.2, 10, 1); bolt.material.blending = THREE.AdditiveBlending; s.add(bolt, L); L.position.set(0, 9, -8);
      ups.push(t => { const c = t % 3.2, hit = (c > .5 && c < .62) || (c > .72 && c < .8) || (t > 2 && (t % 5.1) > 1.9 && (t % 5.1) < 2.0), k = Math.floor(t / 3.2); bolt.visible = hit; L.intensity = hit ? 110 : 0; if (hit) { bolt.position.set((rnd(k, 3) - .5) * 14, 9, -14); bolt.scale.x = rnd(k, 4) > .5 ? 2.2 : -2.2; } });
    } else if (sp.kind === 'crowd') {
      const n = Math.min(8, sp.n || 6), mode = sp.mode || 'gather', ax = sp.ax ?? 0, az = sp.az ?? -4, dur = sp.dur || 1.8, P = [], d0 = sp.delay ?? 0;
      for (let i = 0; i < n; i++) { const h = 1.5 + rnd(i, seed) * .3, tz = az - (i % 2) * .9 - rnd(i, 3) * .6, side = i % 2 ? 1 : -1, tx = ax + side * (1.7 + Math.floor(i / 2) * .8), e = (hw(tz) + .6) * side, p = person(s, randomLook(seed * 5 + i * 11), h); P.push({ p, h, tz, tx, e, side, ph: rnd(i, 8) * 6.28 }); }
      ups.push(t => P.forEach(q => { const u = Math.max(0, Math.min(1, (t - d0) / dur)), e = u * u * (3 - 2 * u), run = mode === 'flee' || sp.run;
        const from = mode === 'flee' ? q.tx : q.e, to = mode === 'flee' ? q.e * 1.4 : q.tx, x = from + (to - from) * e, moving = u > 0 && u < 1 && (t - d0) > 0 || (mode === 'flee' && u >= 0 && t - d0 > 0 && u < 1);
        const dir = Math.sign(to - from) || 1, dist = Math.abs(x - from), ph = dist / (run ? runLen(q.h) : stepLen(q.h)) + 1, lt = t - d0 - dur;
        let pose; if (mode === 'flee' ? (t - d0) <= 0 : false) pose = { hands: [[-120, 92], [120, 92]] }; else if (u < 1 && (t - d0) > 0 || mode === 'flee') pose = { ...(run ? runPose : walkPose)(ph, dir) }; else pose = mode === 'cheer' || mode === 'gather' ? { hands: [[-150, 400 + 40 * Math.sin(t * 9 + q.ph)], [150, 400 - 40 * Math.sin(t * 9 + q.ph)]] } : { hands: [[-120, 92], [120, 92]] };
        const air = u >= 1 && mode !== 'flee' ? Math.abs(Math.sin(t * 6 + q.ph)) * .12 : 0; q.p.at(x, H(x, q.tz) + air, q.tz).pose({ ...pose, face: mode === 'flee' ? 'shock' : 'grin', blink: false }); }));
    } else if (sp.kind === 'meteor') {
      const m = sprite('puff', '#ffffff', 1); m.material.blending = THREE.AdditiveBlending; m.scale.set(5, .22, 1); s.add(m);
      ups.push(t => { const c = (t + 0.3) % 2.4, u = c / 1.1; m.visible = u < 1; m.position.set(-24 + u * 40, 32 - u * 14, -120); m.material.rotation = .33; m.material.opacity = Math.sin(u * Math.PI); });
    } else if (sp.kind === 'rainbow') {
      const g = new THREE.Group(); ['#e5342b', '#f58a2a', '#ffd23c', '#35c46a', '#3b8bff', '#8a4aff'].forEach((c, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(60 - i * 1.6, .9, 6, 80, Math.PI), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .55, toneMapped: false, depthWrite: false })); g.add(m); }); g.position.set(sp.ax ?? -6, -40, -95); s.add(g);
      ups.push(t => { g.children.forEach(m => m.material.opacity = Math.min(.55, t * .3)); });
    }
  } catch (e) { (window.__stickErrors ||= []).push('life ' + sp.kind + ': ' + String(e.message).slice(0, 150)); } });
  return { update: t => ups.forEach(f => { try { f(t); } catch (e) { console.error('life update error: ' + e.message); (window.__stickErrors ||= []).length < 20 && window.__stickErrors.push('life update: ' + e.message); } }) };
};

/** ready-made background life for a place id (or any text describing it) */
/** an event of the script (fire, explosion, a crowd...) that exists only while its shot is on. Returns {show(v), update(t)}: t is seconds since the shot started. */
export const makeEvent = (s, H, spec, mk) => {
  spec = spec.kind === 'flyer' ? { ...spec, ev: 1, y: spec.y || 7, z: spec.z ?? -14, speed: spec.speed || 5 } : spec; const root = s.scene || s, before = new Set(root.children), L = makeLife(s, H, [spec], mk), mine = []; root.children.forEach(c => { if (!before.has(c)) mine.push(c); });
  let vis = true; const show = v => { if (v === vis) return; vis = v; mine.forEach(c => { if (c.isLight) { if (!v) c.intensity = 0; } else c.visible = v; }); }; show(false);
  return { show, update: t => { L.update(t); } };
};
export const lifeFor = id => {
  const L = [], has = r => r.test(id);
  if (has(/town|market|festival|funfair|station|village|park|city|castle|old_west|garden|square|ghost_town|racetrack/)) L.push({ kind: 'walkers', n: has(/city|market|funfair|festival|square/) ? 7 : 4 });
  if (has(/city|highway|gas_station|junkyard|construction|town_square/)) L.push({ kind: 'vehicle', name: 'pickup truck', z: -10, speed: 5 + (id.length % 3), dir: id.length % 2 ? 1 : -1 });
  if (has(/station|train_yard|train_night|railway/)) L.push({ kind: 'train', z: -15, speed: 4.5, dir: -1 });
  if (has(/airfield|mountain|cliff|desert|canyon|pyramid/)) L.push({ kind: 'flyer', name: has(/airfield/) ? 'biplane' : 'biplane', y: 13, z: -30, speed: 6 });
  if (has(/sheep/)) L.push({ kind: 'wander', names: ['sheep'], n: 5, box: [-8, 8, -9, -4] });
  if (has(/chicken|farm|barn|orchard/)) L.push({ kind: 'wander', names: ['chicken'], n: 4, box: [-6, 6, -6, -2.6] });
  if (has(/autumn|pumpkin/)) L.push({ kind: 'fall', shape: 'leaf', n: 46, cols: ['#d9812e', '#c8562e', '#e0a43a', '#a8482a'] });
  if (has(/cherry|blossom|spring/)) L.push({ kind: 'fall', shape: 'leaf', n: 44, cols: ['#f7c9d6', '#f4b6c8', '#fbdde6'], size: .13 });
  if (has(/snow|winter|igloo/)) L.push({ kind: 'fall', shape: 'dot', n: 55, cols: ['#ffffff'], size: .07, speed: 1.1 });
  if (has(/desert|oasis|old_west|gas_station|pyramid|canyon/)) L.push({ kind: 'tumbleweed' });
  if (has(/haunted|graveyard|ghost/)) { L.push({ kind: 'ghosts', n: 3 }, { kind: 'bats', n: 5 }); }
  if (has(/funfair|festival|garden_party|market/)) L.push({ kind: 'balloons', n: 5 });
  if (has(/alien|moon|volcano/)) L.push({ kind: 'fall', shape: 'dot', n: 30, cols: has(/volcano/) ? ['#ff8a2a', '#ffd23c'] : ['#9fd8ff', '#c9a8ff'], size: .08, up: 1, speed: .6 });
  if (has(/swamp|rainy_forest|foggy|forest/) && !has(/snow/)) L.push({ kind: 'fall', shape: 'leaf', n: 24, cols: ['#6aa84f', '#8cc152'], size: .12 });
  return L.slice(0, 6);
};
