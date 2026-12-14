// Low-poly sets (original): every set is a few boxes / cones. Characters stand on y = 0, the camera looks along -z.
/* global THREE, BLK */
(function () {
const { bx, M } = BLK;
const rnd = (() => { let s = 12345; return () => (s = (s * 16807) % 2147483647) / 2147483647; });
function floor(g, w, d, color, y = 0, z = 0) { const m = bx(w, 0.4, d, color, 0, y - 0.2, z, g); m.castShadow = false; return m; }
function tree(g, x, z, h = 6, leaf = '#2f9e44', trunk = '#7b4a24') {
  bx(0.9, h * 0.45, 0.9, trunk, x, h * 0.225, z, g);
  const c = new THREE.Mesh(new THREE.ConeGeometry(2.1 + h * 0.1, h * 0.85, 6), M(leaf)); c.position.set(x, h * 0.45 + h * 0.4, z); c.castShadow = true; g.add(c);
  const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.6 + h * 0.08, h * 0.6, 6), M(leaf)); c2.position.set(x, h * 0.45 + h * 0.75, z); c2.castShadow = true; g.add(c2);
}
function roundTree(g, x, z, h = 5, leaf = '#3fae4a') {
  bx(0.9, h * 0.55, 0.9, '#7b4a24', x, h * 0.275, z, g);
  const s = new THREE.Mesh(new THREE.IcosahedronGeometry(2 + h * 0.12, 0), M(leaf)); s.position.set(x, h * 0.55 + 1.2, z); s.castShadow = true; g.add(s);
}
function windowBox(g, x, y, z, w, h, color = '#9ad7ff', rotY = 0) { const f = bx(w + 0.5, h + 0.5, 0.3, '#ffffff', x, y, z, g); const p = bx(w, h, 0.34, M(color), x, y, z + 0.02, g); p.material.emissive = new THREE.Color(color); p.material.emissiveIntensity = 0.35; f.rotation.y = p.rotation.y = rotY; return p; }
function clouds(g, y = 22) { return; /* drifting clouds are now drawn by fx.js */  for (let i = 0; i < 6; i++) { const x = -26 + i * 10 + (i % 2) * 3, z = -40 - (i % 3) * 6; [0, 1, 2].forEach(k => { const c = bx(5 + k * 2, 1.6, 2.4, '#ffffff', x + k * 3.2 - 2, y + (k === 1 ? 0.7 : 0), z, g); c.castShadow = false; c.material.emissive = new THREE.Color('#ffffff'); c.material.emissiveIntensity = 0.25; }); } }
function lamp(g, x, y, z, color = '#ffd27a') { bx(0.2, 0.9, 0.2, '#555', x, y + 0.45, z, g); const l = bx(0.8, 0.6, 0.8, color, x, y + 1.1, z, g); l.material.emissive = new THREE.Color(color); l.material.emissiveIntensity = 0.9; const pl = new THREE.PointLight(color, 0.0, 14); pl.position.set(x, y + 1.2, z); pl.userData.nightOnly = true; g.add(pl); }
function room(g, o) {
  floor(g, 40, 30, o.floor, 0, -4);
  bx(40, 14, 0.5, o.wall, 0, 7, -12, g).castShadow = false;
  bx(0.5, 14, 30, o.wall2 || o.wall, -16, 7, -4, g).castShadow = false;
  bx(0.5, 14, 30, o.wall2 || o.wall, 16, 7, -4, g).castShadow = false;
  bx(40, 0.5, 30, o.ceil || '#f5f5f5', 0, 14, -4, g).castShadow = false;
  bx(40, 0.6, 0.3, o.trim || '#ffffff', 0, 0.3, -11.7, g);
}

