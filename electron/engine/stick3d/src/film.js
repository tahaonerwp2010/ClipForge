// DEMO FILM (original): copy this file for a new video. A shot = a set + a camera flight + what moves.
import { THREE, newSet } from './engine.js';
import * as W from './world.js';
import { person, blinkAt, walkPose, stepLen, ease, drivePose } from './people.js';
import { flight, kick, glide, outBack, clamp01, lerp, rng } from './cam.js';
export const FPS = 30, TOTAL = 306;

const roadSet = () => {
  const s = newSet('day', { shadowSize: 13 }), LEN = 460, r = rng(3); s.inkNear = 3.4; s.inkFar = 1.4;
  s.add(W.at(W.road(LEN), 0, 0, LEN / 2 - 60), W.at(W.ground(260, LEN + 200), 0, -.03, LEN / 2 - 60), W.clouds(15, 5));
  const spots = []; for (let z = -50; z < 390; z += 7) for (const sd of [-1, 1]) { spots.push([sd * (24 + r() * 9), z + r() * 5, .85 + r() * .5, r() * 6]); spots.push([sd * (38 + r() * 26), z + r() * 6, 1.1 + r() * .6, r() * 6]); } s.add(W.trees(spots));
  const cols = [{}, { wall: '#f4d58a', line: '#c79a54', roof: '#7a5a6a', door: '#b8433c', shutter: '#5a7a4a' }, { wall: '#a9cbe6', line: '#6f95ba', roof: '#6a6f8a', door: '#f0c24a', shutter: '#ffffff' }, { wall: '#e9a08c', line: '#b86a5c', roof: '#5f5568', door: '#3a6a8a', shutter: '#ffffff' }];
  for (let i = 0; i < 16; i++) { const sd = i % 2 ? 1 : -1, h = W.house(cols[(i * 7) % 4]); s.add(W.at(h, sd * 15.5, 0, -30 + i * 23, -sd * Math.PI / 2)); s.add(W.at(W.mailbox(['#3d6fd0', '#d0443d'][i % 2]), sd * 6.5, 0, -24 + i * 23, -sd * Math.PI / 2)); s.add(W.at(W.hedge(5, .8, i), sd * 8.6, 0, -36 + i * 23, Math.PI / 2)); }
  for (let z = -50; z < 390; z += 32) s.add(W.at(W.pole(), 7.4, 0, z)); s.add(W.wires(7.4, -50, 360, 32));
  const c = W.car('#e3202c', { lights: 1.6 }); s.add(c); const guy = person(s, 'hoodie', 1.2, { parent: c.body, shadow: false }).at(...c.seatAt);
  const c2 = W.car('#2f9ec4', { plate: 'LATE 4' }); s.add(c2); const g2 = person(s, 'suit', 1.1, { parent: c2.body, shadow: false }).at(...c2.seatAt); const smoke = W.puffs(s, 26);
  const V = 15 / FPS, swerve = f => -1.9 + .5 * Math.sin(f / 21) * glide((f - 60) / 40);
  return { s, frame(f) {
    const z = 20 + f * V, steer = .5 / 21 * Math.cos(f / 21) * glide((f - 60) / 40) / V, t = f / FPS, scared = f > 72;
    c.position.set(swerve(f), 0, z); c.rotation.y = steer; c.drive(z, t, { steer: steer * 2.2, pitch: -.006 });
    const out = glide((f - 40) / 14), dp = drivePose(steer * 6); guy.pose({ ...dp, hands: [[lerp(20, dp.hands[0][0], out), lerp(168, dp.hands[0][1], out)], [lerp(130, dp.hands[1][0], out), lerp(150, dp.hands[1][1], out)]], look: scared ? .1 : -.55 + .5 * glide((f - 20) / 10), face: scared ? 'shock' : 'smug', blink: !scared && blinkAt(f, 3), tilt: .05 * Math.sin(f / 9), sweat: f > 95, light: 1 });
    const z2 = 175 - f * V * .8; c2.position.set(2.5, 0, z2); c2.rotation.y = Math.PI; c2.drive(z2, t + 3); g2.pose({ ...drivePose(), look: 0, face: 'worry', light: -1 });
    smoke.update(f, (b, i) => { const zb = 20 + b * V; return [swerve(b) + (i % 2 ? .75 : -.75), 0, zb - 1.5, .34]; });
  }, cam(f) { const z = 20 + f * V, x = swerve(f) * .85; const C = (p, l, o) => ({ pos: [x + p[0], p[1], z + p[2]], look: [x + l[0], l[1], z + l[2]], ...o });
    return flight([
      { f: 0, rate: .003, cam: () => C([-.5, 1.2, .42], [.27, 1.0, -.22], { fov: 72, roll: -.07 }) },                    // in the car
      { f: 34, dur: 40, rate: .0015, cam: () => C([-1.7, 1.75, 6.4], [.1, .86, .4], { fov: 40, roll: .05 }) },             // out through the windshield
      { f: 92, dur: 46, rate: .003, cam: () => C([-6.9, 1.12, .5], [0, .98, .35], { fov: 42, roll: -.045 }) },              // round to a low side view
    ], f); } }; };

