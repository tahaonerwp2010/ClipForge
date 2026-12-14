// Motion Explainer page: draws one frame for any time t (window.init(plan) once, then window.seek(t)).
// Everything is a pure function of t, so the preview and the export are identical.
// Every scene type has its own layout, its own background and its own entrance, and its pieces appear on the spoken word.
(function () {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = x => x * x * (3 - 2 * x), eo = x => 1 - Math.pow(1 - x, 3), eb = x => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const lerp = (a, b, k) => a + (b - a) * k;
  let P, cv, g, W, H, u, grain, glow, glowG, scenes, chunks = [], bars = [], PAL, SI = 0;
  const PALS = {
    signal: { bg: '#0b0a09', acc: '#ff5a26', acc2: '#ffb020', ink: '#eceae4', quiet: '#1b1d4a', dim: '#8a857c', light: false },
    ice: { bg: '#060b14', acc: '#35d0ff', acc2: '#8a7bff', ink: '#eaf4ff', quiet: '#101a33', dim: '#7e92ad', light: false },
    mint: { bg: '#04100a', acc: '#7dff6a', acc2: '#1fd1a0', ink: '#eafff0', quiet: '#0b2a1b', dim: '#7fa68e', light: false },
    paper: { bg: '#ece9e1', acc: '#ff4d2e', acc2: '#2a6df4', ink: '#141414', quiet: '#d9d4c7', dim: '#77716a', light: true },
  };
  const F = (k, s) => `${s}px ${k === 'd' ? 'XDisplay' : k === 'm' ? 'XMono' : k === 's' ? 'XSerif' : 'XUi'}, sans-serif`;
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const norm = w => String(w || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

  function T(str, x, y, size, font, col, o = {}) {
    g.save(); g.translate(x, y); if (o.rot) g.rotate(o.rot); if (o.sx || o.sy) g.scale(o.sx || 1, o.sy || o.sx || 1); if (o.skew) g.transform(1, 0, o.skew, 1, 0, 0);
    g.font = F(font, size); g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; g.globalAlpha = (o.a == null ? 1 : o.a) * g.globalAlpha;
    if (o.shadow) { g.fillStyle = o.shadow; g.fillText(str, o.sdx || 6 * u, o.sdy || 6 * u); }
    if (o.stroke) { g.lineWidth = o.lw || 3 * u; g.strokeStyle = o.stroke; g.lineJoin = 'round'; g.strokeText(str, 0, 0); }
    if (col) { g.fillStyle = col; g.fillText(str, 0, 0); }
    g.restore();
  }
  const fitSize = (str, font, size, maxW) => { g.font = F(font, size); const w = g.measureText(str).width; return w > maxW ? size * maxW / w : size; };
  function wrap(str, font, size, maxW) { g.font = F(font, size); const out = []; let cur = ''; String(str).split(' ').forEach(w => { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }); if (cur) out.push(cur); return out; }
  function rr(x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function card(x, y, w, h, o = {}) {
    g.save(); if (!PAL.light) { g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 40 * u; g.shadowOffsetY = 14 * u; } else { g.shadowColor = 'rgba(0,0,0,.14)'; g.shadowBlur = 30 * u; g.shadowOffsetY = 10 * u; }
    rr(x, y, w, h, o.r || 34 * u); g.fillStyle = o.fill || (PAL.light ? '#ffffff' : '#15161a'); g.fill(); g.restore();
    rr(x, y, w, h, o.r || 34 * u); g.lineWidth = (o.lw || 2) * u; g.strokeStyle = o.stroke || rgba(PAL.ink, 0.14); g.stroke();
  }
  function stroke(pts, frac, col, lw, seed) {
    if (frac <= 0) return; const L = []; let tot = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(d); tot += d; }
    let rem = tot * clamp(frac, 0, 1); g.save(); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length && rem > 0; i++) { const k = Math.min(1, rem / L[i - 1]); g.lineTo(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k + (hash(seed + i) - 0.5) * 2 * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k + (hash(seed + i + 9) - 0.5) * 2 * u); rem -= L[i - 1]; }
    g.stroke(); g.restore();
  }
  const ellipsePts = (cx, cy, rx, ry, turns = 1.08, n = 48, s = 3) => { const o = []; for (let i = 0; i <= n * turns; i++) { const a = -2.4 + i / n * Math.PI * 2; o.push([cx + Math.cos(a) * rx * (1 + (hash(s + i) - 0.5) * 0.04), cy + Math.sin(a) * ry * (1 + (hash(s + i + 3) - 0.5) * 0.04)]); } return o; };

  // ------------------------------------------------------------------ icons (stroke drawings, can "draw on" with prog 0..1)
  const ICONS = {
    video(r) { rr(-r, -r * 0.7, r * 2, r * 1.4, r * 0.25); g.stroke(); g.beginPath(); g.moveTo(-r * 0.25, -r * 0.35); g.lineTo(r * 0.4, 0); g.lineTo(-r * 0.25, r * 0.35); g.closePath(); g.stroke(); },
    play(r) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); g.beginPath(); g.moveTo(-r * 0.3, -r * 0.45); g.lineTo(r * 0.5, 0); g.lineTo(-r * 0.3, r * 0.45); g.closePath(); g.stroke(); },
    scissors(r) { g.beginPath(); g.arc(-r * 0.55, r * 0.6, r * 0.28, 0, 7); g.moveTo(r * 0.83, r * 0.6); g.arc(r * 0.55, r * 0.6, r * 0.28, 0, 7); g.stroke(); g.beginPath(); g.moveTo(-r * 0.4, r * 0.4); g.lineTo(r * 0.7, -r * 0.8); g.moveTo(r * 0.4, r * 0.4); g.lineTo(-r * 0.7, -r * 0.8); g.stroke(); },
    ai(r) { g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * 0.12, -r * 0.12, r, 0); g.quadraticCurveTo(r * 0.12, r * 0.12, 0, r); g.quadraticCurveTo(-r * 0.12, r * 0.12, -r, 0); g.quadraticCurveTo(-r * 0.12, -r * 0.12, 0, -r); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(r * 0.75, -r * 0.8); g.lineTo(r * 0.75, -r * 0.45); g.moveTo(r * 0.575, -r * 0.625); g.lineTo(r * 0.925, -r * 0.625); g.stroke(); },
    clock(r) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); g.beginPath(); g.moveTo(0, -r * 0.6); g.lineTo(0, 0); g.lineTo(r * 0.4, r * 0.2); g.stroke(); },
    rocket(r) { g.beginPath(); g.moveTo(0, -r); g.bezierCurveTo(r * 0.7, -r * 0.5, r * 0.5, r * 0.3, r * 0.3, r * 0.6); g.lineTo(-r * 0.3, r * 0.6); g.bezierCurveTo(-r * 0.5, r * 0.3, -r * 0.7, -r * 0.5, 0, -r); g.closePath(); g.stroke(); g.beginPath(); g.arc(0, -r * 0.2, r * 0.18, 0, 7); g.stroke(); g.beginPath(); g.moveTo(-r * 0.3, r * 0.3); g.lineTo(-r * 0.7, r * 0.7); g.lineTo(-r * 0.3, r * 0.6); g.moveTo(r * 0.3, r * 0.3); g.lineTo(r * 0.7, r * 0.7); g.lineTo(r * 0.3, r * 0.6); g.stroke(); },
    chart(r) { g.beginPath(); g.moveTo(-r, -r); g.lineTo(-r, r); g.lineTo(r, r); g.stroke(); g.beginPath(); g.moveTo(-r * 0.6, r * 0.4); g.lineTo(-r * 0.1, -r * 0.1); g.lineTo(r * 0.25, r * 0.2); g.lineTo(r * 0.85, -r * 0.6); g.stroke(); g.beginPath(); g.moveTo(r * 0.5, -r * 0.6); g.lineTo(r * 0.85, -r * 0.6); g.lineTo(r * 0.85, -r * 0.25); g.stroke(); },
    money(r) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); g.beginPath(); g.moveTo(r * 0.3, -r * 0.4); g.bezierCurveTo(-r * 0.5, -r * 0.7, -r * 0.5, 0, 0, 0); g.bezierCurveTo(r * 0.5, 0, r * 0.5, r * 0.7, -r * 0.3, r * 0.4); g.moveTo(0, -r * 0.65); g.lineTo(0, r * 0.65); g.stroke(); },
    heart(r) { g.beginPath(); g.moveTo(0, r * 0.85); g.bezierCurveTo(-r * 1.3, -r * 0.1, -r * 0.6, -r * 0.95, 0, -r * 0.3); g.bezierCurveTo(r * 0.6, -r * 0.95, r * 1.3, -r * 0.1, 0, r * 0.85); g.closePath(); g.stroke(); },
    fire(r) { g.beginPath(); g.moveTo(0, -r); g.bezierCurveTo(r * 0.2, -r * 0.4, r * 0.8, -r * 0.2, r * 0.6, r * 0.45); g.bezierCurveTo(r * 0.5, r * 0.9, -r * 0.5, r * 0.9, -r * 0.6, r * 0.4); g.bezierCurveTo(-r * 0.7, -r * 0.1, -r * 0.2, -r * 0.3, 0, -r); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(0, r * 0.15); g.bezierCurveTo(r * 0.3, r * 0.35, r * 0.2, r * 0.7, 0, r * 0.7); g.bezierCurveTo(-r * 0.2, r * 0.7, -r * 0.25, r * 0.35, 0, r * 0.15); g.stroke(); },
    eye(r) { g.beginPath(); g.moveTo(-r, 0); g.quadraticCurveTo(0, -r * 0.95, r, 0); g.quadraticCurveTo(0, r * 0.95, -r, 0); g.closePath(); g.stroke(); g.beginPath(); g.arc(0, 0, r * 0.3, 0, 7); g.stroke(); },
    star(r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.42 : r; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rad, Math.sin(a) * rad); } g.closePath(); g.stroke(); },
    phone(r) { rr(-r * 0.55, -r, r * 1.1, r * 2, r * 0.18); g.stroke(); g.beginPath(); g.moveTo(-r * 0.15, -r * 0.8); g.lineTo(r * 0.15, -r * 0.8); g.moveTo(-r * 0.12, r * 0.8); g.lineTo(r * 0.12, r * 0.8); g.stroke(); },
    bell(r) { g.beginPath(); g.moveTo(-r * 0.7, r * 0.45); g.bezierCurveTo(-r * 0.4, r * 0.2, -r * 0.6, -r * 0.9, 0, -r * 0.9); g.bezierCurveTo(r * 0.6, -r * 0.9, r * 0.4, r * 0.2, r * 0.7, r * 0.45); g.closePath(); g.stroke(); g.beginPath(); g.arc(0, r * 0.7, r * 0.18, 0, Math.PI); g.stroke(); },
    lock(r) { rr(-r * 0.7, -r * 0.1, r * 1.4, r * 1.0, r * 0.15); g.stroke(); g.beginPath(); g.arc(0, -r * 0.1, r * 0.45, Math.PI, 0); g.stroke(); },
    check(r) { g.beginPath(); g.moveTo(-r * 0.8, 0); g.lineTo(-r * 0.2, r * 0.6); g.lineTo(r * 0.85, -r * 0.6); g.stroke(); },
    cross(r) { g.beginPath(); g.moveTo(-r * 0.7, -r * 0.7); g.lineTo(r * 0.7, r * 0.7); g.moveTo(r * 0.7, -r * 0.7); g.lineTo(-r * 0.7, r * 0.7); g.stroke(); },
    bolt(r) { g.beginPath(); g.moveTo(r * 0.2, -r); g.lineTo(-r * 0.6, r * 0.1); g.lineTo(-r * 0.05, r * 0.1); g.lineTo(-r * 0.2, r); g.lineTo(r * 0.6, -r * 0.15); g.lineTo(r * 0.05, -r * 0.15); g.closePath(); g.stroke(); },
    target(r) { [1, 0.62, 0.25].forEach(k => { g.beginPath(); g.arc(0, 0, r * k, 0, 7); g.stroke(); }); },
    globe(r) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); g.beginPath(); g.ellipse(0, 0, r * 0.45, r, 0, 0, 7); g.stroke(); g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.moveTo(-r * 0.85, -r * 0.5); g.lineTo(r * 0.85, -r * 0.5); g.moveTo(-r * 0.85, r * 0.5); g.lineTo(r * 0.85, r * 0.5); g.stroke(); },
    mic(r) { rr(-r * 0.3, -r, r * 0.6, r * 1.2, r * 0.3); g.stroke(); g.beginPath(); g.arc(0, -r * 0.1, r * 0.6, 0, Math.PI); g.moveTo(0, r * 0.5); g.lineTo(0, r * 0.95); g.moveTo(-r * 0.35, r * 0.95); g.lineTo(r * 0.35, r * 0.95); g.stroke(); },
    camera(r) { rr(-r, -r * 0.55, r * 2, r * 1.4, r * 0.2); g.stroke(); g.beginPath(); g.arc(0, r * 0.15, r * 0.4, 0, 7); g.moveTo(-r * 0.4, -r * 0.55); g.lineTo(-r * 0.25, -r * 0.85); g.lineTo(r * 0.25, -r * 0.85); g.lineTo(r * 0.4, -r * 0.55); g.stroke(); },
    user(r) { g.beginPath(); g.arc(0, -r * 0.35, r * 0.4, 0, 7); g.stroke(); g.beginPath(); g.moveTo(-r * 0.85, r * 0.9); g.bezierCurveTo(-r * 0.85, r * 0.15, r * 0.85, r * 0.15, r * 0.85, r * 0.9); g.stroke(); },
    trophy(r) { g.beginPath(); g.moveTo(-r * 0.55, -r * 0.8); g.lineTo(r * 0.55, -r * 0.8); g.lineTo(r * 0.45, r * 0.1); g.quadraticCurveTo(0, r * 0.6, -r * 0.45, r * 0.1); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(0, r * 0.4); g.lineTo(0, r * 0.75); g.moveTo(-r * 0.4, r * 0.8); g.lineTo(r * 0.4, r * 0.8); g.moveTo(-r * 0.55, -r * 0.6); g.quadraticCurveTo(-r * 1.0, -r * 0.5, -r * 0.5, -r * 0.05); g.moveTo(r * 0.55, -r * 0.6); g.quadraticCurveTo(r * 1.0, -r * 0.5, r * 0.5, -r * 0.05); g.stroke(); },
    bulb(r) { g.beginPath(); g.arc(0, -r * 0.2, r * 0.6, Math.PI * 0.8, Math.PI * 2.2); g.lineTo(r * 0.3, r * 0.55); g.lineTo(-r * 0.3, r * 0.55); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(-r * 0.25, r * 0.78); g.lineTo(r * 0.25, r * 0.78); g.stroke(); },
    mail(r) { rr(-r, -r * 0.65, r * 2, r * 1.3, r * 0.15); g.stroke(); g.beginPath(); g.moveTo(-r, -r * 0.55); g.lineTo(0, r * 0.15); g.lineTo(r, -r * 0.55); g.stroke(); },
    cloud(r) { g.beginPath(); g.moveTo(-r * 0.6, r * 0.5); g.bezierCurveTo(-r * 1.2, r * 0.5, -r * 1.1, -r * 0.3, -r * 0.5, -r * 0.2); g.bezierCurveTo(-r * 0.4, -r * 0.9, r * 0.5, -r * 0.9, r * 0.5, -r * 0.2); g.bezierCurveTo(r * 1.2, -r * 0.3, r * 1.2, r * 0.5, r * 0.6, r * 0.5); g.closePath(); g.stroke(); },
    gear(r) { g.beginPath(); g.arc(0, 0, r * 0.55, 0, 7); g.stroke(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); } g.beginPath(); g.arc(0, 0, r * 0.2, 0, 7); g.stroke(); },
    warning(r) { g.beginPath(); g.moveTo(0, -r); g.lineTo(r, r * 0.8); g.lineTo(-r, r * 0.8); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(0, -r * 0.3); g.lineTo(0, r * 0.2); g.moveTo(0, r * 0.5); g.lineTo(0, r * 0.52); g.stroke(); },
    search(r) { g.beginPath(); g.arc(-r * 0.15, -r * 0.15, r * 0.65, 0, 7); g.moveTo(r * 0.32, r * 0.32); g.lineTo(r * 0.9, r * 0.9); g.stroke(); },
    thumb(r) { g.beginPath(); g.moveTo(-r * 0.8, -r * 0.05); g.lineTo(-r * 0.3, -r * 0.05); g.lineTo(-r * 0.3, r * 0.8); g.lineTo(-r * 0.8, r * 0.8); g.closePath(); g.moveTo(-r * 0.3, -r * 0.05); g.lineTo(r * 0.05, -r * 0.8); g.quadraticCurveTo(r * 0.5, -r * 0.8, r * 0.35, -r * 0.1); g.lineTo(r * 0.85, -r * 0.1); g.quadraticCurveTo(r * 1.0, r * 0.1, r * 0.8, r * 0.3); g.lineTo(r * 0.65, r * 0.8); g.lineTo(-r * 0.3, r * 0.8); g.stroke(); },
  };
  const ICON_NAMES = Object.keys(ICONS);
  function ic(name, cx, cy, r, col, lw, prog = 1, rot = 0) {
    const f = ICONS[name] || ICONS.star; g.save(); g.translate(cx, cy); if (rot) g.rotate(rot); g.strokeStyle = col; g.lineWidth = lw || 6 * u; g.lineCap = 'round'; g.lineJoin = 'round';
    if (prog < 1) { const L = r * 14; g.setLineDash([L, L]); g.lineDashOffset = L * (1 - clamp(prog, 0, 1)); }
    f(r); g.restore();
  }
  // a rounded badge with an icon in it
  function badge(name, cx, cy, r, col, a = 1, prog = 1) {
    g.save(); g.globalAlpha *= a; rr(cx - r, cy - r, r * 2, r * 2, r * 0.42); g.fillStyle = rgba(col, 0.16); g.fill(); g.lineWidth = 3 * u; g.strokeStyle = rgba(col, 0.6); g.stroke(); g.restore();
    g.save(); g.globalAlpha *= a; ic(name, cx, cy, r * 0.5, col, 6 * u, prog); g.restore();
  }

  // ------------------------------------------------------------------ narration cues: a piece appears on the word that names it
  const STOP = new Set('the and for with that this you your are was were from have has not but all can will just into out our its their they them what when how why who get got one two'.split(' '));
  function cue(s, text, i, n) {
    s._cue = s._cue || {}; const key = i + '|' + text; if (s._cue[key] != null) return s._cue[key];
    const toks = String(text || '').split(/\s+/).map(norm).filter(x => x.length > 2 && !STOP.has(x)), ws = (P.words || []).filter(w => w.t1 >= s.t0 && w.t0 <= s.t1);
    let t = null; for (const tk of toks) { const w = ws.find(x => { const a = norm(x.w); return a === tk || (a.length > 4 && tk.length > 4 && (a.startsWith(tk.slice(0, 5)) || tk.startsWith(a.slice(0, 5)))); }); if (w) { t = w.t0 - s.t0 - 0.12; break; } }
    const span = Math.max(0.8, (s.t1 - s.t0) * 0.62), fb = 0.3 + (n > 1 ? i * span / n : 0);
    // never earlier than a minimum order gap, so items stay in sequence
    if (t == null || t < 0.1) t = fb; return (s._cue[key] = Math.max(0.1, t));
  }
  const rv = (lt, t0, dur = 0.4) => clamp((lt - t0) / dur, 0, 1);

  // ------------------------------------------------------------------ backgrounds (a different one for every scene)
  function bg(sc, t, lt) {
    const v = SI % 7, A = PAL.acc, B = PAL.acc2;
    g.fillStyle = PAL.bg; g.fillRect(-W * 0.2, -H * 0.2, W * 1.4, H * 1.4);
    if (sc.type === 'cta') { g.fillStyle = A; g.fillRect(-W * 0.2, -H * 0.2, W * 1.4, H * 1.4); g.save(); g.globalAlpha = 0.16; g.strokeStyle = PAL.light ? '#fff' : '#000'; g.lineWidth = 3 * u; for (let i = 1; i < 16; i++) { g.beginPath(); g.arc(W / 2, H * 0.42, i * 90 * u + (t * 70 * u) % (90 * u), 0, 7); g.stroke(); } g.restore(); return; }
    if (sc.type === 'quote') { g.fillStyle = PAL.quiet; g.fillRect(-W * 0.2, -H * 0.2, W * 1.4, H * 1.4); }
    if (v === 0) { // perspective grid floor
      g.save(); g.strokeStyle = rgba(A, 0.22); g.lineWidth = 2 * u; const hz = H * 0.46; for (let i = -12; i <= 12; i++) { g.beginPath(); g.moveTo(W / 2 + i * 22 * u, hz); g.lineTo(W / 2 + i * 190 * u, H); g.stroke(); }
      for (let i = 0; i < 14; i++) { const k = ((i + (t * 0.5) % 1) / 14), y = hz + (H - hz) * k * k; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } const gr = g.createLinearGradient(0, hz, 0, hz + 260 * u); gr.addColorStop(0, PAL.bg); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, hz, W, 260 * u); g.restore();
    } else if (v === 1) { // dot matrix wave
      g.save(); for (let x = 0; x < W + 60 * u; x += 66 * u) for (let y = 0; y < H + 60 * u; y += 66 * u) { const w = Math.sin(x * 0.006 + y * 0.004 + t * 1.6) * 0.5 + 0.5; g.fillStyle = rgba(PAL.ink, 0.04 + w * 0.12); g.beginPath(); g.arc(x, y, (2 + w * 5) * u, 0, 7); g.fill(); } g.restore();
    } else if (v === 2) { // slow blobs
      g.save(); for (let i = 0; i < 3; i++) { const cx = W * (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(t * 0.35 + i * 2.1))), cy = H * (0.25 + 0.5 * (0.5 + 0.5 * Math.cos(t * 0.28 + i * 1.7))), r = (480 + i * 90) * u, gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, rgba(i % 2 ? B : A, PAL.light ? 0.25 : 0.3)); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); } g.restore();
    } else if (v === 3) { // diagonal stripes
      g.save(); g.fillStyle = rgba(A, 0.07); const sw = 120 * u; for (let i = -10; i < 30; i++) { const x = i * sw * 2 + (t * 60 * u) % (sw * 2); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + sw, 0); g.lineTo(x + sw - H * 0.35, H); g.lineTo(x - H * 0.35, H); g.closePath(); g.fill(); } g.restore();
    } else if (v === 4) { // pulsing rings
      g.save(); g.strokeStyle = rgba(B, 0.2); g.lineWidth = 3 * u; for (let i = 0; i < 9; i++) { const k = ((i + (t * 0.45) % 1) / 9); g.globalAlpha = (1 - k) * 0.9; g.beginPath(); g.arc(W / 2, H * 0.42, k * W * 0.95, 0, 7); g.stroke(); } g.restore();
    } else if (v === 5) { // rising plus signs
      g.save(); for (let i = 0; i < 26; i++) { const x = hash(i * 1.7) * W, sp = 40 + hash(i * 3.3) * 90, y = H - ((t * sp * u + hash(i) * H) % (H + 80 * u)) + 40 * u, s2 = (10 + hash(i * 9) * 16) * u; g.strokeStyle = rgba(i % 3 ? PAL.ink : A, 0.12 + hash(i * 5) * 0.14); g.lineWidth = 3 * u; g.beginPath(); g.moveTo(x - s2, y); g.lineTo(x + s2, y); g.moveTo(x, y - s2); g.lineTo(x, y + s2); g.stroke(); } g.restore();
    } else { // scan bars + corner glow
      g.save(); const gr = g.createRadialGradient(W, 0, 0, W, 0, W * 1.1); gr.addColorStop(0, rgba(A, 0.28)); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); const gr2 = g.createRadialGradient(0, H, 0, 0, H, W); gr2.addColorStop(0, rgba(B, 0.22)); gr2.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr2; g.fillRect(0, 0, W, H);
      g.fillStyle = rgba(PAL.ink, 0.035); for (let y = (t * 40 * u) % (24 * u); y < H; y += 24 * u) g.fillRect(0, y, W, 2 * u); g.restore();
    }
  }
  // kicker label at the top of a scene ("HABIT 01")
  function kicker(s, lt) { const k = s.data && s.data.kicker; if (!k) return; const a = eo(rv(lt, 0.05, 0.35)); g.save(); g.globalAlpha = a; const txt = String(k).toUpperCase(); g.font = F('m', 34 * u); const w = g.measureText(txt).width + 60 * u; rr(W / 2 - w / 2, H * 0.12 - 34 * u + (1 - a) * -20 * u, w, 68 * u, 34 * u); g.fillStyle = rgba(PAL.acc, 0.16); g.fill(); g.lineWidth = 2.5 * u; g.strokeStyle = PAL.acc; g.stroke(); T(txt, W / 2, H * 0.12 + (1 - a) * -20 * u, 34 * u, 'm', PAL.acc); g.restore(); }
  const ghost = (name, s, lt, x, y, r, col) => { g.save(); g.globalAlpha = 0.1 + 0.04 * Math.sin(lt * 1.5); ic(name, x, y, r, col || PAL.ink, 10 * u, 1, Math.sin(lt * 0.6) * 0.12); g.restore(); };

  // ------------------------------------------------------------------ scenes (lt = seconds since scene start, d = scene length)
  const S = {
    slam(s, lt, d) {
      const D = s.data, word = String(D.word || '').toUpperCase(), sub = D.sub || '', words = word.split(/\s+/).filter(Boolean);
      if (D.icon) ghost(D.icon, s, lt, W * 0.78, H * 0.2, 260 * u, PAL.acc);
      if (words.length >= 2 && words.length <= 6 && word.indexOf('\n') < 0 || word.indexOf('\n') > -1) {
        const lines = word.indexOf('\n') > -1 ? word.split('\n') : (() => { const o = []; let cur = ''; words.forEach(w => { if ((cur + ' ' + w).trim().length > 11 && cur) { o.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }); if (cur) o.push(cur); return o; })();
        const size = Math.min(...lines.map(l => fitSize(l, 'd', 250 * u, W * 0.9))), gap = size * 1.02, y0 = H * 0.43 - (lines.length - 1) * gap / 2;
        lines.forEach((l, i) => { const e = eb(rv(lt, cue(s, l, i, lines.length) - 0.1, 0.34)), col = i === lines.length - 1 ? PAL.acc : PAL.ink; if (rv(lt, cue(s, l, i, lines.length) - 0.1, 0.34) <= 0) return;
          const dir = i % 2 ? 1 : -1; T(l, W / 2 + dir * (1 - eo(rv(lt, cue(s, l, i, lines.length) - 0.1, 0.34))) * W * 0.5, y0 + i * gap, size, 'd', col, { sx: 0.6 + 0.4 * e, a: Math.min(1, e * 1.4), rot: dir * 0.035 * (1 - e), shadow: rgba('#000000', 0.35), sdx: 8 * u, sdy: 8 * u }); });
        const lastW = lines[lines.length - 1]; g.font = F('d', size); const lw = g.measureText(lastW).width; stroke([[W / 2 - lw / 2, y0 + (lines.length - 1) * gap + size * 0.62], [W / 2 + lw / 2, y0 + (lines.length - 1) * gap + size * 0.66]], (lt - 0.9) / 0.4, PAL.acc2, 12 * u, 5);
        if (sub) T(String(sub).toUpperCase(), W / 2, y0 + lines.length * gap + 20 * u, 44 * u, 'm', PAL.dim, { a: eo(rv(lt, 0.9, 0.4)) });
      } else {
        const e = clamp(lt / 0.3, 0, 1), sc = 1 + 0.9 * (1 - eb(e)) * (e < 1 ? 1 : 0), sh = lt < 0.4 ? Math.sin(lt * 90) * 14 * u * (1 - lt / 0.4) : 0;
        if (lt < 0.09) { g.fillStyle = PAL.acc; g.fillRect(0, 0, W, H); }
        g.save(); g.strokeStyle = rgba(PAL.acc, 0.7 * (1 - clamp(lt / 0.7, 0, 1))); g.lineWidth = 12 * u; g.beginPath(); g.arc(W / 2, H * 0.43, lt * W * 1.2, 0, 7); g.stroke(); g.restore();
        const size = fitSize(word, 'd', 380 * u, W * 0.9); T(word, W / 2 + sh, H * 0.43, size, 'd', PAL.ink, { sx: sc, a: clamp(lt / 0.1, 0, 1), shadow: rgba(PAL.acc, 0.9), sdx: 10 * u, sdy: 10 * u });
        if (sub) T(String(sub).toUpperCase(), W / 2, H * 0.43 + size * 0.75, 46 * u, 'm', PAL.acc, { a: eo(rv(lt, 0.45, 0.4)) });
      }
    },
    stat(s, lt, d) {
      const D = s.data, v = +D.value || 0, t0 = Math.max(0.2, cue(s, String(D.label || D.value), 0, 1) - 0.3), k = eo(clamp((lt - t0) / 1.2, 0, 1)), cur = v * k, dec = (String(D.value).split('.')[1] || '').length, pre = D.prefix || '', suf = D.suffix || '';
      const str = pre + (dec ? cur.toFixed(dec) : Math.round(cur).toLocaleString('en-US')) + suf, cx = W / 2, cy = H * 0.42, R = W * 0.36, size = fitSize(pre + (dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-US')) + suf, 'd', 300 * u, R * 1.55);
      if (D.icon) ghost(D.icon, s, lt, W * 0.2, H * 0.2, 200 * u, PAL.acc2);
      g.save(); g.lineWidth = 22 * u; g.lineCap = 'round'; g.strokeStyle = rgba(PAL.ink, 0.1); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
      const frac = suf === '%' ? clamp(cur / 100, 0, 1) : k, gr = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R); gr.addColorStop(0, PAL.acc); gr.addColorStop(1, PAL.acc2); g.strokeStyle = gr; g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); g.stroke();
      const a = -Math.PI / 2 + Math.PI * 2 * frac; g.fillStyle = PAL.ink; g.beginPath(); g.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 20 * u, 0, 7); g.fill();
      for (let i = 0; i < 3; i++) { const aa = lt * (0.8 + i * 0.3) + i * 2, rr2 = R + (46 + i * 22) * u; g.fillStyle = rgba(i % 2 ? PAL.acc : PAL.acc2, 0.7); g.beginPath(); g.arc(cx + Math.cos(aa) * rr2, cy + Math.sin(aa) * rr2, (7 - i * 1.5) * u, 0, 7); g.fill(); } g.restore();
      T(str, cx, cy, size, 'd', PAL.ink, { sx: 1 + 0.07 * Math.max(0, 1 - Math.abs(lt - t0 - 1.2) * 5), a: eo(rv(lt, 0.05, 0.3)) });
      const lab = String(D.label || '').toUpperCase(), ls = fitSize(lab, 'm', 50 * u, W * 0.84); T(lab, cx, cy + R + 100 * u, ls, 'm', PAL.acc, { a: eo(rv(lt, t0 + 0.6, 0.4)) });
      if (D.note) T(String(D.note), cx, cy + R + 175 * u, 38 * u, 'u', PAL.dim, { a: eo(rv(lt, t0 + 0.9, 0.4)) });
    },
    stack(s, lt) { S.list(s, lt); },
    list(s, lt) {
      const D = s.data, items = (D.items || []).slice(0, 4), tags = D.tags || [], icons = D.icons || [], n = items.length || 1, rh = Math.min(300 * u, (H * 0.62) / n), gap = 28 * u, y0 = H * 0.5 - (n * rh + (n - 1) * gap) / 2 + 20 * u;
      kicker(s, lt); if (D.title) T(String(D.title).toUpperCase(), W / 2, y0 - 70 * u, 46 * u, 'm', PAL.acc, { a: eo(rv(lt, 0, 0.3)) });
      items.forEach((it, i) => {
        const tc = cue(s, it, i, n), e = rv(lt, tc - 0.1, 0.45); if (e <= 0) return; const dir = i % 2 ? 1 : -1, x = 70 * u + dir * (1 - eo(e)) * W * 0.6, y = y0 + i * (rh + gap), w = W - 140 * u, ch = rv(lt, tc + 0.35, 0.3);
        g.save(); g.globalAlpha = Math.min(1, e * 1.5); card(x, y, w, rh, { stroke: ch > 0 ? rgba(PAL.acc, 0.7) : null });
        g.save(); rr(x, y, 26 * u, rh, 13 * u); g.fillStyle = i % 2 ? PAL.acc2 : PAL.acc; g.fill(); g.restore();
        badge(icons[i] || ICON_NAMES[(i * 5 + 3) % ICON_NAMES.length], x + 130 * u, y + rh / 2, 62 * u, i % 2 ? PAL.acc2 : PAL.acc, 1, eo(rv(lt, tc, 0.5)));
        const txt = String(it).toUpperCase(), tw = w - 330 * u - (tags[i] ? 190 * u : 0), sz = Math.min(fitSize(txt, 'd', 78 * u, tw), 78 * u); const lines = wrap(txt, 'd', sz, tw); lines.slice(0, 2).forEach((l, j) => T(l, x + 230 * u, y + rh / 2 + (j - (Math.min(2, lines.length) - 1) / 2) * sz * 1.05, sz, 'd', PAL.ink, { align: 'left' }));
        if (tags[i]) { g.font = F('m', 32 * u); const tw2 = g.measureText(tags[i]).width + 44 * u; rr(x + w - tw2 - 36 * u, y + rh / 2 - 34 * u, tw2, 68 * u, 34 * u); g.fillStyle = rgba(PAL.acc, 0.18); g.fill(); T(String(tags[i]), x + w - tw2 / 2 - 36 * u, y + rh / 2, 32 * u, 'm', PAL.acc); }
        if (ch > 0) { g.save(); g.globalAlpha = ch; g.fillStyle = PAL.acc; g.beginPath(); g.arc(x + w - 56 * u, y + 56 * u, 28 * u, 0, 7); g.fill(); ic('check', x + w - 56 * u, y + 56 * u, 14 * u, PAL.light ? '#fff' : '#0b0a09', 7 * u, ch); g.restore(); }
        g.restore(); });
    },
    terminal(s, lt) {
      const lines = (s.data.lines || []).slice(0, 6), pw = W * 0.88, ph = Math.max(H * 0.34, lines.length * 96 * u + 210 * u), cx = W / 2, cy = H * 0.44, px = cx - pw / 2, py = cy - ph / 2, e = eb(clamp(lt / 0.4, 0, 1));
      kicker(s, lt); g.save(); g.translate(cx, cy); g.scale(e, e); g.translate(-cx, -cy);
      card(px, py, pw, ph, { fill: PAL.light ? '#fff' : '#0e0f13', r: 34 * u }); ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(px + 54 * u + i * 44 * u, py + 54 * u, 13 * u, 0, 7); g.fill(); });
      T(String(s.data.title || 'terminal').toLowerCase(), px + pw / 2, py + 54 * u, 28 * u, 'm', PAL.dim);
      lines.forEach((ln, i) => { const tc = cue(s, ln, i, lines.length), str = '$ ' + ln, shown = Math.floor(clamp((lt - tc) * 36, 0, str.length)), y = py + 150 * u + i * 96 * u, done = shown >= str.length;
        if (shown <= 0) return; T(str.slice(0, shown), px + 50 * u, y, 42 * u, 'm', PAL.ink, { align: 'left' });
        if (done) { const k = eo(rv(lt, tc + str.length / 36, 0.3)); g.save(); g.globalAlpha = k; ic('check', px + pw - 80 * u, y, 22 * u, PAL.acc, 7 * u, k); g.restore(); const bw = pw * 0.5, bx = px + 90 * u; g.fillStyle = rgba(PAL.ink, 0.1); rr(bx, y + 40 * u, bw, 10 * u, 5 * u); g.fill(); g.fillStyle = PAL.acc; rr(bx, y + 40 * u, bw * k, 10 * u, 5 * u); g.fill(); }
        else if (Math.floor(lt * 3) % 2) { g.font = F('m', 42 * u); const w = g.measureText(str.slice(0, shown)).width; g.fillStyle = PAL.acc; g.fillRect(px + 52 * u + w, y - 22 * u, 20 * u, 44 * u); } });
      g.restore();
    },
    chart(s, lt) {
      const D = s.data, items = (D.bars || D.items || []).slice(0, 6), kind = D.kind || (items.length > 5 ? 'line' : 'bars'), mx = Math.max(1, ...items.map(b => +b.value || 0)), cw = W * 0.84, x0 = (W - cw) / 2, base = H * 0.62, hmax = H * 0.34, n = items.length || 1;
      kicker(s, lt); T(String(D.title || '').toUpperCase(), W / 2, H * 0.2, fitSize(String(D.title || '').toUpperCase(), 'm', 50 * u, W * 0.86), 'm', PAL.acc, { a: eo(rv(lt, 0, 0.3)) });
      if (kind === 'donut') {
        const tot = items.reduce((a, b) => a + (+b.value || 0), 0) || 1, cx = W / 2, cy = H * 0.45, R = W * 0.3; let a0 = -Math.PI / 2; const cols = [PAL.acc, PAL.acc2, PAL.ink, '#4fd1c5', '#a78bfa', '#f472b6'];
        items.forEach((b, i) => { const frac = (+b.value || 0) / tot, k = eo(rv(lt, cue(s, b.label, i, n) - 0.2, 0.7)), a1 = a0 + Math.PI * 2 * frac * k; g.strokeStyle = cols[i % cols.length]; g.lineWidth = 90 * u; g.lineCap = 'butt'; g.beginPath(); g.arc(cx, cy, R, a0, a1); g.stroke(); a0 += Math.PI * 2 * frac; });
        items.forEach((b, i) => { const y = H * 0.7 + i * 62 * u, k = eo(rv(lt, cue(s, b.label, i, n), 0.3)); g.save(); g.globalAlpha = k; g.fillStyle = cols[i % cols.length]; g.beginPath(); g.arc(W * 0.26, y, 14 * u, 0, 7); g.fill(); T(`${String(b.label)}  ${b.value}${D.unit || ''}`, W * 0.26 + 40 * u, y, 38 * u, 'u', PAL.ink, { align: 'left' }); g.restore(); }); return;
      }
      g.fillStyle = rgba(PAL.ink, 0.18); g.fillRect(x0, base, cw, 4 * u);
      if (kind === 'line') {
        const pts = items.map((b, i) => [x0 + cw * (i / Math.max(1, n - 1)), base - hmax * ((+b.value || 0) / mx)]), prog = eo(rv(lt, 0.2, 1.4)) * (n - 1), seg = Math.floor(prog), fr = prog - seg;
        const path = []; for (let i = 0; i <= Math.min(seg, n - 1); i++) path.push(pts[i]); if (seg < n - 1) path.push([lerp(pts[seg][0], pts[seg + 1][0], fr), lerp(pts[seg][1], pts[seg + 1][1], fr)]);
        g.save(); g.beginPath(); path.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.lineTo(path[path.length - 1][0], base); g.lineTo(path[0][0], base); g.closePath(); const gr = g.createLinearGradient(0, base - hmax, 0, base); gr.addColorStop(0, rgba(PAL.acc, 0.45)); gr.addColorStop(1, rgba(PAL.acc, 0)); g.fillStyle = gr; g.fill();
        g.beginPath(); path.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.strokeStyle = PAL.acc; g.lineWidth = 12 * u; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke();
        const lp = path[path.length - 1]; g.fillStyle = PAL.ink; g.beginPath(); g.arc(lp[0], lp[1], 20 * u, 0, 7); g.fill(); g.strokeStyle = rgba(PAL.acc, 0.5); g.lineWidth = 6 * u; g.beginPath(); g.arc(lp[0], lp[1], 34 * u + Math.sin(lt * 6) * 5 * u, 0, 7); g.stroke(); g.restore();
        items.forEach((b, i) => T(String(b.label), pts[i][0], base + 54 * u, 32 * u, 'u', PAL.dim, { a: eo(rv(lt, 0.2 + i * 0.15, 0.3)) })); const lastV = items[n - 1]; T(String(lastV ? lastV.value : '') + (D.unit || ''), lp[0] - 10 * u, lp[1] - 70 * u, 70 * u, 'd', PAL.ink, { a: eo(rv(lt, 1.4, 0.3)) });
        return;
      }
      const bw = cw / n * 0.64, hiI = items.reduce((m, b, i) => ((+b.value || 0) > (+items[m].value || 0) ? i : m), 0);
      items.forEach((b, i) => { const k = eo(rv(lt, cue(s, b.label, i, n) - 0.2, 0.75)), h = hmax * ((+b.value || 0) / mx) * k, x = x0 + cw / n * (i + 0.5) - bw / 2, hi = i === hiI;
        g.save(); const gr = g.createLinearGradient(0, base - h, 0, base); gr.addColorStop(0, hi ? PAL.acc : rgba(PAL.ink, 0.92)); gr.addColorStop(1, hi ? PAL.acc2 : rgba(PAL.ink, 0.55)); g.fillStyle = gr; rr(x, base - h, bw, Math.max(0, h), 16 * u); g.fill(); g.restore();
        T(String(Math.round((+b.value || 0) * k)) + (D.unit || ''), x + bw / 2, base - h - 42 * u, fitSize(String(b.value) + (D.unit || ''), 'd', 54 * u, bw * 1.3), 'd', hi ? PAL.acc : PAL.ink, { a: Math.min(1, k * 2) }); T(String(b.label), x + bw / 2, base + 56 * u, fitSize(String(b.label), 'u', 34 * u, cw / n * 0.95), 'u', PAL.dim, { a: Math.min(1, k * 3) }); });
      if (hiI >= 0 && n > 1) { const k = eo(rv(lt, 1.3, 0.4)), x = x0 + cw / n * (hiI + 0.5), y = base - hmax - 140 * u; g.save(); g.globalAlpha = k; stroke([[x - 140 * u, y - 70 * u], [x - 60 * u, y - 30 * u], [x - 10 * u, y + 20 * u]], k, PAL.acc2, 10 * u, 2); g.restore(); }
    },
    quote(s, lt) {
      const q = String(s.data.quote || ''), lines = wrap(q, 's', 92 * u, W * 0.78), y0 = H * 0.42 - (lines.length - 1) * 62 * u, a = ease(clamp(lt / 0.5, 0, 1)), kw = (s.key || [])[0];
      g.save(); g.globalAlpha = a; T('“', W * 0.14 - (1 - a) * 80 * u, y0 - 150 * u, 340 * u, 's', rgba(PAL.acc, 0.95)); g.restore();
      lines.forEach((l, i) => { const e = ease(clamp((lt - i * 0.22) / 0.45, 0, 1)); T(l, W / 2, y0 + i * 124 * u + (1 - e) * 40 * u, 92 * u, 's', PAL.ink, { a: e }); });
      if (kw) { const li = lines.findIndex(l => norm(l).includes(norm(kw))); if (li >= 0) { g.font = F('s', 92 * u); const wl = g.measureText(lines[li]).width, ix = lines[li].toLowerCase().indexOf(String(kw).toLowerCase()), pre = g.measureText(lines[li].slice(0, ix)).width, kwW = g.measureText(lines[li].slice(ix, ix + String(kw).length)).width, x = W / 2 - wl / 2 + pre, yy = y0 + li * 124 * u + 60 * u; stroke([[x, yy], [x + kwW * 0.5, yy + 6 * u], [x + kwW, yy - 2 * u]], (lt - 1.0) / 0.45, PAL.acc, 11 * u, 12); } }
      if (s.data.by) T('— ' + s.data.by, W / 2, y0 + lines.length * 124 * u + 40 * u, 40 * u, 'm', PAL.acc, { a: ease(clamp((lt - 1) / 0.4, 0, 1)) });
    },
    doodle(s, lt) {
      const D = s.data, word = String(D.word || ''), line = String(D.line || word), size = fitSize(line.toUpperCase(), 'd', 210 * u, W * 0.88), cx = W / 2, cy = H * 0.42;
      T(line.toUpperCase(), cx, cy, size, 'd', PAL.ink, { a: ease(clamp(lt / 0.25, 0, 1)) }); const up = line.toUpperCase();
      g.font = F('d', size); const full = g.measureText(up).width, i0 = up.indexOf(word.toUpperCase()); let wx = cx, ww = full * 0.5;
      if (i0 >= 0) { const pre = g.measureText(up.slice(0, i0)).width; ww = g.measureText(word.toUpperCase()).width; wx = cx - full / 2 + pre + ww / 2; }
      const t1 = cue(s, word, 0, 1);
      stroke(ellipsePts(wx, cy, ww / 2 + 56 * u, size * 0.78, 1.08, 56, 5), (lt - t1) / 0.6, PAL.acc, 12 * u, 1);
      stroke([[wx - ww / 2, cy + size * 0.98], [wx + ww * 0.1, cy + size * 1.04], [wx + ww / 2, cy + size * 0.96]], (lt - t1 - 0.6) / 0.35, PAL.acc2, 10 * u, 40);
      stroke([[cx - full * 0.3, cy - size * 1.7], [cx - full * 0.2, cy - size * 1.35], [wx - 20 * u, cy - size * 1.1]], (lt - t1 - 0.3) / 0.3, PAL.acc, 9 * u, 70); stroke([[wx - 40 * u, cy - size * 1.3], [wx - 20 * u, cy - size * 1.1], [wx + 14 * u, cy - size * 1.24]], (lt - t1 - 0.55) / 0.2, PAL.acc, 9 * u, 90);
      if (D.icon) ic(D.icon, W * 0.5, cy + size * 2.0, 120 * u, PAL.acc, 9 * u, rv(lt, t1 + 0.4, 1.1));
      [[0.12, 0.2], [0.86, 0.3], [0.1, 0.72]].forEach((p, i) => stroke([[W * p[0] - 22 * u, H * p[1]], [W * p[0] + 22 * u, H * p[1]]], rv(lt, 0.3 + i * 0.25, 0.3), PAL.acc2, 8 * u, 100 + i));
      if (D.sub) T(String(D.sub), cx, cy + size * 1.55, 44 * u, 'm', PAL.dim, { a: ease(clamp((lt - t1 - 0.5) / 0.4, 0, 1)) });
    },
    cta(s, lt) {
      const dark = PAL.light ? '#fff' : '#120805', word = String(s.data.word || 'GO').toUpperCase(), size = fitSize(word, 'd', 340 * u, W * 0.86);
      T(String(s.data.top || 'COMMENT').toUpperCase(), W / 2, H * 0.2, 84 * u, 'd', dark, { a: ease(clamp(lt / 0.2, 0, 1)) });
      T(word, W / 2, H * 0.36, size, 'd', dark, { sx: 1 + 0.6 * (1 - eb(clamp(lt / 0.35, 0, 1))), a: clamp(lt / 0.1, 0, 1), shadow: 'rgba(0,0,0,.18)', sdx: 10 * u, sdy: 10 * u });
      const bw = W * 0.82, bh = 140 * u, bx = (W - bw) / 2, by = H * 0.53, e = eo(rv(lt, 0.45, 0.35)); g.save(); g.globalAlpha = e; g.translate(0, (1 - e) * 60 * u); card(bx, by, bw, bh, { fill: '#fff', r: 70 * u, stroke: 'rgba(0,0,0,0)' });
      ic('user', bx + 70 * u, by + bh / 2, 34 * u, '#999', 5 * u); const typed = word.slice(0, Math.floor(clamp((lt - 1) * 7, 0, word.length))), done = lt > 1 + word.length / 7 + 0.25;
      T(typed + (!done && Math.floor(lt * 3) % 2 ? '|' : ''), bx + 130 * u, by + bh / 2, 52 * u, 'u', '#111', { align: 'left' });
      const press = done ? eb(rv(lt, 1 + word.length / 7 + 0.25, 0.3)) : 0; rr(bx + bw - 210 * u, by + 26 * u, 170 * u, 88 * u, 44 * u); g.fillStyle = PAL.acc; g.fill(); T(done ? 'Posted ✓' : 'Post', bx + bw - 125 * u, by + bh / 2, 36 * u, 'u', '#fff', { sx: 1 + 0.1 * (1 - press) * (done ? 1 : 0) }); g.restore();
      if (done) { const k = eo(rv(lt, 1 + word.length / 7 + 0.5, 0.4)); g.save(); g.globalAlpha = k; g.translate(0, (1 - k) * 50 * u); card(W / 2 - 360 * u, H * 0.66, 720 * u, 130 * u, { fill: '#fff', r: 36 * u, stroke: 'rgba(0,0,0,0)' }); ic('mail', W / 2 - 280 * u, H * 0.66 + 65 * u, 32 * u, PAL.acc, 6 * u); T(String(s.data.sub || 'Check your DMs').slice(0, 30), W / 2 - 220 * u, H * 0.66 + 65 * u, 40 * u, 'u', '#111', { align: 'left' }); g.restore(); }
      for (let i = 0; i < 7; i++) { const k = ((lt * 0.5 + hash(i) * 3) % 3) / 3, x = W * (0.12 + hash(i * 2.3) * 0.76) + Math.sin(lt * 3 + i) * 22 * u, y = H * 0.95 - k * H * 0.5; g.save(); g.globalAlpha = (1 - k) * 0.8; ic('heart', x, y, (24 + hash(i) * 14) * u, dark, 5 * u); g.restore(); }
    },
    // ---- diagrams
    flow(s, lt) {
      const D = s.data, nodes = (D.nodes || D.items || []).slice(0, 4), n = nodes.length || 2, pos = nodes.map((_, i) => [W * (i % 2 ? 0.72 : 0.28), H * (0.24 + 0.52 * (n > 1 ? i / (n - 1) : 0.5))]), rr0 = 100 * u;
      kicker(s, lt);
      for (let i = 0; i < n - 1; i++) { const a = pos[i], b = pos[i + 1], t0 = cue(s, nodes[i + 1].label || nodes[i + 1], i + 1, n) - 0.3, k = eo(rv(lt, t0, 0.55)); if (k <= 0) continue;
        const c1 = [a[0], (a[1] + b[1]) / 2], c2 = [b[0], (a[1] + b[1]) / 2], pt = q => { const m = 1 - q; return [m * m * m * a[0] + 3 * m * m * q * c1[0] + 3 * m * q * q * c2[0] + q * q * q * b[0], m * m * m * a[1] + 3 * m * m * q * c1[1] + 3 * m * q * q * c2[1] + q * q * q * b[1]]; };
        g.save(); g.strokeStyle = rgba(PAL.acc, 0.85); g.lineWidth = 8 * u; g.setLineDash([26 * u, 18 * u]); g.lineDashOffset = -lt * 90 * u; g.lineCap = 'round'; g.beginPath(); for (let q = 0; q <= k; q += 0.02) { const p = pt(q); g[q ? 'lineTo' : 'moveTo'](p[0], p[1]); } g.stroke(); g.restore();
        const pp = pt(((lt * 0.8 + i * 0.3) % 1) * k); g.fillStyle = PAL.acc2; g.beginPath(); g.arc(pp[0], pp[1], 14 * u, 0, 7); g.fill(); }
      nodes.forEach((nd, i) => { const lab = String(nd.label || nd), e = eb(rv(lt, cue(s, lab, i, n) - 0.15, 0.45)); if (e <= 0) return; const [x, y] = pos[i], col = i % 2 ? PAL.acc2 : PAL.acc;
        g.save(); g.translate(x, y); g.scale(e, e); g.translate(-x, -y); card(x - rr0, y - rr0, rr0 * 2, rr0 * 2, { r: 44 * u, stroke: rgba(col, 0.8), lw: 4 }); ic(nd.icon || ICON_NAMES[(i * 7 + 2) % ICON_NAMES.length], x, y, 54 * u, col, 8 * u, eo(rv(lt, cue(s, lab, i, n), 0.6)));
        g.fillStyle = col; g.beginPath(); g.arc(x - rr0 + 6 * u, y - rr0 + 6 * u, 30 * u, 0, 7); g.fill(); T(String(i + 1), x - rr0 + 6 * u, y - rr0 + 6 * u, 34 * u, 'd', PAL.light ? '#fff' : '#0b0a09');
        const lw = i % 2 ? -1 : 1, tx = x + lw * (rr0 + 30 * u); const ls = fitSize(lab.toUpperCase(), 'd', 56 * u, W * 0.36); T(lab.toUpperCase(), tx, y - (nd.sub ? 24 * u : 0), ls, 'd', PAL.ink, { align: lw > 0 ? 'left' : 'right' }); if (nd.sub) T(String(nd.sub), tx, y + 34 * u, 30 * u, 'u', PAL.dim, { align: lw > 0 ? 'left' : 'right' }); g.restore(); });
    },
    compare(s, lt) {
      const D = s.data, A = D.a || D.left || {}, B = D.b || D.right || {}, mid = H * 0.5, ea = eo(rv(lt, 0.05, 0.45)), eb2 = eo(rv(lt, 0.5, 0.45));
      const side = (o, y0, y1, col, ok, e, base) => { g.save(); g.globalAlpha = e; g.translate((ok ? 1 : -1) * (1 - e) * W * 0.5, 0); g.fillStyle = rgba(col, ok ? 0.14 : 0.08); g.fillRect(0, y0, W, y1 - y0);
        T(String(o.title || (ok ? 'NEW WAY' : 'OLD WAY')).toUpperCase(), W / 2, y0 + 110 * u, fitSize(String(o.title || '').toUpperCase(), 'd', 96 * u, W * 0.84), 'd', ok ? PAL.acc : PAL.dim);
        (o.items || []).slice(0, 3).forEach((it, i) => { const t = cue(s, it, i, 3) + (ok ? 0.5 : 0), k = eo(rv(lt, t, 0.35)); g.save(); g.globalAlpha = k; const y = y0 + 240 * u + i * 118 * u; ic(ok ? 'check' : 'cross', 150 * u, y, 30 * u, ok ? PAL.acc : '#ff5a5a', 9 * u, k); T(String(it), 220 * u, y, fitSize(String(it), 'u', 56 * u, W * 0.7), 'u', ok ? PAL.ink : PAL.dim, { align: 'left' }); g.restore(); }); g.restore(); };
      side(A, H * 0.14, mid, '#ff5a5a', false, ea); side(B, mid, H * 0.86, PAL.acc, true, eb2);
      const k = eb(rv(lt, 0.3, 0.4)); g.save(); g.translate(W / 2, mid); g.scale(k, k); g.rotate((1 - k) * 2); g.fillStyle = PAL.ink; g.beginPath(); g.arc(0, 0, 70 * u, 0, 7); g.fill(); T('VS', 0, 4 * u, 52 * u, 'd', PAL.light ? '#fff' : '#0b0a09'); g.restore();
    },
    timeline(s, lt) {
      const ev = (s.data.events || s.data.items || []).slice(0, 4), n = ev.length || 2, x = W * 0.2, y0 = H * 0.2, y1 = H * 0.8, k = eo(rv(lt, 0.1, 0.4 + n * 0.4));
      kicker(s, lt); g.save(); g.strokeStyle = rgba(PAL.ink, 0.15); g.lineWidth = 10 * u; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); g.strokeStyle = PAL.acc; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + (y1 - y0) * k); g.stroke(); g.restore();
      ev.forEach((e, i) => { const y = y0 + (y1 - y0) * (n > 1 ? i / (n - 1) : 0.5), lab = String(e.label || e.title || e), t = cue(s, lab, i, n) - 0.1, a = eb(rv(lt, t, 0.45)); if (a <= 0) return;
        g.save(); g.translate(x, y); g.scale(a, a); g.fillStyle = PAL.bg; g.beginPath(); g.arc(0, 0, 58 * u, 0, 7); g.fill(); g.strokeStyle = PAL.acc; g.lineWidth = 8 * u; g.stroke(); ic(e.icon || ICON_NAMES[(i * 4 + 1) % ICON_NAMES.length], 0, 0, 28 * u, PAL.acc, 7 * u); g.restore();
        const sl = eo(rv(lt, t, 0.5)); g.save(); g.globalAlpha = sl; g.translate((1 - sl) * 80 * u, 0); if (e.when) T(String(e.when).toUpperCase(), x + 110 * u, y - 44 * u, 40 * u, 'm', PAL.acc, { align: 'left' }); const tw = W * 0.7; T(lab.toUpperCase(), x + 110 * u, y + (e.when ? 14 * u : 0), fitSize(lab.toUpperCase(), 'd', 72 * u, tw), 'd', PAL.ink, { align: 'left' }); if (e.sub) T(String(e.sub), x + 110 * u, y + 76 * u, 34 * u, 'u', PAL.dim, { align: 'left' }); g.restore(); });
    },
    hub(s, lt) {
      const D = s.data, sats = (D.nodes || D.items || []).slice(0, 5), n = sats.length || 3, cx = W / 2, cy = H * 0.43, R = W * 0.34, ce = eb(rv(lt, 0.05, 0.5));
      kicker(s, lt); sats.forEach((nd, i) => { const lab = String(nd.label || nd), a = -Math.PI / 2 + i * Math.PI * 2 / n + lt * 0.18, k = eo(rv(lt, cue(s, lab, i, n) - 0.1, 0.5)); if (k <= 0) return; const x = cx + Math.cos(a) * R * k, y = cy + Math.sin(a) * R * k * 1.15;
        g.save(); g.strokeStyle = rgba(PAL.acc, 0.5); g.lineWidth = 5 * u; g.setLineDash([14 * u, 14 * u]); g.lineDashOffset = -lt * 60 * u; g.beginPath(); g.moveTo(cx, cy); g.lineTo(x, y); g.stroke(); g.restore();
        badge(nd.icon || ICON_NAMES[(i * 6 + 4) % ICON_NAMES.length], x, y, 76 * u, i % 2 ? PAL.acc2 : PAL.acc, k, k); const ty = y + 76 * u + 42 * u; T(lab.toUpperCase(), x, ty, fitSize(lab.toUpperCase(), 'd', 42 * u, W * 0.3), 'd', PAL.ink, { a: k }); });
      g.save(); g.translate(cx, cy); g.scale(ce, ce); g.fillStyle = PAL.acc; g.beginPath(); g.arc(0, 0, 130 * u + Math.sin(lt * 3) * 4 * u, 0, 7); g.fill(); g.restore();
      ic(D.icon || 'ai', cx, cy - 18 * u, 56 * u * ce, PAL.light ? '#fff' : '#0b0a09', 9 * u); T(String(D.center || '').toUpperCase(), cx, cy + 62 * u, fitSize(String(D.center || '').toUpperCase(), 'd', 36 * u, 220 * u), 'd', PAL.light ? '#fff' : '#0b0a09', { a: ce });
    },
    steps(s, lt) {
      const items = (s.data.items || []).slice(0, 4), n = items.length || 3, y0 = H * 0.2, rh = (H * 0.6) / n; kicker(s, lt);
      items.forEach((it, i) => { const t = cue(s, it, i, n) - 0.1, e = eo(rv(lt, t, 0.45)); if (e <= 0) return; const y = y0 + i * rh + rh / 2, active = lt >= t && (i === n - 1 || lt < cue(s, items[i + 1], i + 1, n) - 0.1), pop = active ? 1 + 0.04 * Math.sin(lt * 5) : 1;
        g.save(); g.globalAlpha = e * (active ? 1 : 0.55); g.translate(W * 0.5, y); g.scale(pop, pop); g.translate(-W * 0.5, -y); T(String(i + 1).padStart(2, '0'), W * 0.2, y, 190 * u, 'd', null, { stroke: active ? PAL.acc : rgba(PAL.ink, 0.5), lw: 5 * u, align: 'center', sx: 1 }); if (active) T(String(i + 1).padStart(2, '0'), W * 0.2, y, 190 * u, 'd', rgba(PAL.acc, 0.25));
        const lines = wrap(String(it).toUpperCase(), 'd', 64 * u, W * 0.52); lines.slice(0, 3).forEach((l, j) => T(l, W * 0.38 + (1 - e) * 60 * u, y + (j - (Math.min(3, lines.length) - 1) / 2) * 70 * u, 64 * u, 'd', PAL.ink, { align: 'left' })); g.restore(); });
    },
    phone(s, lt) {
      const msgs = (s.data.messages || []).slice(0, 5), pw = W * 0.72, ph = H * 0.64, px = (W - pw) / 2, py = H * 0.1, e = eb(clamp(lt / 0.45, 0, 1));
      g.save(); g.translate(W / 2, H * 0.48); g.scale(e, e); g.rotate((1 - e) * -0.15); g.translate(-W / 2, -H * 0.48);
      card(px, py, pw, ph, { fill: PAL.light ? '#fff' : '#101114', r: 80 * u, stroke: rgba(PAL.ink, 0.35), lw: 5 }); rr(W / 2 - 90 * u, py + 26 * u, 180 * u, 34 * u, 17 * u); g.fillStyle = rgba(PAL.ink, 0.2); g.fill();
      T(String(s.data.title || 'Messages'), W / 2, py + 110 * u, 40 * u, 'u', PAL.ink);
      let y = py + 190 * u; msgs.forEach((m, i) => { const t = cue(s, m.text, i, msgs.length), k = eb(rv(lt, t, 0.4)); const me = m.from === 'me', txt = String(m.text), lines = wrap(txt, 'u', 40 * u, pw * 0.6), bh = lines.length * 52 * u + 50 * u; if (k > 0) { g.save(); const bx = me ? px + pw - 40 * u - pw * 0.66 : px + 40 * u; g.translate(bx + (me ? pw * 0.66 : 0), y + bh / 2); g.scale(k, k); g.translate(-(bx + (me ? pw * 0.66 : 0)), -(y + bh / 2)); rr(bx, y, pw * 0.66, bh, 36 * u); g.fillStyle = me ? PAL.acc : rgba(PAL.ink, 0.14); g.fill(); lines.forEach((l, j) => T(l, bx + 34 * u, y + 48 * u + j * 52 * u, 40 * u, 'u', me ? (PAL.light ? '#fff' : '#0b0a09') : PAL.ink, { align: 'left' })); g.restore(); } y += bh + 26 * u; });
      g.restore();
    },
    icons(s, lt) {
      const items = (s.data.items || []).slice(0, 6), n = items.length || 4, cols = 2, rows = Math.ceil(n / cols), cw = W * 0.4, ch = Math.min(420 * u, H * 0.6 / rows), gx = (W - cols * cw) / (cols + 1), y0 = H * 0.5 - rows * ch / 2; kicker(s, lt);
      items.forEach((it, i) => { const lab = String(it.label || it), c = i % cols, r = Math.floor(i / cols), x = gx + c * (cw + gx), y = y0 + r * ch, e = eb(rv(lt, cue(s, lab, i, n) - 0.1, 0.5)); if (e <= 0) return; const col = (i + r) % 2 ? PAL.acc2 : PAL.acc, fl = Math.sin(lt * 2 + i) * 8 * u;
        g.save(); g.translate(x + cw / 2, y + ch / 2 + fl); g.scale(e, e); g.translate(-(x + cw / 2), -(y + ch / 2)); card(x, y, cw, ch - 30 * u, { r: 44 * u, stroke: rgba(col, 0.6), lw: 3 }); ic(it.icon || ICON_NAMES[(i * 3 + 5) % ICON_NAMES.length], x + cw / 2, y + (ch - 30 * u) * 0.4, 70 * u, col, 9 * u, eo(rv(lt, cue(s, lab, i, n), 0.7)));
        T(lab.toUpperCase(), x + cw / 2, y + (ch - 30 * u) * 0.8, fitSize(lab.toUpperCase(), 'd', 46 * u, cw * 0.86), 'd', PAL.ink); g.restore(); });
    },
    meter(s, lt) {
      const D = s.data, v = clamp((+D.value || 0) / (+D.max || 100), 0, 1), cx = W / 2, cy = H * 0.5, R = W * 0.36, k = eo(rv(lt, 0.3, 1.2)), a = Math.PI + Math.PI * v * k; kicker(s, lt);
      g.save(); g.lineWidth = 60 * u; g.lineCap = 'butt'; [[0, 0.33, '#ff5a5a'], [0.33, 0.66, PAL.acc2], [0.66, 1, '#3ddc84']].forEach(([a0, a1, c]) => { g.strokeStyle = rgba(c, 0.85); g.beginPath(); g.arc(cx, cy, R, Math.PI + Math.PI * a0 + 0.02, Math.PI + Math.PI * a1 - 0.02); g.stroke(); });
      g.translate(cx, cy); g.rotate(a); g.fillStyle = PAL.ink; g.beginPath(); g.moveTo(0, -14 * u); g.lineTo(R * 0.85, 0); g.lineTo(0, 14 * u); g.closePath(); g.fill(); g.beginPath(); g.arc(0, 0, 34 * u, 0, 7); g.fill(); g.restore();
      T(String(Math.round((+D.value || 0) * k)) + (D.suffix || ''), cx, cy + 190 * u, 190 * u, 'd', PAL.ink); T(String(D.label || '').toUpperCase(), cx, cy + 330 * u, fitSize(String(D.label || '').toUpperCase(), 'm', 50 * u, W * 0.84), 'm', PAL.acc, { a: eo(rv(lt, 0.9, 0.4)) });
    },
  };
  // ------------------------------------------------------------------ more scenes
  const num = (v, dec) => (dec ? (+v).toFixed(dec) : Math.round(+v).toLocaleString('en-US'));
  const txtc = () => (PAL.light ? '#fff' : '#0b0a09');
  Object.assign(S, {
    countdown(s, lt, d) {
      const D = s.data, from = clamp(Math.round(+D.from || 3), 2, 10), step = Math.max(0.5, (d - 0.5) / (from + 1)), i = Math.min(from, Math.floor(lt / step)), q = (lt - i * step) / step, v = from - i, last = v <= 0;
      kicker(s, lt); const cx = W / 2, cy = H * 0.42, R = W * 0.3;
      g.save(); g.strokeStyle = rgba(PAL.ink, 0.12); g.lineWidth = 26 * u; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke(); g.strokeStyle = PAL.acc; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - q)); g.stroke(); g.restore();
      const pop = 1 + 0.5 * Math.max(0, 1 - q * 5), word = last ? String(D.go || 'GO!').toUpperCase() : String(v);
      T(word, cx, cy, last ? fitSize(word, 'd', 330 * u, R * 1.6) : 420 * u, 'd', last ? PAL.acc : PAL.ink, { sx: pop, shadow: rgba(PAL.acc, 0.6), sdx: 10 * u, sdy: 10 * u });
      if (D.label) T(String(D.label).toUpperCase(), cx, cy + R + 120 * u, fitSize(String(D.label).toUpperCase(), 'm', 50 * u, W * 0.84), 'm', PAL.acc, { a: eo(rv(lt, 0.2, 0.4)) });
    },
    pros(s, lt) {
      const D = s.data, cols = [{ t: D.proTitle || 'PROS', items: D.pros || [], c: '#3ddc84', ic: 'check' }, { t: D.conTitle || 'CONS', items: D.cons || [], c: '#ff5a5a', ic: 'cross' }]; kicker(s, lt);
      cols.forEach((c, ci) => { const x = W * (ci ? 0.52 : 0.04), w = W * 0.44, y = H * 0.2, h = H * 0.54, e = eo(rv(lt, ci * 0.25, 0.45)); g.save(); g.globalAlpha = e; g.translate(0, (1 - e) * 80 * u); card(x, y, w, h, { r: 36 * u, stroke: rgba(c.c, 0.7), lw: 3 }); rr(x, y, w, 100 * u, 36 * u); g.fillStyle = rgba(c.c, 0.2); g.fill(); T(String(c.t).toUpperCase(), x + w / 2, y + 52 * u, 54 * u, 'd', c.c); g.restore();
        c.items.slice(0, 4).forEach((it, i) => { const k = eo(rv(lt, cue(s, it, i + ci * 2, 8) + 0.1, 0.35)); g.save(); g.globalAlpha = k; const yy = y + 190 * u + i * 118 * u; ic(c.ic, x + 56 * u, yy, 22 * u, c.c, 8 * u, k); const ls = wrap(String(it), 'u', 38 * u, w - 140 * u); ls.slice(0, 2).forEach((l, j) => T(l, x + 100 * u, yy + (j - (Math.min(2, ls.length) - 1) / 2) * 44 * u, 38 * u, 'u', PAL.ink, { align: 'left' })); g.restore(); }); });
    },
    ranking(s, lt) {
      const it = (s.data.items || []).slice(0, 5).map(x => ({ label: String(x.label || x), value: +x.value || 0 })).sort((a, b) => b.value - a.value), n = it.length || 1, mx = Math.max(1, ...it.map(x => x.value)), rh = Math.min(170 * u, H * 0.58 / n), y0 = H * 0.5 - n * rh / 2; kicker(s, lt);
      if (s.data.title) T(String(s.data.title).toUpperCase(), W / 2, y0 - 60 * u, 46 * u, 'm', PAL.acc, { a: eo(rv(lt, 0, 0.3)) });
      for (let i = n - 1; i >= 0; i--) { const o = it[i], t = cue(s, o.label, n - 1 - i, n), e = eo(rv(lt, t - 0.1, 0.6)); if (e <= 0) continue; const y = y0 + i * rh + rh / 2, bw = (W - 330 * u) * (o.value / mx) * e, top = i === 0;
        g.save(); g.globalAlpha = Math.min(1, e * 2); T('#' + (i + 1), 90 * u, y, 62 * u, 'd', top ? PAL.acc : PAL.dim); const gr = g.createLinearGradient(160 * u, 0, 160 * u + bw, 0); gr.addColorStop(0, top ? PAL.acc : rgba(PAL.ink, 0.35)); gr.addColorStop(1, top ? PAL.acc2 : rgba(PAL.ink, 0.7)); g.fillStyle = gr; rr(160 * u, y - rh * 0.34, Math.max(30 * u, bw), rh * 0.68, 20 * u); g.fill();
        T(o.label.toUpperCase(), 190 * u, y, fitSize(o.label.toUpperCase(), 'd', 44 * u, Math.max(200 * u, bw - 40 * u)), 'd', top ? txtc() : (PAL.light ? '#fff' : '#0b0a09'), { align: 'left' }); T(num(o.value * e) + (s.data.unit || ''), W - 60 * u, y, 44 * u, 'm', PAL.ink, { align: 'right' }); if (top && e > 0.9) ic('trophy', W - 70 * u - 190 * u, y - rh * 0.5, 34 * u, PAL.acc2, 7 * u); g.restore(); }
    },
    progress(s, lt) {
      const it = (s.data.items || []).slice(0, 5).map(x => ({ label: String(x.label || x), value: clamp(+x.value || 0, 0, 100) })), n = it.length || 1, rh = Math.min(200 * u, H * 0.6 / n), y0 = H * 0.5 - n * rh / 2; kicker(s, lt);
      it.forEach((o, i) => { const e = eo(rv(lt, cue(s, o.label, i, n) - 0.1, 0.9)), y = y0 + i * rh + rh * 0.5, bw = W - 160 * u; g.save(); g.globalAlpha = Math.min(1, e * 3); T(o.label.toUpperCase(), 80 * u, y - 52 * u, fitSize(o.label.toUpperCase(), 'd', 50 * u, W * 0.6), 'd', PAL.ink, { align: 'left' }); T(Math.round(o.value * e) + '%', W - 80 * u, y - 52 * u, 56 * u, 'd', PAL.acc, { align: 'right' }); rr(80 * u, y, bw, 40 * u, 20 * u); g.fillStyle = rgba(PAL.ink, 0.12); g.fill(); const gr = g.createLinearGradient(80 * u, 0, 80 * u + bw, 0); gr.addColorStop(0, PAL.acc); gr.addColorStop(1, PAL.acc2); g.fillStyle = gr; rr(80 * u, y, Math.max(40 * u, bw * o.value / 100 * e), 40 * u, 20 * u); g.fill(); g.restore(); });
    },
    funnel(s, lt) {
      const it = (s.data.levels || s.data.items || []).slice(0, 5).map(x => String(x.label || x)), n = it.length || 1, top = H * 0.2, hh = Math.min(170 * u, H * 0.56 / n), cx = W / 2; kicker(s, lt);
      it.forEach((l, i) => { const e = eb(rv(lt, cue(s, l, i, n) - 0.1, 0.5)); if (e <= 0) return; const w0 = W * (0.88 - i * (0.62 / n)), w1 = W * (0.88 - (i + 1) * (0.62 / n)), y = top + i * (hh + 8 * u); g.save(); g.translate(cx, y + hh / 2); g.scale(e, e); g.translate(-cx, -(y + hh / 2)); g.beginPath(); g.moveTo(cx - w0 / 2, y); g.lineTo(cx + w0 / 2, y); g.lineTo(cx + w1 / 2, y + hh); g.lineTo(cx - w1 / 2, y + hh); g.closePath(); g.fillStyle = i % 2 ? rgba(PAL.acc2, 0.9 - i * 0.08) : rgba(PAL.acc, 0.95 - i * 0.08); g.fill(); T(l.toUpperCase(), cx, y + hh / 2, fitSize(l.toUpperCase(), 'd', 54 * u, w1 * 0.86), 'd', txtc()); g.restore(); });
      if (s.data.value) T(String(s.data.value), cx, H * 0.2 + n * (hh + 8 * u) + 70 * u, 70 * u, 'd', PAL.acc, { a: eo(rv(lt, 1.6, 0.4)) });
    },
    cycle(s, lt) {
      const nd = (s.data.nodes || s.data.items || []).slice(0, 5), n = nd.length || 3, cx = W / 2, cy = H * 0.43, R = W * 0.32; kicker(s, lt);
      const spin = ((lt * 0.35) % 1) * Math.PI * 2; g.save(); g.strokeStyle = rgba(PAL.acc, 0.35); g.lineWidth = 8 * u; g.setLineDash([22 * u, 16 * u]); g.lineDashOffset = -lt * 60 * u; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke(); g.restore();
      g.fillStyle = PAL.acc2; g.beginPath(); g.arc(cx + Math.cos(spin - Math.PI / 2) * R, cy + Math.sin(spin - Math.PI / 2) * R, 16 * u, 0, 7); g.fill();
      nd.forEach((x, i) => { const lab = String(x.label || x), a = -Math.PI / 2 + i * Math.PI * 2 / n, e = eb(rv(lt, cue(s, lab, i, n) - 0.1, 0.5)); if (e <= 0) return; const px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R; badge(x.icon || ICON_NAMES[(i * 5 + 1) % ICON_NAMES.length], px, py, 74 * u * e, i % 2 ? PAL.acc2 : PAL.acc, Math.min(1, e), eo(rv(lt, cue(s, lab, i, n), 0.6))); T(lab.toUpperCase(), px, py + 74 * u + 46 * u, fitSize(lab.toUpperCase(), 'd', 40 * u, W * 0.3), 'd', PAL.ink, { a: Math.min(1, e) }); });
      T(String(s.data.center || '').toUpperCase(), cx, cy, fitSize(String(s.data.center || '').toUpperCase(), 'd', 70 * u, R * 1.1), 'd', PAL.acc, { a: eo(rv(lt, 0.2, 0.4)) });
    },
    venn(s, lt) {
      const D = s.data, cx = W / 2, cy = H * 0.43, r = W * 0.27, e1 = eo(rv(lt, 0.1, 0.5)), e2 = eo(rv(lt, 0.45, 0.5)), e3 = eo(rv(lt, cue(s, D.center || '', 2, 3) - 0.1, 0.5)); kicker(s, lt);
      [[-1, D.a, PAL.acc, e1], [1, D.b, PAL.acc2, e2]].forEach(([sx, lab, c, e]) => { g.save(); g.globalAlpha = 0.5 * e; g.fillStyle = c; g.beginPath(); g.arc(cx + sx * r * 0.62 * e, cy, r, 0, 7); g.fill(); g.restore(); g.save(); g.globalAlpha = e; g.strokeStyle = c; g.lineWidth = 6 * u; g.beginPath(); g.arc(cx + sx * r * 0.62 * e, cy, r, 0, 7); g.stroke(); g.restore(); T(String(lab || '').toUpperCase(), cx + sx * r * 1.12, cy - r - 60 * u, fitSize(String(lab || '').toUpperCase(), 'd', 56 * u, W * 0.4), 'd', PAL.ink, { a: e }); });
      if (D.center) { g.save(); g.globalAlpha = e3; g.translate(cx, cy); g.scale(0.6 + 0.4 * e3, 0.6 + 0.4 * e3); rr(-170 * u, -50 * u, 340 * u, 100 * u, 50 * u); g.fillStyle = PAL.ink; g.fill(); T(String(D.center).toUpperCase(), 0, 0, fitSize(String(D.center).toUpperCase(), 'd', 46 * u, 300 * u), 'd', PAL.light ? '#fff' : '#0b0a09'); g.restore(); }
    },
    matrix(s, lt) {
      const D = s.data, q = (D.quads || []).slice(0, 4), x0 = W * 0.14, y0 = H * 0.2, w = W * 0.78, h = H * 0.5; kicker(s, lt);
      g.save(); g.strokeStyle = rgba(PAL.ink, 0.5); g.lineWidth = 6 * u; g.lineCap = 'round'; const k = eo(rv(lt, 0, 0.5)); g.beginPath(); g.moveTo(x0, y0 + h); g.lineTo(x0, y0 + h - h * k); g.moveTo(x0, y0 + h); g.lineTo(x0 + w * k, y0 + h); g.stroke(); g.beginPath(); g.moveTo(x0 + w / 2, y0); g.lineTo(x0 + w / 2, y0 + h); g.moveTo(x0, y0 + h / 2); g.lineTo(x0 + w, y0 + h / 2); g.globalAlpha = 0.3 * k; g.stroke(); g.restore();
      T(String(D.y || '').toUpperCase(), x0 - 10 * u, y0 - 40 * u, 34 * u, 'm', PAL.dim, { align: 'left', a: k }); T(String(D.x || '').toUpperCase(), x0 + w, y0 + h + 54 * u, 34 * u, 'm', PAL.dim, { align: 'right', a: k });
      q.forEach((l, i) => { const e = eb(rv(lt, cue(s, l, i, 4) - 0.1, 0.45)); if (e <= 0) return; const cx = x0 + w * (i % 2 ? 0.75 : 0.25), cy = y0 + h * (i < 2 ? 0.25 : 0.75), win = D.pick === i; g.save(); g.translate(cx, cy); g.scale(e, e); const ls = wrap(String(l).toUpperCase(), 'd', 44 * u, w * 0.4); if (win) { rr(-w * 0.22, -h * 0.2, w * 0.44, h * 0.4, 30 * u); g.fillStyle = rgba(PAL.acc, 0.2); g.fill(); g.strokeStyle = PAL.acc; g.lineWidth = 5 * u; g.stroke(); } ls.slice(0, 3).forEach((t, j) => T(t, 0, (j - (Math.min(3, ls.length) - 1) / 2) * 52 * u, 44 * u, 'd', win ? PAL.acc : PAL.ink)); g.restore(); });
    },
    globe(s, lt) {
      const pins = (s.data.pins || s.data.items || []).slice(0, 5).map(x => String(x.label || x)), cx = W / 2, cy = H * 0.42, R = W * 0.36, rot = lt * 0.5; kicker(s, lt);
      g.save(); const gr = g.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R); gr.addColorStop(0, rgba(PAL.acc2, 0.3)); gr.addColorStop(1, rgba(PAL.acc, 0.08)); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.strokeStyle = rgba(PAL.ink, 0.45); g.lineWidth = 3 * u; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
      for (let la = -60; la <= 60; la += 30) { const rr2 = Math.cos(la * Math.PI / 180) * R, yy = cy + Math.sin(la * Math.PI / 180) * R; g.beginPath(); g.ellipse(cx, yy, rr2, rr2 * 0.18, 0, 0, 7); g.globalAlpha = 0.5; g.stroke(); } for (let lo = 0; lo < 6; lo++) { const a = rot + lo * Math.PI / 6; g.beginPath(); g.ellipse(cx, cy, Math.abs(Math.cos(a)) * R, R, 0, 0, 7); g.globalAlpha = 0.5; g.stroke(); } g.restore();
      const P2 = [[0.2, 0.1], [1.3, -0.3], [2.5, 0.35], [3.6, -0.15], [4.7, 0.25]]; const pts = [];
      pins.forEach((l, i) => { const e = eb(rv(lt, cue(s, l, i, pins.length) - 0.1, 0.5)); const lon = P2[i][0] + rot * 0.0 - 0.6, lat = P2[i][1], a = lon + rot * 0.6; const vis = Math.cos(a) > -0.2; const px = cx + Math.sin(a) * Math.cos(lat) * R, py = cy - Math.sin(lat) * R; pts.push([px, py, e, vis]); if (e <= 0 || !vis) return; g.save(); g.translate(px, py); g.scale(e, e); g.fillStyle = PAL.acc; g.beginPath(); g.arc(0, 0, 18 * u, 0, 7); g.fill(); g.strokeStyle = rgba(PAL.acc, 0.5); g.lineWidth = 5 * u; g.beginPath(); g.arc(0, 0, (30 + 14 * Math.sin(lt * 5 + i)) * u, 0, 7); g.stroke(); T(l.toUpperCase(), 0, -56 * u, fitSize(l.toUpperCase(), 'd', 40 * u, W * 0.3), 'd', PAL.ink); g.restore(); });
      for (let i = 1; i < pts.length; i++) if (pts[i][2] > 0.5 && pts[i - 1][2] > 0.5 && pts[i][3] && pts[i - 1][3]) { g.save(); g.strokeStyle = PAL.acc2; g.lineWidth = 5 * u; g.setLineDash([14 * u, 12 * u]); g.lineDashOffset = -lt * 50 * u; g.beginPath(); g.moveTo(pts[i - 1][0], pts[i - 1][1]); g.quadraticCurveTo((pts[i][0] + pts[i - 1][0]) / 2, Math.min(pts[i][1], pts[i - 1][1]) - 120 * u, pts[i][0], pts[i][1]); g.stroke(); g.restore(); }
      if (s.data.title) T(String(s.data.title).toUpperCase(), cx, cy + R + 100 * u, fitSize(String(s.data.title).toUpperCase(), 'm', 50 * u, W * 0.84), 'm', PAL.acc, { a: eo(rv(lt, 0.4, 0.4)) });
    },
    calendar(s, lt) {
      const D = s.data, days = clamp(+D.days || 30, 28, 31), marks = new Set((D.marks || []).map(Number)), x0 = W * 0.08, cw = W * 0.84 / 7, ch = Math.min(130 * u, H * 0.5 / 5), y0 = H * 0.3; kicker(s, lt);
      T(String(D.title || 'DAYS').toUpperCase(), W / 2, H * 0.2, fitSize(String(D.title || 'DAYS').toUpperCase(), 'd', 90 * u, W * 0.8), 'd', PAL.ink, { a: eo(rv(lt, 0, 0.3)) });
      ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((l, i) => T(l, x0 + cw * (i + 0.5), y0 - 36 * u, 30 * u, 'm', PAL.dim));
      const fillT = Math.max(0.5, Math.min(2.4, ((s.t1 - s.t0) - 0.8)));
      for (let i = 0; i < days; i++) { const c = i % 7, r = Math.floor(i / 7), x = x0 + cw * (c + 0.5), y = y0 + ch * (r + 0.5), t = 0.2 + (i / days) * fillT, e = eb(rv(lt, t, 0.3)), on = marks.size ? marks.has(i + 1) : true; if (e <= 0) continue; g.save(); g.translate(x, y); g.scale(e, e); if (on) { g.fillStyle = PAL.acc; g.beginPath(); g.arc(0, 0, Math.min(cw, ch) * 0.4, 0, 7); g.fill(); } else { g.strokeStyle = rgba(PAL.ink, 0.2); g.lineWidth = 3 * u; g.beginPath(); g.arc(0, 0, Math.min(cw, ch) * 0.4, 0, 7); g.stroke(); } T(String(i + 1), 0, 0, 34 * u, 'd', on ? txtc() : PAL.dim); g.restore(); }
    },
    notify(s, lt) {
      const it = (s.data.items || []).slice(0, 4), n = it.length || 1, hh = 190 * u; kicker(s, lt);
      it.forEach((x, i) => { const t = cue(s, x.text || x.title || x, i, n) - 0.1, e = eb(rv(lt, t, 0.5)); if (e <= 0) return; const y = H * 0.2 + i * (hh + 26 * u), sh = lt > t + 0.45 && lt < t + 0.8 ? Math.sin((lt - t) * 60) * 5 * u : 0; g.save(); g.translate(sh, (1 - e) * -260 * u); g.globalAlpha = Math.min(1, e * 2); card(60 * u, y, W - 120 * u, hh, { r: 40 * u }); badge(x.icon || ICON_NAMES[(i * 4 + 6) % ICON_NAMES.length], 160 * u, y + hh / 2, 58 * u, i % 2 ? PAL.acc2 : PAL.acc); T(String(x.title || x).toUpperCase(), 250 * u, y + hh / 2 - (x.text ? 26 * u : 0), fitSize(String(x.title || x).toUpperCase(), 'd', 46 * u, W - 420 * u), 'd', PAL.ink, { align: 'left' }); if (x.text) T(String(x.text), 250 * u, y + hh / 2 + 36 * u, fitSize(String(x.text), 'u', 34 * u, W - 420 * u), 'u', PAL.dim, { align: 'left' }); T('now', W - 100 * u, y + 44 * u, 28 * u, 'm', PAL.dim, { align: 'right' }); g.restore(); });
    },
    post(s, lt) {
      const D = s.data, x = 60 * u, w = W - 120 * u, y = H * 0.18, h = H * 0.5, e = eb(clamp(lt / 0.45, 0, 1)); g.save(); g.translate(W / 2, y + h / 2); g.scale(e, e); g.translate(-W / 2, -(y + h / 2)); card(x, y, w, h, { r: 44 * u });
      g.fillStyle = PAL.acc; g.beginPath(); g.arc(x + 100 * u, y + 100 * u, 52 * u, 0, 7); g.fill(); ic('user', x + 100 * u, y + 100 * u, 28 * u, txtc(), 6 * u); T(String(D.user || '@you'), x + 180 * u, y + 84 * u, 44 * u, 'd', PAL.ink, { align: 'left' }); T('just now', x + 180 * u, y + 130 * u, 28 * u, 'u', PAL.dim, { align: 'left' });
      const ls = wrap(String(D.text || ''), 'u', 54 * u, w - 100 * u), shown = Math.floor(clamp((lt - 0.4) * 38, 0, String(D.text || '').length)); let used = 0; ls.slice(0, 5).forEach((l, i) => { const part = String(D.text || '').length ? l.slice(0, Math.max(0, shown - used)) : l; used += l.length + 1; if (part) T(part, x + 50 * u, y + 230 * u + i * 72 * u, 54 * u, 'u', PAL.ink, { align: 'left' }); });
      const k = eo(rv(lt, 0.4 + String(D.text || '').length / 38, 0.4)), yy = y + h - 80 * u; [['heart', D.likes, PAL.acc], ['chat', D.comments, PAL.dim], ['share', D.shares, PAL.dim]].forEach(([nm, v, c], i) => { const px = x + 80 * u + i * w * 0.31; if (nm === 'heart') { const hp = 1 + 0.3 * Math.max(0, 1 - (lt - 0.4 - String(D.text || '').length / 38) * 4); ic('heart', px, yy, 26 * u * hp, c, 7 * u); } else if (nm === 'chat') { rr(px - 26 * u, yy - 22 * u, 52 * u, 38 * u, 12 * u); g.strokeStyle = c; g.lineWidth = 6 * u; g.stroke(); } else ic('rocket', px, yy, 24 * u, c, 6 * u); T(num((+v || 0) * k), px + 56 * u, yy, 38 * u, 'm', PAL.ink, { align: 'left' }); }); g.restore();
    },
    code(s, lt) {
      const ls = (s.data.lines || []).slice(0, 8), pw = W * 0.9, ph = Math.max(H * 0.36, ls.length * 84 * u + 230 * u), px = (W - pw) / 2, py = H * 0.43 - ph / 2, e = eb(clamp(lt / 0.4, 0, 1)), KW = /\b(const|let|function|return|if|else|for|import|from|await|async|new|def|class|true|false|print)\b/; kicker(s, lt);
      g.save(); g.translate(W / 2, H * 0.43); g.scale(e, e); g.translate(-W / 2, -H * 0.43); card(px, py, pw, ph, { fill: PAL.light ? '#fafafa' : '#0d1117', r: 30 * u }); rr(px, py, pw, 90 * u, 30 * u); g.fillStyle = rgba(PAL.ink, 0.06); g.fill(); ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(px + 50 * u + i * 40 * u, py + 45 * u, 12 * u, 0, 7); g.fill(); }); T(String(s.data.file || 'main.js'), px + pw / 2, py + 45 * u, 28 * u, 'm', PAL.dim);
      ls.forEach((ln, i) => { const tc = cue(s, ln, i, ls.length), str = String(ln), sh = Math.floor(clamp((lt - tc) * 44, 0, str.length)), y = py + 150 * u + i * 84 * u; if (sh <= 0) return; T(String(i + 1), px + 60 * u, y, 30 * u, 'm', PAL.dim); let x = px + 110 * u; str.slice(0, sh).split(/(\s+)/).forEach(w => { g.font = F('m', 40 * u); const col = KW.test(w) ? PAL.acc : /^["'`].*/.test(w) ? PAL.acc2 : /^\d+$/.test(w) ? '#4fd1c5' : PAL.ink; T(w, x, y, 40 * u, 'm', col, { align: 'left' }); x += g.measureText(w).width; }); if (sh < str.length && Math.floor(lt * 3) % 2) { g.fillStyle = PAL.acc; g.fillRect(x + 4 * u, y - 22 * u, 18 * u, 44 * u); } }); g.restore();
    },
    price(s, lt) {
      const D = s.data, cx = W / 2, cy = H * 0.42, pre = D.prefix || '$'; kicker(s, lt);
      const e = eb(clamp(lt / 0.45, 0, 1)); g.save(); g.translate(cx, cy); g.rotate(-0.06 * (1 - e)); g.scale(e, e); rr(-W * 0.4, -H * 0.2, W * 0.8, H * 0.4, 50 * u); g.fillStyle = PAL.light ? '#fff' : '#15161a'; g.fill(); g.strokeStyle = PAL.acc; g.lineWidth = 6 * u; g.stroke(); g.fillStyle = PAL.bg; g.beginPath(); g.arc(-W * 0.34, -H * 0.15, 20 * u, 0, 7); g.fill(); g.stroke(); g.restore();
      const oldS = pre + num(D.old), newS = pre + num(D.new); T(oldS, cx, cy - 110 * u, 150 * u, 'd', PAL.dim, { a: eo(rv(lt, 0.3, 0.3)) }); g.font = F('d', 150 * u); const ow = g.measureText(oldS).width; stroke([[cx - ow / 2 - 20 * u, cy - 110 * u], [cx + ow / 2 + 20 * u, cy - 120 * u]], (lt - 1.0) / 0.3, '#ff5a5a', 14 * u, 4);
      const k = eb(rv(lt, 1.35, 0.4)); T(newS, cx, cy + 70 * u, fitSize(newS, 'd', 260 * u, W * 0.7), 'd', PAL.acc, { sx: Math.max(0.01, k), shadow: rgba(PAL.ink, 0.15), sdx: 8 * u, sdy: 8 * u }); if (D.label) T(String(D.label).toUpperCase(), cx, cy + 230 * u, 44 * u, 'm', PAL.ink, { a: eo(rv(lt, 1.7, 0.4)) });
    },
    rating(s, lt) {
      const v = clamp(+s.data.value || 4.5, 0, 5), cx = W / 2, cy = H * 0.4, sz = W * 0.085, k = eo(rv(lt, 0.2, 1.0)); kicker(s, lt);
      for (let i = 0; i < 5; i++) { const x = cx + (i - 2) * sz * 2.2, fill = clamp(v * k - i, 0, 1), e = eb(rv(lt, 0.1 + i * 0.12, 0.4)); g.save(); g.translate(x, cy); g.scale(e, e); ic('star', 0, 0, sz, rgba(PAL.ink, 0.25), 9 * u); if (fill > 0) { g.save(); g.beginPath(); g.rect(-sz * 1.1, -sz * 1.1, sz * 2.2 * fill, sz * 2.2); g.clip(); g.fillStyle = PAL.acc2; g.beginPath(); for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + j * Math.PI / 5, r = j % 2 ? sz * 0.42 : sz; g[j ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.restore(); } g.restore(); }
      T((v * k).toFixed(1), cx, cy + sz * 3.2, 230 * u, 'd', PAL.ink); if (s.data.label) T(String(s.data.label).toUpperCase(), cx, cy + sz * 3.2 + 190 * u, fitSize(String(s.data.label).toUpperCase(), 'm', 46 * u, W * 0.84), 'm', PAL.acc, { a: eo(rv(lt, 1, 0.4)) });
    },
    toggle(s, lt) {
      const it = (s.data.items || []).slice(0, 4).map(x => String(x.label || x)), n = it.length || 1, rh = 190 * u, y0 = H * 0.46 - n * rh / 2; kicker(s, lt);
      it.forEach((l, i) => { const t = cue(s, l, i, n), e = eo(rv(lt, t - 0.4, 0.4)), on = eb(rv(lt, t, 0.35)), y = y0 + i * rh + rh / 2; if (e <= 0) return; g.save(); g.globalAlpha = e; card(60 * u, y - rh * 0.42, W - 120 * u, rh * 0.84, { r: 40 * u }); T(l.toUpperCase(), 110 * u, y, fitSize(l.toUpperCase(), 'd', 54 * u, W * 0.5), 'd', PAL.ink, { align: 'left' }); const sx = W - 300 * u, sw = 190 * u, sh = 96 * u; rr(sx, y - sh / 2, sw, sh, sh / 2); g.fillStyle = on > 0.5 ? PAL.acc : rgba(PAL.ink, 0.25); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(sx + sh / 2 + (sw - sh) * on, y, sh * 0.4, 0, 7); g.fill(); g.restore(); });
    },
    search(s, lt) {
      const D = s.data, q = String(D.query || ''), res = (D.results || []).slice(0, 4), x = 60 * u, w = W - 120 * u, y = H * 0.2, sh = Math.floor(clamp((lt - 0.3) * 18, 0, q.length)); kicker(s, lt);
      const e = eb(clamp(lt / 0.4, 0, 1)); g.save(); g.translate(0, (1 - e) * -100 * u); g.globalAlpha = Math.min(1, e * 2); card(x, y, w, 130 * u, { r: 65 * u }); ic('search', x + 80 * u, y + 65 * u, 28 * u, PAL.dim, 7 * u); T(q.slice(0, sh) + (sh < q.length && Math.floor(lt * 3) % 2 ? '|' : ''), x + 140 * u, y + 65 * u, 46 * u, 'u', PAL.ink, { align: 'left' }); g.restore();
      const t0 = 0.5 + q.length / 18; res.forEach((r, i) => { const k = eo(rv(lt, t0 + i * 0.3, 0.4)); if (k <= 0) return; const yy = y + 190 * u + i * 180 * u; g.save(); g.globalAlpha = k; g.translate((1 - k) * 80 * u, 0); card(x, yy, w, 150 * u, { r: 32 * u, stroke: i === 0 ? rgba(PAL.acc, 0.8) : null }); T(String(r.title || r).toUpperCase(), x + 40 * u, yy + 52 * u, fitSize(String(r.title || r).toUpperCase(), 'd', 42 * u, w - 200 * u), 'd', i === 0 ? PAL.acc : PAL.ink, { align: 'left' }); if (r.text) T(String(r.text), x + 40 * u, yy + 106 * u, fitSize(String(r.text), 'u', 30 * u, w - 200 * u), 'u', PAL.dim, { align: 'left' }); if (i === 0) ic('check', x + w - 70 * u, yy + 75 * u, 24 * u, PAL.acc, 8 * u); g.restore(); });
    },
    loading(s, lt, d) {
      const D = s.data, k = eo(clamp((lt - 0.2) / Math.max(1, d - 1.1), 0, 1)), v = clamp(+D.value || 100, 0, 100) * k, cx = W / 2, cy = H * 0.4, R = W * 0.27, done = k >= 0.999; kicker(s, lt);
      g.save(); g.lineWidth = 34 * u; g.lineCap = 'round'; g.strokeStyle = rgba(PAL.ink, 0.12); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke(); g.strokeStyle = PAL.acc; g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * v / 100); g.stroke(); if (!done) { g.strokeStyle = rgba(PAL.acc2, 0.8); g.lineWidth = 10 * u; g.beginPath(); g.arc(cx, cy, R + 50 * u, lt * 5, lt * 5 + 1.2); g.stroke(); } g.restore();
      if (done) { const q = eb(rv(lt, d - 0.9, 0.4)); ic('check', cx, cy, 90 * u * q, PAL.acc, 22 * u); } else T(Math.round(v) + '%', cx, cy, 150 * u, 'd', PAL.ink);
      T(String(D.label || 'LOADING').toUpperCase(), cx, cy + R + 130 * u, fitSize(String(D.label || 'LOADING').toUpperCase(), 'm', 54 * u, W * 0.84), 'm', done ? PAL.acc : PAL.dim);
    },
    alert(s, lt) {
      const D = s.data, cx = W / 2, cy = H * 0.34, sh = lt < 0.9 ? Math.sin(lt * 50) * 14 * u * (1 - lt / 0.9) : 0; kicker(s, lt);
      for (let i = 0; i < 3; i++) { const k = ((lt * 0.8 + i / 3) % 1); g.save(); g.strokeStyle = rgba('#ff5a5a', 0.5 * (1 - k)); g.lineWidth = 8 * u; g.beginPath(); g.arc(cx, cy, 120 * u + k * W * 0.4, 0, 7); g.stroke(); g.restore(); }
      const e = eb(clamp(lt / 0.35, 0, 1)); g.save(); g.translate(cx + sh, cy); g.scale(e, e); ic(D.icon || 'warning', 0, 0, 170 * u, '#ff5a5a', 22 * u); g.restore();
      T(String(D.title || 'WARNING').toUpperCase(), cx, H * 0.55, fitSize(String(D.title || 'WARNING').toUpperCase(), 'd', 130 * u, W * 0.9), 'd', '#ff5a5a', { sx: 0.6 + 0.4 * eb(rv(lt, 0.25, 0.35)), a: eo(rv(lt, 0.2, 0.2)) }); if (D.text) wrap(String(D.text), 'u', 48 * u, W * 0.8).slice(0, 3).forEach((l, i) => T(l, cx, H * 0.55 + 120 * u + i * 62 * u, 48 * u, 'u', PAL.ink, { a: eo(rv(lt, 0.7, 0.4)) }));
    },
    highlight(s, lt) {
      const txt = String(s.data.text || '').slice(0, 160), hl = (s.data.words || []).map(norm), sz = 78 * u, lines = wrap(txt, 'u', sz, W * 0.84), lh = sz * 1.45, y0 = H * 0.42 - (lines.length - 1) * lh / 2; kicker(s, lt); let wi = 0;
      lines.forEach((ln, i) => { g.font = F('u', sz); const ws = ln.split(' '); let tw = g.measureText(ln).width, x = W / 2 - tw / 2; ws.forEach(w => { const wd = g.measureText(w).width, y = y0 + i * lh, isH = hl.includes(norm(w)); if (isH) { const k = eo(rv(lt, cue(s, w, hl.indexOf(norm(w)), hl.length) - 0.1, 0.35)); g.save(); g.fillStyle = PAL.acc; rr(x - 12 * u, y - sz * 0.62, (wd + 24 * u) * k, sz * 1.2, 14 * u); g.fill(); g.restore(); } T(w, x, y, sz, 'u', isH && lt > cue(s, w, hl.indexOf(norm(w)), hl.length) ? txtc() : PAL.ink, { align: 'left', a: eo(rv(lt, 0.05 + wi * 0.04, 0.3)) }); x += wd + g.measureText(' ').width; wi++; }); });
    },
    reactions(s, lt) {
      const D = s.data, ics = (D.items || ['heart', 'fire', 'thumb', 'star']).filter(x => ICONS[x]), cx = W / 2; kicker(s, lt);
      for (let i = 0; i < 26; i++) { const ph = (lt * (0.5 + hash(i) * 0.4) + hash(i + 2)) % 1, x = W * (0.1 + hash(i * 3.1) * 0.8) + Math.sin(lt * 3 + i) * 30 * u, y = H * 0.85 - ph * H * 0.7, c = [PAL.acc, PAL.acc2, '#ff5a8a'][i % 3], sz = (30 + hash(i + 5) * 30) * u; g.save(); g.globalAlpha = Math.sin(ph * Math.PI) * 0.95 * clamp(lt * 2 - hash(i) * 2, 0, 1); ic(ics[i % ics.length], x, y, sz, c, 7 * u, 1, Math.sin(lt * 2 + i) * 0.3); g.restore(); }
      const k = eo(rv(lt, 0.3, 1.4)); T(num((+D.value || 10000) * k) + (D.suffix || ''), cx, H * 0.4, fitSize(num(+D.value || 10000) + (D.suffix || ''), 'd', 240 * u, W * 0.84), 'd', PAL.ink, { sx: 1 + 0.05 * Math.sin(lt * 8) }); T(String(D.label || 'LIKES').toUpperCase(), cx, H * 0.4 + 170 * u, 60 * u, 'm', PAL.acc, { a: eo(rv(lt, 0.5, 0.4)) });
    },
    stats3(s, lt) {
      const it = (s.data.items || []).slice(0, 3), n = it.length || 1, hh = Math.min(380 * u, H * 0.6 / n); kicker(s, lt);
      it.forEach((x, i) => { const v = +x.value || 0, t = cue(s, x.label, i, n), e = eb(rv(lt, t - 0.1, 0.5)), k = eo(rv(lt, t, 1.1)), y = H * 0.5 - n * hh / 2 + i * hh + hh / 2, dec = (String(x.value).split('.')[1] || '').length; if (e <= 0) return; g.save(); g.translate(W / 2, y); g.scale(e, e); g.translate(-W / 2, -y); card(60 * u, y - hh * 0.44, W - 120 * u, hh * 0.88, { r: 44 * u, stroke: rgba(i % 2 ? PAL.acc2 : PAL.acc, 0.6), lw: 3 }); const str = (x.prefix || '') + num(v * k, dec) + (x.suffix || ''); T(str, W * 0.5, y - 26 * u, fitSize((x.prefix || '') + num(v, dec) + (x.suffix || ''), 'd', 190 * u, W * 0.76), 'd', i % 2 ? PAL.acc2 : PAL.acc); T(String(x.label || '').toUpperCase(), W * 0.5, y + hh * 0.3, fitSize(String(x.label || '').toUpperCase(), 'm', 40 * u, W * 0.76), 'm', PAL.ink); g.restore(); });
    },
    question(s, lt) {
      const D = s.data, opts = (D.options || []).slice(0, 4), cx = W / 2, ans = Number.isFinite(+D.answer) ? +D.answer : -1; kicker(s, lt);
      T('?', W * 0.82, H * 0.17, 420 * u, 'd', rgba(PAL.acc, 0.16), { rot: 0.2 + Math.sin(lt * 1.5) * 0.04 });
      const ls = wrap(String(D.q || '').toUpperCase(), 'd', 82 * u, W * 0.86); ls.slice(0, 3).forEach((l, i) => T(l, cx, H * 0.2 + i * 96 * u, 82 * u, 'd', PAL.ink, { a: eo(rv(lt, i * 0.15, 0.4)), sx: 0.7 + 0.3 * eb(rv(lt, i * 0.15, 0.4)) }));
      const ta = ans >= 0 ? (s.t1 - s.t0) * 0.62 : 99, y0 = H * 0.2 + ls.length * 96 * u + 70 * u, oh = Math.min(150 * u, (H * 0.62 - ls.length * 96 * u) / Math.max(1, opts.length));
      opts.forEach((o, i) => { const e = eb(rv(lt, 0.5 + i * 0.22, 0.4)), win = i === ans && lt > ta, lose = ans >= 0 && lt > ta && i !== ans, y = y0 + i * (oh + 18 * u); if (e <= 0) return; g.save(); g.globalAlpha = lose ? 0.35 : 1; g.translate(W / 2, y + oh / 2); g.scale(e * (win ? 1.04 : 1), e * (win ? 1.04 : 1)); g.translate(-W / 2, -(y + oh / 2)); card(80 * u, y, W - 160 * u, oh, { r: 40 * u, fill: win ? PAL.acc : null, stroke: win ? PAL.acc : null }); T(String.fromCharCode(65 + i), 160 * u, y + oh / 2, 56 * u, 'd', win ? txtc() : PAL.acc); T(String(o).toUpperCase(), 230 * u, y + oh / 2, fitSize(String(o).toUpperCase(), 'd', 46 * u, W - 480 * u), 'd', win ? txtc() : PAL.ink, { align: 'left' }); if (win) ic('check', W - 150 * u, y + oh / 2, 26 * u, txtc(), 9 * u); g.restore(); });
    },
  });
  const ALIAS = { stack: 'list', checklist: 'list', process: 'flow', vs: 'compare', versus: 'compare', gauge: 'meter', grid: 'icons', chat: 'phone', mindmap: 'hub', roadmap: 'timeline' };
  Object.assign(ALIAS, { proscons: 'pros', leaderboard: 'ranking', bars: 'progress', skills: 'progress', pyramid: 'funnel', loop: 'cycle', flywheel: 'cycle', compare2: 'venn', quadrant: 'matrix', map: 'globe', world: 'globe', notifications: 'notify', social: 'post', tweet: 'post', editor: 'code', pricing: 'price', stars: 'rating', switches: 'toggle', settings: 'toggle', google: 'search', download: 'loading', danger: 'alert', warning: 'alert', text: 'highlight', likes: 'reactions', numbers: 'stats3', quiz: 'question', poll: 'question', timer: 'countdown' });

  // ------------------------------------------------------------------ scene entrance + chrome
  function entrance(sc, lt) {
    const v = SI % 4, e = eo(clamp(lt / 0.42, 0, 1)); if (sc.type === 'cta') return;
    if (v === 0) { g.translate(0, (1 - e) * H * 0.1); g.globalAlpha = Math.min(1, e * 1.6); }
    else if (v === 1) { g.beginPath(); g.arc(W / 2, H * 0.45, e * Math.hypot(W, H) * 0.62, 0, 7); g.clip(); }
    else if (v === 2) { g.translate((1 - e) * W * 0.28, 0); g.globalAlpha = Math.min(1, e * 1.6); }
    else { g.translate(W / 2, H / 2); g.scale(1.22 - 0.22 * e, 1.22 - 0.22 * e); g.translate(-W / 2, -H / 2); g.globalAlpha = Math.min(1, e * 1.8); }
  }
  function hud(t) {
    const m = 54 * u, c = rgba(PAL.ink, 0.5), l = 38 * u; g.save(); g.strokeStyle = c; g.lineWidth = 3 * u;
    [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(([x, y, a, b]) => { g.beginPath(); g.moveTo(x, y + b * l); g.lineTo(x, y); g.lineTo(x + a * l, y); g.stroke(); }); g.restore();
    const onAcc = scenes.find(s => t >= s.t0 && t < s.t1); const dim = onAcc && onAcc.type === 'cta' ? (PAL.light ? '#fff' : '#120805') : PAL.ink;
    T(String(P.title || '').toUpperCase().slice(0, 28), m + 22 * u, m + 38 * u, 30 * u, 'm', dim, { align: 'left' });
    g.save(); g.fillStyle = rgba(dim, 0.2); g.fillRect(m + 22 * u, H - m - 90 * u, W - 2 * m - 44 * u, 6 * u); g.fillStyle = onAcc && onAcc.type === 'cta' ? dim : PAL.acc; g.fillRect(m + 22 * u, H - m - 90 * u, (W - 2 * m - 44 * u) * clamp(t / P.dur, 0, 1), 6 * u); g.restore();
    T(P.handle || '', W - m - 22 * u, m + 38 * u, 32 * u, 'u', dim, { align: 'right' });
  }
  function captions(t) {
    let ci = -1; for (let i = 0; i < chunks.length; i++) if (t >= chunks[i].t0 - 0.02 && t < chunks[i].hold) ci = i; if (ci < 0 || P.caps === false) return;
    const ch = chunks[ci], size = 70 * u, y = H * 0.83; g.font = F('d', size); const sp = 22 * u; const ws = ch.words.filter(w => t >= w.t0 - 0.01); if (!ws.length) return;
    const all = ch.words.map(w => g.measureText(String(w.w).toUpperCase()).width); const tot = all.reduce((a, c) => a + c, 0) + sp * (all.length - 1), sc0 = tot > W * 0.9 ? W * 0.9 / tot : 1; let x = W / 2 - tot * sc0 / 2;
    const cta = scenes.find(s => t >= s.t0 && t < s.t1); const onAcc = cta && cta.type === 'cta';
    ch.words.forEach((w, i) => { const wd = all[i] * sc0; if (t >= w.t0 - 0.01) { const a = clamp((t - w.t0) / 0.12, 0, 1), pop = w.k ? 1 + 0.18 * Math.max(0, 1 - (t - w.t0) / 0.18) : 1;
      g.save(); g.globalAlpha = a; if (w.k) { rr(x - 14 * u, y - size * 0.62, wd + 28 * u, size * 1.24, 18 * u); g.fillStyle = onAcc ? (PAL.light ? '#fff' : '#120805') : PAL.acc; g.fill(); }
      T(String(w.w).toUpperCase(), x + wd / 2, y + (1 - a) * 14 * u, size * sc0, 'd', w.k ? (onAcc ? PAL.acc : (PAL.light ? '#fff' : '#0b0a09')) : (onAcc ? (PAL.light ? '#fff' : '#120805') : PAL.ink), { sx: pop, stroke: w.k ? null : (PAL.light || onAcc ? 'rgba(255,255,255,.0)' : 'rgba(0,0,0,.85)'), lw: 10 * u, shadow: w.k ? null : 'rgba(0,0,0,.35)', sdx: 0, sdy: 6 * u }); g.restore(); } x += wd + sp * sc0; });
  }
  function post(t, f) {
    const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, PAL.light ? 'rgba(0,0,0,.14)' : 'rgba(0,0,0,.5)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    glow.getContext('2d').clearRect(0, 0, glow.width, glow.height); glowG.filter = 'blur(' + Math.round(10 * glow.width / 270) + 'px)'; glowG.drawImage(cv, 0, 0, glow.width, glow.height); glowG.filter = 'none';
    g.save(); g.globalCompositeOperation = PAL.light ? 'multiply' : 'lighter'; g.globalAlpha = PAL.light ? 0.0 : 0.26; g.drawImage(glow, 0, 0, W, H); g.restore();
    g.save(); g.globalAlpha = PAL.light ? 0.05 : 0.08; g.globalCompositeOperation = PAL.light ? 'multiply' : 'screen'; const ox = Math.floor(hash(f) * 256), oy = Math.floor(hash(f + 5) * 256); for (let x = -ox; x < W; x += 256) for (let y = -oy; y < H; y += 256) g.drawImage(grain, x, y); g.restore();
  }

  window.init = async function (p) {
    P = p; PAL = Object.assign({}, PALS[p.palette] || PALS.signal); W = p.W; H = p.H; u = W / 1080; scenes = p.scenes.map(s => Object.assign({}, s, { type: ALIAS[s.type] || s.type }));
    cv = document.getElementById('c'); cv.width = W; cv.height = H; g = cv.getContext('2d');
    for (const [fam, url] of Object.entries(p.fonts || {})) { try { const f = new FontFace(fam, `url(${url})`); await f.load(); document.fonts.add(f); } catch (e) { /* fallback */ } }
    grain = document.createElement('canvas'); grain.width = grain.height = 256; const gg = grain.getContext('2d'), im = gg.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const v = hash(i * 1.3) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } gg.putImageData(im, 0, 0);
    glow = document.createElement('canvas'); glow.width = 270; glow.height = Math.round(270 * H / W); glowG = glow.getContext('2d');
    const per = Math.max(1, Math.min(4, p.perChunk || 3)); let cur = []; const flush = () => { if (cur.length) { chunks.push({ t0: cur[0].t0, t1: cur[cur.length - 1].t1, words: cur }); cur = []; } };
    (p.words || []).forEach(w => { cur.push(w); if (cur.length >= per || /[.!?]$/.test(w.w)) flush(); }); flush(); chunks.forEach((c, i) => { const nx = chunks[i + 1]; c.hold = nx ? Math.min(nx.t0, c.t1 + 0.35) : c.t1 + 0.35; });
    await document.fonts.ready; window.seek(0); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return true;
  };
  // ------------------------------------------------------------------ camera: a smooth, eased move on every scene + a "beat punch" on every key word
  const CAMS = ['push', 'panL', 'pull', 'drift', 'spiral', 'panR', 'rise'];
  function camera(sc, idx, lt, d, t) {
    const p = ease(clamp(lt / Math.max(0.5, d), 0, 1)), kind = (sc.data && sc.data.cam) || CAMS[(idx * 3 + (sc.type.length % 3)) % CAMS.length]; let z = 1, x = 0, y = 0, r = 0;
    if (kind === 'push') z = 1.0 + 0.1 * p; else if (kind === 'pull') z = 1.1 - 0.09 * p; else if (kind === 'panL') { z = 1.07; x = (0.5 - p) * W * 0.05; } else if (kind === 'panR') { z = 1.07; x = (p - 0.5) * W * 0.05; }
    else if (kind === 'drift') { z = 1.05 + 0.03 * p; x = (0.5 - p) * W * 0.03; y = (p - 0.5) * H * 0.03; } else if (kind === 'spiral') { z = 1.03 + 0.07 * p; r = (p - 0.5) * 0.035; } else { z = 1.04; y = (0.5 - p) * H * 0.05; }
    let pulse = 0; (P.words || []).forEach(w => { if (w.k) { const dt = t - w.t0; if (dt >= 0 && dt < 0.7) pulse += Math.exp(-dt * 9); } }); pulse = Math.min(1.4, pulse);
    z += 0.04 * pulse; r += Math.sin((t - sc.t0) * 38) * 0.003 * pulse;
    return { z, x, y, r };
  }
  function drawScene(idx, lt) {
    const sc = scenes[idx], d = sc.t1 - sc.t0, t = sc.t0 + lt; SI = idx; const c = camera(sc, idx, lt, d, t);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setLineDash([]);
    g.save(); g.translate(W / 2 - c.x * 0.45, H / 2 - c.y * 0.45); g.scale(1.03 + (c.z - 1) * 0.45, 1.03 + (c.z - 1) * 0.45); g.translate(-W / 2, -H / 2); bg(sc, t, lt); g.restore();
    g.save(); g.translate(W / 2 + c.x + Math.sin(t * 0.7) * 5 * u, H / 2 + c.y); g.rotate(c.r); g.scale(c.z, c.z); g.translate(-W / 2, -H / 2); entrance(sc, lt);
    try { (S[sc.type] || S.slam)(sc, lt, d); } catch (e) { S.slam({ data: { word: String((sc.data && (sc.data.word || sc.data.title)) || '') }, t0: sc.t0, t1: sc.t1 }, lt, d); }
    g.restore(); g.globalAlpha = 1; g.setLineDash([]);
  }
  let bufA, bufB, ctxA, ctxB;
  const TD = 0.46, TRS = ['push', 'zoom', 'iris', 'diamond', 'blinds', 'crt', 'glitch', 'flash', 'pushV'];
  function transition(idx, lt, f) {
    const main = g, k = clamp(lt / TD, 0, 1), e = ease(k), kind = TRS[(idx * 5 + 2) % TRS.length], prev = scenes[idx - 1];
    if (!bufA) { bufA = document.createElement('canvas'); bufA.width = W; bufA.height = H; ctxA = bufA.getContext('2d'); bufB = document.createElement('canvas'); bufB.width = W; bufB.height = H; ctxB = bufB.getContext('2d'); }
    g = ctxA; drawScene(idx - 1, (prev.t1 - prev.t0) + lt); g = ctxB; drawScene(idx, lt); g = main;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    if (kind === 'push') { g.drawImage(bufA, -W * e, 0); g.drawImage(bufB, W * (1 - e), 0); }
    else if (kind === 'pushV') { g.drawImage(bufA, 0, H * e); g.drawImage(bufB, 0, -H * (1 - e)); }
    else if (kind === 'zoom') { g.save(); g.translate(W / 2, H / 2); g.scale(1 + 0.7 * e, 1 + 0.7 * e); g.globalAlpha = 1 - e; g.drawImage(bufA, -W / 2, -H / 2); g.restore(); g.save(); g.translate(W / 2, H / 2); g.scale(1.4 - 0.4 * e, 1.4 - 0.4 * e); g.globalAlpha = e; g.drawImage(bufB, -W / 2, -H / 2); g.restore(); }
    else if (kind === 'iris') { g.drawImage(bufA, 0, 0); g.save(); g.beginPath(); g.arc(W / 2, H * 0.45, e * Math.hypot(W, H) * 0.6, 0, 7); g.clip(); g.drawImage(bufB, 0, 0); g.restore(); g.strokeStyle = rgba(PAL.acc, 1 - k); g.lineWidth = 10 * u; g.beginPath(); g.arc(W / 2, H * 0.45, e * Math.hypot(W, H) * 0.6, 0, 7); g.stroke(); }
    else if (kind === 'diamond') { g.drawImage(bufA, 0, 0); g.save(); const r = e * (W + H) * 0.62, cx = W / 2, cy = H / 2; g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy); g.closePath(); g.clip(); g.drawImage(bufB, 0, 0); g.restore(); }
    else if (kind === 'blinds') { g.drawImage(bufA, 0, 0); const n = 9, sh = H / n; for (let i = 0; i < n; i++) { const hh = clamp(e * 1.4 - i * 0.04, 0, 1) * sh; g.drawImage(bufB, 0, i * sh, W, hh, 0, i * sh, W, hh); } }
    else if (kind === 'crt') { if (k < 0.5) { const q = k / 0.5, sy = Math.max(0.004, Math.pow(1 - q, 2)); g.save(); g.translate(0, H / 2); g.scale(1 + q * 0.04, sy); g.translate(0, -H / 2); g.drawImage(bufA, 0, 0); g.restore(); g.fillStyle = rgba('#ffffff', q * 0.8); g.fillRect(W * (0.5 - 0.5 * (1 - q * 0.5)), H / 2 - 4 * u, W * (1 - q * 0.5), 8 * u); } else { const q = (k - 0.5) / 0.5, sy = Math.max(0.004, 1 - Math.pow(1 - q, 2)); g.save(); g.translate(0, H / 2); g.scale(1, sy); g.translate(0, -H / 2); g.drawImage(bufB, 0, 0); g.restore(); g.fillStyle = rgba('#ffffff', (1 - q) * 0.7); g.fillRect(0, H / 2 - 4 * u, W, 8 * u); } }
    else if (kind === 'glitch') { const src = k < 0.5 ? bufA : bufB, rows = 14, sh = H / rows; for (let i = 0; i < rows; i++) { const dx = (hash(f * 3 + i) - 0.5) * W * 0.18 * Math.sin(k * Math.PI); g.drawImage(src, 0, i * sh, W, sh, dx, i * sh, W, sh); } g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.45 * Math.sin(k * Math.PI); g.drawImage(src, 12 * u, 0); g.restore(); }
    else { g.drawImage(k < 0.5 ? bufA : bufB, 0, 0); g.fillStyle = 'rgba(255,255,255,' + (Math.sin(k * Math.PI) * 0.95) + ')'; g.fillRect(0, 0, W, H); }
  }
  window.seek = function (t) {
    const f = Math.round(t * P.fps); let idx = scenes.findIndex(s => t >= s.t0 && t < s.t1); if (idx < 0) idx = scenes.length - 1; const sc = scenes[idx], lt = t - sc.t0;
    if (idx > 0 && lt < TD) transition(idx, lt, f); else drawScene(idx, lt);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setLineDash([]);
    hud(t); captions(t); post(t, f);
    if (P.end && t > P.end.t0) { const o = clamp((t - P.end.t0) / 0.4, 0, 1); g.fillStyle = rgba(PAL.bg, o); g.fillRect(0, 0, W, H); T(P.end.text || 'THANKS', W / 2, H * 0.46, fitSize(String(P.end.text || 'THANKS').toUpperCase(), 's', 180 * u, W * 0.8), 's', rgba(PAL.ink, o)); T(P.handle || '', W / 2, H * 0.56, 40 * u, 'm', rgba(PAL.acc, o)); }
    return true;
  };
  window.__ICONS = ICON_NAMES;
})();
