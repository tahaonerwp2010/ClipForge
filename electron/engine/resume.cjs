// Lets Blocky Story / Motion Explainer continue after the app was closed: the AI plan and every recorded voice line are kept
// in a folder that belongs to the project, and the next run reuses what is already there.
const fs = require('fs');
const path = require('path');
const P = require('./paths.cjs');

const dirFor = (prefix, id) => path.join(P.workRoot(), prefix + String(id).replace(/[^\w-]/g, '_'));
const rm = d => { try { fs.rmSync(d, { recursive: true, force: true }); } catch {} };

async function plan(work, make) {            // the AI's raw plan (costs time and a key request, and differs each time)
  const f = path.join(work, 'plan_raw.json');
  try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (j) return j; } catch {}
  const raw = await make(); try { fs.writeFileSync(f, JSON.stringify(raw)); } catch {}
  return raw;
}
async function speak(TTS, work, i, text, opt) { // one voice line: reuse the saved file when text and voice are the same
  const mp3 = path.join(work, `v${i}.mp3`), meta = path.join(work, `v${i}.json`), sig = (opt.voice || '') + '|' + (opt.speed || 0) + '|' + text;
  try { const m = JSON.parse(fs.readFileSync(meta, 'utf8')); if (m.sig === sig && fs.existsSync(mp3) && fs.statSync(mp3).size > 500) return { file: mp3, words: m.words, engine: m.engine }; } catch {}
  const r = await TTS.speak(text, Object.assign({}, opt, { file: mp3 }));
  try { fs.writeFileSync(meta, JSON.stringify({ sig, words: r.words || null, engine: r.engine })); } catch {}
  return r;
}
module.exports = { dirFor, rm, plan, speak };
