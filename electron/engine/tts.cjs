// Free text-to-speech for Blocky Story. 1) Microsoft Edge "Read Aloud" voices (msedge-tts, no key, needs internet)
// 2) Windows built-in voices (offline) if the first fails. Returns the audio file + word times (when the service gives them).
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { checkCancel } = require('./proc.cjs');

// Hand-picked, well known Edge neural voices. [id, label, gender, lang]
const VOICES = [
  ['en-US-AndrewMultilingualNeural', 'Andrew Multilingual · US, natural (best free)', 'm', 'en'], ['en-US-BrianMultilingualNeural', 'Brian Multilingual · US, natural', 'm', 'en'], ['en-US-AvaMultilingualNeural', 'Ava Multilingual · US, natural', 'f', 'en'], ['en-US-EmmaMultilingualNeural', 'Emma Multilingual · US, natural', 'f', 'en'],
  ['en-US-GuyNeural', 'Guy · US, deep narrator', 'm', 'en'], ['en-US-ChristopherNeural', 'Christopher · US, calm', 'm', 'en'], ['en-US-EricNeural', 'Eric · US, friendly', 'm', 'en'],
  ['en-US-AndrewNeural', 'Andrew · US, warm', 'm', 'en'], ['en-US-BrianNeural', 'Brian · US, casual', 'm', 'en'], ['en-US-RogerNeural', 'Roger · US, mature', 'm', 'en'],
  ['en-US-AriaNeural', 'Aria · US, expressive', 'f', 'en'], ['en-US-JennyNeural', 'Jenny · US, bright', 'f', 'en'], ['en-US-MichelleNeural', 'Michelle · US, clear', 'f', 'en'],
  ['en-US-AvaNeural', 'Ava · US, natural', 'f', 'en'], ['en-US-EmmaNeural', 'Emma · US, cheerful', 'f', 'en'], ['en-US-AnaNeural', 'Ana · US, child', 'f', 'en'],
  ['en-GB-RyanNeural', 'Ryan · UK', 'm', 'en'], ['en-GB-SoniaNeural', 'Sonia · UK', 'f', 'en'], ['en-AU-WilliamNeural', 'William · Australia', 'm', 'en'], ['en-AU-NatashaNeural', 'Natasha · Australia', 'f', 'en'],
  ['en-IN-PrabhatNeural', 'Prabhat · India (English)', 'm', 'en'], ['en-IN-NeerjaNeural', 'Neerja · India (English)', 'f', 'en'],
  ['hi-IN-MadhurNeural', 'Madhur · Hindi', 'm', 'hi'], ['hi-IN-SwaraNeural', 'Swara · Hindi', 'f', 'hi'], ['ur-PK-AsadNeural', 'Asad · Urdu', 'm', 'ur'], ['ur-PK-UzmaNeural', 'Uzma · Urdu', 'f', 'ur'],
  ['es-ES-AlvaroNeural', 'Alvaro · Spanish', 'm', 'es'], ['es-ES-ElviraNeural', 'Elvira · Spanish', 'f', 'es'], ['fr-FR-HenriNeural', 'Henri · French', 'm', 'fr'], ['fr-FR-DeniseNeural', 'Denise · French', 'f', 'fr'],
  ['de-DE-ConradNeural', 'Conrad · German', 'm', 'de'], ['de-DE-KatjaNeural', 'Katja · German', 'f', 'de'], ['pt-BR-AntonioNeural', 'Antonio · Portuguese', 'm', 'pt'], ['pt-BR-FranciscaNeural', 'Francisca · Portuguese', 'f', 'pt'],
  ['ar-SA-HamedNeural', 'Hamed · Arabic', 'm', 'ar'], ['ar-SA-ZariyahNeural', 'Zariyah · Arabic', 'f', 'ar'], ['tr-TR-AhmetNeural', 'Ahmet · Turkish', 'm', 'tr'], ['id-ID-ArdiNeural', 'Ardi · Indonesian', 'm', 'id'],
].map(([id, label, g, lang]) => ({ id, label, gender: g, lang }));
// ElevenLabs "premade" voices (the popular reel voices). Needs the person's own FREE ElevenLabs key (about 10 minutes of speech per month). Off unless a key is set.
const ELEVEN = [['pNInz6obpgDQGcFmaJgB', 'Adam · deep narrator (the popular reel voice)', 'm'], ['TxGEqnHWrfWFTfGW9XjX', 'Josh · young, energetic', 'm'], ['ErXwobaYiN019PkySvjV', 'Antoni · smooth', 'm'], ['VR6AewLTigWG4xSOukaG', 'Arnold · strong', 'm'], ['yoZ06aMxZJJ28mfd3POQ', 'Sam · raspy', 'm'], ['21m00Tcm4TlvDq8ikWAM', 'Rachel · calm', 'f'], ['EXAVITQu4vr4xnSDxMaL', 'Bella · soft', 'f']]
  .map(([id, label, gender]) => ({ id: 'el:' + id, label: label + ' (ElevenLabs, needs your free key)', gender, lang: 'en', needsKey: 'eleven' }));
