// Render core: toon light -> ink lines -> lens blur + glow + grade -> 2D canvas (motion blur, dissolves, captions).
import * as THREE from 'three';
export { THREE };

// ---------- toon materials ----------
const ramp = new THREE.DataTexture(new Uint8Array([0,0,0,0, 0,150,215,255, 255,255,255,255, 255,255,255,255].flatMap(v=>[v,v,v,255])), 16, 1);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
const cache = new Map();
/** two-tone cartoon surface. col = '#hex'; o.map = canvas texture; o.two = double sided */
export const toon = (col, o = {}) => {
  const k = o.map ? null : col + (o.two ? 't' : '');
  if (k && cache.has(k)) return cache.get(k);
  const m = new THREE.MeshToonMaterial({ color: col, gradientMap: ramp, map: o.map || null, side: o.two ? THREE.DoubleSide : THREE.FrontSide });
  if (k) cache.set(k, m);
  return m;
};
/** unlit colour; gain > 1 makes it glow (bloom) */
export const glow = (col, gain = 1) => { const m = new THREE.MeshBasicMaterial({ color: col, fog: false }); m.color.multiplyScalar(gain); return m; };
export const glass = (col = '#9fc6e8', op = .1) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });
/** ink tag: 'ink' (default) | 'flat' (solid but never inked: grass, leaves) | 'none' (ignored: glass, sky, shadows) | 'card' (a drawn person) */
export const tag = (o, g) => { o.traverse(c => { if (c.isMesh) c.userData.g = g; }); return o; };

// ---------- moods: light, sky, shade tint, card tint ----------
export const MOODS = {
  day:   { sky: ['#0f5fc4', '#3f97ea', '#bfe2fb'], sun: '#fff3dc', sunI: 3.1, dir: [-.55, .8, .42], hemi: ['#86a8f2', '#7a86a8'], hemiI: 1.75, fog: '#c4e2f7', near: 60, far: 420, tint: '#ffffff', sat: 1.12, vig: .16, ink: '#17121f' },
  gold:  { sky: ['#5a4bc8', '#c878d8', '#ffc89a'], sun: '#ffb06a', sunI: 2.9, dir: [-.8, .3, -.35], hemi: ['#8f78e8', '#7a5a9a'], hemiI: 1.7, fog: '#f3b6b4', near: 45, far: 330, tint: '#ffe6d6', sat: 1.16, vig: .24, ink: '#1b1026' },
  farm:  { sky: ['#1550a4', '#4b97de', '#e6ebe6'], sun: '#ffdfb2', sunI: 4.4, dir: [-.66, .46, .5], hemi: ['#7c90ee', '#3f3550'], hemiI: .95, fog: '#b8cfe2', near: 55, far: 560, tint: '#fff8f0', sat: 1.0, vig: .3, ink: '#17121f', cloud: ['#fff3e2', '#a9b4d6'] },
  dusk:  { sky: ['#2b3f9c', '#a377cf', '#ffc79a'], sun: '#ffae66', sunI: 4.4, dir: [-.8, .26, .32], hemi: ['#7a78e6', '#3b2c50'], hemiI: .95, fog: '#d7a9bb', near: 45, far: 480, tint: '#ffe8d6', sat: 1.16, vig: .34, ink: '#1b1026', cloud: ['#ffe0cc', '#a487c4'] },
  story: { sky: ['#175ab6', '#5a9ade', '#f6e6cf'], sun: '#ffd09a', sunI: 5.2, dir: [.64, .4, .56], hemi: ['#7885f6', '#5c4060'], hemiI: 1.18, fog: '#cdbfd2', near: 55, far: 520, tint: '#fff6ea', sat: 1.08, vig: .3, ink: '#17121f', cloud: ['#fff0dc', '#a9a2cf'] },
  dawn:  { sky: ['#3f6fbf', '#9cc0e6', '#ffe0bd'], sun: '#ffc890', sunI: 4.4, dir: [.8, .26, .45], hemi: ['#8fa6f0', '#5c5068'], hemiI: 1.25, fog: '#e2d5d6', near: 30, far: 330, tint: '#fff2e6', sat: 1.04, vig: .28, ink: '#17121f', cloud: ['#ffe6d2', '#b3b4dc'] },
  sunset:{ sky: ['#2f4a94', '#b479a8', '#ffc08a'], sun: '#ffb676', sunI: 4.7, dir: [.74, .24, .46], hemi: ['#94a6f2', '#57506a'], hemiI: 1.2, fog: '#dba9ac', near: 40, far: 420, tint: '#fff1e4', sat: 1.04, vig: .32, ink: '#17121f', cloud: ['#ffd2ae', '#957bb8'] },
  moon:  { sky: ['#070b30', '#16205f', '#38468f'], sun: '#a9baff', sunI: 1.7, dir: [.42, .66, .5], hemi: ['#5262d6', '#2a2c66'], hemiI: 1.5, fog: '#26327a', near: 30, far: 260, tint: '#ccd3f6', sat: 1.1, vig: .36, ink: '#0b0a18', cloud: ['#5a6cc0', '#1d2766'] },
  grey:  { sky: ['#3a4f6e', '#647a96', '#98a6b8'], sun: '#dbe5f5', sunI: 1.7, dir: [.5, .72, .45], hemi: ['#93a8d6', '#474b60'], hemiI: 1.45, fog: '#8f9db0', near: 25, far: 260, tint: '#f0f3fa', sat: .96, vig: .34, ink: '#17121f', cloud: ['#c3ccd8', '#76859b'] },
  night: { sky: ['#060a36', '#101a66', '#2b3a9c'], sun: '#8fa4ff', sunI: 1.15, dir: [.5, .7, .3], hemi: ['#3a4cc8', '#1d2470'], hemiI: 1.5, fog: '#1b2878', near: 30, far: 230, tint: '#aab6f2', sat: 1.12, vig: .34, ink: '#070820' },
};

