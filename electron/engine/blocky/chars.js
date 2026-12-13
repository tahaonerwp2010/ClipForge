// Blocky characters (original design): head + torso + 2 arms + 2 legs made of boxes, a painted face and a few hair / hat / extra pieces.
// Everything is a pure function of time, so a frame can be drawn for any moment (needed to render the video frame by frame).
/* global THREE */
const FACE_CACHE = {};
function faceTexture(skin, expr, open) {
  const key = skin + '|' + expr + '|' + open;
  if (FACE_CACHE[key]) return FACE_CACHE[key];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = skin; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#1b1b1b'; g.strokeStyle = '#1b1b1b'; g.lineWidth = 7; g.lineCap = 'round';
  const eye = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); };
  const ex = [40, 88];
  if (expr === 'happy' || expr === 'laugh') { ex.forEach(x => { g.beginPath(); g.arc(x, 56, 11, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }); }
  else if (expr === 'sleepy') { ex.forEach(x => { g.beginPath(); g.moveTo(x - 11, 56); g.lineTo(x + 11, 56); g.stroke(); }); }
  else if (expr === 'shock' || expr === 'scared') { ex.forEach(x => { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, 54, 15, 0, 6.3); g.fill(); g.fillStyle = '#1b1b1b'; eye(x, 54, 6); }); }
  else if (expr === 'angry') { ex.forEach(x => eye(x, 58, 8)); g.beginPath(); g.moveTo(24, 36); g.lineTo(54, 48); g.moveTo(104, 36); g.lineTo(74, 48); g.stroke(); }
  else if (expr === 'sad') { ex.forEach(x => eye(x, 58, 8)); g.beginPath(); g.moveTo(26, 44); g.lineTo(54, 36); g.moveTo(102, 44); g.lineTo(74, 36); g.stroke(); }
  else { ex.forEach(x => eye(x, 56, 9)); }
  // mouth
  g.fillStyle = '#7a1f1f';
  if (open) {
    const h = (expr === 'shock' || expr === 'scared') ? 30 : expr === 'laugh' ? 28 : 20;
    g.beginPath(); g.ellipse(64, 96, expr === 'shock' ? 16 : 24, h / 2 + 3, 0, 0, 6.3); g.fill();
    if (expr === 'laugh' || expr === 'happy') { g.fillStyle = '#fff'; g.fillRect(44, 86, 40, 7); }
  } else if (expr === 'happy' || expr === 'laugh') { g.beginPath(); g.arc(64, 84, 22, 0.15, Math.PI - 0.15); g.stroke(); }
  else if (expr === 'sad' || expr === 'scared') { g.beginPath(); g.arc(64, 112, 20, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
  else if (expr === 'shock') { g.beginPath(); g.ellipse(64, 98, 10, 13, 0, 0, 6.3); g.fill(); }
  else if (expr === 'angry') { g.beginPath(); g.moveTo(42, 100); g.lineTo(86, 100); g.stroke(); }
  else if (expr === 'smirk') { g.beginPath(); g.arc(70, 88, 20, 0.2, Math.PI * 0.6); g.stroke(); }
  else { g.beginPath(); g.arc(64, 86, 20, 0.25, Math.PI - 0.25); g.stroke(); }
  if (expr === 'happy' || expr === 'laugh' || expr === 'shy') { g.fillStyle = 'rgba(255,90,110,.35)'; g.beginPath(); g.ellipse(26, 82, 12, 7, 0, 0, 6.3); g.ellipse(102, 82, 12, 7, 0, 0, 6.3); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (FACE_CACHE[key] = t);
}

// Glossy "toy plastic" look: soft rounded edges + a clear-coat so lights and the sky reflect on every block.
const M = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.46, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.28, envMapIntensity: 0.85 });
const RB_CACHE = {};
function RB(w, h, d, r) {
  r = Math.min(r == null ? 0.1 : r, Math.min(w, h, d) * 0.3);
  const key = [w, h, d, r].map(n => n.toFixed(3)).join('_'); if (RB_CACHE[key]) return RB_CACHE[key];
  const g = new THREE.BoxGeometry(w, h, d, 4, 4, 4), p = g.attributes.position, n = g.attributes.normal;
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r, v = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3();
  const cl = (x, a) => Math.max(-a, Math.min(a, x));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); c.set(cl(v.x, hx), cl(v.y, hy), cl(v.z, hz)); q.copy(v).sub(c);
    if (q.lengthSq() > 1e-10) { q.normalize(); v.copy(c).addScaledVector(q, r); p.setXYZ(i, v.x, v.y, v.z); n.setXYZ(i, q.x, q.y, q.z); }
  }
  return (RB_CACHE[key] = g);
}
function bx(w, h, d, color, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(RB(w, h, d, 0.11 * Math.min(1, Math.min(w, h, d) * 2)), color && color.isMaterial ? color : M(color));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; if (parent) parent.add(m); return m;
}

