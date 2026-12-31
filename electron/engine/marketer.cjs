// Marketer: product listing writer + marketing image maker for a dropshipping store.
// Per product: the store pictures (+ title / description / link) go in, researched title + description and a set of DIFFERENT marketing pictures come out.
// Picture engines, best first: ComfyUI Flux Kontext (if the user runs it), Gemini image model (user's own free key, optional), basic local studio looks (ffmpeg, always works).
const fs = require('fs');
const path = require('path');
const P = require('./paths.cjs');
const { run } = require('./proc.cjs');
const AI = require('./ai.cjs');
const AD = require('./adlooks.cjs');
const ffmpeg = () => P.binOrPath('ffmpeg');
const ff = (a) => run(ffmpeg(), ['-y', '-loglevel', 'error', ...a]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
let cancelled = false;
const cancel = () => { cancelled = true; };
const split = (u) => ({ mime: u.slice(5, u.indexOf(';')), data: u.split(',')[1] });
const mimeOf = (f) => ({ '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' }[path.extname(f).toLowerCase()] || 'image/jpeg');

// ---------- store page text (the link) ----------
async function pageText(url) {
  if (!/^https?:\/\//i.test(url || '')) return '';
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MarketerBot/1.0)', 'Accept-Language': 'en' }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) return '';
    const html = (await r.text()).slice(0, 600000);
    const meta = (n) => { const m = new RegExp(`<meta[^>]+(?:property|name)=["']${n}["'][^>]*content=["']([^"']*)["']`, 'i').exec(html) || new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${n}["']`, 'i').exec(html); return m ? m[1] : ''; };
    const title = (/<title[^>]*>([^<]*)/i.exec(html) || [])[1] || '';
    const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<svg[\s\S]*?<\/svg>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    return [`Page title: ${title.trim()}`, meta('og:title') && `Shop title: ${meta('og:title')}`, (meta('og:description') || meta('description')) && `Shop description: ${meta('og:description') || meta('description')}`, `Page text: ${body.slice(0, 4500)}`].filter(Boolean).join('\n');
  } catch { return ''; }
}

// a small jpg of a picture (for the AI to look at and as a reference)
async function small(src, dir, px = 1024) {
  const o = path.join(dir, 'ref_' + uid() + '.jpg');
  await ff(['-i', src, '-vf', `scale='min(${px},iw)':'min(${px},ih)':force_original_aspect_ratio=decrease`, '-frames:v', '1', '-q:v', '3', o]);
  return o;
}

// ---------- title + description ----------
async function research(job) {
  const { ai, name = '', link = '', notes = '', title = '', description = '', mode = 'both', previous = [], images = [], tmpDir } = job;
  if (!AI.ready(ai)) throw new Error('Add a free AI key in Settings first (Gemini is free).');
  const page = await pageText(link);
  const parts = [];
  for (const f of images.slice(0, 2)) { try { const s = await small(f, tmpDir, 768); parts.push({ inlineData: { mimeType: 'image/jpeg', data: fs.readFileSync(s).toString('base64') } }); try { fs.unlinkSync(s); } catch {} } catch { /* skip */ } }
  const prompt = `You write product listings for an online dropshipping store that sells on TikTok, Instagram and Facebook ads.
PRODUCT NAME (from the owner): ${name || '(not given, look at the picture)'}
${link ? `PRODUCT LINK: ${link}\n` : ''}${notes ? `OWNER NOTES: ${notes}\n` : ''}${title ? `CURRENT TITLE: ${title}\n` : ''}${description ? `CURRENT DESCRIPTION: ${description}\n` : ''}${page ? `WHAT THE PRODUCT PAGE SAYS:\n${page}\n` : ''}${parts.length ? 'The attached pictures show the product.\n' : ''}${previous.length ? `ALREADY WRITTEN (give something clearly DIFFERENT, other angle and other wording): ${previous.map(x => '"' + String(x).slice(0, 160) + '"').join(' | ')}\n` : ''}
Research what buyers of this kind of product care about right now (the problem it solves, the feeling, who it is for, the trending words and style such listings use) and write:
- "title": ONE store / marketplace title, 70 to 95 characters. Pattern: [Brand + model] + [what it is, the exact words buyers search, e.g. "Wireless Earbuds"] + 2 to 4 of the strongest REAL specs or benefits from the facts (separated by | or commas). Keep the product-type keyword. No ALL CAPS, no emoji except at most one at the very end, no empty hype words.
- "description": a scroll-stopping description: a one-line hook about the buyer's problem, then 5 to 7 short benefit lines (each starts with an emoji; the benefit first, then the real spec that proves it), then ONE line with the key specs (connectivity, range, battery, charging), then a calm call to action. Plain text, max 1100 characters.
RULES: use only facts that are in the page text, the notes or visible in the pictures; copy numbers exactly. NEVER invent or stretch specs, materials, sizes, certificates, warranties, discounts, reviews, "fast charging", "crystal clear", "best", or pressure like "limited stock", "order before it sells out". Do not turn a charging time into "ready in minutes". If a fact is unknown, write about the benefit and feeling instead.
Return ONLY JSON: {"title":string,"description":string}`;
  const r = await AI.generate(ai, { prompt, parts: parts.length ? [{ text: prompt }, ...parts] : undefined, json: true, timeoutMs: 60000, temperature: 0.9 });
  let j; try { j = AI.parseJson ? AI.parseJson(r.text) : JSON.parse(r.text); } catch { throw new Error('The AI answer could not be read. Try again.'); }
  const t = String(j.title || '').trim().slice(0, 110), d = String(j.description || '').trim().slice(0, 1600);
  if (!t && !d) throw new Error('The AI sent an empty answer. Try again.');
  return { title: mode === 'description' ? title : t, description: mode === 'title' ? description : d, usedPage: !!page };
}

// ---------- picture ideas: every picture = one camera angle + one surrounding, never repeated ----------
const KEEP='The {p} must keep exactly the same design, shape, proportions, colors, logo and materials. Do not redraw, bend or deform it.';
const angle=(id,ph,sp)=>[id,ph,!!sp];
const AN=[angle('a:side','the opposite side as a clean side profile (rotate the product 180 degrees)'),angle('a:back','directly behind (back view)'),angle('a:rback','a rear three-quarter angle (from behind and to the side)'),angle('a:three','a front three-quarter angle, slightly from above'),angle('a:hero','a low hero angle looking up at it'),angle('a:front','straight ahead (front view)'),angle('a:tilt','a dynamic tilted diagonal angle'),angle('a:float','floating in mid-air at a dynamic angle with a soft shadow below'),angle('a:high','a high angle looking down at about 45 degrees'),angle('a:ground','a very low ground-level angle close to the floor'),angle('a:top','directly above (top-down view)',1),angle('a:close','a close-up of one half, showing material texture and logo, shallow depth of field',1),angle('a:under','underneath, showing its bottom, with the product flipped over',1)];
const POS=['centered in the frame','placed on the left third of the frame with empty space on the right','placed on the right third of the frame with empty space on the left','large, filling most of the frame','placed low in the frame with empty space above it','small in the frame with a lot of empty space around it'];
const same=t=>`Surroundings: ${t}`;
const stand=(id,d)=>[id,`The {p} rests firmly on top of ${d}, with a realistic contact shadow and a clean minimal studio background.`];
const CATS={
stand:[stand('s:marble','a chunky rectangular white marble pedestal block with a flat top'),stand('s:wood','a low solid wooden plinth block with a flat top'),stand('s:cyl','a round solid cylinder podium in a soft pastel color with a flat top'),stand('s:steps','a set of three solid stone steps of different heights'),stand('s:velvet','a solid block covered in dark velvet, boutique lighting'),stand('s:cubes','a stack of solid colorful cubes in a playful pop-art studio'),stand('s:concrete','a solid grey concrete block, modern minimal studio')],
bg:[['b:luxury',same('a luxury setting with dark marble and gold accents, elegant reflections.')],['b:street',same('an urban street with a blurred graffiti wall, evening light.')],['b:beach',same('sand at a beach with the ocean softly blurred behind, bright daylight.')],['b:forest',same('mossy rocks in a lush green forest, soft misty light.')],['b:water',same('shallow water with soft ripples, fresh and bright.')],['b:sky',same('a bright dreamy sky with soft clouds below it.')],['b:concrete',same('a minimalist grey concrete surface with a soft gradient wall.')],['b:neonrain',same('a wet night street with neon reflections, cinematic.')],['b:autumn',same('a ground covered in warm autumn leaves with golden bokeh.')],['b:snow',same('fresh snow with cool blue light.')],['b:flowers',same('fresh colorful flowers and greenery, soft natural light.')],['b:desert',same('desert sand dunes at sunset with long shadows.')],['b:paper',same('a bold solid-color paper backdrop that complements the product color.')],['b:tropical',same('tropical leaves casting shadows on a bright wall, summer vibe.')]],
light:[['l:golden',same('warm golden-hour sunlight with long soft shadows, same kind of surface.')],['l:neon',same('cyberpunk neon lighting in pink and blue with glowing edges on the background.')],['l:spot',same('a single dramatic spotlight on a pitch-black background with deep shadows.')],['l:highkey',same('soft bright high-key lighting with an airy pastel background.')],['l:rim',same('moody low-key lighting with a rim light, dark background.')],['l:window',same('natural window light with leaf and blind shadows falling across a plain wall behind it.')],['l:gel',same('split red and blue colored gel lighting on the background, modern studio look.')],['l:halo',same('a soft glowing backlight halo behind it on a gradient background.')]],
creative:[['c:smoke',same('soft colorful smoke in the background behind it only, not touching the product.')],['c:splash',same('a colorful liquid splash in the background behind it only; the product itself stays untouched.')],['c:sparkle',same('sparkling light bokeh and glitter in the background only.')],['c:ring',same('a glowing neon ring in the background behind it.')],['c:shadow',same('a clean colored backdrop with a dramatic long shadow cast by the product.')],['c:poster',same('a bold solid-color backdrop with large empty space for text, magazine ad composition.')],['c:retro',same('a retro 90s pop-art colorful backdrop with halftone patterns behind it.')]]};
const shuf=a=>a.map(x=>[Math.random(),x]).sort((p,q)=>p[0]-q[0]).map(x=>x[1]);
function planShots(skip,avoid,n){skip=(skip||[]).flatMap(x=>String(x).split('|'));const ok=x=>!skip.includes(x[0]);n=n||5;
 let views=shuf(AN.filter(x=>!x[2]&&x[0]!==avoid&&ok(x))),spec=shuf(AN.filter(x=>x[2]&&x[0]!==avoid&&ok(x)));
 if(views.length+spec.length<n){views=shuf(AN.filter(x=>!x[2]&&x[0]!==avoid));spec=shuf(AN.filter(x=>x[2]&&x[0]!==avoid))}
 const nsp=Math.min(spec.length,n>=4?1:0),angs=[...views.slice(0,n-nsp),...spec.slice(0,nsp)];
 while(angs.length<n){const r=shuf(AN.filter(x=>!angs.includes(x)&&x[0]!==avoid))[0];if(!r)break;angs.push(r)}
 const pick=c=>{let p=CATS[c].filter(ok);if(!p.length)p=CATS[c];return shuf(p)[0]},cats=shuf(['stand','bg','light','creative','bg']),poss=shuf(POS);
 return shuf(angs).slice(0,n).map((a,i)=>{let c=cats[i%cats.length];if(a[2]&&c==='stand')c='bg';const sc=pick(c);return [a[0]+'|'+sc[0],`Show the same {p} from ${a[1]}, ${poss[i%poss.length]}. ${sc[1]} ${KEEP}`]})}

// ---------- engines ----------
const CU = (job) => String(job.comfy || 'http://127.0.0.1:8188').replace(/\/+$/, '');
const comfyAlive = async (job) => { try { await fetch(CU(job) + '/system_stats', { signal: AbortSignal.timeout(2000) }); return true; } catch { return false; } };
async function pick(job, node, field, re) { const j = await (await fetch(`${CU(job)}/object_info/${node}`)).json(); const l = j[node].input.required[field][0]; return l.find(x => re.test(x)) || null; }
async function comfyUp(job, file) {
  const fd = new FormData(); fd.append('image', new Blob([fs.readFileSync(file)], { type: 'image/jpeg' }), 'mk_' + uid() + '.jpg'); fd.append('overwrite', 'true');
  const j = await (await fetch(CU(job) + '/upload/image', { method: 'POST', body: fd })).json(); if (!j.name) throw new Error('upload failed'); return j.name;
}
async function comfyImage(job, name, text) {
  const [unet, t5, cl, vae] = await Promise.all([pick(job, 'UNETLoader', 'unet_name', /kontext/i), pick(job, 'DualCLIPLoader', 'clip_name2', /t5xxl/i), pick(job, 'DualCLIPLoader', 'clip_name1', /clip_l/i), pick(job, 'VAELoader', 'vae_name', /^ae\./i)]);
  const miss = [['Kontext model', unet], ['t5xxl text encoder', t5], ['clip_l', cl], ['ae.safetensors VAE', vae]].filter(x => !x[1]).map(x => x[0]);
  if (miss.length) throw new Error('Missing in ComfyUI: ' + miss.join(', ') + '. Open ComfyUI > Templates > Flux Kontext Dev and download the models.');
  const g = { 1: { class_type: 'UNETLoader', inputs: { unet_name: unet, weight_dtype: 'default' } }, 2: { class_type: 'DualCLIPLoader', inputs: { clip_name1: cl, clip_name2: t5, type: 'flux', device: 'default' } },
    3: { class_type: 'VAELoader', inputs: { vae_name: vae } }, 4: { class_type: 'LoadImage', inputs: { image: name } }, 5: { class_type: 'FluxKontextImageScale', inputs: { image: ['4', 0] } },
    6: { class_type: 'VAEEncode', inputs: { pixels: ['5', 0], vae: ['3', 0] } }, 7: { class_type: 'CLIPTextEncode', inputs: { text, clip: ['2', 0] } }, 8: { class_type: 'ReferenceLatent', inputs: { conditioning: ['7', 0], latent: ['6', 0] } },
    9: { class_type: 'FluxGuidance', inputs: { conditioning: ['8', 0], guidance: 2.5 } }, 10: { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['7', 0] } },
    11: { class_type: 'KSampler', inputs: { model: ['1', 0], positive: ['9', 0], negative: ['10', 0], latent_image: ['6', 0], seed: Math.floor(Math.random() * 1e9), steps: 20, cfg: 1, sampler_name: 'euler', scheduler: 'simple', denoise: 1 } },
    12: { class_type: 'VAEDecode', inputs: { samples: ['11', 0], vae: ['3', 0] } }, 13: { class_type: 'SaveImage', inputs: { images: ['12', 0], filename_prefix: 'marketer' } } };
  const j = await (await fetch(CU(job) + '/prompt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: g }) })).json();
  if (!j.prompt_id) throw new Error(JSON.stringify(j.node_errors || j.error).slice(0, 300));
  for (let t = 0; t < 1200; t++) {
    if (cancelled) throw new Error('CANCELLED');
    await new Promise(r => setTimeout(r, 1500));
    const h = await (await fetch(CU(job) + '/history/' + j.prompt_id)).json(), e = h[j.prompt_id]; if (!e) continue;
    const im = Object.values(e.outputs || {}).flatMap(o => o.images || [])[0]; if (!im) throw new Error('ComfyUI made no picture');
    const v = await fetch(`${CU(job)}/view?filename=${encodeURIComponent(im.filename)}&subfolder=${encodeURIComponent(im.subfolder || '')}&type=${im.type}`);
    return Buffer.from(await v.arrayBuffer());
  }
  throw new Error('ComfyUI timeout');
}
const GEM_IMG = ['gemini-2.5-flash-image', 'gemini-3.1-flash-image', 'gemini-2.0-flash-preview-image-generation'];
async function geminiImage(ai, refFile, text) {
  const keys = (AI.normalize(ai).providers.gemini || { keys: [] }).keys; if (!keys.length) throw new Error('no Gemini key');
  const ref = { inlineData: { mimeType: 'image/jpeg', data: fs.readFileSync(refFile).toString('base64') } };
  let last = 'failed';
  for (const key of keys) for (const m of GEM_IMG) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts: [{ text }, ref] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }), signal: AbortSignal.timeout(90000) });
      const j = await r.json(); if (j.error) { last = String(j.error.message || 'error').slice(0, 140); if (/quota|exhausted|rate/i.test(last)) break; continue; }
      for (const p of (j.candidates?.[0]?.content?.parts || [])) { const d = p.inlineData || p.inline_data; if (d && d.data) return Buffer.from(d.data, 'base64'); }
      last = 'no picture in the answer';
    } catch (e) { last = String(e.message || e).slice(0, 140); }
  }
  throw new Error(last);
}
// basic local studio looks (no AI): blurred matching backdrop + the picture on top, crops, mirrored, colour moods
const LOOKS = [
  // blurred matching backdrop with the picture on top
  `[0:v]split[a][b];[a]scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080,gblur=sigma=38,eq=brightness=-0.06[bg];[b]scale=880:880:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,vignette=PI/6`,
  // close-up of the middle
  `[0:v]scale=1500:1500:force_original_aspect_ratio=increase,crop=820:820:(iw-820)/2:(ih-820)/2,scale=1080:1080,eq=contrast=1.1:saturation=1.15`,
  // clean light studio, product small with space around it
  `[0:v]scale=640:640:force_original_aspect_ratio=decrease,pad=1080:1080:(ow-iw)/2:(oh-ih)/2+40:color=0xf2f0ec,vignette=PI/7`,
  // warm sunset mood
  `[0:v]split[a][b];[a]scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080,gblur=sigma=45,colorchannelmixer=rr=1.15:gg=0.95:bb=0.7[bg];[b]scale=800:800:force_original_aspect_ratio=decrease,eq=contrast=1.08:saturation=1.12[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2+30`,
  // close-up of the upper right part
  `[0:v]scale=1500:1500:force_original_aspect_ratio=increase,crop=700:700:(iw-700)*0.85:(ih-700)*0.1,scale=1080:1080,eq=contrast=1.12`,
  // dark moody studio
  `[0:v]split[a][b];[a]scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080,hue=s=0,gblur=sigma=40,eq=brightness=-0.3[bg];[b]scale=860:860:force_original_aspect_ratio=decrease,eq=saturation=1.2:contrast=1.12[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,vignette=PI/4`,
  // cool blue mood
  `[0:v]split[a][b];[a]scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080,gblur=sigma=50,colorchannelmixer=rr=0.7:gg=0.95:bb=1.2[bg];[b]scale=780:780:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2-20`,
  // close-up of the lower left part
  `[0:v]scale=1500:1500:force_original_aspect_ratio=increase,crop=700:700:(iw-700)*0.1:(ih-700)*0.85,scale=1080:1080,eq=contrast=1.1:saturation=1.1`,
];
async function localLook(src, i, outFile) { await ff(['-i', src, '-filter_complex', LOOKS[i % LOOKS.length], '-frames:v', '1', '-q:v', '2', outFile]); }
// how alike two pictures are (1 = identical)
function ssim(a, b) {
  return run(ffmpeg(), ['-hide_banner', '-nostats', '-i', a, '-i', b, '-lavfi', '[0:v]scale=256:256,format=gray[a];[1:v]scale=256:256,format=gray[b];[a][b]ssim', '-f', 'null', '-']).then(r => { const m = String(r.stderr || '').match(/All:([0-9.]+)/); return m ? parseFloat(m[1]) : 0; }).catch(() => 0);
}


