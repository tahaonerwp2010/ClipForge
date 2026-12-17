// "Motion Explainer": a script or idea -> a designed motion-graphics video (kinetic type, stats, charts, doodles) with free voice-over.
// The screen stays mounted while hidden so a running job keeps showing its progress when you come back.
import React, { useEffect, useRef, useState } from 'react';
import { Switch } from './common/Switch';
import { ArrowLeft, Clapperboard, Loader2, FolderOpen, Music, Sparkles, X, Copy, Check, RotateCcw, Info } from 'lucide-react';
import { AiService } from '../services/aiService';
import { fileUrl } from '../utils/fileUrl';
import { StoryboardPanel } from './StoryboardPanel';
import { ElevenKeyField, getElevenKey } from './ElevenKeyField';

const card = 'rounded-2xl border border-[#1d3228] bg-[#0b1611] p-4';
const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bef264]/70';
const btn = `px-3.5 min-h-[40px] rounded-xl bg-[#14231c] hover:bg-[#21332a] border border-[#263c32] text-neutral-100 font-bold text-xs cursor-pointer flex items-center gap-2 ${ring}`;
const lab = 'text-[11px] font-bold text-neutral-300 mb-1.5 block';
const field = `w-full min-h-[40px] rounded-lg bg-[#0f1c16] border border-[#1d3228] px-3 py-2 text-xs text-white outline-none focus:border-[#3f9a5a] ${ring}`;

const Seg: React.FC<{ value: string; onChange: (v: string) => void; items: [string, string][] }> = ({ value, onChange, items }) => (
  <div className="flex gap-1.5 flex-wrap" role="radiogroup">{items.map(([v, t]) => (
    <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={`px-3 min-h-[34px] rounded-lg text-[11px] font-bold border cursor-pointer ${ring} ${value === v ? 'bg-[#bef264] text-black border-[#bef264]' : 'bg-[#0f1c16] text-neutral-200 border-[#1d3228] hover:border-[#3f9a5a]'}`}>{t}</button>
  ))}</div>
);
const Toggle: React.FC<{ on: boolean; onChange: (v: boolean) => void; text: string; hint?: string; disabled?: boolean }> = ({ on, onChange, text, hint, disabled }) => (
  <div className="flex items-center gap-3 w-full">
    <Switch on={on && !disabled} onToggle={() => onChange(!on)} label={text} disabled={disabled} />
    <button type="button" disabled={disabled} onClick={() => onChange(!on)} className="text-left min-w-0 cursor-pointer disabled:cursor-not-allowed"><span className="block text-xs font-bold text-neutral-100">{text}</span>{hint && <span className="block text-[10px] text-neutral-500">{hint}</span>}</button>
  </div>
);
const Slider: React.FC<{ value: number; min: number; max: number; step?: number; onChange: (v: number) => void; text: string; fmt?: (v: number) => string }> = ({ value, min, max, step = 1, onChange, text, fmt }) => (
  <label className="block"><span className={lab}>{text}: <span className="text-[#bef264]">{fmt ? fmt(value) : value}</span></span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} className="w-full accent-[#7ddc4a]" /></label>
);
const Color: React.FC<{ value: string; onChange: (v: string) => void; text: string }> = ({ value, onChange, text }) => (
  <label className="flex items-center gap-2 text-[11px] font-bold text-neutral-300"><input type="color" value={value} onChange={e => onChange(e.target.value)} className="w-8 h-8 rounded cursor-pointer bg-transparent border border-[#1d3228]" />{text}</label>
);

const DEFAULTS = { idea: '', script: '', ctaWord: '', handle: '', palette: 'signal', length: 'medium', voice: 'en-US-AndrewMultilingualNeural', speed: 5, musicMood: 'upbeat', musicVol: 12, sfx: 'lots', storyboard: true, fps: 30, size: 1080, endText: '', perChunk: 3, caps: true };
const KEY = 'clipforge_explainer_opts';
const load = () => { try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j) return { ...DEFAULTS, ...j }; } catch { /* storage may be blocked */ } return DEFAULTS; };