function makeChar(look) {
  const L = Object.assign({ skin: '#f1c27d', shirt: '#3b82f6', pants: '#334155', hair: 'short', hairColor: '#3a2a1a', hat: null, hatColor: '#d33', extra: null, shoes: '#222' }, look || {});
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const skinM = M(L.skin);
  // legs (pivot at hip)
  const legL = new THREE.Group(), legR = new THREE.Group(); legL.position.set(-0.5, 2, 0); legR.position.set(0.5, 2, 0);
  [legL, legR].forEach(l => { bx(0.96, 1.6, 1, L.pants, 0, -0.8, 0, l); bx(0.98, 0.45, 1.04, L.shoes, 0, -1.78, 0.02, l); body.add(l); });
  // torso
  const torso = new THREE.Group(); torso.position.set(0, 3, 0); body.add(torso);
  bx(2, 2, 1, L.shirt, 0, 0, 0, torso);
  if (L.extra === 'apron') bx(1.5, 1.7, 0.08, '#f5f5f5', 0, -0.1, 0.54, torso);
  if (L.extra === 'vest') bx(2.04, 1.5, 1.04, '#f59e0b', 0, 0.2, 0, torso);
  if (L.extra === 'tie') bx(0.3, 1.2, 0.08, '#b91c1c', 0, 0.25, 0.54, torso);
  if (L.extra === 'badge') bx(0.45, 0.45, 0.08, '#facc15', 0.5, 0.5, 0.54, torso);
  if (L.extra === 'cape') { const cp = bx(2.2, 3.4, 0.12, '#b91c1c', 0, -0.9, -0.62, torso); cp.rotation.x = 0.08; }
  if (L.extra === 'labcoat') bx(2.08, 2.5, 1.06, '#ffffff', 0, -0.2, 0, torso);
  // arms (pivot at shoulder)
  const armL = new THREE.Group(), armR = new THREE.Group(); armL.position.set(-1.45, 0.95, 0); armR.position.set(1.45, 0.95, 0);
  [armL, armR].forEach(a => { bx(0.9, 1.15, 0.96, L.extra === 'labcoat' ? '#fff' : L.shirt, 0, -0.55, 0, a); bx(0.88, 0.95, 0.94, skinM, 0, -1.55, 0, a); torso.add(a); });
  // head
  const head = new THREE.Group(); head.position.set(0, 1.78, 0); torso.add(head);
  const faces = {};
  const mats = [skinM, skinM, skinM, skinM, null, skinM];
  const headMesh = new THREE.Mesh(RB(1.35, 1.25, 1.25, 0.2), mats.map(m => m || M('#fff'))); headMesh.castShadow = true; headMesh.position.y = 0.05; head.add(headMesh);
  const setFace = (expr, open) => { const k = expr + (open ? 1 : 0); if (faces.cur === k) return; faces.cur = k; headMesh.material[4] = new THREE.MeshStandardMaterial({ map: faceTexture(L.skin, expr, open), roughness: 0.8, flatShading: true }); };
  setFace('neutral', 0);
  // hair / hats
  const H = L.hair, hc = L.hairColor;
  if (H === 'short') { bx(1.45, 0.38, 1.35, hc, 0, 0.78, -0.02, head); bx(1.45, 0.9, 0.3, hc, 0, 0.35, -0.55, head); }
  else if (H === 'spiky') { bx(1.4, 0.3, 1.3, hc, 0, 0.75, 0, head); [-0.5, -0.17, 0.17, 0.5].forEach((x, i) => bx(0.3, 0.55 + (i % 2) * 0.25, 0.3, hc, x, 1.1, (i % 2) * 0.2 - 0.1, head)); }
  else if (H === 'long') { bx(1.45, 0.38, 1.35, hc, 0, 0.78, 0, head); bx(1.45, 2.0, 0.3, hc, 0, -0.1, -0.6, head); bx(0.25, 1.5, 1.1, hc, -0.72, 0.0, -0.05, head); bx(0.25, 1.5, 1.1, hc, 0.72, 0.0, -0.05, head); }
  else if (H === 'bun') { bx(1.45, 0.38, 1.35, hc, 0, 0.78, 0, head); bx(0.6, 0.6, 0.6, hc, 0, 1.2, -0.2, head); bx(1.45, 0.8, 0.3, hc, 0, 0.35, -0.55, head); }
  else if (H === 'pigtails') { bx(1.45, 0.38, 1.35, hc, 0, 0.78, 0, head); bx(0.4, 1.2, 0.4, hc, -0.95, -0.1, 0, head); bx(0.4, 1.2, 0.4, hc, 0.95, -0.1, 0, head); }
  else if (H === 'bald') { }
  if (L.hat === 'cap') { bx(1.5, 0.45, 1.4, L.hatColor, 0, 0.82, 0, head); bx(1.3, 0.1, 0.7, L.hatColor, 0, 0.62, 0.95, head); }
  else if (L.hat === 'cop') { bx(1.5, 0.5, 1.4, '#1e3a8a', 0, 0.85, 0, head); bx(1.3, 0.1, 0.6, '#111', 0, 0.62, 0.9, head); bx(0.3, 0.3, 0.06, '#facc15', 0, 0.85, 0.72, head); }
  else if (L.hat === 'wizard') { const c = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.9, 4), M(L.hatColor || '#5b21b6')); c.position.y = 1.65; c.rotation.y = 0.78; c.castShadow = true; head.add(c); bx(1.9, 0.1, 1.9, L.hatColor || '#5b21b6', 0, 0.72, 0, head); }
  else if (L.hat === 'chef') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.62, 1.1, 10), M('#ffffff')); c.position.y = 1.25; c.castShadow = true; head.add(c); }
  else if (L.hat === 'crown') { bx(1.4, 0.35, 1.3, '#facc15', 0, 0.8, 0, head); [-0.5, 0, 0.5].forEach(x => bx(0.28, 0.4, 0.28, '#facc15', x, 1.12, 0, head)); }
  else if (L.hat === 'helmet') { bx(1.55, 0.7, 1.45, L.hatColor || '#f59e0b', 0, 0.78, 0, head); bx(1.8, 0.08, 1.7, L.hatColor || '#f59e0b', 0, 0.5, 0, head); }
  else if (L.hat === 'hood') { bx(1.6, 1.5, 1.5, L.hatColor || L.shirt, 0, 0.1, -0.12, head).material.side = THREE.BackSide; bx(1.6, 0.3, 1.5, L.hatColor || L.shirt, 0, 0.85, -0.1, head); }
  else if (L.hat === 'beanie') { bx(1.5, 0.55, 1.4, L.hatColor, 0, 0.8, 0, head); bx(0.3, 0.3, 0.3, '#fff', 0, 1.15, 0, head); }
  else if (L.hat === 'headband') { bx(1.45, 0.22, 1.32, L.hatColor, 0, 0.45, 0, head); }
  else if (L.hat === 'witch') { const c = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.5, 6), M('#111')); c.position.y = 1.5; head.add(c); bx(1.9, 0.08, 1.9, '#111', 0, 0.72, 0, head); }
  if (L.glasses) { bx(1.0, 0.04, 0.04, '#111', 0, 0.1, 0.64, head); [-0.32, 0.32].forEach(x => bx(0.38, 0.32, 0.04, '#111', x, 0.1, 0.65, head)); }
  if (L.beard) bx(1.3, 0.5, 0.12, hc, 0, -0.35, 0.62, head);
  if (L.mask) bx(1.4, 0.35, 0.1, '#111', 0, 0.12, 0.64, head);
  root.userData = { body, torso, head, armL, armR, legL, legR, setFace, L };
  return root;
}

