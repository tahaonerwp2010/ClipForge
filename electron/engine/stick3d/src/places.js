// ClipForge: a library of 3D places for the stickman world engine. One data-driven builder, ~50 looks: each place is a ground colour, a sky/time/weather,
// a kind of trees, ground cover and a list of props from the kit library. The middle (x within 2 m, z -3..4) is always kept free for the actors.
import { THREE } from './engine.js';
import * as R from './rich.js';
import * as A from './life.js';
import * as W from './water.js';
import { storySet, make } from './library.js';
import { at } from './world.js';
import { compile, err } from './custom.js';
import { BUILTIN } from './objects.js';
import { makeLife, lifeFor, LIFE_KINDS } from './ambient.js';

const G = {
  grass: ['#2f7a25', '#3f922c', '#5da034', '#235f2a'], lush: ['#2a7a2e', '#3c9a38', '#58b043', '#1f6a2c'], dry: ['#9a9a45', '#b0a64d', '#8c8a3c', '#a4965a'],
  autumn: ['#8a7a2c', '#a8782c', '#7d6a2a', '#9a5a26'], sand: ['#e0c88c', '#d6b97a', '#ead6a0', '#cfae6e'], red: ['#b5683c', '#a35a34', '#c47a48', '#8e4a2e'],
  snow: ['#f4f7fb', '#e3ebf4', '#fbfdff', '#d6e0ee'], dirt: ['#8a6a4a', '#7c5e42', '#9a7a56', '#6e5238'], rock: ['#7d7f84', '#6d6f76', '#8e9096', '#5f6168'],
  moss: ['#3c5a2a', '#4a6a30', '#2c4a26', '#56703a'], lava: ['#2a2220', '#3a2c28', '#1c1618', '#4a3026'], night: ['#1f3a2c', '#264636', '#1a2f28', '#2f4a38'],
  gravel: ['#9a9588', '#8a867c', '#aaa498', '#78746a'], town: ['#7a7a7e', '#6a6a70', '#8a8a90', '#5e5e64'], blossom: ['#6faa44', '#86bc52', '#a6cc66', '#58983a'],
};
const T = {
  leafy: ['#3a7d2b', '#4a8c30', '#2c6a33', '#7d9a34'], autumn: ['#c8562e', '#d9812e', '#a8482a', '#c9a03a'], blossom: ['#f4b6c8', '#f7c9d6', '#e994ae', '#fbdde6'],
  snow: ['#eaf0f6', '#d4dfe9', '#f6f9fc', '#c2d0de'], dead: ['#4a4036', '#3a322a', '#58493a', '#2e2822'], moss: ['#3c5a2a', '#46702e', '#2a4a28', '#587a38'], lime: ['#7cb342', '#9ccc4c', '#5e9a32', '#aed45a'],
};
const PINES = { pine: undefined, snow: ['#e6eef4', '#cddbe6', '#f2f7fb', '#b8cad8'], dark: ['#1f4a38', '#1c4232', '#26543f', '#173a2c'] };
const free = (x, z) => Math.abs(x) > 2.4 || z < -3.6 || z > 4.2;