// ---------- the finish: what the material of a thing does with light. Shared by every material, switched per set with set.fx ----------
/** one array that all materials read. 0 rim, 1 wet (0-1), 2 see-through light in leaves and cloth, 3 seconds, 4 small bumps in the ground, 5 puddles (0-1), 6 snow lying on things (0-1) */
export const FX = new Float32Array(8); FX.set([.35, 0, .3, 0, 1, 0, 0, 0]);
{ const L = THREE.ShaderLib.physical; L.uniforms.uFx = { value: FX }; const add = (a, b, after = true) => { if (!L.fragmentShader.includes(a)) throw new Error('three.js changed: ' + a); L.fragmentShader = L.fragmentShader.replace(a, after ? a + '\n' + b : b + '\n' + a); };
  add('void main() {', `uniform vec4 uFx[2]; float hs(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
    float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); } float fb(vec2 p){ mat2 m = mat2(.8, .6, -.6, .8); vec2 q = m * p * 2.1 + 3.7; return ns(p) * .5 + ns(q) * .3 + ns(m * q * 2.05 + 9.1) * .2; }`, false);
  add('#include <color_fragment>', `float wetK = uFx[0].y, pud = 0.;
    #ifdef GROUND
      vec3 wP = cameraPosition - vViewPosition * mat3(viewMatrix); float gN = fb(wP.xz * 1.7); diffuseColor.rgb *= .78 + .44 * gN; pud = uFx[1].y > 0. ? smoothstep(1.02 - uFx[1].y * .62, 1.08 - uFx[1].y * .62, fb(wP.xz * .42) * .8 + fb(wP.xz * 1.6) * .2 + .18) : 0.;
    #endif
    diffuseColor.rgb *= mix(1., .62, wetK * (1. - pud * .3)) * mix(1., .55, pud);`);
  add('#include <metalnessmap_fragment>', 'roughnessFactor = mix(roughnessFactor, roughnessFactor * .42, wetK); roughnessFactor = mix(roughnessFactor, .03, pud);');
  add('#include <normal_fragment_maps>', `#ifdef GROUND
      { float e = .02, k = uFx[1].x * (1. - pud) * (1. - .5 * uFx[1].z), a = fb(wP.xz * 6.5), bx = fb((wP.xz + vec2(e, 0.)) * 6.5) - a, bz = fb((wP.xz + vec2(0., e)) * 6.5) - a; vec3 gn = normalize(vec3(-bx * 3.4 * k, 1., -bz * 3.4 * k)); vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); normal = normalize(mix(normal, up, pud) + (viewMatrix * vec4(gn - vec3(0., 1., 0.), 0.)).xyz * smoothstep(30., 6., length(vViewPosition))); }
    #endif
    if (uFx[1].z > 0.) { float upK = dot(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz)), sn = uFx[1].z * smoothstep(.3, .62, upK); vec2 sp = (cameraPosition - vViewPosition * mat3(viewMatrix)).xz; sn *= smoothstep(.2, .42, upK * .5 + ns(sp * 3.) * .3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .91, 1.) * (.9 + .1 * ns(sp * 9.)), sn); roughnessFactor = mix(roughnessFactor, .8, sn); metalnessFactor *= 1. - sn; }
    #ifdef GLOWING
      totalEmissiveRadiance *= .3 + 1.15 * pow(saturate(dot(normal, normalize(vViewPosition))), 1.4);
    #endif`);
  add('#include <opaque_fragment>', `#if NUM_HEMI_LIGHTS > 0
      #ifdef THIN
        #if NUM_DIR_LIGHTS > 0
          { vec3 sL = directionalLights[0].direction; float bk = saturate(-dot(normal, sL)), eyeS = pow(saturate(dot(-normalize(vViewPosition), sL)), 3.); outgoingLight += diffuseColor.rgb * directionalLights[0].color * uFx[0].z * (.3 * bk + .5 * eyeS); }
        #endif
      #elif !defined(GROUND)
        { float fr = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 4.); outgoingLight += hemisphereLights[0].skyColor * (diffuseColor.rgb * .6 + .4) * fr * uFx[0].x * (.35 + .65 * saturate(normal.y * .5 + .5)); }
      #endif
    #endif`, false); }
