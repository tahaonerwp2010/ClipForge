// ClipForge: little visual effects for the stickman films (confetti, sparkles, "!" bubbles, hearts, dust, snow puffs...). Every effect is a pure function of time,
// so frames can be drawn in any order (the film is rendered in resumable pieces).
import { THREE } from './engine.js';

const tex = {}, cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const shapes = {
  dot: (g, w) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, w / 2, w * .4, 0, 7); g.fill(); },
  square: (g, w) => { g.fillStyle = '#fff'; g.fillRect(w * .2, w * .3, w * .6, w * .4); },
  star: (g, w) => { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? w * .17 : w * .45, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r); } g.closePath(); g.fill(); },
  spark: (g, w) => { g.fillStyle = '#fff'; g.beginPath(); const c = w / 2; g.moveTo(c, 0); g.quadraticCurveTo(c, c, w, c); g.quadraticCurveTo(c, c, c, w); g.quadraticCurveTo(c, c, 0, c); g.quadraticCurveTo(c, c, c, 0); g.fill(); },
  heart: (g, w) => { g.fillStyle = '#fff'; g.beginPath(); const c = w / 2; g.moveTo(c, w * .85); g.bezierCurveTo(w * .02, w * .55, w * .12, w * .12, c, w * .34); g.bezierCurveTo(w * .88, w * .12, w * .98, w * .55, c, w * .85); g.fill(); },
  puff: (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); },
};
const glyph = ch => cv(128, 128, (g, w) => { g.font = '900 96px "Archivo Black", Impact, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 14; g.strokeStyle = '#111'; g.strokeText(ch, w / 2, w / 2 + 6); g.fillStyle = '#fff'; g.fillText(ch, w / 2, w / 2 + 6); });
const T = k => tex[k] ||= shapes[k] ? cv(64, 64, shapes[k]) : glyph(k);
const rnd = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
const COL = ['#ff3b5c', '#ffd23c', '#35c46a', '#3b8bff', '#b45cff', '#ff8a2a'];

const KINDS = {   // (u = seconds since start, i = particle index, o = options) -> {p:[x,y,z], s:size, a:alpha, c:colour, k:texture, r:rotation}
  confetti: { n: 46, life: 2.2, f: (u, i, o) => { const a = rnd(i, 1) * 6.28, v = 1.2 + rnd(i, 2) * 2.6, up = 2.2 + rnd(i, 3) * 2.2; return { p: [Math.cos(a) * v * Math.min(u, 1) * .8, 1.2 + up * u - 3.4 * u * u + (o.y || 0), Math.sin(a) * v * Math.min(u, 1) * .4], s: .11 + rnd(i, 4) * .08, a: Math.min(1, (2.2 - u) * 2), c: COL[i % 6], k: i % 3 ? 'square' : 'dot', r: u * (3 + rnd(i, 5) * 8) }; } },
  sparkle: { n: 16, life: 1.6, f: (u, i) => { const a = rnd(i, 1) * 6.28, d = .35 + rnd(i, 2) * .5, t0 = rnd(i, 3) * .7, w = Math.max(0, Math.sin((u - t0) * 4.4)); return { p: [Math.cos(a) * d, .6 + rnd(i, 4) * 1.2 + u * .15, Math.sin(a) * d * .3], s: .2 * w + .02, a: u > t0 ? w : 0, c: i % 2 ? '#fff6a8' : '#ffffff', k: 'spark', r: u }; } },
  stars: { n: 6, life: 1.8, f: (u, i) => { const a = u * 4 + i * 1.05; return { p: [Math.cos(a) * .28, 1.78 + Math.sin(u * 5) * .03, Math.sin(a) * .08], s: .13, a: Math.min(1, (1.8 - u) * 2), c: '#ffd23c', k: 'star', r: 0 }; } },
  hearts: { n: 7, life: 2.2, f: (u, i) => { const t0 = i * .22, v = Math.max(0, u - t0); return { p: [Math.sin(v * 3 + i) * .25 + (i - 3) * .06, 1.5 + v * .8, 0], s: .2 * Math.min(1, v * 4), a: u < t0 ? 0 : Math.min(1, (2.2 - u) * 1.5), c: '#ff4d7e', k: 'heart', r: 0 }; } },
  pop: { n: 1, life: 1.5, f: (u, i, o) => ({ p: [0, 2.2 + .12 * Math.sin(u * 14) * Math.exp(-u * 3), 0], s: .55 * Math.min(1, u * 9) * (1 + .12 * Math.exp(-u * 5) * Math.sin(u * 22)), a: Math.min(1, (1.5 - u) * 3), c: '#ffffff', k: o.text || '!', r: 0 }) },
  dust: { n: 9, life: 1.1, f: (u, i, o) => ({ p: [(rnd(i, 1) - .5) * .9 + (o.dir || 0) * -u * .5, .12 + u * .35, rnd(i, 2) * .3], s: .18 + u * .35, a: Math.max(0, .55 - u * .5), c: o.c || '#d8c9a8', k: 'puff', r: 0 }) },
  snow: { n: 22, life: 1.6, f: (u, i) => { const a = rnd(i, 1) * 6.28; return { p: [Math.cos(a) * u * 1.2, .4 + rnd(i, 2) * 1.3 - u * .3, Math.sin(a) * u * .4], s: .08, a: Math.max(0, 1 - u * .6), c: '#ffffff', k: 'dot', r: 0 }; } },
  glow: { n: 3, life: 2.4, f: (u, i) => ({ p: [0, .9 + i * .02, .1], s: (.9 + u * .5) * (1 - i * .2), a: Math.max(0, .55 - u * .22) * (.6 + .4 * Math.sin(u * 8)), c: '#ffe78a', k: 'puff', r: 0 }) },
  smoke: { n: 8, life: 2.0, f: (u, i) => ({ p: [Math.sin(i + u * 2) * .2, .5 + u * .9 + i * .05, 0], s: .3 + u * .5, a: Math.max(0, .5 - u * .25), c: '#8d949c', k: 'puff', r: 0 }) },
  splash: { n: 18, life: 1.2, f: (u, i) => { const a = rnd(i, 1) * 6.28, v = .6 + rnd(i, 2) * 1.2; return { p: [Math.cos(a) * v * u * .6, .1 + 2.6 * u * rnd(i, 3) - 4 * u * u, Math.sin(a) * v * u * .3], s: .09, a: Math.max(0, 1.2 - u), c: '#9fdcff', k: 'dot', r: 0 }; } },
  impact: { n: 11, life: .5, f: (u, i) => { if (i === 0) return { p: [0, 1.1, .2], s: 1.5 * Math.min(1, u * 14), a: Math.max(0, 1 - u * 5), c: '#fff2a0', k: 'star', r: 0 }; const a = (i - 1) / 10 * 6.28 + .3, r = .25 + u * 2.4; return { p: [Math.cos(a) * r * .8, 1.1 + Math.sin(a) * r * .8, .2], s: .2 * (1 - u * 1.4), a: Math.max(0, 1 - u * 2.2), c: i % 2 ? '#ffd23c' : '#ffffff', k: 'star', r: 0 }; } },
  notes: { n: 5, life: 2.2, f: (u, i) => { const t0 = i * .3, v = Math.max(0, u - t0); return { p: [Math.sin(v * 3 + i * 2) * .3 + (i - 2) * .18, 1.7 + v * .7, 0], s: .26 * Math.min(1, v * 5), a: u < t0 ? 0 : Math.min(1, (2.2 - u) * 2), c: '#ffffff', k: '\u266A', r: 0 }; } },
  zzz: { n: 3, life: 2.4, f: (u, i) => { const t0 = i * .55, v = Math.max(0, u - t0); return { p: [.25 + v * .25 + i * .08, 1.8 + v * .6, 0], s: (.2 + i * .07) * Math.min(1, v * 4), a: u < t0 ? 0 : Math.min(1, (2.4 - u) * 1.5), c: '#ffffff', k: 'Z', r: 0 }; } },
  sweat: { n: 4, life: 1.0, f: (u, i) => { const a = (i - 1.5) * .7 - 1.57; return { p: [Math.cos(a) * (.3 + u * .5), 1.75 + Math.sin(a) * (.2 + u * .4) - 1.6 * u * u, 0], s: .1, a: Math.max(0, 1 - u * 1.1), c: '#8fd8ff', k: 'dot', r: 0 }; } },
  speed: { n: 10, life: .9, f: (u, i, o) => ({ p: [-(o.dir || 1) * (.5 + u * 2.2 + rnd(i, 1) * .8), .25 + rnd(i, 2) * 1.4, -.1], s: .14 * (1 - u), a: Math.max(0, .8 - u), c: '#ffffff', k: 'dot', r: 0 }) },
};
export const FX_KINDS = Object.keys(KINDS);

/** a pool of sprites added to a scene. update(t, events): events = [{kind, t0 (s), pos:[x,y,z], ...opts}] */
export const makeFx = scene => {
  const pool = []; const get = n => { while (pool.length < n) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T('dot'), transparent: true, depthWrite: false, depthTest: false, toneMapped: false })); s.renderOrder = 50; s.visible = false; scene.add(s); pool.push(s); } return pool; };
  return { update(t, events) {
    pool.forEach(s => s.visible = false); let k = 0;
    for (const e of events || []) { const K = KINDS[e.kind]; if (!K) continue; const u = t - e.t0; if (u < 0 || u > K.life) continue; const P = get(k + K.n);
      for (let i = 0; i < K.n; i++) { const d = K.f(u, i, e), s = P[k++]; if (!d || d.s <= .001 || d.a <= .01) { s.visible = false; continue; } s.visible = true; s.position.set(e.pos[0] + d.p[0], e.pos[1] + d.p[1], e.pos[2] + d.p[2]); s.scale.set(d.s, d.s, 1); s.material.map = T(d.k); s.material.color.set(d.c); s.material.opacity = Math.min(1, d.a); s.material.rotation = d.r || 0; } }
  } };
};