// which of the store pictures are clean product photos (no big text / collage / poster)? Those make the best references.
async function rankRefs(ai, refs) {
  if (!AI.ready(ai) || refs.length < 2) return refs;
  try {
    const parts = [{ text: `These ${Math.min(6, refs.length)} store pictures of one product are numbered 0 to ${Math.min(6, refs.length) - 1}. Which are CLEAN product photos (the product alone or in a simple scene, NO big headline text, NO infographic, NO collage, NO poster layout)? Return ONLY JSON {"clean":[numbers, best first]}.` }];
    refs.slice(0, 6).forEach((f, i) => { parts.push({ text: `Picture ${i}:` }, { inlineData: { mimeType: 'image/jpeg', data: fs.readFileSync(f).toString('base64') } }); });
    const r = await AI.generate(ai, { parts, json: true, timeoutMs: 45000 });
    const c = (AI.parseJson(r.text).clean || []).filter(i => Number.isInteger(i) && refs[i]);
    if (!c.length) return refs;
    return [...c.map(i => refs[i]), ...refs.filter((_, i) => !c.includes(i))];
  } catch { return refs; }
}
// short ad copy for the poster layouts: headline, tagline and feature badges (only real facts)
async function adCopy(job, pn) {
  const p = job.product, facts = [p.title, p.description, p.notes].filter(Boolean).join('\n').slice(0, 2500);
  const lines = String(p.description || '').split(/\r?\n/).map(l => l.replace(/^[^\p{L}\p{N}]+/u, '').trim()).filter(l => l.length > 3);
  const fallback = { headline: String(p.title || pn).split(/[|\-–,]/)[0].trim().split(/\s+/).slice(0, 3).join(' ').slice(0, 26), tagline: lines[0] ? lines[0].slice(0, 90) : '', badges: lines.slice(1, 5).map(l => l.split(/\s+/).slice(0, 3).join(' ')), name: pn };
  if (!AI.ready(job.ai) || !facts) return fallback;
  try {
    const r = await AI.generate(job.ai, { prompt: `Write short text for advertising posters of this product. FACTS:\n${facts}\nReturn ONLY JSON {"headline": 2-4 words that grab attention (the strongest real benefit), "tagline": max 8 words, "badges": [4 items, each max 3 words, each a REAL feature from the facts, numbers copied exactly]}. Never invent features or discounts.`, json: true, timeoutMs: 40000, temperature: 0.7 });
    const j = AI.parseJson(r.text);
    return { headline: String(j.headline || fallback.headline).slice(0, 36), tagline: String(j.tagline || '').slice(0, 80), badges: (Array.isArray(j.badges) ? j.badges : fallback.badges).map(x => String(x).slice(0, 24)).slice(0, 4), name: pn };
  } catch { return fallback; }
}

