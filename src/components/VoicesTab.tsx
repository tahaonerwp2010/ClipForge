// Settings > Voices: ElevenLabs keys (as many as you like) + every voice with a play button.
import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Plus, Trash2, Play, Square, Loader2, Search, CheckCircle2, AlertTriangle } from 'lucide-react';
import { getElevenKeys, setElevenKeys } from '../services/elevenKeys';
import { useVoicePlayer, useVoiceRows, VoiceInfo, Row } from './VoicePicker';

const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bef264]/70';
const Card: React.FC<{ title: string; hint?: string; children: React.ReactNode }> = ({ title, hint, children }) => (
  <div className="p-5 rounded-2xl bg-[#101d17] border border-[#20322a] space-y-3"><div><h2 className="text-sm font-bold text-white">{title}</h2>{hint && <p className="text-xs text-neutral-400 mt-1">{hint}</p>}</div>{children}</div>
);
const mask = (k: string) => k.slice(0, 4) + '...' + k.slice(-4);

const KeyList: React.FC = () => {
  const [keys, setKeys] = useState(getElevenKeys); const [v, setV] = useState(''); const [show, setShow] = useState(false);
  const [state, setState] = useState<Record<string, 'ok' | 'bad' | 'wait'>>({});
  const save = (k: string[]) => { setKeys(k); setElevenKeys(k); };
  const check = async (k: string) => { setState(s => ({ ...s, [k]: 'wait' })); const r = await (window as any).electronAPI?.elevenVoices?.(k); setState(s => ({ ...s, [k]: r?.ok ? 'ok' : 'bad' })); };
  const add = () => { const parts = v.split(/[\s,;]+/).map(x => x.trim()).filter(x => x.length > 8); if (!parts.length) return; const next = Array.from(new Set([...keys, ...parts])); save(next); setV(''); parts.forEach(check); };
  return (
    <Card title="ElevenLabs keys" hint="Add as many free keys as you like. When one runs out of credits ClipForge uses the next one. Keys stay on this computer.">
      <div className="flex gap-2">
        <input type={show ? 'text' : 'password'} autoComplete="off" value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); }} placeholder="Paste a key (you can paste several)" aria-label="ElevenLabs key" className={`flex-1 min-h-[40px] rounded-lg bg-[#0f1c16] border border-[#1d3228] px-3 text-xs text-white outline-none focus:border-[#3f9a5a] ${ring}`} />
        <button type="button" aria-label={show ? 'Hide key' : 'Show key'} onClick={() => setShow(s => !s)} className={`w-10 rounded-lg bg-[#14231c] hover:bg-[#21332a] text-neutral-300 flex items-center justify-center cursor-pointer ${ring}`}>{show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
        <button type="button" onClick={add} disabled={!v.trim()} className={`px-4 min-h-[40px] rounded-lg bg-[#bef264] text-black font-extrabold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${ring}`}><Plus className="w-4 h-4" />Add</button>
      </div>
      {keys.length === 0 && <p className="text-[11px] text-neutral-500">No key yet. A free account at elevenlabs.io gives about 10 minutes of voice a month.</p>}
      {keys.map((k, i) => (
        <div key={k} className="flex items-center gap-2 rounded-lg bg-[#0b1611] border border-[#1d3228] px-3 py-2">
          <span className="text-xs text-neutral-300 font-mono">{i + 1}. {mask(k)}</span>
          {state[k] === 'wait' && <Loader2 className="w-3.5 h-3.5 animate-spin text-neutral-400" />}
          {state[k] === 'ok' && <span className="text-[11px] text-[#8fd0a4] flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" />works</span>}
          {state[k] === 'bad' && <span className="text-[11px] text-red-300 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" />not accepted</span>}
          <button type="button" onClick={() => check(k)} className={`ml-auto text-[11px] text-neutral-300 underline cursor-pointer ${ring}`}>Test</button>
          <button type="button" aria-label="Remove key" onClick={() => save(keys.filter(x => x !== k))} className={`p-1.5 text-neutral-400 hover:text-red-300 cursor-pointer ${ring}`}><Trash2 className="w-4 h-4" /></button>
        </div>))}
    </Card>
  );
};

const VoiceList: React.FC<{ rows: Row[]; empty: string }> = ({ rows, empty }) => {
  const pl = useVoicePlayer(); const [q, setQ] = useState('');
  const f = q.trim().toLowerCase(); const shown = rows.filter(r => !f || (r.name + ' ' + r.sub).toLowerCase().includes(f));
  return (<>
    <div className="relative"><Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search voices" aria-label="Search voices" className={`w-full min-h-[38px] rounded-lg bg-[#0f1c16] border border-[#1d3228] pl-8 pr-2 text-xs text-white outline-none focus:border-[#3f9a5a] ${ring}`} /></div>
    {!rows.length && <p className="text-[11px] text-neutral-500">{empty}</p>}
    <div className="max-h-[360px] overflow-y-auto space-y-1 pr-1">
      {shown.map(r => (
        <div key={r.id} className="flex items-center gap-3 rounded-lg bg-[#0b1611] border border-[#1d3228] px-3 py-2">
          {r.rank ? <span className="w-6 text-[11px] text-neutral-500 text-right shrink-0">{r.rank}</span> : null}
          <div className="min-w-0 flex-1"><div className="text-xs font-bold text-neutral-100 truncate">{r.name}</div>{r.sub && <div className="text-[10px] text-neutral-400 truncate">{r.sub}</div>}</div>
          <button type="button" aria-label={`${pl.playing === r.id ? 'Stop' : 'Play'} demo of ${r.name}`} onClick={() => pl.play(r.id, r.preview)} className={`w-9 h-9 rounded-full bg-[#14231c] hover:bg-[#21332a] flex items-center justify-center text-[#bef264] cursor-pointer shrink-0 ${ring}`}>
            {pl.loading === r.id ? <Loader2 className="w-4 h-4 animate-spin" /> : pl.playing === r.id ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}</button>
        </div>))}
      {rows.length > 0 && !shown.length && <p className="text-[11px] text-neutral-500 px-1">No voice matches "{q}".</p>}
    </div>
    {pl.err && <p className="text-[11px] text-amber-300">{pl.err}</p>}
  </>);
};

export const VoicesTab: React.FC = () => {
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  useEffect(() => { (window as any).electronAPI?.blockyInfo?.().then((i: any) => setVoices(i?.voices || [])).catch(() => {}); }, []);
  const { rows, nKeys } = useVoiceRows(voices);
  const eleven = rows.filter(r => r.group.startsWith('ElevenLabs') && !r.needsKey);
  const free = rows.filter(r => r.group.startsWith('Free voices'));
  return (
    <div className="space-y-5">
      <KeyList />
      <Card title="ElevenLabs voices" hint="Press play to hear a sample. Samples are free and do not use your credits."><VoiceList rows={eleven} empty={nKeys ? 'Loading your voices...' : 'Add a key above to see the ElevenLabs voices.'} /></Card>
      <Card title="Free voices (best to worst)" hint="No key needed. They use Microsoft's online voices, so you need internet. Press play to hear a demo sentence."><VoiceList rows={free} empty="Loading voices..." /></Card>
    </div>
  );
};