const homeSet = () => {
  const s = newSet('gold', { shadowSize: 17 }), r = rng(12); s.inkNear = 4.4; s.inkFar = 1.6;
  s.add(W.at(W.ground(300, 300, '#5da648'), 0, -.02, 0), W.lawn(-9, 1.9, 4.4, 13.5, 27000, 2, '#74c94c'), W.clouds(12, 9, ['#ffe3d8', '#c79ade']));
  s.add(W.at(W.house({ lit: true, wall: '#f2efe9' }), -2, 0, 0), W.at(W.slabPath(4, 10, '#d3cdd2', 4), 4, 0, 8.6), W.at(W.house({ wall: '#a9cbe6', line: '#6f95ba', roof: '#6a6f8a', lit: true }), 21, 0, -3), W.at(W.house({ wall: '#f4d58a', line: '#c79a54', lit: true }), -23, 0, -2));
  s.add(W.at(W.road(140, 8), 0, 0, 18.6, Math.PI / 2), W.at(W.mailbox(), -5, 0, 12.9), W.at(W.lamp(true), -7.5, 0, 13.4, -Math.PI / 2), W.at(W.hedge(3.4), -5.2, 0, 6.2), W.at(W.pole(), 11, 0, 13.2));
  s.add(W.trees([[-9.6, 1, 1, 0], [11.8, -4, 1.1, 2], [-14, -9, 1.3, 1], [2, -12, 1.4, 4], [15, -13, 1.3, 2], [-30, 5, 1, 3], [30, 6, 1.1, 1], [-6, -14, 1.5, 1], [9, -15, 1.4, 5], ...Array.from({ length: 24 }, (_, i) => [-70 + i * 6, -26 - r() * 14, 1.2 + r() * .6, r() * 6])]));
  const c = W.car('#e3202c', { lights: 1.6 }); s.add(W.at(c, 4.3, .06, 7.4)); c.drive(0, 0, { rough: 0 });
  const guy = person(s, 'hoodie', 1.85), boss = person(s, 'suit', 1.85), porch = new THREE.PointLight('#ffc070', 5, 8, 1.6); porch.position.set(-.8, 2.6, 4.4); s.add(porch);
  return { s, frame(f) {
    const n = f - 178, stop = 62, ph = Math.min(n, stop) / 11 + 1, x = 1.85 - Math.min(n, stop) / 11 * stepLen(1.85), walking = n < stop;
    guy.at(x, .02, 9.4 + .012 * Math.min(n, stop));
    const settle = ease((n - stop) / 11); guy.pose(walking ? { ...walkPose(ph, -1), face: 'calm', blink: blinkAt(f, 5), light: 1 } : { look: lerp(-.8, .15, clamp01((n - stop) / 6)), face: n > stop + 16 ? 'grin' : 'smug', blink: blinkAt(f, 5), feet: [[-46, 0], [46, 0]], hands: [[-126, 6], [lerp(126, 172, settle), lerp(6, 350, settle)]], tilt: .06 * settle, light: 1 });
    boss.at(-2.3, .02, 9.3).pose({ look: .75, face: n > stop + 10 ? 'mad' : 'worry', blink: blinkAt(f, 9), hands: [[-84, 92], [84, 92]], tilt: -.03, light: 1 });
  }, cam(f) { return flight([
      { f: 160, rate: .0015, cam: () => ({ pos: [5.6, .85, 17.2], look: [2.1, 1.75, 7.6], fov: 46, roll: .05 }) },
      { f: 176, dur: 74, rate: .0009, cam: () => ({ pos: [-1.2, 1.3, 17.4], look: [-1.45, 1.62, 9.6], fov: 35, roll: -.025, dof: 7, focus: 7.3 }) }], f); } }; };

export const build = () => ({ road: roadSet(), home: homeSet() });
/** a..b in frames; `mix` = length of the dissolve into the next shot */
export const SHOTS = [{ set: 'road', a: 0, b: 170, mix: 12 }, { set: 'home', a: 164, b: TOTAL }];
/** [first frame, words]: 1-2 words, swap hard on the word */
export const CAPS = [[4, 'This'], [12, 'car has'], [24, 'everything'], [44, 'except'], [66, 'brakes.'], [92, 'So he'], [106, 'just'], [116, 'keeps'], [128, 'driving.'], [164, ''], [180, 'Now'], [190, 'he walks'], [206, 'to work.'], [244, 'Every'], [256, 'single'], [268, 'day.']];