const SETS = {
  street(g) {
    floor(g, 80, 40, '#c9ccd1', 0, -6); bx(80, 0.1, 9, '#3a3d44', 0, 0.02, -9, g).castShadow = false;
    for (let i = -3; i <= 3; i++) bx(2.2, 0.06, 0.35, '#e8e8e8', i * 6, 0.1, -9, g);
    const cols = ['#e07a5f', '#f2cc8f', '#81b29a', '#6d9dc5', '#b08ea2', '#e9c46a'];
    for (let i = -4; i <= 4; i++) { const h = 12 + ((i * 7) % 5 + 5), w = 7.5; bx(w, h, 7, cols[(i + 8) % cols.length], i * 8, h / 2, -19, g); for (let r = 0; r < Math.floor(h / 3.6); r++) for (let c = -1; c <= 1; c++) { const wn = bx(1.4, 1.8, 0.2, '#bde3ff', i * 8 + c * 2.2, 3.2 + r * 3.4, -15.5, g); wn.material.emissive = new THREE.Color('#ffe9a8'); wn.material.emissiveIntensity = 0.28; } }
    [-12, 0, 12].forEach(x => lamp(g, x, 0, -4.5)); roundTree(g, -9, -5.5, 5); roundTree(g, 11, -5.5, 5);
    bx(4.4, 1.5, 2.2, '#d62828', 7, 0.9, -9, g); bx(2.6, 1.1, 2.1, '#a4161a', 7.2, 2.1, -9, g); bx(4, 0.8, 0.1, '#222', 7, 0.5, -7.9, g);
    bx(4.4, 1.5, 2.2, '#2a6fdb', -6, 0.9, -11.4, g); bx(2.6, 1.1, 2.1, '#1d4e9e', -5.8, 2.1, -11.4, g);
    clouds(g);
  },
  bedroom(g) {
    room(g, { floor: '#c89b6d', wall: '#cfe3f7', wall2: '#bcd5ee' });
    bx(7, 1.4, 9, '#8d6e63', -8.5, 0.7, -7, g); bx(6.6, 0.7, 8.6, '#ff8fa3', -8.5, 1.6, -7, g); bx(6, 0.9, 2, '#ffffff', -8.5, 2.2, -10.4, g);
    bx(5, 0.08, 4, '#ffd6a5', 2, 0.05, -4, g).castShadow = false;
    bx(5, 0.3, 2.4, '#8d6e63', 9, 2.6, -10.6, g); bx(0.3, 2.6, 2.4, '#8d6e63', 6.6, 1.3, -10.6, g); bx(0.3, 2.6, 2.4, '#8d6e63', 11.4, 1.3, -10.6, g); bx(1.4, 1, 0.1, '#222', 9, 3.4, -11, g);
    windowBox(g, 2, 7.5, -11.6, 6, 5); lamp(g, 12, 3, -10.6);
    [[-8, 9.5], [-2, 9.5]].forEach(([x, y], i) => bx(2.6, 3.4, 0.15, ['#ffd166', '#06d6a0'][i], x, y, -11.7, g));
  },
  livingroom(g) {
    room(g, { floor: '#b98b5e', wall: '#f1e4d3', wall2: '#e6d5be' });
    bx(8, 1.6, 3, '#4d6a8a', 0, 0.8, -8.5, g); bx(8, 2.2, 0.8, '#4d6a8a', 0, 2.1, -10, g); bx(1, 1.6, 3, '#425a76', -4.4, 1.4, -8.5, g); bx(1, 1.6, 3, '#425a76', 4.4, 1.4, -8.5, g);
    bx(7, 0.08, 5, '#e07a5f', 0, 0.05, -4.2, g).castShadow = false; bx(3, 0.5, 1.6, '#6d4c41', 0, 0.5, -4.6, g);
    bx(7, 4, 0.5, '#111', 11, 5, -11.4, g); bx(6.4, 3.4, 0.1, '#1b2a41', 11, 5, -11.1, g); bx(7, 1.2, 1.2, '#6d4c41', 11, 0.6, -11.1, g);
    windowBox(g, -9, 7.5, -11.6, 5.5, 5); bx(1, 1.6, 1, '#8d5524', -13, 0.8, -9, g); const pl = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 0), M('#2f9e44')); pl.position.set(-13, 3, -9); pl.castShadow = true; g.add(pl);
    lamp(g, 13, 0, -9);
  },
  kitchen(g) {
    room(g, { floor: '#e8e2d6', wall: '#ffe8c2', wall2: '#ffdfa8' });
    bx(30, 3, 3, '#8d6e63', 0, 1.5, -10, g); bx(30, 0.3, 3.2, '#ece7df', 0, 3.1, -10, g); [-10, -3, 4, 11].forEach(x => bx(5, 3.4, 1.4, '#a1887f', x, 9.5, -11.2, g));
    bx(3.6, 7, 3, '#f5f5f5', -13, 3.5, -9.5, g); bx(0.12, 2.5, 0.1, '#999', -11, 4.6, -7.9, g); bx(3.4, 0.3, 3.2, '#333', 7, 3.3, -10, g); [-0.8, 0.8].forEach(o => bx(1, 0.1, 1, '#c00', 7 + o, 3.5, -10, g));
    bx(8, 0.4, 5, '#a1887f', 0, 2.6, -3.5, g); [[-3.4, -1.4], [3.4, -1.4], [-3.4, -5.6], [3.4, -5.6]].forEach(([x, z]) => bx(0.5, 2.6, 0.5, '#8d6e63', x, 1.3, z - 0, g));
    windowBox(g, -3, 8, -11.6, 5, 3.5);
  },
  classroom(g) {
    room(g, { floor: '#d8c3a0', wall: '#e9f2e1', wall2: '#dbe8d0' });
    bx(14, 5.5, 0.3, '#3d2b1f', 0, 7, -11.6, g); bx(13.2, 4.8, 0.32, '#2f5d46', 0, 7, -11.5, g); bx(5, 0.15, 0.2, '#fff', -3, 5.3, -11.2, g);
    for (let r = 0; r < 2; r++) for (let c = -2; c <= 2; c++) { const x = c * 5, z = -7.5 + r * 5.2; if (r === 1 && Math.abs(c) < 1) continue; bx(2.8, 0.25, 1.8, '#c58b4e', x, 2.2, z - 1, g); bx(0.2, 2.1, 0.2, '#777', x - 1.2, 1.05, z - 1.4, g); bx(0.2, 2.1, 0.2, '#777', x + 1.2, 1.05, z - 1.4, g); bx(1.6, 0.2, 1.4, '#3b82f6', x, 1.5, z + 0.3, g); }
    bx(5, 0.3, 2.4, '#8d5a2b', 11, 3, -9.5, g); bx(0.3, 3, 2.2, '#8d5a2b', 8.7, 1.5, -9.5, g); bx(0.3, 3, 2.2, '#8d5a2b', 13.3, 1.5, -9.5, g);
    windowBox(g, -12.5, 8, -11.6, 4, 4.5); windowBox(g, 12.5, 9.5, -11.6, 4, 3);
    const f = bx(2.6, 1.8, 0.1, '#d62828', -13, 12, -11.5, g);
  },
  park(g) {
    floor(g, 100, 60, '#5fb85a', 0, -10); bx(7, 0.06, 60, '#d9c9a3', 0, 0.02, -8, g).castShadow = false; g.children[g.children.length - 1].rotation.y = Math.PI / 2; g.children[g.children.length - 1].position.set(0, 0.03, -4);
    const r = rnd(); for (let i = 0; i < 14; i++) { const x = -34 + i * 5 + r() * 2; (i % 2 ? roundTree : tree)(g, x, -14 - r() * 6, 6 + r() * 3); }
    [[-3, 0], [3, 0]].forEach(([x]) => { bx(4, 0.3, 1.2, '#8d5a2b', x - 6, 1.5, -2.5, g); bx(4, 1.2, 0.2, '#8d5a2b', x - 6, 2.3, -3.1, g); bx(0.3, 1.5, 1, '#444', x - 7.8, 0.75, -2.5, g); bx(0.3, 1.5, 1, '#444', x - 4.2, 0.75, -2.5, g); });
    bx(6, 0.9, 6, '#b8b8c0', 9, 0.45, -8, g); bx(4, 1.4, 4, '#9fc9e8', 9, 0.9, -8, g); bx(0.6, 3, 0.6, '#b8b8c0', 9, 2.4, -8, g);
    for (let h = 0; h < 4; h++) { const hill = new THREE.Mesh(new THREE.SphereGeometry(10 + h * 3, 10, 6, 0, 6.3, 0, 1.2), M(['#7bc96f', '#6ab863', '#8fd47f', '#79c26e'][h])); hill.position.set(-30 + h * 20, -2, -36 - h * 2); g.add(hill); }
    clouds(g, 20);
  },
  beach(g) {
    floor(g, 100, 30, '#f2d7a0', 0, -2); bx(100, 0.2, 40, '#2ea3d8', 0, 0.02, -26, g).castShadow = false; bx(100, 0.25, 4, '#bfeaff', 0, 0.08, -8.5, g).castShadow = false;
    for (let i = 0; i < 10; i++) bx(5 + (i % 3), 0.15, 0.5, '#e8f8ff', -30 + i * 7, 0.18, -12 - (i % 3) * 5, g).castShadow = false;
    [[-12, -6], [13, -7]].forEach(([x, z]) => { bx(0.7, 7, 0.7, '#8a5a2c', x, 3.5, z, g); for (let k = 0; k < 5; k++) { const l = bx(5, 0.25, 1.2, '#2f9e44', x + Math.cos(k * 1.25) * 2.3, 7 + Math.sin(k) * 0.3, z + Math.sin(k * 1.25) * 2.3, g); l.rotation.y = -k * 1.25; l.rotation.z = Math.cos(k * 1.25) * 0.2; } });
    const u = new THREE.Mesh(new THREE.ConeGeometry(4, 1.8, 8), M('#ef476f')); u.position.set(8, 5.5, -4); u.castShadow = true; g.add(u); bx(0.2, 5, 0.2, '#fff', 8, 2.5, -4, g); bx(5, 0.15, 3, '#06d6a0', 6, 0.1, -2.5, g).castShadow = false;
    const sun = new THREE.Mesh(new THREE.SphereGeometry(4, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff3b0' })); sun.position.set(-14, 20, -45); g.add(sun); clouds(g, 24);
  },
  forest(g) {
    floor(g, 100, 60, '#3f7d3a', 0, -10); const r = rnd();
    for (let i = 0; i < 26; i++) { const x = -40 + i * 3.4 + r() * 2, z = -9 - r() * 22; tree(g, x, z, 7 + r() * 5, ['#1f6f3a', '#2a8a45', '#1c5e34'][i % 3]); }
    for (let i = 0; i < 6; i++) tree(g, (i - 2.5) * 11 + r() * 3, -3 - r() * 2, 7, '#256f3c');
    [[-7, -2], [9, -4], [12, -1.5]].forEach(([x, z]) => { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1 + r()), M('#7b8088')); s.position.set(x, 0.7, z); s.castShadow = true; g.add(s); });
    bx(2, 0.5, 0.5, '#6b4423', -3, 0.3, -5, g).rotation.y = 0.5; bx(2, 0.5, 0.5, '#6b4423', -3, 0.3, -5, g).rotation.y = -0.5;
    const f = new THREE.PointLight('#ff9a3c', 0, 16); f.position.set(-3, 1.5, -5); f.userData.nightOnly = true; g.add(f); const flame = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.4, 5), new THREE.MeshBasicMaterial({ color: '#ffb347' })); flame.position.set(-3, 1.1, -5); g.add(flame);
  },
  castle(g) {
    room(g, { floor: '#9ea3ab', wall: '#7b8089', wall2: '#6f747d', ceil: '#5c616a', trim: '#4d5159' });
    for (let i = -2; i <= 2; i++) { bx(1.6, 14, 1.6, '#aeb3bb', i * 7, 7, -10.5, g); }
    [-12, 12].forEach(x => { bx(3, 0.5, 0.2, '#a4161a', x, 9.5, -11.6, g); bx(3, 6, 0.15, '#a4161a', x, 7, -11.7, g); bx(1, 1, 0.1, '#facc15', x, 8, -11.6, g); });
    bx(7, 0.8, 4, '#5a4a3a', 0, 0.4, -9, g); bx(3, 4.5, 0.8, '#d4a017', 0, 3.3, -10.8, g); bx(3, 0.8, 2, '#a4161a', 0, 1.4, -9.6, g);
    [-9, 9].forEach(x => { lamp(g, x, 3, -10, '#ffb347'); });
    bx(8, 0.06, 14, '#a4161a', 0, 0.05, -2, g).castShadow = false;
  },
  rooftop(g) {
    floor(g, 60, 28, '#8f949c', 0, -3); bx(60, 1.6, 0.8, '#767b83', 0, 0.8, -14, g); bx(0.8, 1.6, 28, '#767b83', -18, 0.8, -3, g); bx(0.8, 1.6, 28, '#767b83', 18, 0.8, -3, g);
    const r = rnd(); for (let i = -7; i <= 7; i++) { const h = 8 + r() * 24, w = 5 + r() * 3; bx(w, h, 6, ['#3a4558', '#2f3a4b', '#465269', '#52607a'][i & 3], i * 8, h / 2 - 8, -34 - (i & 1) * 6, g); for (let k = 0; k < Math.floor(h / 3); k++) if (r() > 0.45) { const wn = bx(1.1, 1.2, 0.2, '#ffe9a8', i * 8 + (r() - 0.5) * 3, k * 3 - 6, -30.8 - (i & 1) * 6, g); wn.material.emissive = new THREE.Color('#ffe9a8'); wn.material.emissiveIntensity = 0.9; } }
    bx(4, 5, 4, '#6d727a', 11, 2.5, -8, g); bx(1, 6, 1, '#444', -12, 3, -9, g); bx(3, 0.2, 3, '#555', -12, 6.1, -9, g);
  },
  spooky(g) {
    room(g, { floor: '#3b2a22', wall: '#3a3446', wall2: '#322c3d', ceil: '#241f2d', trim: '#2a2330' });
    windowBox(g, 0, 8, -11.6, 4.5, 6, '#c9d4ff'); bx(0.2, 6.6, 0.2, '#241f2d', 0, 8, -11.45, g); bx(4.7, 0.2, 0.2, '#241f2d', 0, 8, -11.45, g);
    [-10, 10].forEach((x, i) => { bx(3, 4, 0.2, '#6b4f2a', x, 7, -11.6, g); bx(2.4, 3.4, 0.22, i ? '#38456b' : '#5b3a4a', x, 7, -11.55, g); });
    bx(4, 2.2, 2.4, '#1c1a22', -9, 1.1, -9, g); [-12, 12].forEach(x => { bx(0.5, 2, 0.5, '#ddd', x, 1, -9, g); const fl = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 5), new THREE.MeshBasicMaterial({ color: '#ffcf70' })); fl.position.set(x, 2.3, -9); g.add(fl); const pl = new THREE.PointLight('#ffb347', 0.9, 13); pl.position.set(x, 2.5, -8.4); g.add(pl); });
    bx(2.6, 0.1, 3, '#2a2330', 6, 0.06, -6, g).castShadow = false;
    const web = bx(3, 3, 0.05, '#bdbdbd', -14.5, 12, -11.6, g); web.material.transparent = true; web.material.opacity = 0.25; web.rotation.z = 0.78;
  },
  store(g) {
    room(g, { floor: '#dcdfe6', wall: '#fff3c9', wall2: '#ffe9a1', ceil: '#ffffff', trim: '#d62828' });
    const cols = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#9b5de5', '#f8961e'];
    [-10, 0, 10].forEach((x, j) => { bx(7, 6.2, 1.6, '#cfd3da', x, 3.1, -9.5, g); for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) bx(1, 1.1, 1, cols[(r * 5 + c + j) % 6], x - 2.8 + c * 1.4, 1.2 + r * 1.9, -9.4, g); });
    bx(7, 2.4, 2.4, '#6d4c41', 8.5, 1.2, -4, g); bx(7.4, 0.3, 2.8, '#f5f5f5', 8.5, 2.55, -4, g); bx(1.4, 1.2, 1.2, '#222', 7, 3.3, -4, g);
    bx(14, 1.4, 0.3, '#d62828', 0, 12, -11.6, g); [-12, -4, 4, 12].forEach(x => bx(0.2, 0.6, 3, '#fff', x, 13.2, -8, g));
  },
};
SETS.hallway = SETS.classroom; SETS.house = SETS.livingroom; SETS.city = SETS.street; SETS.playground = SETS.park; SETS.hospital = SETS.store; SETS.school = SETS.classroom;
window.BLK.SETS = SETS; window.BLK.SH = { floor, tree, roundTree, room, windowBox, lamp, rnd };

})();