const keys = { eleven: [] };
// several ElevenLabs keys can be given (comma / new line separated); when one runs out of credits the next one is used
const setKeys = k => { keys.eleven = String((k && k.eleven) || '').split(/[\s,;]+/).map(x => x.trim()).filter(x => x.length > 8); };
const voices = () => [...ELEVEN, ...require('./kokoro.cjs').VOICES, ...VOICES];
const voiceFor = (lang, gender, i = 0) => { const l = VOICES.filter(v => v.lang === (lang || 'en') && (!gender || v.gender === gender)); const any = l.length ? l : VOICES.filter(v => v.lang === 'en' && (!gender || v.gender === gender)); return any[i % any.length].id; };

const sleep = ms => new Promise(r => setTimeout(r, ms));
const withTimeout = (p, ms, what) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error(what + ' timed out')), ms); p.then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); }); });

// Word times from the service's metadata (100 ns ticks). Parsed defensively: the shape differs a little between versions.
function parseBoundaries(chunks) {
  const out = [];
  for (const raw of chunks) {
    let j; try { j = JSON.parse(raw.toString()); } catch { continue; }
    const arr = j.Metadata || j.metadata || (Array.isArray(j) ? j : []);
    for (const m of arr) {
      if (!m || !/WordBoundary/i.test(m.Type || m.type || '')) continue;
      const d = m.Data || m.data || m; const off = +(d.Offset ?? d.offset), dur = +(d.Duration ?? d.duration);
      const txt = (d.text && (d.text.Text ?? d.text.text)) ?? d.Text ?? d.text;
      if (!isFinite(off) || typeof txt !== 'string') continue;
      out.push({ w: txt, t0: off / 1e7, t1: (off + (isFinite(dur) ? dur : 0)) / 1e7 });
    }
  }
  return out;
}

async function edgeOnce(text, voice, rate, pitch, file) {
  const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
  const tts = new MsEdgeTTS();
  try {
    await withTimeout(tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, { wordBoundaryEnabled: true }), 20000, 'Connecting to the voice service');
    const { audioStream, metadataStream } = tts.toStream(text, { rate, pitch });
    const audio = [], meta = [];
    if (metadataStream) metadataStream.on('data', d => meta.push(d)), metadataStream.on('error', () => {});
    await withTimeout(new Promise((res, rej) => { audioStream.on('data', d => audio.push(d)); audioStream.on('error', rej); audioStream.on('close', res); audioStream.on('end', res); }), 40000, 'The voice service');
    const buf = Buffer.concat(audio); if (buf.length < 800) throw new Error('the voice service returned no audio');
    fs.writeFileSync(file, buf);
    return parseBoundaries(meta);
  } finally { try { tts.close(); } catch {} }
}