// pose = function of time. a: action name, tt: seconds since the action started, talk: mouth moving, ex: expression, ph: personal phase (so a crowd does not move in sync)
function poseChar(ch, a, tt, talk, ex, ph, t) {
  const u = ch.userData, B = u.body, T = u.torso, Hd = u.head;
  let ay = 0, tz = 0, tx = 0, lz = 0, ls = 0, aLx = 0, aRx = 0, aLz = 0, aRz = 0, hx = 0, hz = 0, rz = 0;
  const s = Math.sin, k = t + ph;
  const idle = () => { ay = s(k * 2) * 0.03; aLx = s(k * 1.6) * 0.06; aRx = -s(k * 1.6) * 0.06; aLz = 0.06; aRz = -0.06; hx = s(k * 1.3) * 0.03; };
  idle();
  let ty2 = 0;
  const imp = Math.exp(-Math.max(0, tt) * 7), sway = (a === 'walk' || a === 'run') ? 0 : s(k * 0.9) * 0.05;       // weight shift + a reaction "kick" at the start of every shot
  if (ex === 'shock' || a === 'scared') { tx -= 0.3 * imp; ay += 0.28 * imp; hx -= 0.22 * imp; aLz += 0.6 * imp; aRz -= 0.6 * imp; }
  else if (ex === 'angry') { tx += 0.12 * imp; hx += 0.12 * imp; }
  else if (ex === 'happy' || ex === 'laugh') { ay += Math.abs(s(tt * 13)) * 0.16 * imp; }
  else if (ex === 'sad' || ex === 'sleepy') { hx += 0.1 * (1 - imp); }
  ay -= 0.07 * imp * (a === 'idle' || a === 'talk' || !a ? 1 : 0); ty2 = sway;
  switch (a) {
    case 'walk': case 'run': { const f = a === 'run' ? 12 : 8, amp = a === 'run' ? 1.0 : 0.65; ls = s(k * f) * amp; aLx = -ls * 0.9; aRx = ls * 0.9; ay = Math.abs(s(k * f)) * (a === 'run' ? 0.25 : 0.1); tx = a === 'run' ? 0.18 : 0.04; break; }
    case 'wave': aRz = -2.7 + s(k * 10) * 0.35; aRx = 0; break;
    case 'jump': { const j = Math.abs(s(tt * 5)); ay = j * 1.6; aLz = 2.4; aRz = -2.4; ls = 0.4; break; }
    case 'cheer': { ay = Math.abs(s(k * 6)) * 0.7; aLz = 2.6 + s(k * 8) * 0.2; aRz = -2.6 - s(k * 8) * 0.2; hx = -0.15; break; }
    case 'scared': { rz = s(k * 38) * 0.035; aLz = 1.5; aRz = -1.5; aLx = -0.6; aRx = -0.6; tx = -0.12; hx = -0.1; ls = s(k * 30) * 0.08; break; }
    case 'sad': { tx = 0.22; hx = 0.45; aLx = 0.1; aRx = 0.1; aLz = 0.1; aRz = -0.1; ay = -0.05; break; }
    case 'laugh': { ay = Math.abs(s(k * 12)) * 0.25; hx = -0.35 + s(k * 12) * 0.08; tx = -0.1; aLx = -0.9; aRx = -0.9; aLz = 0.5; aRz = -0.5; break; }
    case 'point': aRx = -1.55; aRz = -0.15; hz = -0.1; break;
    case 'dance': { const d = s(k * 7); rz = d * 0.12; ay = Math.abs(d) * 0.3; aLz = 1.2 + d * 0.8; aRz = -1.2 + d * 0.8; ls = d * 0.3; break; }
    case 'angry': { aLz = 0.25; aRz = -0.25; aLx = -0.5; aRx = -0.5; tx = 0.1; rz = s(k * 25) * 0.015; break; }
    case 'shrug': { aLz = 0.9; aRz = -0.9; aLx = -0.3; aRx = -0.3; hz = 0.12; break; }
    case 'fall': { const f = Math.min(1, tt * 2.2); rz = f * 1.45; ay = -f * 1.2; aLz = 2; aRz = -2; break; }
    case 'think': { aRx = -2.2; aRz = -0.5; hz = 0.1; hx = 0.1; break; }
    default: break;
  }
  if (talk) { aRx += (a === 'idle' || a === 'talk' || !a) ? -0.5 + s(k * 5.2) * 0.38 : 0; hx += s(k * 7) * 0.05; aLx += (a === 'idle' || a === 'talk' || !a) ? s(k * 4.1 + 1) * 0.18 : 0; }
  B.position.y = ay; B.rotation.z = rz; T.rotation.x = tx; T.rotation.z = tz; T.rotation.y = ty2;
  Hd.rotation.x = hx; Hd.rotation.z = hz;
  u.legL.rotation.x = ls; u.legR.rotation.x = -ls; u.legL.rotation.z = a === 'jump' ? 0.12 : 0; u.legR.rotation.z = a === 'jump' ? -0.12 : 0;
  u.armL.rotation.x = aLx; u.armR.rotation.x = aRx; u.armL.rotation.z = aLz; u.armR.rotation.z = aRz;
  const open = talk && Math.sin(k * 17) > -0.25 ? 1 : (ex === 'laugh' ? (Math.sin(k * 12) > 0 ? 1 : 0) : 0);
  u.setFace(ex || 'neutral', open ? 1 : 0);
}
window.BLK = Object.assign(window.BLK || {}, { makeChar, poseChar, bx, M, RB });