export const ExplainerStudio: React.FC<{ visible: boolean; onBack: () => void; onSettings: () => void }> = ({ visible, onBack, onSettings }) => {
  const api = (window as any).electronAPI;
  const [o, setO] = useState<any>(load);
  const [info, setInfo] = useState<any>(null);
  const [mode, setMode] = useState<'idea' | 'script'>('idea');
  const [phase, setPhase] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [prog, setProg] = useState<{ pct: number; msg: string; stage: string }>({ pct: 0, msg: '', stage: '' });
  const [err, setErr] = useState('');
  const [result, setResult] = useState<any>(null);
  const [copied, setCopied] = useState(false);
  const [board, setBoard] = useState<any>(null);
  const set = (k: string, v: any) => setO((p: any) => ({ ...p, [k]: v }));

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* ignore */ } }, [o]);
  useEffect(() => { api?.blockyInfo?.().then(setInfo).catch(() => {}); }, []);
  useEffect(() => api?.onExplainerEvent?.((ev: any) => { if (ev.type === 'progress') setProg({ pct: ev.pct, msg: ev.msg, stage: ev.stage }); else if (ev.type === 'storyboard') setBoard(ev); }), []);

  if (!api?.explainerStart) return <div className={visible ? 'flex-1 p-6 text-sm text-neutral-300' : 'hidden'}>Motion Explainer is available in the desktop app.</div>;

  const start = async () => {
    if (mode === 'script' && !o.script.trim()) { setErr('Paste your script first.'); setPhase('error'); return; }
    const opts = { ...o, script: mode === 'script' ? o.script : '', idea: mode === 'idea' ? o.idea : '' };
    setPhase('running'); setErr(''); setResult(null); setBoard(null); setProg({ pct: 1, msg: 'Starting', stage: 'Writing' });
    const r = await api.explainerStart({ options: opts, gemini: AiService.forJob(), elevenKey: getElevenKey() });
    setBoard(null);
    if (r?.ok) { setResult(r.result); setPhase('done'); } else if (r?.cancelled) { setPhase('idle'); } else { setErr(r?.error || 'Something went wrong.'); setPhase('error'); }
  };
  const cancel = async () => { setBoard(null); await api.storyCancel?.(); };
  const decide = (go: boolean) => { if (go) { setBoard(null); api.blockyDecision?.(true); } else cancel(); };
  const voices: any[] = info?.voices || [];
  const aiOk = (() => { try { return !!AiService.forJob(); } catch { return false; } })();
  const busy = phase === 'running';

  return (
    <main className={visible ? 'flex-1 overflow-y-auto bg-[#030806]' : 'hidden'}>
      <div className="max-w-[920px] mx-auto px-4 md:px-6 pt-14 pb-10">
        <div className="flex items-center gap-3 mb-4">
          <button type="button" onClick={onBack} aria-label="Back" className={`p-2 rounded-lg hover:bg-[#13241b] text-neutral-300 cursor-pointer ${ring}`}><ArrowLeft className="w-5 h-5" /></button>
          <div><h1 className="text-lg font-extrabold text-white flex items-center gap-2"><Clapperboard className="w-5 h-5 text-[#bef264]" />Motion Explainer</h1>
            <p className="text-[11px] text-neutral-400">Turn an idea or script into a designed motion-graphics video: big type, stats, charts, doodles, free voice-over.</p></div>
        </div>

        {busy && (
          <div className={`${card} mb-4`} role="status" aria-live="polite">
            <div className="flex items-center gap-2 text-sm font-bold text-white"><Loader2 className="w-4 h-4 animate-spin text-[#bef264]" />{prog.stage || 'Working'} <span className="text-neutral-400 font-normal text-xs">{prog.msg}</span></div>
            <div className="h-2 rounded-full bg-[#13241b] mt-3 overflow-hidden"><div className="h-full bg-[#7ddc4a] transition-all" style={{ width: `${Math.max(2, prog.pct)}%` }} /></div>
            <div className="flex items-center justify-between mt-3"><span className="text-[11px] text-neutral-400">{prog.pct}% - keep ClipForge open. You can leave this page; it keeps running.</span>
              <button type="button" className={btn} onClick={cancel}><X className="w-4 h-4" />Cancel</button></div>
          </div>
        )}
        {busy && board && <StoryboardPanel board={board} onGo={() => decide(true)} onCancel={() => decide(false)} />}
        {phase === 'error' && <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 mb-4 text-xs text-red-200 whitespace-pre-wrap" role="alert">{err}{!aiOk && <button className="underline ml-2" onClick={onSettings}>Open Settings</button>}</div>}

        {phase === 'done' && result && (
          <div className={`${card} mb-4 grid sm:grid-cols-[260px_1fr] gap-4`}>
            <video src={fileUrl(result.video)} controls className="w-full rounded-xl bg-black aspect-[9/16]" />
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-white">{result.title}</h2>
              <p className="text-[11px] text-neutral-400 mt-0.5">{Math.round(result.duration)} s - {result.shots} scenes</p>
              <p className="text-xs text-neutral-200 mt-3 whitespace-pre-wrap">{result.caption}</p>
              <div className="flex gap-2 flex-wrap mt-4">
                <button className={btn} onClick={() => api.openFolder?.(result.outDir)}><FolderOpen className="w-4 h-4" />Open folder</button>
                <button className={btn} onClick={() => { try { navigator.clipboard.writeText(`${result.title}\n\n${result.caption}`); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ } }}>{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}Copy title + caption</button>
                <button className={btn} onClick={() => { setPhase('idle'); setResult(null); }}><RotateCcw className="w-4 h-4" />Make another</button>
              </div>
              <p className="text-[10px] text-neutral-500 mt-3 break-all">{result.outDir}</p>
            </div>
          </div>
        )}

        <div className={card}>
          <Seg value={mode} onChange={v => setMode(v as any)} items={[['idea', 'I have an idea'], ['script', 'I have a script']]} />
          {mode === 'idea'
            ? <textarea aria-label="Topic" rows={3} value={o.idea} onChange={e => set('idea', e.target.value)} placeholder="e.g. 3 habits that make your short videos go viral (leave empty and the AI picks a topic)" className={`${field} mt-3`} disabled={busy} />
            : <textarea aria-label="Script" rows={6} value={o.script} onChange={e => set('script', e.target.value)} placeholder="Paste your script. The AI splits it into scenes and keeps your meaning." className={`${field} mt-3`} disabled={busy} />}
          <div className="grid sm:grid-cols-2 gap-3 mt-3">
            <div><label className={lab} htmlFor="ex-cta">Call-to-action word (optional)</label><input id="ex-cta" className={field} value={o.ctaWord} onChange={e => set('ctaWord', e.target.value.slice(0, 14))} placeholder="GUIDE" /></div>
            <div><label className={lab} htmlFor="ex-handle">@name on screen (optional)</label><input id="ex-handle" className={field} value={o.handle} onChange={e => set('handle', e.target.value.replace(/\s+/g, ''))} placeholder="yourname" /></div>
          </div>
          <div className="flex items-center gap-3 mt-3 flex-wrap">
            <button type="button" onClick={start} disabled={busy} className={`px-6 min-h-[44px] rounded-xl font-extrabold text-sm flex items-center gap-2 ${ring} ${busy ? 'bg-[#13241b] text-neutral-500 cursor-not-allowed' : 'bg-[#bef264] hover:bg-[#a3e635] text-black cursor-pointer'}`}><Sparkles className="w-4 h-4" />Make my video</button>
            {!aiOk && <span className="text-[11px] text-amber-300">Needs the free Gemini key (Settings).</span>}
          </div>
          <p className="text-[10px] text-neutral-500 mt-2 flex items-start gap-1.5"><Info className="w-3 h-3 mt-0.5 shrink-0" />Free voices use Microsoft's online voices, so you need internet. Numbers are only used if they are in your text.</p>
        </div>

        <div className={`${card} space-y-4 mt-4`}>
          <div><span className={lab}>Colour style</span><Seg value={o.palette} onChange={v => set('palette', v)} items={[['signal', 'Signal (dark + orange)'], ['ice', 'Ice (dark + blue)'], ['mint', 'Mint (dark + green)'], ['paper', 'Paper (light)']]} /></div>
          <div><span className={lab}>Length</span><Seg value={o.length} onChange={v => set('length', v)} items={[['short', 'Short (~20 s)'], ['medium', 'Medium (~35 s)'], ['long', 'Long (~55 s)']]} /></div>
          <div><label className={lab} htmlFor="ex-voice">Voice</label>
            <select id="ex-voice" className={field} value={o.voice} onChange={e => set('voice', e.target.value)}>{voices.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}{!voices.length && <option value={o.voice}>{o.voice}</option>}</select>
            <p className="text-[10px] text-neutral-500 mt-1">The script is written in the language of this voice.</p><ElevenKeyField voice={o.voice} /></div>
          <Slider text="Speaking speed" value={o.speed} min={-20} max={30} step={5} onChange={v => set('speed', v)} fmt={v => (v > 0 ? '+' : '') + v + '%'} />
          <div><span className={lab}>Free background music (made by ClipForge)</span><Seg value={o.musicMood} onChange={v => set('musicMood', v)} items={[['none', 'None'], ['calm', 'Calm'], ['tense', 'Tense'], ['upbeat', 'Upbeat'], ['funny', 'Funny']]} /></div>
          {o.musicMood !== 'none' && <Slider text="Music volume" value={o.musicVol} min={4} max={40} onChange={v => set('musicVol', v)} fmt={v => v + '%'} />}
          <div><span className={lab}>Sound effects</span><Seg value={o.sfx} onChange={v => set('sfx', v)} items={[['none', 'None'], ['some', 'Some'], ['lots', 'Lots']]} /></div>
          <Toggle on={o.caps} onChange={v => set('caps', v)} text="Word-by-word captions" />
          {o.caps && <Slider text="Words per caption" value={o.perChunk} min={1} max={5} onChange={v => set('perChunk', v)} />}
          <div className="grid sm:grid-cols-2 gap-3">
            <div><span className={lab}>Smoothness</span><Seg value={String(o.fps)} onChange={v => set('fps', +v)} items={[['24', '24 fps (faster)'], ['30', '30 fps (smooth)']]} /></div>
            <div><span className={lab}>Size</span><Seg value={String(o.size)} onChange={v => set('size', +v)} items={[['720', '720p (fast)'], ['1080', '1080p HD'], ['2160', '4K (slow, big file)']]} /></div>
          </div>
          <div><label className={lab} htmlFor="ex-end">End card text (optional)</label><input id="ex-end" className={field} value={o.endText} onChange={e => set('endText', e.target.value.slice(0, 28))} placeholder="FOLLOW FOR MORE" /></div>
          <Toggle on={o.storyboard} onChange={v => set('storyboard', v)} text="Show a storyboard to approve before the video renders" />
        </div>
      </div>
    </main>
  );
};