// Windows built-in voice (offline, no word times)
function sapi(text, file, rate) {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'win32') return reject(new Error('no offline voice on this system'));
    const tf = file + '.txt'; fs.writeFileSync(tf, text, 'utf8');
    const ps = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = ${Math.max(-5, Math.min(5, Math.round(rate || 0)))}; $s.SetOutputToWaveFile('${file.replace(/'/g, "''")}'); $s.Speak([IO.File]::ReadAllText('${tf.replace(/'/g, "''")}')); $s.Dispose()`;
    const c = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true });
    let err = ''; c.stderr.on('data', d => err += d); c.on('error', reject);
    c.on('close', code => { try { fs.unlinkSync(tf); } catch {} code === 0 && fs.existsSync(file) ? resolve([]) : reject(new Error('Windows voice failed ' + err.slice(0, 120))); });
  });
}

// text -> audio file. speed: -50..+50 (%) ; pitch: -50..+50 (Hz-ish %)
// ElevenLabs text-to-speech with character timings (turned into word times).
async function elevenOnce(text, voiceId, speed, file, apiKey) {
  const https = require('https');
  const body = JSON.stringify({ text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.25, use_speaker_boost: true, speed: Math.max(0.7, Math.min(1.2, 1 + speed / 100)) } });
  const raw = await withTimeout(new Promise((res, rej) => {
    const rq = https.request({ hostname: 'api.elevenlabs.io', path: `/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`, method: 'POST', headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } }, r => {
      const c = []; r.on('data', d => c.push(d)); r.on('end', () => { const t = Buffer.concat(c).toString(); if (r.statusCode !== 200) return rej(new Error(`ElevenLabs said ${r.statusCode}: ${t.replace(/\s+/g, ' ').slice(0, 160)}`)); res(t); });
    });
    rq.on('error', rej); rq.write(body); rq.end();
  }), 60000, 'ElevenLabs');
  const j = JSON.parse(raw); if (!j.audio_base64) throw new Error('ElevenLabs returned no audio');
  fs.writeFileSync(file, Buffer.from(j.audio_base64, 'base64'));
  const a = j.alignment || j.normalized_alignment, words = [];
  if (a && Array.isArray(a.characters)) {
    let cur = '', t0 = 0, t1 = 0;
    a.characters.forEach((ch, i) => { if (/\s/.test(ch)) { if (cur) words.push({ w: cur, t0, t1 }); cur = ''; } else { if (!cur) t0 = a.character_start_times_seconds[i]; cur += ch; t1 = a.character_end_times_seconds[i]; } });
    if (cur) words.push({ w: cur, t0, t1 });
  }
  return words;
}

async function speak(text, { voice, speed = 0, pitch = 0, file, log, offline = false }) {
  if (/^el:/.test(voice || '')) {
    if (!keys.eleven.length) { log && log('Voice', 'No ElevenLabs key is set, so a free voice was used instead.', 'warn'); voice = 'en-US-AndrewMultilingualNeural'; }
    else {
      let lastE = null;
      for (let ki = 0; ki < keys.eleven.length; ki++) {
        try { const wb = await elevenOnce(text, voice.slice(3), speed, file, keys.eleven[ki]); if (ki > 0) keys.eleven.unshift(keys.eleven.splice(ki, 1)[0]); return { file, words: wb, engine: 'eleven' }; }
        catch (e) { lastE = e; if (!/\b(401|402|403|429)\b|quota|credit|limit/i.test(String(e.message))) break; log && log('Voice', 'ElevenLabs key ' + (ki + 1) + ' is out of credits or not valid' + (ki + 1 < keys.eleven.length ? ', trying the next key.' : '.'), 'warn'); }
      }
      log && log('Voice', 'ElevenLabs did not work (' + String(lastE && lastE.message).slice(0, 120) + '). A free voice was used instead.', 'warn'); voice = 'en-US-AndrewMultilingualNeural';
    }
  }
  if (/^kk:/.test(voice || '')) {                      // Kokoro: free, offline (the model is downloaded once)
    try { const wf = file.replace(/\.\w+$/, '.wav'); await require('./kokoro.cjs').once(text, voice.slice(3), speed, wf, log); return { file: wf, words: [], engine: 'kokoro' }; }
    catch (e) { log && log('Voice', 'The offline Kokoro voice did not work (' + String(e && e.message).slice(0, 120) + '). A free online voice was used instead.', 'warn'); voice = 'en-US-AndrewMultilingualNeural'; }
  }
  const rate = (speed >= 0 ? '+' : '') + Math.round(speed) + '%', pt = (pitch >= 0 ? '+' : '') + Math.round(pitch) + 'Hz';
  let lastErr = null;
  for (let k = 0; k < (offline ? 0 : 5); k++) {
    checkCancel();
    try { const wb = await edgeOnce(text, k % 2 === 1 ? voice.replace('MultilingualNeural', 'Neural') : voice, rate, pt, file); return { file, words: wb, engine: 'edge' }; }
    catch (e) { lastErr = e; if (k < 4) await sleep(1200 * (k + 1)); }
  }
  try { const w = await sapi(text, file.replace(/\.\w+$/, '.wav'), speed / 10); log && log('Voice', 'Online voices were not reachable (' + String(lastErr && lastErr.message).slice(0, 80) + '); used the Windows voice instead', 'warn'); return { file: file.replace(/\.\w+$/, '.wav'), words: w, engine: 'sapi' }; }
  catch (e2) { throw new Error('Could not make the voice-over. The free online voices need internet (' + String(lastErr && lastErr.message).slice(0, 100) + '). ' + String(e2.message).slice(0, 100)); }
}
// The voices of one ElevenLabs account (premade + the person's own). preview_url is a ready sample, so listening costs no credits.
async function elevenVoices(key) {
  const https = require('https');
  const raw = await withTimeout(new Promise((res, rej) => {
    const rq = https.request({ hostname: 'api.elevenlabs.io', path: '/v1/voices', method: 'GET', headers: { 'xi-api-key': String(key || '').trim() } }, r => {
      const c = []; r.on('data', d => c.push(d)); r.on('end', () => { const t = Buffer.concat(c).toString(); if (r.statusCode !== 200) return rej(new Error('ElevenLabs said ' + r.statusCode)); res(t); });
    });
    rq.on('error', rej); rq.end();
  }), 30000, 'ElevenLabs');
  return (JSON.parse(raw).voices || []).map(v => ({ id: 'el:' + v.voice_id, name: v.name, labels: v.labels || {}, preview: v.preview_url || '', category: v.category || '' }));
}
module.exports = { voices, voiceFor, speak, parseBoundaries, setKeys, elevenVoices };
