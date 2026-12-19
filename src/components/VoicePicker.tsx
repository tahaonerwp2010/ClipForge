// A voice dropdown you can search, with a play button on every voice (plays a short demo sentence).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Play, Square, Loader2, Search, KeyRound } from 'lucide-react';
import { fileUrl } from '../utils/fileUrl';
import { getElevenKeys, loadElevenVoices, ElevenVoice } from '../services/elevenKeys';

export interface VoiceInfo { id: string; label: string; gender?: string; lang?: string; needsKey?: string }
const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bef264]/70';
const LANG: Record<string, string> = { en: 'English', hi: 'Hindi', ur: 'Urdu', es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese', ar: 'Arabic', tr: 'Turkish', id: 'Indonesian' };

/** one shared player so only one voice talks at a time */
let audio: HTMLAudioElement | null = null;
export const useVoicePlayer = () => {
  const [playing, setPlaying] = useState(''); const [loading, setLoading] = useState(''); const [err, setErr] = useState('');
  useEffect(() => () => { try { audio?.pause(); } catch { /* ignore */ } }, []);
  const stop = () => { try { audio?.pause(); } catch { /* ignore */ } setPlaying(''); };
  const play = async (id: string, preview?: string) => {
    if (playing === id) { stop(); return; }
    stop(); setErr(''); setLoading(id);
    try {
      let url = preview || '';
      if (!url) { const r = await (window as any).electronAPI?.voicePreview?.(id); if (!r?.ok) throw new Error(r?.error || 'Could not make the demo'); url = fileUrl(r.file); }
      audio = new Audio(url); audio.onended = () => setPlaying(''); audio.onerror = () => { setPlaying(''); setErr('Could not play this demo.'); };
      await audio.play(); setPlaying(id);
    } catch (e: any) { setErr(String(e?.message || e).slice(0, 120)); setPlaying(''); }
    setLoading('');
  };
  return { playing, loading, err, play, stop };
};

export interface Row { id: string; name: string; sub: string; group: string; preview?: string; needsKey?: boolean; rank?: number }
/** merge the app's voice list with the ElevenLabs account voices (if keys are saved) into grouped, ranked rows */
export const useVoiceRows = (voices: VoiceInfo[]) => {
  const [acct, setAcct] = useState<ElevenVoice[]>([]); const [nKeys, setNKeys] = useState(getElevenKeys().length);
  useEffect(() => {
    let live = true;
    const go = () => { setNKeys(getElevenKeys().length); loadElevenVoices().then(v => { if (live) setAcct(v); }); };
    go(); window.addEventListener('clipforge-eleven-keys', go);
    return () => { live = false; window.removeEventListener('clipforge-eleven-keys', go); };
  }, []);
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    if (acct.length) {
      acct.slice().sort((a, b) => (a.category === 'premade' ? 1 : 0) - (b.category === 'premade' ? 1 : 0)).forEach(v => out.push({ id: v.id, name: v.name, sub: [v.labels?.gender, v.labels?.accent, v.labels?.descriptive || v.labels?.use_case].filter(Boolean).join(' - '), group: 'ElevenLabs (your account)', preview: v.preview }));
    } else voices.filter(v => v.id.startsWith('el:')).forEach(v => out.push({ id: v.id, name: v.label.replace(/ \(ElevenLabs.*$/, ''), sub: nKeys ? '' : 'add your free key in Settings to hear it', group: 'ElevenLabs (needs your free key)', needsKey: !nKeys }));
    let rank = 0;
    voices.filter(v => !v.id.startsWith('el:')).forEach(v => {
      const lang = v.lang || 'en', [nm, ...rest] = v.label.split(' · ');
      out.push({ id: v.id, name: nm, sub: rest.join(' · '), group: lang === 'en' ? 'Free voices - best to worst' : 'Free voices - ' + (LANG[lang] || lang), rank: lang === 'en' ? ++rank : undefined });
    });
    return out;
  }, [voices, acct, nKeys]);
  return { rows, nKeys };
};