/** preset: time, weather, ground, amp (terrain bumpiness), hill, cover, trees:{k,n,cols,box}, props:[[name,x,z,ry,scale]], extra */
const PRESETS = {
  meadow: { ground: 'grass', cover: 'flowers', trees: { k: 'leafy', n: 14 }, birds: 1, butter: 1 },
  sunflower_field: { ground: 'grass', cover: 'sunflowers', trees: { k: 'leafy', n: 6 }, birds: 1 },
  wheat_field: { time: 'day', ground: 'dry', cover: 'wheat', trees: { k: 'leafy', n: 5 }, mill: [10, -26], birds: 1 },
  autumn_forest: { ground: 'autumn', cover: 'tufts:dry', trees: { k: 'autumn', n: 70, box: [-26, 26, -30, -5] }, leaves: 1, props: [['tree stump', 3.6, -1.4], ['log pile', -3.8, -3.2, .5], ['mushrooms', 2.9, 0.8]] },
  pine_forest: { ground: 'moss', cover: 'tufts', pines: { n: 120, box: [-30, 30, -34, -5] }, props: [['log pile', 3.6, -2.5, .3], ['mushrooms', -2.8, 1]] },
  snow_forest: { time: 'day', weather: 'snow', ground: 'snow', pines: { n: 110, box: [-30, 30, -34, -5], cols: 'snow' }, props: [['rocks', 3.4, -1.5], ['tree stump', -3.2, 0.5]] },
  winter_village: { time: 'dusk', weather: 'snow', ground: 'snow', pines: { n: 40, box: [-36, 36, -40, -22], cols: 'snow' }, village: [-26, 26, -26, 20], lights: 1, props: [['lantern', 3, -.8], ['lantern', -3, -.8], ['fence', 0, -6]] },
  snowy_cabin_night: { time: 'night', weather: 'snow', ground: 'snow', pines: { n: 70, box: [-30, 30, -34, -8], cols: 'snow' }, props: [['crooked cabin', -6, -9, .5], ['campfire', 3, -1.2], ['log pile', -3.8, -2.6, .3]], fire: [3, -1.2] },
  desert: { ground: 'sand', amp: .8, hill: 40, cover: 'sparse', rocksN: 26, props: [['old tree', -7, -12, 0, .8], ['rocks', 4.5, -3, 1], ['rocks', -5, -6, 2]], birds: 1 },
  desert_night: { time: 'night', ground: 'sand', amp: .8, hill: 40, cover: 'sparse', rocksN: 22, props: [['campfire', 3, -1], ['tent', 4.8, -3.8, -.5]], fire: [3, -1] },
  canyon: { ground: 'red', amp: 1, hill: 90, cover: 'sparse', rocksN: 80, rockBox: [-30, 30, -40, -6], props: [['old tree', 6, -10, 0, .8]] },
  cherry_blossom: { ground: 'blossom', cover: 'flowers', trees: { k: 'blossom', n: 36, box: [-22, 22, -24, -4] }, petals: 1, props: [['lantern', 3, -.6], ['lantern', -3, -.6]] },
  haunted_forest: { time: 'night', weather: 'fog', ground: 'night', cover: 'tufts', trees: { k: 'dead', n: 40, box: [-22, 22, -26, -5] }, props: [['old tree', -6, -6, .4], ['old tree', 6, -8, 2, 1.2], ['broken cart', 3.6, -2.6, .8]], fly: 1 },
  graveyard: { time: 'night', weather: 'fog', ground: 'moss', cover: 'sparse', trees: { k: 'dead', n: 14, box: [-22, 22, -22, -8] }, tombs: 1, props: [['fence', 0, -8], ['lantern', 3, -1]] },
  swamp: { time: 'dusk', weather: 'fog', ground: 'moss', cover: 'reeds', trees: { k: 'moss', n: 30, box: [-22, 22, -24, -6] }, fly: 1, props: [['old tree', -5, -7, .3]] },
  volcano_land: { time: 'sunset', ground: 'lava', amp: 1, hill: 100, cover: 'sparse', rocksN: 70, rockBox: [-30, 30, -36, -5], lava: 1, props: [['rocks', 3.5, -2.5, 1], ['rocks', -4.5, -4, 0]] },
  mountain_pass: { time: 'dawn', ground: 'rock', amp: .7, hill: 110, pines: { n: 40, box: [-30, 30, -38, -12] }, rocksN: 60, rockBox: [-30, 30, -34, -4], props: [['rocks', 3.4, -2, 0]] },
  rainy_farm: { weather: 'rain', ground: 'lush', cover: 'tufts', trees: { k: 'leafy', n: 10 }, props: [['barn', -13, -22, .4], ['hay bale', 3.4, -2, .4], ['fence', 0, -8], ['milk cans', -3.2, 0, 0]] },
  sunset_field: { time: 'sunset', ground: 'dry', cover: 'wheat', trees: { k: 'leafy', n: 4 }, mill: [-12, -26], birds: 1 },
  dawn_meadow: { time: 'dawn', ground: 'grass', cover: 'flowers', trees: { k: 'leafy', n: 12 }, butter: 1 },
  moonlit_meadow: { time: 'night', ground: 'night', cover: 'flowers', trees: { k: 'leafy', n: 12 }, fly: 1 },
  night_camp: { time: 'night', ground: 'night', cover: 'tufts', pines: { n: 80, box: [-30, 30, -34, -6] }, props: [['campfire', 2.4, -1], ['tent', -4.5, -3.8, .6], ['log pile', 4.2, -2.6, -.4]], fire: [2.4, -1], fly: 1 },
  stormy_hills: { time: 'night', weather: 'rain', ground: 'moss', cover: 'tufts', hill: 100, trees: { k: 'leafy', n: 8 }, props: [['old tree', -5, -7, 0, 1.1]] },
  foggy_forest: { time: 'day', weather: 'fog', ground: 'moss', cover: 'tufts', trees: { k: 'moss', n: 60, box: [-24, 24, -30, -4] }, props: [['tree stump', 3.2, -1]] },
  orchard: { ground: 'lush', cover: 'tufts', rows: 'leafy', props: [['apple basket', 2.8, .6], ['hay bale', -3.2, -1.4], ['wheelbarrow', 4.5, -3, .8], ['fence', 0, -12]], birds: 1 },
  pumpkin_patch: { time: 'sunset', ground: 'autumn', cover: 'pumpkins', trees: { k: 'autumn', n: 14, box: [-22, 22, -26, -10] }, props: [['hay bale', 3.4, -2, .4], ['hay bale', 3.6, -2, .1, 1], ['fence', 0, -14]] },
  beehive_meadow: { ground: 'grass', cover: 'flowers', trees: { k: 'leafy', n: 10 }, props: [['beehives', 3.6, -3, -.4], ['beehives', -4, -5, .4], ['wild flowers', 2.6, 1.2]], butter: 1 },
  sheep_pasture: { ground: 'lush', cover: 'tufts', trees: { k: 'leafy', n: 8 }, props: [['sheep', 3.4, -2.6, .8], ['sheep', -4, -4.2, 2.2], ['sheep', 5, -5, -.6], ['fence', 0, -9]], birds: 1 },
  chicken_yard: { ground: 'dirt', cover: 'tufts', trees: { k: 'leafy', n: 6 }, props: [['chicken', 2.8, 1.4, -.6], ['chicken', -3, 1, .7], ['chicken', 3.6, -1.6, 2], ['hay bale', -3.6, -2.4, .3], ['barn', -12, -22, .5], ['fence', 0, -8]] },
  lumber_yard: { ground: 'dirt', cover: 'sparse', pines: { n: 60, box: [-30, 30, -34, -12] }, props: [['log pile', 3.6, -2, .3], ['log pile', -4.4, -3.6, -.3], ['chopping block', 3, 1.2], ['tree stump', -3, .8], ['wheelbarrow', -5.4, -1.4, .9], ['tool rack', 5, -4.4, -.2]] },
  junkyard: { ground: 'dirt', cover: 'sparse', props: [['broken cart', 3.6, -2.4, .6], ['truck wheel', -3.4, -1.6, 0], ['crate', 4.4, -3, .3], ['barrel', -4.4, -3, 0], ['barrel', -4.9, -3.4], ['sleepers', 5, 0, 1.2], ['crate', -5.4, -4.4, .8], ['pickup truck', -8, -8, .9]], fence: [0, -14], hill: 40 },
  construction: { ground: 'gravel', cover: 'sparse', props: [['sleepers', 3.4, -1.8, .3], ['sacks', -3.4, -1.6, .4], ['crate', 4.2, -3.2, .6], ['tool rack', -4.6, -3.4, 0], ['wheelbarrow', 5, 0, 1.3], ['barrel', -5.2, 0], ['city building', 0, -28, 0, 1.4], ['water tower', 12, -22]], fence: [0, -9] },
  railway_station: { ground: 'gravel', cover: 'sparse', props: [['train platform', 0, -4.4, 0], ['signal', 5, -3.2], ['telegraph pole', -6, -3], ['steam engine', 0, -9.8, 0], ['sign board', 3.2, -3.4, 0]], hill: 50, trees: { k: 'leafy', n: 8, box: [-24, 24, -32, -18] } },
  train_yard: { ground: 'gravel', cover: 'sparse', props: [['engine shed', -10, -14, 0], ['steam engine', 5, -8, 0], ['coal wagon', 10.6, -8, 0], ['sleepers', 0, -5, 0], ['signal', 4, -2.4], ['water tower', 14, -20]], hill: 50 },
  train_night: { time: 'night', ground: 'gravel', cover: 'sparse', props: [['engine shed', -10, -14], ['steam engine', 5, -8], ['signal', 4, -2.4], ['lantern', 3.2, -.8], ['lantern', -3.2, -.8], ['water tower', 14, -20]], hill: 50 },
  airfield: { ground: 'dry', cover: 'tufts', props: [['biplane', 6, -6, -.4], ['hay bale', -3.4, -1.8, .3], ['barrel', -4, -.6], ['flag', 4.6, -2.4, 0], ['engine shed', -12, -16]], birds: 1 },
  battlefield: { time: 'dusk', weather: 'fog', ground: 'dirt', amp: .6, cover: 'sparse', rubbleN: 1, props: [['tank', 6, -7, .5], ['sleepers', 3.4, -1.6, .4], ['barrel', -3.6, -1.4], ['sacks', -4.2, -2.6, .2], ['broken cart', -6.4, -6, 1.4]], spikes: 1 },
  medieval_village: { ground: 'grass', cover: 'flowers', village: [-24, 24, -24, 22], trees: { k: 'leafy', n: 10, box: [-26, 26, -30, -18] }, props: [['wooden stage', 0, -5.2], ['flag', 4, -3.2], ['barrel', -3.4, -2.4], ['hay bale', 3.6, -1.6, .3]], birds: 1 },
  market_square: { ground: 'gravel', cover: 'sparse', village: [-26, 26, -24, 22], props: [['crate', 3.2, -1.4, .3], ['sacks', -3.2, -1.2, .4], ['barrel', 4.2, -3], ['apple basket', -3.8, .4], ['milk cans', 4.8, 0], ['sign board', -5, -3, .2]], pennants: 1 },
  festival: { time: 'night', ground: 'grass', cover: 'flowers', trees: { k: 'leafy', n: 12, box: [-26, 26, -30, -12] }, props: [['wooden stage', 0, -5.6], ['paper lantern', 3.4, -1], ['paper lantern', -3.4, -1], ['barrel', 4.4, -3], ['crate', -4.6, -3]], pennants: 1, fly: 1 },
  old_west: { ground: 'sand', amp: .4, cover: 'sparse', rocksN: 14, props: [['wooden stage', -5, -6, .3], ['water tower', 9, -14], ['barrel', 3.4, -1.4], ['barrel', 3.8, -1.8], ['hay bale', -3.6, -1.6], ['sign board', 4.8, -3.6, -.3], ['crooked cabin', -10, -12, .6], ['old tree', 12, -9]], hill: 50 },
  gas_station: { ground: 'sand', amp: .3, cover: 'sparse', rocksN: 10, props: [['pickup truck', 5, -4, .9], ['sign board', -4.4, -3, 0], ['barrel', 3.2, -1.2], ['barrel', 3.8, -1.2], ['telegraph pole', -7, -4], ['water tower', 12, -16]], hill: 50 },
  highway: { ground: 'dry', amp: .3, cover: 'tufts', props: [['pickup truck', -6, -3.5, .2], ['telegraph pole', -4.4, -2.4], ['telegraph pole', 7, -3.6], ['sign board', 4.6, -2.4, 0], ['rocks', 3.8, 1.4]], trees: { k: 'leafy', n: 8 } },
  racetrack: { ground: 'grass', cover: 'flowers', props: [['soapbox racer', 3.6, -1, .5], ['hay bale', -3.4, -1.6, .2], ['hay bale', -4, -1.6, .2], ['flag', 4.8, -3.2], ['barrel', 5.4, -.6]], pennants: 1, trees: { k: 'leafy', n: 10, box: [-24, 24, -30, -12] } },
  ruins: { ground: 'moss', cover: 'tufts', rubbleN: 1, rocksN: 24, rockBox: [-14, 14, -18, -4], trees: { k: 'moss', n: 10, box: [-22, 22, -24, -10] }, props: [['old tree', 6, -6, 1]] },
  pirate_beach: { ground: 'sand', amp: .2, cover: 'sparse', rocksN: 18, rockBox: [-14, 14, -10, -3], sea: 1, props: [['crate', 3.2, -1.2, .4], ['barrel', -3.4, -1.4], ['rope coil', 3.8, .8], ['tent', -5, -4, .5], ['campfire', 4.5, -2.4]], fire: [4.5, -2.4] },
  haunted_cabin: { time: 'night', weather: 'fog', ground: 'night', cover: 'tufts', trees: { k: 'dead', n: 24, box: [-22, 22, -26, -8] }, props: [['crooked cabin', -2, -10, .2, 1.3], ['lantern', 3, -1], ['old tree', 6, -5, 1]], fly: 1 },
  city_edge: { ground: 'town', cover: 'sparse', props: [['city building', -8, -14, 0, 1.2], ['city building', 4, -18, 0, 1.6], ['city building', 14, -14, 0, 1.2], ['telegraph pole', -4.2, -2.4], ['sign board', 4.6, -2.8, 0]], hill: 30 },
  rainy_city_edge: { time: 'night', weather: 'rain', ground: 'town', cover: 'sparse', props: [['city building', -8, -14, 0, 1.2], ['city building', 4, -18, 0, 1.6], ['city building', 14, -14, 0, 1.2], ['lantern', 3, -.8], ['lantern', -3.4, -.8], ['telegraph pole', -4.6, -2.4]], hill: 30 },
  windmill_hills: { time: 'sunset', ground: 'grass', cover: 'flowers', hill: 90, trees: { k: 'leafy', n: 8 }, mill: [8, -22], birds: 1 },
  hay_barn: { ground: 'dry', cover: 'tufts', props: [['barn', -9, -14, .3, 1.3], ['hay bale', 3.4, -1.6, .3], ['hay bale', 3.8, -1.4, .1, 1], ['wheelbarrow', -3.6, -1, .8], ['milk cans', 4.4, 0], ['chicken', 3, 1.8, 1]], fence: [0, -9] },
  park: { ground: 'lush', cover: 'flowers', trees: { k: 'leafy', n: 22, box: [-24, 24, -26, -6] }, props: [['lantern', 3, -.6], ['lantern', -3, -.6], ['sign board', 4.6, -2.4, 0]], fence: [0, -10], birds: 1, butter: 1 },
  cliff_overlook: { time: 'sunset', ground: 'rock', amp: .6, hill: 120, rocksN: 50, rockBox: [-26, 26, -30, -4], pines: { n: 20, box: [-26, 26, -30, -12] }, props: [['sign board', 3.6, -2.2, .3]] },
  rainy_forest: { weather: 'rain', ground: 'moss', cover: 'tufts', pines: { n: 100, box: [-30, 30, -34, -6] }, props: [['mushrooms', 3, .6], ['tree stump', -3.2, -.6]] },
  spring_garden: { ground: 'blossom', cover: 'flowers', trees: { k: 'blossom', n: 12, box: [-20, 20, -22, -8] }, props: [['fence', 0, -6], ['wheelbarrow', 4, -1.6, .6], ['bucket', 3.2, .8], ['beehives', -4.4, -3.4, .4]], butter: 1 },
  lighthouse_coast: { time: 'sunset', ground: 'sand', amp: .2, cover: 'sparse', rocksN: 24, rockBox: [-16, 16, -14, -4], sea: 1, props: [['obj:lighthouse', 8, -14], ['obj:boat_small', -4, -5, .6], ['rope coil', 3.4, .6], ['crate', -3.6, -1.4, .4]], birds: 1 },
  castle_grounds: { ground: 'lush', cover: 'flowers', hill: 70, trees: { k: 'leafy', n: 12, box: [-26, 26, -30, -14] }, props: [['obj:castle', 0, -22, 0, 1.3], ['flag', 4, -3, 0], ['obj:well', -5, -3], ['obj:stall', 5.4, -3.6, -.3], ['hay bale', -3.4, -1.4, .3]], birds: 1 },
  pyramids: { ground: 'sand', amp: .6, hill: 50, cover: 'sparse', props: [['obj:pyramid', -4, -26, 0, 1.6], ['obj:pyramid', 14, -32, 0, 1.2], ['obj:palm', 5, -4], ['obj:cactus', -5.4, -2.4], ['rocks', 4, 1.2]], birds: 1 },
  oasis: { ground: 'sand', amp: .4, cover: 'sparse', sea: 0, props: [['obj:palm', 4, -3, 0, 1.1], ['obj:palm', -4.6, -4, 1, 1.2], ['obj:palm', 7, -7, 2], ['obj:cactus', -7, -2], ['rocks', 3.4, 1.4], ['obj:teepee', -8, -8]], birds: 1 },
  moon_surface: { time: 'night', ground: 'rock', amp: .5, hill: 60, cover: 'sparse', rocksN: 40, rockBox: [-26, 26, -30, -5], props: [['obj:rocket', 8, -10, .3], ['obj:satellite', -6, -6, .5, .8], ['obj:crystal', 4, -2.6]] },
  alien_planet: { time: 'dusk', ground: 'moss', groundCols: ['#5a2a7a', '#7a3a9a', '#3a1a5a', '#8a4aaa'], amp: .7, hill: 80, cover: 'sparse', rocksN: 30, rockBox: [-26, 26, -30, -5], props: [['obj:crystal', 4, -3, 0, 1.4], ['obj:crystal', -5, -5, 1, 1.8], ['obj:rocket', 9, -12, .4], ['obj:crystal', -9, -10, 2, 2.4]], fly: 1 },
  funfair: { time: 'night', ground: 'grass', cover: 'flowers', props: [['obj:ferris', 8, -14], ['obj:tent_big', -8, -12], ['obj:stall', 4.4, -3.6, -.3], ['paper lantern', 3.4, -1], ['paper lantern', -3.4, -1], ['obj:lamp', -4.4, -2.4], ['obj:lamp', 5.6, -1]], pennants: 1, fly: 1 },
  tropical_island: { ground: 'sand', amp: .15, cover: 'sparse', sea: 1, props: [['obj:palm', 4, -3, 0, 1.1], ['obj:palm', -4.6, -4, 1, 1.2], ['obj:palm', 8, -6, 2], ['obj:chest', 3.4, .6, .4], ['obj:boat_small', -3.6, -7, 1], ['rocks', 5, -1]], birds: 1 },
  pirate_cove: { time: 'sunset', ground: 'sand', amp: .2, cover: 'sparse', sea: 1, rocksN: 20, rockBox: [-16, 16, -12, -4], props: [['obj:ship', 8, -16, .4], ['obj:chest', 3.2, .4, .3], ['obj:cannon', -4.4, -3, .5], ['barrel', 4.4, -2.4], ['obj:palm', -6, -6], ['campfire', -2.8, -1.8]], fire: [-2.8, -1.8] },
  snow_village2: { time: 'night', weather: 'snow', ground: 'snow', pines: { n: 50, box: [-30, 30, -40, -18], cols: 'snow' }, props: [['obj:house', -9, -12, .4], ['obj:house', 8, -14, -.3], ['obj:igloo', 4.6, -3.6, -.4], ['obj:snowman', -4, -1.6, .4], ['obj:lamp', 3.6, -1], ['obj:lamp', -5.4, -3]] },
  ghost_town: { time: 'dusk', weather: 'fog', ground: 'sand', amp: .3, cover: 'sparse', rocksN: 10, props: [['obj:house', -9, -10, .5], ['obj:house', 9, -12, -.4], ['broken cart', 3.6, -2.4, .6], ['obj:tombstone', -4.4, -2.4], ['obj:scarecrow', 5, -4]] },
  town_square: { ground: 'gravel', cover: 'sparse', props: [['obj:fountain', 0, -9], ['obj:bench', 4.4, -3, -.3], ['obj:bench', -4.4, -3, .3], ['obj:lamp', 5.6, -1], ['obj:lamp', -5.6, -1], ['obj:house', -14, -16, .3], ['obj:house', 14, -16, -.3], ['obj:skyscraper', 0, -30]], pennants: 1 },
  mountain_peaks: { time: 'dawn', ground: 'rock', amp: .6, hill: 120, cover: 'sparse', pines: { n: 20, box: [-26, 26, -30, -12] }, props: [['obj:peak', -12, -34, 0, 1.4], ['obj:peak', 10, -38, 0, 1.8], ['obj:teepee', 5, -4]] },
  garden_party: { time: 'sunset', ground: 'lush', cover: 'flowers', trees: { k: 'blossom', n: 10, box: [-20, 20, -22, -8] }, props: [['obj:stall', 4.6, -3.6, -.3], ['obj:bench', -4, -2.4, .3], ['paper lantern', 3.4, -.8], ['paper lantern', -3.4, -.8], ['obj:arch', 0, -9]], pennants: 1 },
  big_city: { time: 'night', weather: 'rain', ground: 'town', cover: 'sparse', props: [['obj:skyscraper', -9, -16, 0, 1.2], ['obj:skyscraper', 4, -20, 0, 1.5], ['obj:skyscraper', 16, -15], ['obj:billboard', -5, -6, .2], ['obj:traffic_light', 5, -2.4], ['obj:lamp', -4.6, -1.6], ['obj:trashcan', 3.8, -1.4]], hill: 20 },
};
const wrap150 = v => ((v + 150) % 300 + 300) % 300 - 150;
export const PLACE_IDS = Object.keys(PRESETS);