/** thin things (leaves, petals, cloth, paper) let light through */
export const thin = m => { m.defines = { ...m.defines, THIN: 1 }; return m; };
/** the ground: fine noise, small bumps, and puddles when it is wet */
export const ground = m => { m.defines = { ...m.defines, GROUND: 1 }; return m; };
/** paper lantern, lampshade: lit from inside, brightest in the middle */
export const glowing = (col, k = 2, base = '#ffffff') => { const m = new THREE.MeshStandardMaterial({ color: base, emissive: col, emissiveIntensity: k, roughness: .8, side: THREE.DoubleSide }); m.defines = { ...m.defines, GLOWING: 1 }; return m; };

const FS = `varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const G_V = `#include <common>\n#include <clipping_planes_pars_vertex>\n varying vec3 vN; varying float vZ; varying vec2 vU; void main(){ vU = uv;
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <clipping_planes_vertex>
  vN = normalize(transformedNormal); vZ = -mvPosition.z; }`;
const gMat = (kind, map) => new THREE.ShaderMaterial({ vertexShader: G_V, side: THREE.DoubleSide, clipping: true, uniforms: { map: { value: map || null } },
  fragmentShader: `#include <clipping_planes_pars_fragment>
 varying vec3 vN; varying float vZ; varying vec2 vU; uniform sampler2D map; void main(){
 #include <clipping_planes_fragment>

    ${kind === 'card' ? 'if (texture2D(map, vU).a < .5) discard;' : ''} float i = 1. / max(vZ, .01);
    gl_FragColor = vec4(normalize(vN), ${kind === 'ink' ? 'i' : '-i'}); }` });

/** lines of code as a texture, for the "being written" sweep */
const codeTex = () => { const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#fff'; g.font = '700 30px monospace'; const L = ['const car = W.car(red);', 'cam.pos = trail(path, f);', 'road.add(house, tree);', 'sun.dir = [.6, .8, .3];', 'guy.pose(walk(f / 11));', 'wheel.x = dist / radius;', 'if (hit) sparks(t);', 'look = glide(f - 40);', 'crowd.forEach(wave);'];
  for (let y = 0; y < 26; y++) g.fillText(' '.repeat((y * 7) % 5) + L[(y * 4) % 9] + '  ' + L[(y * 5 + 2) % 9], (y * 53) % 90, 32 + y * 39); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
export class Stage {
  constructor(W, H, ss = 1) {
    this.W = W; this.H = H;
    this.r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    this.r.setSize(W, H, false); this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace; // the grade shader does the sRGB step
    const T = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, ...o });
    this.col = T(W, H, { samples: 4 }); this.g = T(W, H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.clayT = T(W, H, { samples: 4 }); this.inkT = T(W, H); this.b1 = T(W >> 2, H >> 2); this.b2 = T(W >> 2, H >> 2);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    const S = (f, u) => new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader: 'varying vec2 v;\n' + f, uniforms: Object.fromEntries(Object.entries(u).map(([k, x]) => [k, { value: x }])), depthTest: false, depthWrite: false });
    const px = new THREE.Vector2(1 / W, 1 / H), k = H / 1920;
    // INK: planes cancel out in 1/z, so only real silhouettes and hard corners draw a line
    this.mInk = S(`uniform sampler2D c, c2, g, w; uniform vec4 mist, mistS, wat; uniform vec3 mistC, sunC, sunD, eyeW; uniform mat4 cwm; uniform float tm; uniform mat4 inv; uniform vec3 eye, fwd, mid; uniform float R, S, AO, RG; uniform vec2 tn; uniform sampler2D txt; uniform vec2 px; uniform vec3 ink; uniform float near, far, k;
      float wv(vec2 p, float t){ mat2 m = mat2(.8, .6, -.6, .8); float a = 1.; vec2 q = p; for (int i = 0; i < 3; i++) { q = m * q * 1.35 + vec2(t * .21, -t * .17); vec2 f = fract(q + .35 * sin(q.yx * 1.7 + t * .5)) - .5; a = min(a, length(f)); } return pow(clamp(a * 1.55, 0., 1.), 5.) ; }
      vec3 vp(vec2 u, float w){ return vec3((u * 2. - 1.) * tn, -1.) / max(abs(w), 1e-4); }
      void main(){ vec4 C = .5 * (min(texture2D(c, v), 6.) + min(texture2D(c2, v), 6.)), G = texture2D(g, v);
        if (AO > 0. && G.w > 0.) { vec3 P = vp(v, G.w), N = normalize(G.xyz); if (dot(N, P) > 0.) N = -N; float oc = 0., ig = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, rad = clamp(.55 / tn.y * .5 * G.w, .004, .11);
          for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996 + ig, q = sqrt((float(i) + .5) / 16.) * rad; vec2 u = v + vec2(cos(a) * tn.y / tn.x, sin(a)) * q; vec3 D = vp(u, texture2D(g, u).w) - P; float l = length(D) + 1e-4; oc += max(0., dot(N, D) / l - .12) / (1. + l * l * 5.); }
          C.rgb *= mix(vec3(1.), vec3(.16, .13, .3), clamp(oc / 16. * AO, 0., .85)); } float e = 0.; float z = 1. / max(abs(G.w), 1e-4);
        if (G.w >= 0.) { float r = mix(near, far, smoothstep(3., 45., z)) * k;
          for (int i = 0; i < 4; i++) { float a = float(i) * .7854; vec2 d = vec2(cos(a), sin(a)) * px * r;
            vec4 A = texture2D(g, v + d), B = texture2D(g, v - d);
            if (A.w < 0. || B.w < 0.) continue;
            float hi = max(G.w, max(A.w, B.w)), lap = abs(A.w + B.w - 2. * G.w) / max(hi, 1e-5);
            e = max(e, smoothstep(.035, .075, lap));
            if (min(A.w, min(B.w, G.w)) > 0.) e = max(e, .85 * smoothstep(.35, .6, 1. - min(dot(A.xyz, B.xyz), 1.))); }
          e *= 1. - .75 * smoothstep(60., 220., G.w > 0. ? z : 0.); }
        vec3 o = mix(C.rgb, ink, e);
        if (mist.x > 0. || wat.w > 0.) { vec3 rd = (cwm * vec4((v * 2. - 1.) * tn, -1., 0.)).xyz; float ln = length(rd), far1 = G.w == 0. ? 260. : z; vec3 dr = rd / ln, W = eyeW + rd * far1; float len = ln * far1;
          if (wat.w > 0. && G.w > 0. && W.y < wat.x && abs(W.x - wat.y) < wat.w && abs(W.z - wat.z) < wat.w) { float dp = wat.x - W.y; o += sunC * .5 * wv(W.xz * 1.5, tm) * exp(-dp * 1.6) * smoothstep(0., .06, dp); }
          if (mist.x > 0.) { float h = mist.y, dy = dr.y / h, base = mist.x * exp(-max(eyeW.y - mist.z, 0.) / h), am = abs(dy) < 1e-4 ? base * len : base * (1. - exp(-clamp(len * dy, -30., 30.))) / dy; am = 1. - exp(-max(am, 0.)); if (G.w < 0.) am *= .55; am = min(am, mist.w); vec3 mc = mix(mistC, sunC * .5, .55 * pow(max(dot(dr, sunD), 0.), 6.)); o = mix(o, mc, am); } }
        if (R > 0.) { vec4 h = inv * vec4(v * 2. - 1., 1., 1.); vec3 d = normalize(h.xyz / h.w - eye); vec3 P = eye + d * z / max(dot(d, fwd), .01); float D = G.w == 0. ? 1e4 : length(P - mid);
          o = mix(texture2D(w, v).rgb * (1. - .55 * e), o, smoothstep(R - .02, R + .02, D)); float q = (D - R) / (.05 * R + .06); if (G.w != 0.) o += vec3(2.6, 2.1, 1.1) * RG * exp(-q * q); }
        if (R > 0. && S > 0. && G.w > 0.) { vec3 h2 = (inv * vec4(v * 2. - 1., 1., 1.)).xyz / (inv * vec4(v * 2. - 1., 1., 1.)).w - eye; vec3 e2 = normalize(h2), P = eye + e2 * z / max(dot(e2, fwd), .01); float D = length(P - mid), b = S - D;
          float t = texture2D(txt, vec2(P.x * .5 + P.z * .22, P.y * .8 - P.z * .28) * .42).r; if (D < R && b > 0.) o += vec3(2.4, 1.9, .9) * t * exp(-b * .22); }
        gl_FragColor = vec4(o, 1.); }`, { AO: 0, RG: 1, tn: new THREE.Vector2(), S: 0, txt: codeTex(), w: this.clayT.texture, inv: new THREE.Matrix4(), eye: new THREE.Vector3(), fwd: new THREE.Vector3(), mid: new THREE.Vector3(), mist: new THREE.Vector4(), mistS: new THREE.Vector4(), wat: new THREE.Vector4(), mistC: new THREE.Color(), sunC: new THREE.Color(), sunD: new THREE.Vector3(), eyeW: new THREE.Vector3(), cwm: new THREE.Matrix4(), tm: 0, R: 0, c: this.col.texture, c2: this.col.texture, g: this.g.texture, px, ink: new THREE.Color(), near: 4, far: 1.6, k });
    this.mBright = S(`uniform sampler2D c, g; void main(){ vec3 a = texture2D(c, v).rgb; gl_FragColor = vec4(max(a - 1.02, 0.) * step(0., texture2D(g, v).w), 1.); }`, { c: this.col.texture, g: this.g.texture });
    this.mBlur = S(`uniform sampler2D c; uniform vec2 d; void main(){ vec3 s = vec3(0.); float w = 0.; for (int i = -9; i <= 9; i++) { float q = exp(-float(i * i) / 34.); s += texture2D(c, v + d * float(i)).rgb * q; w += q; } gl_FragColor = vec4(s / w, 1.); }`, { c: null, d: new THREE.Vector2() });
    this.mEnd = S(`uniform sampler2D c, g, b; uniform vec2 px; uniform float dof, focus, sat, vig, k, bloom, film;
      float coc(float w){ float i = abs(w); return clamp(abs(i - 1. / focus) * focus, 0., 1.) * dof * k; }
      void main(){ vec3 a = texture2D(c, v).rgb; float r0 = coc(texture2D(g, v).w);
        if (dof > 0.) { vec3 s = a; float n = 1.; float mr = max(r0, dof * k * .5);
          float n0 = clamp(mr * mr * 1.6, 12., 40.); for (int i = 1; i < 40; i++) { if (float(i) >= n0) break; float t = float(i) * 2.39996, q = sqrt(float(i) / n0) * mr; vec2 u = v + vec2(cos(t), sin(t)) * q * px;
            float w = smoothstep(q - 1.5, q + .5, max(coc(texture2D(g, u).w), 0.)); w = min(w, abs(texture2D(g, u).w) < abs(texture2D(g, v).w) ? smoothstep(q - 1.5, q + .5, r0) : 1.);
            s += texture2D(c, u).rgb * w; n += w; } a = s / n; }
        a += texture2D(b, v).rgb * bloom; float l = dot(a, vec3(.2126, .7152, .0722)); a = mix(vec3(l), a, sat);
        if (film > 0.) { a *= film; a = clamp((a * (2.51 * a + .03)) / (a * (2.43 * a + .59) + .14), 0., 1.); a = mix(a, a * a * (3. - 2. * a), .22); }
        a *= 1. - vig * smoothstep(.35, .95, length((v - .5) * vec2(.85, 1.1)));
        a = clamp(a, 0., 1.); a = mix(a * 12.92, 1.055 * pow(a, vec3(1. / 2.4)) - .055, step(.0031308, a)); gl_FragColor = vec4(a, 1.); }`,
      { c: this.inkT.texture, g: this.g.texture, b: this.b1.texture, px, dof: 0, focus: 5, sat: 1.1, vig: .2, k, bloom: .9, film: 0 });
    // SMEAR: motion blur worked out from how the camera moved, one pass. riders = boxes of things that travel (train, plane): they stay sharp when the camera rides along
    this.mvT = T(W, H); this.pc = new THREE.PerspectiveCamera(40, W / H, .05, 900);
    this.mMove = S(`uniform sampler2D c, g; uniform mat4 cw, pv; uniform vec2 tn; uniform float amt; uniform vec3 lo[4], hi[4], ve[4]; uniform int n;
      vec3 wp(vec2 u, float w){ return (cw * vec4(vec3((u * 2. - 1.) * tn, -1.) / max(abs(w), 2e-4), 1.)).xyz; }
      int who(vec3 p){ for (int i = 0; i < 4; i++) { if (i >= n) break; if (all(greaterThan(p, lo[i])) && all(lessThan(p, hi[i]))) return i; } return -1; }
      void main(){ float w = texture2D(g, v).w; vec3 P = wp(v, w); int id = who(P); vec3 Q = P; for (int i = 0; i < 4; i++) if (i == id) Q -= ve[i]; vec4 h = pv * vec4(Q, 1.); vec2 d = h.w > .01 ? (v - (h.xy / h.w * .5 + .5)) * amt : vec2(0.); float L = length(d); if (w < 0.) { d *= .12; L *= .12; } /* people stay readable */ d *= min(1., .06 / max(L, 1e-5)); vec3 s = texture2D(c, v).rgb; float q = 1.;
        if (L > .0006) { float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5; for (int i = -4; i <= 4; i++) { if (i == 0) continue; vec2 u = v + d * (float(i) + j) / 8.; float W = texture2D(g, u).w; if (who(wp(u, W)) != id || (W < 0.) != (w < 0.) && w < 0.) continue; s += texture2D(c, clamp(u, 0., 1.)).rgb; q += 1.; } } gl_FragColor = vec4(s / q, 1.); }`,
      { c: this.inkT.texture, g: this.g.texture, cw: new THREE.Matrix4(), pv: new THREE.Matrix4(), tn: new THREE.Vector2(), amt: .5, lo: [0, 1, 2, 3].map(() => new THREE.Vector3()), hi: [0, 1, 2, 3].map(() => new THREE.Vector3()), ve: [0, 1, 2, 3].map(() => new THREE.Vector3()), n: 0 });
    this.out = document.createElement('canvas'); this.out.width = W; this.out.height = H; this.x = this.out.getContext('2d');
    this.cam = new THREE.PerspectiveCamera(40, W / H, .05, 900); this.gm = { ink: gMat('ink'), flat: gMat('flat') };
  }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.qs, this.qc); }
  /** draw one instant of one set. c = {pos, look, fov, roll, dof, focus} */
  shoot(set, c) {
    const { r, cam } = this, M = set.mood;
    cam.fov = c.fov ?? 40; cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll || 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    if (set.rich && !set.scene.environment) { const pm = new THREE.PMREMGenerator(r), es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(M.sky[1]) }, b: { value: new THREE.Color(M.sky[2]) }, s: { value: new THREE.Vector3(...M.dir).normalize() }, q: { value: new THREE.Color(M.sun) } }, vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 p; uniform vec3 a, b, s, q; void main(){ vec3 n = normalize(p); vec3 c = n.y > 0. ? mix(b, a, smoothstep(0., .5, n.y)) : vec3(.12, .1, .13); c += q * 9. * smoothstep(.93, .99, dot(n, s)); gl_FragColor = vec4(c, 1.); }' }))); r.setRenderTarget(null); set.scene.environment = pm.fromScene(es, .02).texture; set.scene.environmentIntensity = set.envI ?? .32; }
    set.faceCards?.(cam); set.sky.position.copy(cam.position);
    // OUTSIDE THE FRAME: keep only what another camera (c.cut.cam) can see, and draw that camera and its view lines
    const K = c.cut?.k || 0, su = set.sky.material.uniforms, V0 = new THREE.Color('#e9e6ea'); ['a', 'b', 'c'].forEach((n, i) => su[n].value.set(M.sky[i]).lerp(V0, K)); const fog0 = set.scene.fog; r.clippingPlanes = [];
    if (c.cut) { const h = this.hc ||= new THREE.PerspectiveCamera(40, this.W / this.H, .05, 900), q = c.cut.cam; h.fov = q.fov ?? 40; h.position.set(...q.pos); h.lookAt(...q.look); h.rotateZ(q.roll || 0); h.updateProjectionMatrix(); h.updateMatrixWorld(true); r.clippingPlanes = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(h.projectionMatrix, h.matrixWorldInverse)).planes.slice(0, 4); set.scene.fog = null; this.viewRig(h, c.cut.len ?? 14, K); }
    set.scene.traverse(o => { const u = o.userData; if (!u.air) return; if (K >= .02) { u.was ??= o.visible; o.visible = false; } else if (u.was != null) { o.visible = u.was; u.was = null; } });
    // the shadow box follows what the camera looks at
    const L = set.sun, f = c.shadowAt || c.look; L.target.position.set(...f); L.position.set(f[0] + M.dir[0] * 60, f[1] + M.dir[1] * 60, f[2] + M.dir[2] * 60); L.target.updateMatrixWorld();
    { const X = set.fx || {}; FX[0] = X.rim ?? .35; FX[1] = X.wet || 0; FX[2] = X.through ?? .3; FX[3] = set.time || 0; FX[4] = X.bumps ?? 1; FX[5] = X.puddles || 0; FX[6] = X.snow || 0; }
    // MIRROR: water shows the set a second time, seen from under its surface
    if (set.water && !c.cut) { const w = set.water, m = this.mc ||= new THREE.PerspectiveCamera(40, this.W / this.H, .05, 900), y2 = 2 * w.y, up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), to = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).add(cam.position); this.mir ||= new THREE.WebGLRenderTarget(this.W >> 1, this.H >> 1, { type: THREE.HalfFloatType }); m.fov = cam.fov; m.position.set(cam.position.x, y2 - cam.position.y, cam.position.z); m.up.set(up.x, -up.y, up.z); m.lookAt(to.x, y2 - to.y, to.z); m.updateProjectionMatrix(); m.updateMatrixWorld(true); w.mesh.visible = false; const cp = r.clippingPlanes; r.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -w.y + .02)]; set.sky.position.copy(m.position); r.setClearColor(0, 0); r.setRenderTarget(this.mir); r.clear(); r.render(set.scene, m); r.clippingPlanes = cp; set.sky.position.copy(cam.position); w.mesh.visible = true; const q = w.mesh.material.uniforms; q.tR.value = this.mir.texture; q.tm.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse); q.t.value = set.time || 0; }
    // two pictures half a pixel apart, averaged: as smooth as 4x multisampling and twice as quick on a machine with no graphics card
    const duo = set.rich && !c.cut && !(c.clay?.r > 0); if (duo && !this.s1) { const T = () => new THREE.WebGLRenderTarget(this.W, this.H, { type: THREE.HalfFloatType }); this.s1 = T(); this.s2 = T(); }
    r.setClearColor(0, 0); r.setRenderTarget(duo ? this.s1 : this.col); r.clear();
    const skyClip = r.clippingPlanes;
    // DEPTH FIRST: a forest hides itself many times over. Knowing the nearest surface up front means every pixel is lit only once
    if (duo) { const D = this.dm ||= [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide].map(side => new THREE.MeshBasicMaterial({ colorWrite: false, side, fog: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 2 }));
      for (const [tg, dx, dy] of [[this.s1, -.25, -.25], [this.s2, .25, .25]]) { const back = []; cam.setViewOffset(this.W, this.H, dx, dy, this.W, this.H); r.setRenderTarget(tg); set.scene.traverse(o => { if (!(o.isMesh || o.isSprite || o.isLine || o.isPoints)) return; back.push([o, o.material, o.visible]); const m = o.material; if (!o.isMesh || o.userData.sway || Array.isArray(m) || m.transparent || m.alphaTest > 0 || !m.depthWrite || ['none', 'card'].includes(o.userData.g)) o.visible = false; else o.material = D[m.side]; });
        r.shadowMap.autoUpdate = false; r.render(set.scene, cam); for (const [o, m, v] of back) { o.material = m; o.visible = v; } r.shadowMap.autoUpdate = tg === this.s1; r.autoClear = false; r.render(set.scene, cam); r.autoClear = true; r.shadowMap.autoUpdate = true; } cam.clearViewOffset(); }
    else r.render(set.scene, cam);
    this.mInk.uniforms.c.value = this.mBright.uniforms.c.value = (duo ? this.s1 : this.col).texture; this.mInk.uniforms.c2.value = (duo ? this.s2 : this.col).texture; const rig = () => { if (!c.cut || K < .02 || cam.position.distanceTo(this.hc.position) < 3) return; /* too close: it would fill the lens */ r.clippingPlanes = []; r.autoClear = false; r.render(this.rig, cam); r.autoClear = true; r.clippingPlanes = skyClip; }; rig();
    // CLAY: the same instant again with every surface plain, shown inside a ball of radius c.clay.r around c.clay.at
    const U = this.mInk.uniforms; U.R.value = c.clay?.r || 0; U.S.value = c.clay?.code || 0; U.RG.value = c.clay?.ring ?? 1;
    if (c.clay?.r > 0) { const back = [], clay = this.clayM ||= new THREE.MeshToonMaterial({ color: '#cfc9d6', gradientMap: ramp, side: THREE.DoubleSide }); clay.color.set(set.clayCol || '#cfc9d6'); set.scene.traverse(o => { if (!o.isMesh || ['none', 'card'].includes(o.userData.g)) return; back.push([o, o.material, o.instanceColor]); o.material = clay; if (o.instanceColor) o.instanceColor = null; });
      r.setRenderTarget(this.clayT); r.clear(); r.render(set.scene, cam); rig(); back.forEach(([o, m, ic]) => { o.material = m; if (ic) o.instanceColor = ic; });
      U.eye.value.copy(cam.position); cam.getWorldDirection(U.fwd.value); U.mid.value.set(...c.clay.at); U.inv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); }
    // G-buffer: normal + 1/depth, people cards masked so the world never inks over them
    const undo = []; set.scene.traverse(o => { if (o.isSprite) { undo.push([o, o.material, o.visible]); o.visible = false; return; } if (!o.isMesh) return; const k = o.userData.g || 'ink'; undo.push([o, o.material, o.visible]);
      if (k === 'none') o.visible = false; else if (k === 'card') o.material = o.userData.gm ||= gMat('card', o.material.map); else o.material = this.gm[k]; });
    r.shadowMap.enabled = false; r.setRenderTarget(this.g); r.clear(); const fg = set.scene.fog; set.scene.fog = null; r.render(set.scene, cam); set.scene.fog = fg; if (c.cut && K >= .02) { this.rig.overrideMaterial = this.gm.flat; rig(); this.rig.overrideMaterial = null; } r.clippingPlanes = []; set.scene.fog = fog0; r.shadowMap.enabled = true;
    for (const [o, m, vis] of undo) { o.material = m; o.visible = vis; }
    const u = this.mInk.uniforms; u.ink.value.set(M.ink); u.near.value = set.inkNear ?? (set.rich ? 0 : 4); u.far.value = set.inkFar ?? (set.rich ? 0 : 1.6); u.AO.value = set.rich ? (set.ao ?? 3.2) : 0; const th = Math.tan(cam.fov * Math.PI / 360); u.tn.value.set(th * cam.aspect, th); { const X = set.fx || {}, q = X.mist; u.mist.value.set(q?.k || 0, q?.h || 3, q?.y || 0, q?.max ?? .9); u.mistC.value.set(q?.col || M.fog); u.sunC.value.set(M.sun).multiplyScalar(M.sunI * .5); u.sunD.value.set(...M.dir).normalize(); u.eyeW.value.copy(cam.position); u.cwm.value.copy(cam.matrixWorld).setPosition(0, 0, 0); u.tm.value = set.time || 0; const w = set.water; u.wat.value.set(w?.y || 0, w?.x || 0, w?.z || 0, w && (w.caustics ?? 1) ? w.r : 0); } this.pass(this.mInk, this.inkT);
    const sm = set.smear && c.from; if (sm) { const h = this.pc, q = c.from, U2 = this.mMove.uniforms, B = (set.riders || []).slice(0, 4); h.fov = q.fov ?? 40; h.position.set(...q.pos); h.up.set(0, 1, 0); h.lookAt(...q.look); h.rotateZ(q.roll || 0); h.updateProjectionMatrix(); h.updateMatrixWorld(true); U2.pv.value.multiplyMatrices(h.projectionMatrix, h.matrixWorldInverse); U2.cw.value.copy(cam.matrixWorld); U2.tn.value.copy(u.tn.value); U2.amt.value = set.smear; U2.n.value = B.length; B.forEach((b, i) => { U2.lo.value[i].set(...b.lo); U2.hi.value[i].set(...b.hi); U2.ve.value[i].set(...b.v).multiplyScalar(c.step); }); this.pass(this.mMove, this.mvT); } this.mEnd.uniforms.c.value = (sm ? this.mvT : this.inkT).texture;
    this.pass(this.mBright, this.b1);
    for (const s of [1, 2.2]) { this.mBlur.uniforms.c.value = this.b1.texture; this.mBlur.uniforms.d.value.set(4 * s / this.W, 0); this.pass(this.mBlur, this.b2); this.mBlur.uniforms.c.value = this.b2.texture; this.mBlur.uniforms.d.value.set(0, 4 * s / this.H); this.pass(this.mBlur, this.b1); }
    const e = this.mEnd.uniforms; e.dof.value = c.dof || 0; e.focus.value = c.focus || new THREE.Vector3(...c.pos).distanceTo(new THREE.Vector3(...c.look)); e.sat.value = c.sat ?? M.sat; e.vig.value = M.vig; e.film.value = set.rich ? (set.exposure ?? .82) : 0; this.pass(this.mEnd, null);
    return r.domElement;
  }
  viewRig(h, len, k) { if (!this.rig) { const s = this.rig = new THREE.Scene(); s.add(new THREE.HemisphereLight('#ffffff', '#8890b0', 2.6)); const d = new THREE.DirectionalLight('#ffffff', 1.6); d.position.set(3, 6, 2); s.add(d); this.rl = [...Array(8)].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffd23c' })); s.add(m); return m; });
      const B = this.body = new THREE.Group(), M = c => new THREE.MeshToonMaterial({ color: c, gradientMap: ramp }), P = (g, c, x, y, z) => { const m = new THREE.Mesh(g, M(c)); m.position.set(x, y, z); B.add(m); return m; }; P(new THREE.BoxGeometry(.5, .5, .8), '#2f49b8', 0, 0, .3); P(new THREE.CylinderGeometry(.13, .19, .34, 16).rotateX(Math.PI / 2), '#22222e', 0, 0, -.25); for (const z of [.08, .55]) P(new THREE.CylinderGeometry(.25, .25, .12, 24).rotateZ(Math.PI / 2), '#22222e', 0, .5, z); s.add(B); }
    this.body.position.copy(h.position); this.body.quaternion.copy(h.quaternion); const t = Math.tan(h.fov * Math.PI / 360), W = (x, y, d) => new THREE.Vector3(x * t * h.aspect * d, y * t * d, -d).applyMatrix4(h.matrixWorld), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], q = 2.2;
    const put = (m, a, b, w) => { m.position.copy(a).lerp(b, .5); m.scale.set(w, w, a.distanceTo(b)); m.lookAt(b); }; C.forEach((c, i) => { put(this.rl[i], W(...c, .3), W(...c, .3 + (len - .3) * k), .035); const n = C[(i + 1) % 4]; put(this.rl[i + 4], W(...c, q), W(...n, q), .035); }); }
  blend(img, a) { this.x.globalAlpha = a; this.x.drawImage(img, 0, 0); this.x.globalAlpha = 1; }
}

/** an empty set: sky dome, sun with shadows, bounce light, haze */
export const newSet = (moodName, o = {}) => {
  const M = MOODS[moodName], scene = new THREE.Scene(); scene.fog = new THREE.Fog(M.fog, M.near, M.far);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { cl: { value: o.rich ? 1 : 0 }, k1: { value: new THREE.Color(M.cloud?.[0] || '#fff') }, k2: { value: new THREE.Color(M.cloud?.[1] || '#ccd') }, sd: { value: o.seed || 3 }, su: { value: new THREE.Vector3(...M.dir).normalize() }, a: { value: new THREE.Color(M.sky[0]) }, b: { value: new THREE.Color(M.sky[1]) }, c: { value: new THREE.Color(M.sky[2]) } },
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 p; uniform vec3 a, b, c, k1, k2, su; uniform float cl, sd; float hh(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7)) + sd) * 43758.5453); } float vn(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); } float fb(vec2 q){ float s = 0., w = .5; for (int i = 0; i < 6; i++) { s += vn(q) * w; q = q * 2.03 + 7.7; w *= .5; } return s; } void main(){ float h = clamp(p.y, 0., 1.); vec3 k = mix(c, b, smoothstep(0., .22, h)); k = mix(k, a, smoothstep(.16, .62, h)); vec3 n = normalize(p); if (cl > .5 && n.y > .01) { vec2 q = n.xz / (n.y + .28) * 1.7; float d = fb(q * vec2(1., 1.25)), e = smoothstep(.5, .64, d), l = smoothstep(-.09, .11, d - fb(q * vec2(1., 1.25) + su.xz * .16)); k = mix(k, mix(k2, k1, l), e * smoothstep(.02, .14, n.y) * .96); } gl_FragColor = vec4(k, 1.); }` }));
  sky.renderOrder = -10; tag(sky, 'none'); scene.add(sky);
  const sun = new THREE.DirectionalLight(M.sun, M.sunI); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0007; sun.shadow.normalBias = .03;
  const b = o.shadowSize || 16, q = sun.shadow.camera; q.left = q.bottom = -b; q.right = q.top = b; q.near = 1; q.far = 140;
  scene.add(sun, sun.target, new THREE.HemisphereLight(M.hemi[0], M.hemi[1], M.hemiI));
  const cards = [];
  if (o.rich) { sun.shadow.mapSize.set(4096, 4096); sun.shadow.radius = 2.2; }
  return { rich: !!o.rich, scene, sky, sun, mood: M, cards, add: (...k) => { scene.add(...k); return k[0]; }, faceCards: cam => { if (o.lit) scene.updateMatrixWorld(); cards.forEach(c => c.face(cam)); }, lit: !!o.lit };
};
