// THE LIBRARY: every model that has been built, by name. Look here first. If the story needs something that is not here, build it with parts.js
// in the same style, put it in its own file, and add one line below. Then it is there for every story after this one.
import { blend } from './blend.js';
import { THREE, newSet } from './engine.js';
import * as R from './rich.js';
import { loco, tender, boxcar, flatcar, waterTower, shed, telegraph, signal, platformHalt } from './rail.js';
import { tank } from './tank.js';
import { plane } from './plane.js';
import { pickup, carWheel } from './car.js';
import { pie } from './fx.js';
import { block, deleteDesk } from './city.js';
import { laptop } from './room.js';
import * as A from './life.js';
import * as W from './water.js';

/** THE LOOK, in one place. Every story starts its sets with this, so all videos match. It also picks the effects that belong to the time and the weather:
 *  storySet({ time: 'day' | 'dawn' | 'sunset' | 'night', weather: 'clear' | 'rain' | 'fog' | 'snow' }). Anything can be set by hand with fx: { rim, wet, puddles, through, bumps, mist } */
export const TIMES = { day: { mood: 'story', fx: { rim: .3, through: .3 }, exposure: .84 }, dawn: { mood: 'dawn', fx: { rim: .4, through: .5, mist: { k: .034, h: 1.1, col: '#eadfe0', max: .62 } }, exposure: .84 }, sunset: { mood: 'sunset', fx: { rim: .55, through: .6, mist: { k: .005, h: 5, col: '#d59aa6', max: .4 } }, exposure: .86 }, night: { mood: 'moon', fx: { rim: .8, through: .3, mist: { k: .02, h: 2.4, col: '#33409a', max: .55 } }, exposure: 1.0 } };
export const WEATHERS = { clear: {}, rain: { mood: { day: 'grey', dawn: 'grey', sunset: 'grey' }, fx: { wet: .85, puddles: .62, mist: { k: .012, h: 9, max: .55 } } }, fog: { mood: { day: 'grey' }, fx: { mist: { k: .085, h: 4.5, max: .93 } } }, snow: { mood: { day: 'grey', dawn: 'grey' }, fx: { snow: 1, mist: { k: .012, h: 7, col: '#cfd9ea', max: .55 } } } };
export const storySet = (o = {}) => { const T = TIMES[o.time || 'day'], w = WEATHERS[o.weather || 'clear'], mood = o.mood || w.mood?.[o.time || 'day'] || T.mood, s = newSet(mood, { rich: true, lit: true, shadowSize: o.shadowSize ?? 11, seed: o.seed ?? 5 }); s.exposure = T.exposure; s.ao = 3.5; s.envI = o.weather === 'rain' ? .8 : .55; s.smear = .42; s.fx = { ...T.fx, ...w.fx, ...o.fx }; return s; };
export const GRASS = ['#2f7a25', '#3f922c', '#5da034', '#235f2a'], LEAVES = ['#3a7d2b', '#4a8c30', '#2c6a33', '#7d9a34'], FLOWERS = ['#e5452b', '#ffd23c', '#ffffff', '#f0772c'];
/** paints that go together. One main colour for each machine, cream or red as trim, dark iron, brass */
export const COL = { blue: '#1f5f9e', teal: '#2f8f86', red: '#c5322f', olive: '#66743c', orange: '#f08322', cream: '#e8d6a8', iron: '#2b2a34', dust: '#b09468', wood: '#a8703f', darkwood: '#7c4f2e' };

