import { Stage } from './engine.js';
import { clamp01 } from './cam.js';
import { loadModels } from './blend.js';
const q = new URLSearchParams(location.search), { build, SHOTS, CAPS = [], HEADS = [], OVER, FPS, TOTAL } = await import(`./${(q.get('film') || 'film').replace(/\W/g, '')}.js`), W = +(q.get('w') || 1080), H = Math.round(W * 16 / 9 / 2) * 2;
await Promise.all([document.fonts.load('60px Archivo'), loadModels()]);
const st = window.stage = new Stage(W, H), sets = window.sets = build(), x = st.x, k = W / 1080; document.body.append(st.out);
const move = (a, b) => Math.hypot(...a.pos.map((v, i) => v - b.pos[i])) / 3 + Math.hypot(...a.look.map((v, i) => v - b.look[i])) / 3;
/** two styles: [frame, 'one two'] is plain white; [[f1,'every'],[f2,'part'],...] keeps the phrase up and turns the spoken word yellow */
const karaoke = (P, f) => { x.font = `${64 * k}px Archivo`; x.textAlign = 'left'; x.lineJoin = 'round'; const big = P.length === 1; if (big) x.font = `${104 * k}px Archivo`; const gap = x.measureText(' ').width, ws = P.map(p => x.measureText(p[1]).width), y = H * .712; let X = W / 2 - (ws.reduce((a, b) => a + b, 0) + gap * (P.length - 1)) / 2;
  P.forEach(([a, w], i) => { const now = f >= a && (i === P.length - 1 || f < P[i + 1][0]); x.fillStyle = x.strokeStyle = '#0b0a10'; x.lineWidth = 17 * k; x.strokeText(w, X + 2 * k, y + 5 * k); x.strokeText(w, X, y); x.fillStyle = now ? '#ffd91f' : '#fff'; x.fillText(w, X, y); X += ws[i] + gap; }); };
/** headline at the top: HEADS = [{ end, lines: [[frame, 'WHITE LINE'], [frame, 'YELLOW LINE']] }] */
const headline = f => { for (const { lines, end } of HEADS) if (f >= lines[0][0] && f < end) { const a = clamp01((end - f) / 5); x.textAlign = 'center'; x.lineJoin = 'round'; lines.forEach(([t0, s], i) => { if (f < t0) return; x.globalAlpha = a * clamp01((f - t0 + 1) / 4); x.font = `${84 * k}px Archivo`; const z = Math.min(1, W * .9 / x.measureText(s).width); x.font = `${84 * k * z}px Archivo`; const y = H * (.145 + i * .054); x.strokeStyle = '#14101c'; x.lineWidth = 18 * k; x.strokeText(s, W / 2, y + 4 * k); x.fillStyle = i % 2 ? '#ffd91f' : '#fff'; x.fillText(s, W / 2, y); }); x.globalAlpha = 1; } };
const caption = f => { if (q.get('clean') || q.get('nocap')) return; headline(f); OVER?.(x, f, k, W, H); if (!CAPS.length) return; if (Array.isArray(CAPS[0][0])) { let P; for (const p of CAPS) if (f >= p[0][0]) P = p; if (P && P[0][1]) karaoke(P, f); return; }
  let t = ''; for (const [a, w] of CAPS) if (f >= a) t = w; if (!t) return; x.font = `${62 * k}px Archivo`; x.textAlign = 'center'; x.lineJoin = 'round'; const y = H * .712;
  x.fillStyle = x.strokeStyle = '#0b0a10'; x.lineWidth = 17 * k; x.strokeText(t, W / 2 + 2 * k, y + 5 * k); x.strokeText(t, W / 2, y); x.fillStyle = '#fff'; x.fillText(t, W / 2, y); };
/** any frame can be drawn on its own, in any order. blur > 1 averages that many moments inside the frame */
/** the camera, and where it stood one picture earlier (never across a cut) */
const seen = (S, t) => { const c = S.cam(t); if (!S.s.smear) return c; const d = window.step || 1, a = S.cam(Math.max(0, t - d)), b = S.cam(t + d), near = move(a, c) <= move(c, b) * 1.6 + .02; if (near) return { ...c, from: a, step: d }; const flip = (p, q) => p.map((v, i) => 2 * v - q[i]); return { ...c, step: d, from: { ...b, pos: flip(c.pos, b.pos), look: flip(c.look, b.look), roll: 2 * (c.roll || 0) - (b.roll || 0), fov: 2 * (c.fov ?? 40) - (b.fov ?? 40) } }; };
window.renderFrame = (f, blur = 1) => {
  const live = SHOTS.filter(s => f >= s.a && f < s.b).slice(q.get('clean') ? -1 : 0); let layer = 0;
  live.forEach((s, j) => { const S = sets[s.set], n = S.s.smear ? 1 : blur; const prev = live[0], a = j ? clamp01((f - s.a + 1) / ((prev.b - s.a) + 1)) : 1;
    const tmp = layer ? (window._t ||= Object.assign(document.createElement('canvas'), { width: W, height: H })) : st.out, c = tmp.getContext('2d');
    for (let i = 0; i < n; i++) { const t = f + (n > 1 ? (i / n - .5) * .55 * (window.step || 1) : 0); S.frame(t); c.globalAlpha = 1 / (i + 1); c.drawImage(st.shoot(S.s, seen(S, t)), 0, 0); c.globalAlpha = 1; }
    if (layer) st.blend(tmp, a); layer++; });
  caption(f);
};
window.speed = f => { const s = SHOTS.find(s => f >= s.a && f < s.b), S = sets[s.set]; return move(S.cam(f), S.cam(f + 1)); };
window.info = { FPS, TOTAL, W, H }; window.ready = true;
