// ClipForge: a tiny "kit" API so a 3D object can be written in a few lines (by us, or by the AI for a story). Every object is a function of K that returns a THREE.Group,
// standing on the ground at (0,0,0), +y up, real size in metres (a person is 1.6 m). Colours are hex strings. For the box/cyl/cone/sph/tor helpers y is the BOTTOM of the part.
import { THREE } from './engine.js';
import * as R from './rich.js';

export const ERRORS = (window.__stickErrors ||= []);
export const err = m => { if (ERRORS.length < 40) ERRORS.push(String(m).slice(0, 300)); };

const mk = (geo, col, x, y, z, o = {}) => {
  const m = R.M(geo, o.emit ? new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: o.emit, roughness: .6 }) : R.mat(col, { rough: o.rough, metal: o.metal, two: o.two }));
  m.position.set(x, y, z); if (o.ry) m.rotation.y = o.ry; if (o.rx) m.rotation.x = o.rx; if (o.rz) m.rotation.z = o.rz; if (o.sx || o.sy || o.sz) m.scale.set(o.sx || 1, o.sy || 1, o.sz || 1); return m;
};
export const K = {
  THREE,
  box: (w, h, d, c, x = 0, y = 0, z = 0, o) => mk(new THREE.BoxGeometry(w, h, d), c, x, y + h / 2, z, o),
  cyl: (rt, rb, h, c, x = 0, y = 0, z = 0, o) => mk(new THREE.CylinderGeometry(rt, rb, h, (o && o.seg) || 22), c, x, y + h / 2, z, o),
  cone: (r, h, c, x = 0, y = 0, z = 0, o) => mk(new THREE.ConeGeometry(r, h, (o && o.seg) || 22), c, x, y + h / 2, z, o),
  sph: (r, c, x = 0, y = 0, z = 0, o) => mk(new THREE.SphereGeometry(r, 26, 18), c, x, y + r, z, o),
  tor: (r, t, c, x = 0, y = 0, z = 0, o) => mk(new THREE.TorusGeometry(r, t, 10, 30), c, x, y + r, z, o),
  group: (...k) => { const g = new THREE.Group(); k.flat().forEach(c => c && g.add(c)); return g; },
  move: (g, x = 0, y = 0, z = 0, ry = 0, s = 1) => { g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); return g; },
  light: (col, k, dist, x, y, z) => { const l = new THREE.PointLight(col, k, dist, 1.7); l.position.set(x, y, z); return l; },
  ring: (n, f) => Array.from({ length: n }, (_, i) => f(i, i / n * Math.PI * 2)),
  rnd: (seed = 1) => { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); },
};
const BAN = /\b(fetch|XMLHttpRequest|WebSocket|import|eval|Function|document|window|globalThis|self|localStorage|require|process|constructor|__proto__|prototype|setTimeout|setInterval|while)\b|for\s*\(\s*;\s*;/;
const NAMES = Object.keys(K).join(',');
/** compiles an object written as a function body: uses K helpers, returns a group. Throws a clear message when the code is not allowed or broken. */
export const compile = (name, code) => {
  const src = String(code || ''); if (src.length > 9000) throw new Error('object "' + name + '" is too long'); const b = src.match(BAN); if (b) throw new Error('object "' + name + '" uses "' + b[0] + '" which is not allowed');
  const f = new Function('K', `"use strict"; const {${NAMES}} = K; ${src}`);
  return () => { const g = f(K); if (!g || !g.isObject3D) throw new Error('object "' + name + '" must return a group (use group(...))'); g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g; };
};