const flat = () => 0, one = [[0, 0, 1, .4]];
/** name: [kind, file, make]. make() gives one finished object standing on y = 0 with its front toward +z */
export const LIB = {
  'steam engine': ['ride', 'rail.js', () => loco()], 'coal wagon': ['ride', 'rail.js', () => tender()], 'box car': ['ride', 'rail.js', () => boxcar()], 'flat wagon': ['ride', 'rail.js', () => flatcar()],
  'tank': ['ride', 'tank.js', () => { const t = tank(); t.aim(.35, .2); t.hatch(1); return t; }], 'biplane': ['ride', 'plane.js', () => { const p = plane(); p.position.y = 1.35; const g = new THREE.Group(); g.add(p); p.fly(.1, { spin: 0 }); return g; }], 'pickup truck': ['ride', 'car.js', () => pickup()], 'soapbox racer': ['ride', 'rich.js', () => R.racer()],
  'water tower': ['building', 'rail.js', () => waterTower()], 'engine shed': ['building', 'rail.js', () => shed()], 'train platform': ['building', 'rail.js', () => platformHalt({ L: 7 })], 'barn': ['building', 'rich.js', () => R.barn()], 'windmill': ['building', 'rich.js', () => R.windmill()], 'city building': ['building', 'city.js', () => block({ shop: { name: 'CAFE' }, fire: true })], 'wooden stage': ['building', 'rich.js', () => R.platform(3, 2.4, 1)],
  'signal': ['prop', 'rail.js', () => signal()], 'telegraph pole': ['prop', 'rail.js', () => telegraph()], 'sign board': ['prop', 'rich.js', () => R.board('HELLO', 'any words')], 'fence': ['prop', 'rich.js', () => R.fence([[-1.6, 0], [0, 0], [1.6, 0]], flat)], 'crate': ['prop', 'rich.js', () => R.crate()], 'barrel': ['prop', 'rich.js', () => R.barrel()], 'hay bale': ['prop', 'rich.js', () => R.bale()], 'bucket': ['prop', 'rich.js', () => R.bucket()], 'lantern': ['prop', 'rich.js', () => R.lantern()], 'truck wheel': ['prop', 'car.js', () => { const w = carWheel(); w.position.y = .42; w.rotation.y = -1.2; const g = new THREE.Group(); g.add(w); return g; }],
  'cream pie': ['prop', 'fx.js', () => pie()], 'laptop': ['prop', 'room.js', () => { const l = laptop(); return l.g || l.grp || l.obj || l; }], 'red key desk': ['prop', 'city.js', () => deleteDesk()], 'pumpkin': ['prop', 'rich.js', () => R.pumpkin()], 'tree stump': ['prop', 'rich.js', () => R.stump()],
  'sacks': ['small', 'life.js', () => A.sacks()], 'log pile': ['small', 'life.js', () => A.logs()], 'chopping block': ['small', 'life.js', () => A.chopping()], 'wheelbarrow': ['small', 'life.js', () => A.wheelbarrow()], 'milk cans': ['small', 'life.js', () => A.milkCans()], 'apple basket': ['small', 'life.js', () => A.apples()], 'bottles': ['small', 'life.js', () => A.bottles()], 'rope coil': ['small', 'life.js', () => A.ropeCoil()], 'sleepers': ['small', 'life.js', () => A.sleepers()], 'spike keg': ['small', 'life.js', () => A.keg()], 'tool rack': ['small', 'life.js', () => A.tools()], 'beehives': ['small', 'life.js', () => A.beehives()], 'mushrooms': ['small', 'life.js', () => A.mushrooms()], 'broken cart': ['small', 'life.js', () => A.cartWreck()], 'tent': ['small', 'life.js', () => A.tent()], 'poppies': ['small', 'life.js', () => A.poppies(Array.from({ length: 12 }, (_, i) => [Math.sin(i * 2.4) * .06 * i, Math.cos(i * 2.4) * .05 * i, 1.1]))],
  'washing line': ['moves', 'life.js', () => A.laundry()], 'flag': ['moves', 'life.js', () => A.flag()], 'campfire': ['moves', 'life.js', () => A.campfire()], 'chicken': ['moves', 'life.js', () => { const c = A.chicken(); c.update(1); return c; }], 'sheep': ['moves', 'life.js', () => A.sheep()],
  'crooked cabin': ['building', 'blender/cabin.py', () => blend('cabin')],
  'old tree': ['nature', 'blender/oldtree.py', () => blend('oldtree')],
  'landing stage': ['building', 'water.js', () => { const g = new THREE.Group(); g.add(W.dock({ down: 0 })); return g; }], 'rowing boat': ['ride', 'water.js', () => { const g = new THREE.Group(), b = W.rowboat(); b.position.y = .16; g.add(b); return g; }], 'paper lantern': ['small', 'water.js', () => { const g = new THREE.Group(), l = W.paperLantern(); l.position.y = .62; g.add(l); return g; }], 'fishing rod': ['small', 'water.js', () => W.rod()], 'water lilies': ['nature', 'water.js', () => W.lilies([[0, 0, .3], [.5, .2, .24], [-.4, .3, .27], [.1, -.5, .22], [-.5, -.3, .2]])], 'reeds': ['nature', 'water.js', () => W.reeds([[0, 0], [.3, .1], [-.3, .05], [.1, -.25], [-.15, .25]])],
  'pine tree': ['nature', 'rich.js', () => R.pines(one, flat)], 'leafy tree': ['nature', 'rich.js', () => R.woods(one, flat, { cols: LEAVES, dens: 210 })], 'sunflower': ['nature', 'rich.js', () => R.sunflower()], 'wheat': ['nature', 'rich.js', () => R.wheat(R.scatter(60, 2, [-.7, .7, -.7, .7]), flat)], 'wild flowers': ['nature', 'rich.js', () => R.flowers(R.scatter(40, 2, [-.5, .5, -.5, .5]), flat, FLOWERS)], 'rocks': ['nature', 'rich.js', () => R.rocks(R.scatter(14, 2, [-.7, .7, -.7, .7]), flat)],
};
/** take one from the shelf: make('tank') */
export const make = name => { if (!LIB[name]) throw new Error(`"${name}" is not in the library yet. There is: ${Object.keys(LIB).join(', ')}`); return LIB[name][2](); };
