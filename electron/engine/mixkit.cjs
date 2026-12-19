// Audio mix used by the animated-story modes: voice on top, music and effects ducked under it, levelled to about -14 LUFS.
// Inputs are referred to by their ffmpeg input index. Returns a filter_complex fragment that ends with the label [aout].
const AF = 'aformat=sample_rates=44100:channel_layouts=stereo';
function mixFilter({ total, voiceIdx, musicIdx = null, musicVol = 14, sfx = [] }) {
  const nSplit = 1 + (musicIdx != null ? 1 : 0) + (sfx.length ? 1 : 0);   // an unused split output makes ffmpeg fail
  const outs = ['[vo]'].concat(musicIdx != null ? ['[vok]'] : [], sfx.length ? ['[vok2]'] : []);
  let f = `[${voiceIdx}:a]${AF},apad=whole_dur=${total}[vo0];[vo0]${nSplit > 1 ? 'asplit=' + nSplit : 'anull'}${outs.join('')}`;
  const bus = [];
  if (musicIdx != null) {
    f += `;[${musicIdx}:a]${AF},atrim=0:${total},asetpts=N/SR/TB,volume=${(musicVol / 100).toFixed(3)},afade=t=in:st=0:d=1,afade=t=out:st=${Math.max(0, total - 1.5).toFixed(2)}:d=1.5[mus0];[mus0][vok]sidechaincompress=threshold=0.02:ratio=8:attack=15:release=400[mus]`;
    bus.push('[mus]');
  }
  if (sfx.length) {
    const labs = sfx.map((s, k) => { const ms = Math.max(0, Math.round(s.t * 1000)); f += `;[${s.idx}:a]${AF},adelay=${ms}|${ms},volume=${(Math.pow(10, (s.gain || 0) / 20) * 0.6).toFixed(3)}[x${k}]`; return `[x${k}]`; });
    f += `;${labs.join('')}amix=inputs=${labs.length}:duration=longest:dropout_transition=0,volume=${labs.length}[sfb];[sfb][vok2]sidechaincompress=threshold=0.03:ratio=5:attack=12:release=260[sfd]`;
    bus.push('[sfd]');
  }
  f += `;[vo]${bus.length ? bus.join('') : ''}amix=inputs=${1 + bus.length}:duration=first:dropout_transition=0,volume=${1 + bus.length},loudnorm=I=-14:TP=-1.5:LRA=11,alimiter=limit=0.95[aout]`;
  return f;
}
module.exports = { mixFilter };