// ---------- pictures ----------
// job: { ai, comfy, outDir, product:{ id, name, title, description, notes, sources:[files] }, slots:[ -1 (new) | index to replace ], skip:[shot ids already used], hint }
async function generate(job, emit = () => {}, ctx = {}) {
  cancelled = false;
  const { product, outDir } = job, slots = job.slots && job.slots.length ? job.slots : [-1], n = Math.min(12, slots.length);
  fs.mkdirSync(outDir, { recursive: true });
  const tmpDir = path.join(outDir, '.tmp'); fs.mkdirSync(tmpDir, { recursive: true });
  const srcs = (product.sources || []).filter(f => fs.existsSync(f));
  if (!srcs.length) throw new Error('Add at least one picture of the product first.');
  const refs = []; for (const s of srcs.slice(0, 8)) refs.push(await small(s, tmpDir, 1024));
  const pn = (product.name || product.title || 'product').slice(0, 60);
  const ranked = await rankRefs(job.ai, refs); refs.splice(0, refs.length, ...ranked);
  const copy = await adCopy(job, pn);
  const shots = planShots(job.skip || [], null, n);
  const errs = [], made = [], keepF = [...refs];
  const eng0 = job.engine || 'auto';
  let comfyOK = eng0 !== 'basic' && eng0 !== 'gemini' && await comfyAlive(job), cName = new Map(), geminiOK = eng0 !== 'basic' && eng0 !== 'comfy' && AI.ready(job.ai) && (AI.normalize(job.ai).providers.gemini.keys.length > 0), nLocal = 0, nAI = 0;
  const engines = { comfy: 0, gemini: 0, design: 0, local: 0 };
  const usedLooks = new Map();
  for (let i = 0; i < n; i++) {
    if (cancelled) throw new Error('CANCELLED');
    const [shotId, shotText] = shots[i], ri = (i + (job.offset || 0)) % refs.length, ref = refs[ri];
    const prompt = `${shotText.replace(/\{p\}/g, pn)} ${job.hint || ''} Do not add text, watermarks, cups, bottles or hands. Make it look like a premium advertising photo.`;
    let buf = null, eng = '';
    const similar = async (b) => { const f = path.join(tmpDir, 'chk_' + uid() + '.png'); fs.writeFileSync(f, b); let w = 0; for (const k of keepF) w = Math.max(w, await ssim(k, f)); try { fs.unlinkSync(f); } catch {} return w; };
    if (comfyOK) {
      try {
        if (!cName.has(ref)) cName.set(ref, await comfyUp(job, ref));
        buf = await comfyImage(job, cName.get(ref), prompt); eng = 'comfy';
        if (await similar(buf) > 0.86) { try { buf = await comfyImage(job, cName.get(ref), prompt + ' The change must be clearly visible and very different from the original photo.'); } catch {} }
      } catch (e) { if (String(e.message) === 'CANCELLED') throw e; errs.push('ComfyUI: ' + String(e.message).slice(0, 180)); comfyOK = false; buf = null; }
    }
    if (!buf && geminiOK) {
      try { buf = await geminiImage(job.ai, ref, `The attached picture only shows what the product looks like. Create a NEW photorealistic advertising photo of this exact product (keep its shape, colours and logo exactly). Do NOT copy the attached picture's layout, background, text, icons or graphics, and do not simply crop or zoom it: build a new scene. No text anywhere in the new picture. ${prompt}`); eng = 'gemini'; if (await similar(buf) > 0.9) { buf = null; errs.push('A Gemini picture looked too much like the original, used another look.'); } }
      catch (e) { errs.push('Gemini picture: ' + String(e.message).slice(0, 150)); if (!/blocked|no picture/i.test(String(e.message))) geminiOK = false; buf = null; }
    }
    const out = path.join(outDir, `img_${uid()}.jpg`);
    if (buf && buf !== true) { const raw = path.join(tmpDir, 'raw_' + uid()); fs.writeFileSync(raw, buf); try { await ff(['-i', raw, '-vf', 'scale=1536:1536:force_original_aspect_ratio=decrease', '-frames:v', '1', '-q:v', '2', out]); } catch { buf = null; } try { fs.unlinkSync(raw); } catch {} }
    if (!buf && ctx.BrowserWindow) {
      try {
        const t = nLocal++ + (job.offset || 0), pics = [0, 1, 2].map(k => refs[(ri + k) % refs.length]);
        const png = await AD.render(t % AD.COUNT, { ...copy, imgs: pics }, { BrowserWindow: ctx.BrowserWindow, tmpDir });
        const raw = path.join(tmpDir, 'ad_' + uid() + '.png'); fs.writeFileSync(raw, png);
        await ff(['-i', raw, '-vf', 'scale=1080:1080', '-frames:v', '1', '-q:v', '2', out]); try { fs.unlinkSync(raw); } catch {}
        eng = 'design'; buf = true;
      } catch (e) { errs.push('Poster look failed: ' + String(e.message).slice(0, 100)); }
    }
    if (!buf) {
      // basic looks: take the next look that is clearly different from everything made so far (a look of the same picture can end up almost identical)
      let ok = false;
      for (let t = 0; t < LOOKS.length && !ok; t++) {
        const li = (nLocal + t) % LOOKS.length, usedBefore = usedLooks.get(ref) || new Set();
        if (usedBefore.has(li)) continue;
        await localLook(ref, li, out);
        let w = 0; for (const k of keepF.slice(refs.length)) w = Math.max(w, await ssim(k, out));
        if (w < 0.8) { ok = true; nLocal = li + 1; usedBefore.add(li); usedLooks.set(ref, usedBefore); }
      }
      if (!ok) { try { fs.unlinkSync(out); } catch {} errs.push(`Only ${made.length} clearly different basic looks are possible from your pictures. Add more store pictures or use an AI engine for more.`); break; }
      eng = 'local';
    }
    engines[eng]++; keepF.push(out);
    const img = { id: uid(), path: out, shot: shotId, engine: eng, slot: slots[i] };
    made.push(img); emit({ type: 'image', image: img, done: i + 1, total: n });
  }
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  return { images: made, engines, errors: [...new Set(errs)].slice(0, 6) };
}
module.exports = { research, generate, cancel, comfyAlive };
