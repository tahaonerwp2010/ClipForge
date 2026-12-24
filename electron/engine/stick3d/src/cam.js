// The "cool and chill" camera: long symmetric glides joined into one flight, and a slow push while it rests.
export const clamp01 = x => Math.max(0, Math.min(1, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const lerp3 = (a, b, t) => a.map((x, i) => lerp(x, b[i], t));
/** smootherstep: starts at zero speed, ends at zero speed, never jerks */
export const glide = u => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
export const outBack = (u, s = 1.4) => { const x = clamp01(u) - 1; return 1 + (s + 1) * x ** 3 + s * x * x; };
export const mix = (a, b, t) => ({ pos: lerp3(a.pos, b.pos, t), look: lerp3(a.look, b.look, t), fov: lerp(a.fov ?? 40, b.fov ?? 40, t), roll: lerp(a.roll || 0, b.roll || 0, t), dof: lerp(a.dof || 0, b.dof || 0, t), focus: a.focus && b.focus ? lerp(a.focus, b.focus, t) : undefined });
/** keep creeping toward the subject: rate .0015-.0035 per frame is calm, .006 is a punch-in */
export const push = (c, n, rate = .002) => { const k = (1 - rate) ** Math.max(0, n); return { ...c, pos: lerp3(c.look, c.pos, k) }; };
/** keys: [{f, dur, cam: f => cam, rate}] - each key glides in from whatever the camera was doing, so moves melt together */
export const flight = (keys, f) => { let c = push(keys[0].cam(f), f - keys[0].f, keys[0].rate ?? .002);
  for (const k of keys.slice(1)) { if (f < k.f) break; c = mix(c, push(k.cam(f), f - k.f, k.rate ?? .002), glide((f - k.f) / k.dur)); } return c; };
/** impact: flips sign each frame, gone in 7 frames */
export const kick = (c, f, at, amp = .05) => { const n = Math.floor(f - at + .3); /* one value for the whole exposure, or the shake doubles the picture */ if (n < 0 || n > 6) return c; const a = amp * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5; return { ...c, look: [c.look[0] + a, c.look[1] + a * .7, c.look[2]], roll: (c.roll || 0) + a * .12 }; };
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** stop the world while the camera keeps flying: use for everything that moves, but give the camera the real f.
 *  slows to a stop over 5 frames, holds, lets go over 5 */
export const freeze = (f, at, len) => { const soft = 5, e = x => x < soft ? x - x * x / (2 * soft) : soft / 2; if (f <= at) return f; if (f < at + len) return at + e(f - at); const b = f - at - len; return at + soft / 2 + (b < soft ? b * b / (2 * soft) : b - soft / 2); };
/** follow a moving thing: its path averaged over the last frames, so the camera swings after it instead of being nailed to it */
export const trail = (path, f, lag = 10) => { let s = [0, 0, 0]; for (let i = 0; i < lag; i++) s = s.map((v, k) => v + path(f - i)[k] / lag); return s; };
/** thrown object: start, velocity (m/s), seconds, floor height -> position; stops dead on the floor after two small bounces */
export const thrown = (p, v, t, floor = 0) => { if (t <= 0) return p; let y0 = p[1], vy = v[1], tt = t, x = 0, k = 1; for (let i = 0; i < 3; i++) { const land = (vy + Math.sqrt(Math.max(0, vy * vy + 19.6 * (y0 - floor)))) / 9.8; if (tt <= land) return [p[0] + v[0] * (x + tt * k), y0 + vy * tt - 4.9 * tt * tt, p[2] + v[2] * (x + tt * k)]; tt -= land; x += land * k; k *= .5; vy = Math.abs(vy - 9.8 * land) * .32; y0 = floor; } return [p[0] + v[0] * x, floor, p[2] + v[2] * x]; };
/** smooth path through timed points: keys [[t, a, b, c, ...], ...] -> [a, b, c, ...] at time t. No corners, no stops between points */
export const route = (K, t) => { const n = K.length, D = K[0].length - 1; if (t <= K[0][0]) return K[0].slice(1); if (t >= K[n - 1][0]) return K[n - 1].slice(1); let i = 0; while (K[i + 1][0] < t) i++; const h = K[i + 1][0] - K[i][0], u = (t - K[i][0]) / h, sl = (j, d) => j <= 0 || j >= n - 1 ? 0 : (K[j + 1][d] - K[j - 1][d]) / (K[j + 1][0] - K[j - 1][0]), u2 = u * u, u3 = u2 * u; return Array.from({ length: D }, (_, q) => { const d = q + 1; return K[i][d] * (2 * u3 - 3 * u2 + 1) + sl(i, d) * h * (u3 - 2 * u2 + u) + K[i + 1][d] * (3 * u2 - 2 * u3) + sl(i + 1, d) * h * (u3 - u2); }); };
