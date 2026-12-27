// Kokoro: a free, offline text-to-speech model (82 M parameters, Apache-2.0). Runs on the CPU through kokoro-js / ONNX.
// The model (about 90 MB, 8-bit) is downloaded once on first use into the app's data folder; after that no internet is needed.
// It gives no word times, so the caption timing is spread by word length (the same as for the Windows voice).
const fs = require('fs');
const path = require('path');

const VOICES = [
  ['af_heart', 'Heart · US woman, warm (best)', 'f'], ['af_bella', 'Bella · US woman, expressive', 'f'], ['af_nicole', 'Nicole · US woman, soft', 'f'], ['af_sarah', 'Sarah · US woman, clear', 'f'], ['af_sky', 'Sky · US woman, light', 'f'],
  ['am_michael', 'Michael · US man, steady', 'm'], ['am_fenrir', 'Fenrir · US man, deep', 'm'], ['am_puck', 'Puck · US man, playful', 'm'], ['am_adam', 'Adam · US man, natural', 'm'],
  ['bf_emma', 'Emma · UK woman', 'f'], ['bf_isabella', 'Isabella · UK woman', 'f'], ['bm_george', 'George · UK man', 'm'], ['bm_lewis', 'Lewis · UK man', 'm'],
].map(([id, label, gender]) => ({ id: 'kk:' + id, label: label + ' (Kokoro, offline, free)', gender, lang: 'en' }));

let loading = null;
function cacheDir() { try { return path.join(require('./paths.cjs').userDataDir(), 'kokoro-model'); } catch { return path.join(require('os').tmpdir(), 'clipforge-kokoro'); } }
function load(log) {
  if (!loading) {
    loading = (async () => {
      const dir = cacheDir(); fs.mkdirSync(dir, { recursive: true });
      try { const tf = await import('@huggingface/transformers'); tf.env.cacheDir = dir; tf.env.allowLocalModels = true; } catch { /* default cache */ }
      const { KokoroTTS } = await import('kokoro-js');
      log && log('Voice', 'Loading the offline Kokoro voice (the first time it downloads about 90 MB)', 'info');
      return KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
    })();
    loading.catch(() => { loading = null; });
  }
  return loading;
}
function wav(f32, sr, file) {
  const n = f32.length, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(f32[i] * 32767))), 44 + i * 2);
  fs.writeFileSync(file, b);
}
const timeout = (p, ms, what) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error(what + ' timed out')), ms); p.then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); }); });

// text -> WAV file. speed: the app's -50..+50 (%) -> Kokoro 0.7..1.4
async function once(text, voice, speed, file, log) {
  const tts = await timeout(load(log), 15 * 60 * 1000, 'Loading the Kokoro voice');
  const sp = Math.max(0.7, Math.min(1.4, 1 + (+speed || 0) / 100));
  const a = await timeout(tts.generate(text, { voice, speed: sp }), 180000, 'The Kokoro voice');
  const data = a && a.audio, sr = (a && a.sampling_rate) || 24000;
  if (!data || !data.length) throw new Error('Kokoro returned no audio');
  wav(data, sr, file);
  return file;
}
module.exports = { VOICES, once };
