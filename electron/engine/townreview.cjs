// The AI picture check for the Town (Blender) engine, from the viral-short recipe: "take a picture of every scene, look at it, fix what is wrong".
// One small picture per scene is drawn, the AI (any provider with image input) says what is wrong, and the known fixes are applied to the
// staging (another camera angle, tighter framing, characters further apart); only the changed scenes are staged and checked again (2 rounds at most).
// It never makes anything worse: with no image-capable AI, or on any error, the video is simply made without it.
const fs = require('fs');
const path = require('path');
const AI = require('./ai.cjs');

const PROBLEMS = ['face_hidden', 'blocked', 'empty', 'too_far', 'too_close', 'clipping', 'floating', 'not_shown'];
const PROMPT = `You are the quality checker of a Roblox-style 3D animated short. Below are small pictures, one per scene, each with the line that is spoken in that scene.
Judge each picture strictly but fairly. Report ONLY real problems you can SEE:
- face_hidden: the main character's face is turned away, in profile, or shows the back of the head
- blocked: another character or an object hides the main character
- empty: the picture is mostly an empty wall / floor / sky / one flat colour, or the camera is inside a wall or object
- too_far: the main character is tiny in the frame
- too_close: the head or body is cut off by the frame edge
- clipping: bodies or arms go through each other or through furniture / walls
- floating: a character or an important object hovers in the air or sinks into the floor without a reason
- not_shown: the picture does not show what the line says (wrong place, missing object)
Return ONLY JSON: {"pictures":[{"i":<scene number>,"ok":true|false,"problems":[<names from the list above>],"note":"<five words>"}]}`;

// problem -> change of the scene's staging
function fixFor(beat, problems) {
  let changed = false;
  const has = p => problems.includes(p);
  if (has('face_hidden') || has('blocked') || has('empty') || has('too_far') || has('too_close')) { beat.cam_seed = ((+beat.cam_seed || 0) + 1) % 7; changed = true; if (!has('too_close')) beat.cam_tight = true; else beat.cam_tight = false; if (Array.isArray(beat.shots) && beat.shots.length) { delete beat.shots; } }
  if (has('clipping')) { const s = Math.min(1.8, (+beat.spread || 1) + 0.35); if (s !== beat.spread) { beat.spread = +s.toFixed(2); changed = true; } }
  return changed;
}

async function toJpg(png, jpg, ffmpegBin, run) { await run(ffmpegBin, ['-y', '-i', png, '-vf', 'scale=288:-2', '-q:v', '5', jpg]); return fs.readFileSync(jpg).toString('base64'); }

async function ask(gemini, items, ffmpegBin, run, dir) {
  const parts = [{ text: PROMPT }];
  for (const it of items) {
    parts.push({ text: `Scene ${it.i}: the line is "${String(it.text).slice(0, 140)}"` });
    parts.push({ inlineData: { mimeType: 'image/jpeg', data: await toJpg(it.png, path.join(dir, `r${it.i}.jpg`), ffmpegBin, run) } });
  }
  const r = await AI.generate(gemini, { parts, json: true, timeoutMs: 150000 });
  const j = AI.parseJson(r.text);
  return (j && Array.isArray(j.pictures)) ? j.pictures : [];
}

// ctx: { man, bake, still, maxSec } from TW.renderTown.  opts: { clip, S, gemini, ffmpegBin, run, fps, log, maxBeats }
async function review(ctx, opts) {
  const { clip, S, gemini, ffmpegBin, run, log } = opts;
  if (!gemini || !AI.ready(gemini)) return null;
  const planPath = path.join(clip, 'plan.json'), dir = path.join(clip, 'review'); fs.mkdirSync(dir, { recursive: true });
  let man = ctx.man, plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
  const limit = ctx.maxSec > 0 ? ctx.maxSec * man.fps : Infinity;
  let beats = man.segs.filter(s => s.f0 < limit).map(s => s.i);
  const cap = opts.maxBeats || 24;
  if (beats.length > cap) { const pick = new Set([beats[0]]); for (let k = 0; pick.size < cap; k++) pick.add(beats[Math.floor(k * beats.length / cap)]); beats = [...pick].sort((a, b) => a - b); }
  let todo = beats, fixedAny = 0, stuck = [];
  for (let round = 0; round < 2 && todo.length; round++) {
    const items = [];
    for (const i of todo) {
      const sg = man.segs.find(s => s.i === i); if (!sg) continue;
      const png = await ctx.still(i, Math.max(2, Math.min(sg.frames, Math.round(sg.frames * 0.4))), path.join(dir, `s${i}_${round}.png`));
      if (png) items.push({ i, png, text: (S.shots[i] && S.shots[i].text) || (plan.beats[i] && plan.beats[i].text) || '' });
    }
    if (!items.length) break;
    let res = [];
    for (let k = 0; k < items.length; k += 8) {
      try { res = res.concat(await ask(gemini, items.slice(k, k + 8), ffmpegBin, run, dir)); }
      catch (e) { log && log('Picture check: no AI answer (' + String(e && e.message || e).slice(0, 100) + '). Skipped.'); return null; }
    }
    const redo = [];
    for (const p of res) {
      const i = +p.i; if (!items.some(x => x.i === i) || p.ok !== false) continue;
      const probs = (Array.isArray(p.problems) ? p.problems : []).filter(x => PROBLEMS.includes(x));
      if (!probs.length) continue;
      if (fixFor(plan.beats[i], probs)) { redo.push(i); fixedAny++; log && log(`Picture check: scene ${i + 1} had ${probs.join(', ')}; staged again`); }
      else stuck.push(`${i + 1}: ${probs.join(', ')}`);
    }
    if (!redo.length) break;
    fs.writeFileSync(planPath, JSON.stringify(plan));
    for (const i of redo) { try { fs.rmSync(path.join(clip, 'segs', String(i), 'bake.json'), { force: true }); fs.rmSync(path.join(clip, 'segs', String(i), 'frames'), { recursive: true, force: true }); } catch {} }
    man = await ctx.bake(); todo = redo;
  }
  if (stuck.length) log && log('Picture check: could not fix automatically: ' + stuck.slice(0, 4).join(' | '));
  log && log(fixedAny ? `Picture check: ${fixedAny} scene(s) were fixed.` : 'Picture check: no problems found.');
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  return man;
}
module.exports = { review, fixFor, PROBLEMS };