export const CUSTOM = { objects: {}, places: {} }; const OBJ = {};
/** a prop by name: "obj:lighthouse" (ready-made or AI-written 3D object) or a library name ("barrel"). Returns a fresh group. */
export const makeProp = name => { if (name.startsWith('obj:')) { const n = name.slice(4), code = (CUSTOM.objects || {})[n] ?? BUILTIN[n]; if (code === undefined) throw new Error('unknown object "' + n + '"'); return (OBJ[n] ||= compile(n, code))(); } return make(name); };
export const setCustom = c => { CUSTOM.objects = c.objects || {}; CUSTOM.places = c.places || {}; for (const k of Object.keys(OBJ)) delete OBJ[k]; };
const KEYS = new Set(['time', 'weather', 'ground', 'groundCols', 'amp', 'hill', 'cover', 'trees', 'pines', 'rocksN', 'rockBox', 'village', 'mill', 'fence', 'pennants', 'fire', 'fly', 'birds', 'butter', 'sea', 'lava', 'tombs', 'rubbleN', 'spikes', 'props', 'lights', 'rows', 'base', 'life']);
const num = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d, hexes = a => Array.isArray(a) ? a.filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 6) : undefined;
/** an AI-written place spec is cleaned here: only known keys, safe numbers, known names */
export const cleanSpec = (sp = {}) => {
  const o = {}; for (const k of Object.keys(sp)) if (KEYS.has(k)) o[k] = sp[k];
  if (o.ground && !G[o.ground]) delete o.ground; if (o.cover && !/^(flowers|wheat|sunflowers|pumpkins|reeds|tufts|sparse)(:dry)?$/.test(o.cover)) delete o.cover;
  for (const k of ['amp']) if (k in o) o[k] = num(o[k], 0, 1.2, .3); if ('hill' in o) o.hill = num(o.hill, 20, 130, 66);
  for (const k of ['trees', 'pines']) if (o[k]) { const t = o[k]; o[k] = { ...t, n: num(t.n, 0, 120, 20) }; if (k === 'trees' && !T[t.k]) o[k].k = 'leafy'; if (k === 'pines' && t.cols && !PINES[t.cols]) delete o[k].cols; if (Array.isArray(t.box) && t.box.length === 4) o[k].box = t.box.map(v => num(v, -40, 40, 0)); else delete o[k].box; }
  if (o.rocksN) o.rocksN = num(o.rocksN, 0, 90, 20); if (Array.isArray(o.rockBox) && o.rockBox.length === 4) o.rockBox = o.rockBox.map(v => num(v, -40, 40, 0)); else delete o.rockBox;
  if (Array.isArray(o.village) && o.village.length === 4) o.village = [num(o.village[0], -40, 0, -24), num(o.village[1], 0, 40, 24), num(o.village[2], -40, -12, -24), num(o.village[3], 3, 40, 20)]; else delete o.village;
  for (const k of ['mill', 'fire']) if (Array.isArray(o[k]) && o[k].length === 2) o[k] = [num(o[k][0], -30, 30, 0), num(o[k][1], -40, 4, -10)]; else delete o[k];
  if (Array.isArray(o.fence)) o.fence = [0, num(o.fence[1], -30, -5, -9)]; else delete o.fence;
  if (Array.isArray(o.life)) o.life = o.life.filter(l => l && LIFE_KINDS.includes(l.kind)).slice(0, 6).map(l => ({ kind: l.kind, ...(l.name ? { name: String(l.name).slice(0, 30) } : {}), ...(l.names ? { names: [].concat(l.names).map(String).slice(0, 4) } : {}), n: num(l.n, 1, 8, 4), ...(l.speed ? { speed: num(l.speed, .2, 12, 1) } : {}), ...(l.dir ? { dir: l.dir < 0 ? -1 : 1 } : {}), ...(l.shape ? { shape: String(l.shape).slice(0, 8) } : {}), ...(Array.isArray(l.cols) ? { cols: hexes(l.cols) } : {}) })); else delete o.life;
  o.groundCols = hexes(o.groundCols); if (o.trees && o.treeCols) o.trees.cols = hexes(o.treeCols);
  o.props = (Array.isArray(o.props) ? o.props : []).slice(0, 40).filter(q => Array.isArray(q) && typeof q[0] === 'string').map(([n, x, z, ry, k]) => [n, num(x, -40, 40, 6), num(z, -44, 6, -8), num(ry, -7, 7, 0), num(k, .2, 8, 1)]);
  return o;
};
export const buildPlace = (id, o = {}, spec) => {
  const P = spec ? (PRESETS[spec.base] ? { ...PRESETS[spec.base], ...spec, props: [...((spec.props && spec.props.length) ? spec.props : PRESETS[spec.base].props || [])] } : spec) : PRESETS[id], ok = v => v && v !== 'auto' && v !== 'clear' && v !== 'day', time = ok(o.time) ? o.time : P.time || 'day', weather = ok(o.weather) ? o.weather : P.weather, tm = time === 'dusk' ? 'sunset' : time;
  const s = storySet({ time: tm, weather, shadowSize: 8, seed: 31 + id.length }), amp = P.amp ?? .3, nz = (x, z) => R.fbm(x * .5, z * .5, 4);
  const H = (x, z) => amp * (nz(x, z) - .47) * Math.min(1, Math.hypot(x, z - .5) / 3) * (P.sea && z < -1 ? 0 : 1) + (z < -9 ? Math.min(P.hill > 60 ? 2.4 : 1.2, (-9 - z) * .05 * (P.amp > .5 ? 2 : 1)) : 0);
  const all = [], put = (ob, x, z, ry = 0, y = 0, k = 1) => { const g = at(ob, x, H(x, z) + y, z, ry); if (k !== 1) g.scale.setScalar(k); s.add(g); if (g.update) all.push(g); return g; };
  s.add(R.land({ H, road: () => 0, x: 40, z0: -44, z1: 12, hill: P.hill || 66, seed: 8 + id.length, grass: P.groundCols || G[P.ground] || G.grass }));
  const clouds = R.cumulus([[-95, 34, -250, 30], [-30, 28, -270, 24], [34, 38, -260, 36], [105, 30, -240, 30], [-150, 36, -240, 38]]); s.add(clouds);
  const cov = (P.cover || 'tufts').split(':'), dryC = ['#9a9a40', '#b0a64d', '#8c8a3c'], tc = P.ground === 'snow' ? ['#dfe8f2', '#ffffff', '#cfdce8'] : P.ground === 'sand' || P.ground === 'red' ? ['#b59a52', '#a68c48', '#c8a860'] : P.ground === 'night' || P.ground === 'moss' ? ['#2c5a30', '#3a6a38', '#244a2c'] : P.ground === 'dirt' || P.ground === 'gravel' || P.ground === 'town' || P.ground === 'rock' || P.ground === 'lava' ? ['#6a6048', '#7a6e52', '#5a5240'] : cov[1] === 'dry' || P.ground === 'dry' || P.ground === 'autumn' ? dryC : ['#2c6a1e', '#3f8427', '#5d9a30'];
  const n1 = cov[0] === 'sparse' ? 500 : P.ground === 'snow' ? 900 : 2600; s.add(R.tufts(R.scatter(n1, 1, [-15, 15, -12, 4], () => true), H, tc));
  if (cov[0] === 'flowers') s.add(R.flowers(R.scatter(420, 2, [-12, 12, -12, 1.6], free), H, P.ground === 'blossom' ? ['#ffffff', '#f7c9d6', '#ffd23c'] : ['#e5342b', '#ffd23c', '#ffffff', '#4a6fe0', '#f07ab0']));
  if (cov[0] === 'wheat') s.add(R.wheat(R.scatter(5200, 3, [-24, 24, -26, -9], () => true), H), R.flowers(R.scatter(90, 2, [-12, 12, -8, 1.6], free), H, ['#e5342b', '#ffd23c']));
  if (cov[0] === 'sunflowers') for (const [x, z] of R.scatter(70, 5, [-16, 16, -14, -3.8], free)) put(R.sunflower(1.3 + ((x * 7 + z * 3) % 1 + 1) % 1 * .6), x, z);
  if (cov[0] === 'pumpkins') for (const [x, z] of R.scatter(44, 6, [-14, 14, -10, 2], free)) put(R.pumpkin(.16 + (((x * 5 + z) % 1) + 1) % 1 * .16), x, z, x);
  if (cov[0] === 'reeds') s.add(W.reeds(R.scatter(40, 4, [-14, 14, -10, 2], free), H));
  const sp = (n, seed, box, zmax = -3.8) => R.scatter(n, seed, [box[0], box[1], box[2], Math.min(box[3], zmax)], (x, z) => Math.abs(x) > 2.8 || z < -3.8), far = b => [b[0], b[1], b[2], Math.min(b[3], -8)];
  if (P.trees) { const b = P.trees.box || [-26, 26, -30, -8], pts = sp(P.trees.n, 4, far(b)).map(([x, z], i) => [x, z, .8 + ((i * 37) % 10) / 33, i % 4]); if (P.trees.k === 'dead') for (const [x, z, k, i] of pts) put(make('old tree'), x, z, i, 0, .5 + k * .6); else s.add(R.woods(pts, H, { cols: P.trees.cols || T[P.trees.k], dens: 230 })); }
  if (P.rows) { const pts = []; for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) pts.push([-14 + i * 3.4, -6 - r * 4.4, .85, (i + r) % 4]); s.add(R.woods(pts.filter(([x]) => Math.abs(x) > 2.6 || true), H, { cols: T.leafy, dens: 230 })); }
  if (P.pines) { const c = PINES[P.pines.cols || 'pine']; s.add(R.pines(sp(P.pines.n, 4, far(P.pines.box)), H, { seed: 2, ...(c ? { cols: c } : {}) })); }
  if (P.rocksN) { const b = P.rockBox || [-24, 24, -26, -5]; s.add(R.rocks(sp(P.rocksN, 7, b).map(([x, z], i) => [x, z, .8 + (i % 5) * .5, i % 3]), H)); }
  if (P.rubbleN) s.add(R.rubble(sp(30, 9, [-12, 12, -14, -4]).map(([x, z], i) => [x, z, 1 + (i % 4) * .6, i % 3]), H));
  if (P.spikes) s.add(R.spikes(sp(24, 3, [-14, 14, -12, -4]), H));
  if (P.village) { const [x0, x1, z, n] = P.village; s.add(R.village(x0, x1, z, H, 4 + id.length, n)); }
  if (P.mill) { const m = put(R.windmill(), P.mill[0], P.mill[1], -.3); all.push({ update: t => m.spin?.(t * .7) }); }
  if (P.fence) s.add(R.fence(Array.from({ length: 13 }, (_, i) => [-12 + i * 2, P.fence[1]]), H));
  if (P.pennants) s.add(R.pennants([-9, 5.4, -6.5], [9, 5.4, -6.5], 14));
  if (P.tombs) for (const [x, z] of sp(16, 5, [-12, 12, -14, -4])) { const g = at(R.rocks([[0, 0, 1.4, 1]], H), x, H(x, z), z, x); s.add(g); }
  if (P.lava) { const l = new THREE.PointLight('#ff5a1e', 20, 40, 1.6); l.position.set(0, 3, -16); s.add(l); }
  if (P.sea) { try { W.pond(s, { y: -.12, x: 0, z: -48, r: 46, deep: '#1a6f8e', clear: .5 }); } catch (e) { } }
  for (const [name, x0, z, ry = 0, k = 1] of P.props || []) { try { let x = x0; if (z < -5) { const lim = (6 + Math.abs(z)) * .2 - .5; if (Math.abs(x) > lim) x = (x < 0 ? -1 : 1) * lim; } if (Math.abs(x) < 2.4 && z > -3.6 && z < 4.2) x = (x < 0 ? -1 : 1) * 2.4; const g = makeProp(name); put(g, x, z, ry, 0, k); const u = g.userData && g.userData.update; if (typeof u === 'function') all.push({ update: t => { try { u(t); } catch (e) { } } }); } catch (e) { err('place ' + id + ': ' + name + ' - ' + e.message); } }
  if (P.lights) for (const [x, z] of [[-8, -6], [-14, -8], [8, -6], [14, -8]]) put(R.lantern(2.4), x, z, 0, .9);
  let fire = null; if (P.fire) { fire = new THREE.PointLight('#ffae5c', 5, 8, 1.7); fire.position.set(P.fire[0], 1.5, P.fire[1] + .4); s.add(fire); }
  const fly = P.fly ? W.fireflies(s, { n: 40, c: [0, 1.0, -2] }) : null, B = P.birds ? A.birds({ n: 9, r: 24, h: 16, seed: 4 }) : null, BF = P.butter ? A.butterflies([[-1.25, .55, .8], [.9, 1.0, .5], [.4, 1.9, -1.2]]) : null;
  if (B) s.add(B); if (BF) s.add(BF);
  const life = makeLife(s, H, P.life || lifeFor(id + ' ' + (P.ground || '')), makeProp);
  return { s, ground: H, stage: [0, 0], update(t, cam) { R.wind(t); clouds.position.x = wrap150(t * 2.2); life.update(t); all.forEach(g => g.update?.(t)); if (BF) BF.update(t); if (B) { B.position.set(0, 0, -22); B.update(t); } if (fly) fly.update(t, cam); if (fire) fire.intensity = 4.5 + 1.2 * Math.sin(t * 13) * Math.sin(t * 7); } };
};