export const VoicePicker: React.FC<{ value: string; onChange: (v: string) => void; voices: VoiceInfo[]; id?: string }> = ({ value, onChange, voices, id }) => {
  const { rows, nKeys } = useVoiceRows(voices); const pl = useVoicePlayer();
  const [open, setOpen] = useState(false); const [q, setQ] = useState(''); const box = useRef<HTMLDivElement>(null);
  const cur = rows.find(r => r.id === value) || (voices.find(v => v.id === value) && { id: value, name: voices.find(v => v.id === value)!.label.split(' · ')[0], sub: '', group: '' }) || { id: value, name: value, sub: '', group: '' };
  useEffect(() => {
    if (!open) { pl.stop(); return; }
    const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const f = q.trim().toLowerCase();
  const shown = rows.filter(r => !f || (r.name + ' ' + r.sub + ' ' + r.group).toLowerCase().includes(f));
  const groups: string[] = []; shown.forEach(r => { if (!groups.includes(r.group)) groups.push(r.group); });
  const pick = (r: Row) => { if (r.needsKey) return; onChange(r.id); setOpen(false); setQ(''); };
  return (
    <div className="relative" ref={box}>
      <button type="button" id={id} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(o => !o)} className={`w-full min-h-[40px] rounded-lg bg-[#0f1c16] border border-[#1d3228] px-3 py-2 text-xs text-white text-left flex items-center gap-2 cursor-pointer hover:border-[#3f9a5a] ${ring}`}>
        <span className="font-bold truncate">{cur.name}</span>{cur.sub && <span className="text-neutral-400 truncate hidden sm:inline">{cur.sub}</span>}
        <ChevronDown className={`w-4 h-4 ml-auto shrink-0 text-neutral-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute z-40 mt-1 w-full rounded-xl border border-[#263c32] bg-[#0b1611] shadow-2xl shadow-black/60" onKeyDown={e => { if (e.key === 'Escape') setOpen(false); if (e.key === 'Enter' && shown[0]) { e.preventDefault(); pick(shown[0]); } }}>
          <div className="p-2 border-b border-[#1d3228] relative"><Search className="w-3.5 h-3.5 text-neutral-500 absolute left-4 top-1/2 -translate-y-1/2" />
            <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search voices (name, accent, language)" aria-label="Search voices" className={`w-full min-h-[34px] rounded-lg bg-[#0f1c16] border border-[#1d3228] pl-8 pr-2 text-xs text-white outline-none focus:border-[#3f9a5a] ${ring}`} /></div>
          <div className="max-h-[320px] overflow-y-auto py-1" role="listbox" aria-label="Voices">
            {!shown.length && <p className="px-3 py-4 text-xs text-neutral-400">No voice matches "{q}".</p>}
            {groups.map(g => (<div key={g}>
              <div className="px-3 pt-2 pb-1 text-[10px] font-extrabold uppercase tracking-wide text-[#8fd0a4]">{g}</div>
              {shown.filter(r => r.group === g).map(r => (
                <div key={r.id} role="option" aria-selected={r.id === value} className={`flex items-center gap-2 px-2 mx-1 rounded-lg ${r.id === value ? 'bg-[#14231c]' : 'hover:bg-[#101d17]'}`}>
                  <button type="button" onClick={() => pick(r)} disabled={r.needsKey} className={`flex-1 min-w-0 text-left py-2 px-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${ring} rounded`}>
                    <span className="text-xs font-bold text-neutral-100">{r.rank ? <span className="text-neutral-500 font-normal mr-1.5">{r.rank}.</span> : null}{r.name}</span>
                    {r.sub && <span className="block text-[10px] text-neutral-400 truncate">{r.sub}</span>}
                  </button>
                  {r.needsKey ? <KeyRound className="w-4 h-4 text-neutral-600" aria-label="Needs a key" /> :
                    <button type="button" aria-label={`${pl.playing === r.id ? 'Stop' : 'Play'} demo of ${r.name}`} onClick={() => pl.play(r.id, r.preview)} className={`w-8 h-8 rounded-full bg-[#14231c] hover:bg-[#21332a] flex items-center justify-center text-[#bef264] cursor-pointer shrink-0 ${ring}`}>
                      {pl.loading === r.id ? <Loader2 className="w-4 h-4 animate-spin" /> : pl.playing === r.id ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}</button>}
                </div>))}
            </div>))}
          </div>
          {(pl.err || (!nKeys && rows.some(r => r.needsKey))) && <p className="px-3 py-2 border-t border-[#1d3228] text-[10px] text-amber-300">{pl.err || 'ElevenLabs voices need your free key: Settings > Voices.'}</p>}
        </div>)}
    </div>
  );
};
