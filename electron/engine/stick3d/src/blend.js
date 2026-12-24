// THE THREE.JS HALF OF THE BLENDER MIX. Models made in blender/ (kit.py) come in here and get our own paint, so they take the same sun, rain, snow and reflections as everything else.
import { THREE, thin, glowing } from './engine.js';
import { paint, wood, steel } from './parts.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const got = {}, made = new Map();
/** material names from kit.py: 'kind|#colour|number' */
const dress = name => { if (made.has(name)) return made.get(name); const [kind, col, a] = name.split('|'), k = a === undefined ? undefined : +a, m = kind === 'wood' ? wood(col) : kind === 'metal' ? steel(col, k ?? .35) : kind === 'lit' ? glowing(col, k ?? 2, col) : kind === 'thin' ? thin(paint(col, { rough: .9, metal: 0, two: true })) : kind === 'glass' ? new THREE.MeshPhysicalMaterial({ color: col, transparent: true, opacity: k ?? .15, roughness: .05, depthWrite: false }) : paint(col, { rough: k ?? .5, metal: 0 }); made.set(name, m); return m; };
/** every model in assets/models. main.js loads them all before the film is built. New one: add its name here */
export const MODELS = ['cabin', 'oldtree', 'hen', 'henhead', 'henbrown', 'henbrownhead', 'sheep', 'sheephead', 'sacks', 'clouda', 'cloudb'];
export const loadModels = (names = MODELS) => Promise.all(names.filter(n => !got[n]).map(async n => { const g = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`assets/models/${n}.glb`)).scene; g.traverse(o => { if (!o.isMesh) return; const lamp = /^(lit|glass)/.test(o.material.name), c = o.geometry.attributes.color; if (c) { const A = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) { A[i * 3] = c.getX(i) * 2; A[i * 3 + 1] = c.getY(i) * 2; A[i * 3 + 2] = c.getZ(i) * 2; } o.geometry.setAttribute('color', new THREE.BufferAttribute(A, 3)); } o.material = dress(o.material.name); o.castShadow = !lamp; o.receiveShadow = true; }); got[n] = g; }));
/** one copy, standing on y = 0, front toward +z */
export const blend = n => { if (!got[n]) throw new Error(`Blender model "${n}" is not loaded. Build it with blender/ and add its name to MODELS in blend.js`); const g = new THREE.Group(); g.add(got[n].clone()); return g; };
/** only the bare shape, for things that get another material */
export const shape = n => { let g; got[n].traverse(o => { if (o.isMesh) g ||= o.geometry; }); return g; };
