// Voice-over for finished clips. The clip is rendered as usual, then this adds a spoken text at its start.
//  mode 'over'  : the clip keeps running (dimmed, its own sound muted) while the voice-over speaks
//  mode 'pause' : the first picture of the clip is held (dimmed) while the voice-over speaks, then the clip plays
// The voice-over can have its own captions (any style except "behind the person").
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const P = require('./paths.cjs');
const TTS = require('./tts.cjs');
const ASS = require('./ass.cjs');
const FONTS = require('./fonts.cjs');
const { run } = require('./proc.cjs');
const R = require('./render.cjs');

const ffmpeg = () => P.binOrPath('ffmpeg');
const ok = br => !!(br && br.voiceover && br.voiceover.enabled && String(br.voiceover.text || '').trim());
const config = br => (ok(br) ? br.voiceover : null);

const bad = id => { try { return !!(require('./dyn.cjs').get(id) || {}).behind; } catch { return false; } };

// make (or reuse) the spoken file: { file, dur, words:[{word,start,end}] }
async function make(vo, log) {
  const text = String(vo.text).replace(/\s+/g, ' ').trim().slice(0, 4000);
  const voice = vo.voice || 'en-US-AndrewMultilingualNeural';
  const key = crypto.createHash('md5').update(voice + '|' + text).digest('hex').slice(0, 16);
  const dir = path.join(os.tmpdir(), 'clipforge-voiceover'); fs.mkdirSync(dir, { recursive: true });
  const cache = path.join(dir, key + '.json');
  try { const j = JSON.parse(fs.readFileSync(cache, 'utf8')); if (fs.existsSync(j.file)) return j; } catch {}
  const r = await TTS.speak(text, { voice, file: path.join(dir, key + '.mp3'), log });
  const info = await R.probe(r.file);
  const dur = info.duration || 1;
  let words = (r.words || []).filter(b => b && b.w).map(b => ({ word: b.w, start: b.t0, end: Math.max(b.t1, b.t0 + 0.08) }));
  if (words.length < 2) {                                   // no timings from the voice: spread the words by their length
    const parts = text.split(' '), tot = parts.reduce((a, w) => a + w.length + 1, 0); let t = 0;
    words = parts.map(w => { const d = (w.length + 1) / tot * dur * 0.97; const o = { word: w, start: t, end: t + d }; t += d; return o; });
  }
  const j = { file: r.file, dur, words };
  fs.writeFileSync(cache, JSON.stringify(j));
  return j;
}

// Adds the voice-over to the finished clip file (replaced in place). Returns true if it was applied.
async function apply({ out, branding, W, H, workDir, log, onlyIfChanged = false }) {
  const vo = config(branding); if (!vo) return false;
  if (vo.elevenKey) { try { TTS.setKeys({ eleven: vo.elevenKey }); } catch {} }
  const v = await make(vo, log);
  const mode = vo.mode === 'pause' ? 'pause' : 'over';
  const dim = Math.max(0, Math.min(90, vo.dim ?? 55)) / 100;           // how much darker the clip gets
  const dur = +v.dur.toFixed(3), lead = mode === 'pause' ? dur : 0;
  const cap = vo.captions && vo.captions.enabled !== false && vo.captionsOn !== false ? { ...vo.captions, enabled: true } : null;
  if (cap && bad(cap.style)) cap.style = 'capcut-emoji';
  fs.mkdirSync(workDir, { recursive: true });
  let assF = null;
  if (cap) {
    const ass = ASS.build({ words: v.words, clipStart: 0, clipEnd: dur + 0.2, W, H, captions: cap, branding: {}, title: '', hookText: '', part: 'all' });
    assF = path.join(workDir, 'voiceover.ass'); fs.writeFileSync(assF, ass, 'utf8');
    FONTS.stageFonts(path.join(workDir, 'fonts'), ASS.fontsUsed({ captions: cap, branding: {} }));
  }
  const info = await R.probe(out); const hasA = info.hasAudio !== false;
  const tmp = out.replace(/\.mp4$/i, '') + '.vo.mp4';
  let vf = `[0:v]${lead ? `tpad=start_mode=clone:start_duration=${dur}` : 'null'},drawbox=x=0:y=0:w=iw:h=ih:color=black@${dim.toFixed(2)}:t=fill:enable='lt(t,${dur})'${assF ? ',ass=voiceover.ass:fontsdir=fonts' : ''}[v]`;
  const ms = Math.round(lead * 1000), AF = 'aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo';
  let af = `[1:a]${AF},volume=1.15[vo]`;
  if (hasA) af += mode === 'pause' ? `;[0:a]${AF},adelay=${ms}|${ms}[orig];[orig][vo]amix=inputs=2:duration=longest:dropout_transition=0,volume=2[ao]`
    : `;[0:a]${AF},volume=0:enable='lt(t,${dur})'[orig];[orig][vo]amix=inputs=2:duration=first:dropout_transition=0,volume=2[ao]`;
  else af += mode === 'pause' ? `;[vo]apad[ao]` : `;[vo]anull[ao]`;
  await run(ffmpeg(), ['-y', '-i', path.resolve(out), '-i', v.file, '-filter_complex', `${vf};${af}`, '-map', '[v]', '-map', '[ao]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-t', String(+(info.duration + lead).toFixed(3)), '-movflags', '+faststart', '-map_metadata', '-1', path.resolve(tmp)], { cwd: workDir });
  fs.renameSync(tmp, out);
  return true;
}
module.exports = { apply, config, ok, make };
