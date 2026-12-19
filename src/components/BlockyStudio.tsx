// "Blocky Story": type an idea -> a Roblox-style animated short (blocky 3D characters, free voices, captions, sound).
// The screen stays mounted while hidden so a running job keeps showing its progress when you come back.
import React, { useEffect, useRef, useState } from 'react';
import { Switch } from './common/Switch';
import { ArrowLeft, Blocks, Loader2, FolderOpen, Music, Sparkles, X, Copy, Check, RotateCcw, Info, Download, RefreshCw, CheckCircle2, AlertTriangle, Zap, Film } from 'lucide-react';
import { AiService } from '../services/aiService';
import { fileUrl } from '../utils/fileUrl';
import { StoryboardPanel } from './StoryboardPanel';
import { ElevenKeyField, getElevenKey } from './ElevenKeyField';
import { VoicePicker } from './VoicePicker';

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

const DEFAULTS = {
  idea: '', kind: 'auto', teller: 'narrator', ending: 'auto', firstWords: '', follow: true, skipCommon: true, length: 'medium',
  voice: 'en-US-AndrewMultilingualNeural', charVoices: true, speed: 0, musicVol: 14, sfx: 'some', musicMood: 'none', storyboard: true,
  time: 'auto', place: 'auto', mood: 'clean', crowd: 2, main: 'auto',
  wordsPerShot: 7, closeUps: true, shake: 0.5, zoom: 0.5,
  engine: 'fast', blenderQuality: 'good',
  fps: 30, size: 720, handle: '', end: true, endText: 'THE END', endSub: '',
  caps: { show: true, size: 100, normal: '#ffffff', key: '#ffd23f', shock: '#ff3b3b', outline: 9, upper: true, pop: true, bottomPct: 30, font: 'Lilita One', perChunk: 2 },
};
const KEY = 'clipforge_blocky_opts';
const load = () => { try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j) return { ...DEFAULTS, ...j, caps: { ...DEFAULTS.caps, ...(j.caps || {}) } }; } catch { /* storage may be blocked */ } return DEFAULTS; };


const BlenderCard: React.FC<{ o: any; set: (k: string, v: any) => void; api: any }> = ({ o, set, api }) => {
  const [st, setSt] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const detect = async () => { setBusy(true); try { setSt(await api?.blenderDetect?.()); } catch { setSt({ found: false, ok: false }); } setBusy(false); };
  useEffect(() => { if (o.engine === 'blender' && !st) detect(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [o.engine]);
  const pick = async () => { const r = await api?.blenderPick?.(); if (r) setSt(r); };
  const eng = (id: string, title: string, sub: string, Icon: any) => (
    <button type="button" onClick={() => set('engine', id)} aria-pressed={o.engine === id} className={`text-left p-3.5 rounded-2xl border cursor-pointer flex gap-3 items-start transition ${ring} ${o.engine === id ? 'bg-[#16301f] border-emerald-500/70' : 'bg-[#101a15] border-[#263c32] hover:bg-[#14231c]'}`}>
      <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${o.engine === id ? 'text-emerald-300' : 'text-neutral-400'}`} />
      <span><span className="block text-sm font-extrabold text-neutral-100">{title}</span><span className="block text-[11px] text-neutral-400 mt-0.5 leading-snug">{sub}</span></span>
    </button>
  );
  return (
    <div className="space-y-3">
      <span className={lab}>Render engine</span>
      <div className="grid sm:grid-cols-2 gap-3">
        {eng('fast', 'Fast (built-in 3D)', 'Ready in a few minutes. No extra program needed.', Zap)}
        {eng('blender', 'Studio quality (Blender)', 'Real Roblox-style look: soft shadows, detailed faces, body animation. Slow: about 1 hour for a 90 second video.', Film)}
      </div>
      {o.engine === 'blender' && (
        <div className="rounded-2xl border border-[#263c32] bg-[#0e1813] p-3.5 space-y-3">
          {busy && !st && <div className="flex items-center gap-2 text-xs text-neutral-300"><Loader2 className="w-4 h-4 animate-spin" />Looking for Blender on this computer...</div>}
          {st?.ok && <div className="flex items-center gap-2 text-xs text-emerald-300 font-bold"><CheckCircle2 className="w-4 h-4" />Blender {st.version} found and ready.</div>}
          {st && !st.ok && (
            <div className="space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-amber-300 font-bold"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />{st.tooOld ? `Your Blender (${st.version}) is too old. Install Blender ${st.minVersion} or newer.` : 'Blender is not installed on this computer.'}</div>
              <p className="text-[11px] text-neutral-400 leading-snug">Blender is free. Press Download, install it (keep the default folder), then come back and press "I installed it, check again".</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={`${btn} !bg-emerald-600 hover:!bg-emerald-500 !border-emerald-500`} onClick={() => api?.blenderOpenDownload?.()}><Download className="w-4 h-4" />Download Blender (free)</button>
                <button type="button" className={btn} onClick={detect} disabled={busy}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}I installed it, check again</button>
                <button type="button" className={btn} onClick={pick}><FolderOpen className="w-4 h-4" />Choose blender.exe myself</button>
              </div>
            </div>
          )}
          {st?.ok && <div className="flex gap-2 flex-wrap"><button type="button" className={btn} onClick={detect} disabled={busy}><RefreshCw className="w-4 h-4" />Check again</button></div>}
          <div><span className={lab}>Picture quality</span><Seg value={o.blenderQuality} onChange={v => set('blenderQuality', v)} items={[['draft', 'Draft (fastest)'], ['good', 'Good (recommended)'], ['best', 'Best (slowest)']]} /></div>
          <p className="text-[11px] text-neutral-500 leading-snug">The video length follows your script and voice. You can keep working in other tabs while it renders. Close other heavy programs for a faster render.</p>
        </div>
      )}
    </div>
  );
};

export const BlockyStudio: React.FC<{ visible: boolean; onBack: () => void; onSettings: () => void }> = ({ visible, onBack, onSettings }) => {
  const api = (window as any).electronAPI;
  const [o, setO] = useState<any>(load);
  const [tab, setTab] = useState<'story' | 'voice' | 'look' | 'captions' | 'camera' | 'video'>('story');
  const [info, setInfo] = useState<any>(null);
  const [music, setMusic] = useState<{ path: string; name: string } | null>(null);
  const [phase, setPhase] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [prog, setProg] = useState<{ pct: number; msg: string; stage: string }>({ pct: 0, msg: '', stage: '' });
  const [err, setErr] = useState('');
  const [result, setResult] = useState<any>(null);
  const [copied, setCopied] = useState(false);
  const [board, setBoard] = useState<any>(null);
  const set = (k: string, v: any) => setO((p: any) => ({ ...p, [k]: v }));
  const setCap = (k: string, v: any) => setO((p: any) => ({ ...p, caps: { ...p.caps, [k]: v } }));
  const phaseRef = useRef(phase); phaseRef.current = phase;

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* ignore */ } }, [o]);
  useEffect(() => { api?.blockyInfo?.().then(setInfo).catch(() => {}); }, []);
  useEffect(() => api?.onBlockyEvent?.((ev: any) => { if (ev.type === 'progress') setProg({ pct: ev.pct, msg: ev.msg, stage: ev.stage }); else if (ev.type === 'storyboard') setBoard(ev); }), []);

  if (!api?.blockyStart) return <div className={visible ? 'flex-1 p-6 text-sm text-neutral-300' : 'hidden'}>Blocky Story is available in the desktop app.</div>;

  const start = async () => {
    if (!o.idea.trim() && !window.confirm('No idea typed - the AI will invent a story for you. Continue?')) return;
    setPhase('running'); setErr(''); setResult(null); setBoard(null); setProg({ pct: 1, msg: 'Starting', stage: 'Writing' });
    const r = await api.blockyStart({ options: o, musicPath: music?.path || null, gemini: AiService.forJob(), elevenKey: getElevenKey() });
    setBoard(null);
    if (r?.ok) { setResult(r.result); setPhase('done'); } else if (r?.cancelled) { setPhase('idle'); } else { setErr(r?.error || 'Something went wrong.'); setPhase('error'); }
  };
  const cancel = async () => { setBoard(null); await api.storyCancel?.(); };
  const decide = (go: boolean) => { setBoard(null); if (go) api.blockyDecision?.(true); else cancel(); };
  const voices: any[] = info?.voices || [];
  const tabs: [typeof tab, string][] = [['story', 'Story'], ['voice', 'Voice & sound'], ['look', 'Look & cast'], ['captions', 'Captions'], ['camera', 'Camera'], ['video', 'Video file']];
  const aiOk = (() => { try { return !!AiService.forJob(); } catch { return false; } })();

  return (
    <main className={visible ? 'flex-1 overflow-y-auto bg-[#030806]' : 'hidden'}>
      <div className="max-w-[920px] mx-auto px-4 md:px-6 pt-14 pb-10">
        <div className="flex items-center gap-3 mb-4">
          <button type="button" onClick={onBack} aria-label="Back" className={`p-2 rounded-lg hover:bg-[#13241b] text-neutral-300 cursor-pointer ${ring}`}><ArrowLeft className="w-5 h-5" /></button>
          <div><h1 className="text-lg font-extrabold text-white flex items-center gap-2"><Blocks className="w-5 h-5 text-[#bef264]" />Blocky Story</h1>
            <p className="text-[11px] text-neutral-400">Type an idea. Get a Roblox-style animated short with voice, captions and sound.</p></div>
        </div>

        {phase === 'running' && (
          <div className={`${card} mb-4`} role="status" aria-live="polite">
            <div className="flex items-center gap-2 text-sm font-bold text-white"><Loader2 className="w-4 h-4 animate-spin text-[#bef264]" />{prog.stage || 'Working'} <span className="text-neutral-400 font-normal text-xs">{prog.msg}</span></div>
            <div className="h-2 rounded-full bg-[#13241b] mt-3 overflow-hidden"><div className="h-full bg-[#7ddc4a] transition-all" style={{ width: `${Math.max(2, prog.pct)}%` }} /></div>
            <div className="flex items-center justify-between mt-3"><span className="text-[11px] text-neutral-400">{prog.pct}% - keep ClipForge open. You can leave this page; it keeps running.</span>
              <button type="button" className={btn} onClick={cancel}><X className="w-4 h-4" />Cancel</button></div>
          </div>
        )}
        {phase === 'running' && board && <StoryboardPanel board={board} onGo={() => decide(true)} onCancel={() => decide(false)} />}
        {phase === 'error' && <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 mb-4 text-xs text-red-200 whitespace-pre-wrap" role="alert">{err}{!aiOk && <button className="underline ml-2" onClick={onSettings}>Open Settings</button>}</div>}

        {phase === 'done' && result && (
          <div className={`${card} mb-4 grid sm:grid-cols-[260px_1fr] gap-4`}>
            <video src={fileUrl(result.video)} controls className="w-full rounded-xl bg-black aspect-[9/16]" />
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-white">{result.title}</h2>
              <p className="text-[11px] text-neutral-400 mt-0.5">{Math.round(result.duration)} s - {result.shots} shots</p>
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
          <label className={lab} htmlFor="bk-idea">Your story idea</label>
          <textarea id="bk-idea" rows={3} value={o.idea} onChange={e => set('idea', e.target.value)} placeholder="e.g. A boy finds a door in his school that was never there before... (leave empty and the AI invents one). Paste a full script and the video is exactly as long as your script." className={field} disabled={phase === 'running'} />
          <div className="flex items-center gap-3 mt-3 flex-wrap">
            <button type="button" onClick={start} disabled={phase === 'running'} className={`px-6 min-h-[44px] rounded-xl font-extrabold text-sm flex items-center gap-2 ${ring} ${phase === 'running' ? 'bg-[#13241b] text-neutral-500 cursor-not-allowed' : 'bg-[#bef264] hover:bg-[#a3e635] text-black cursor-pointer'}`}><Sparkles className="w-4 h-4" />Make my story</button>
            {!aiOk && <span className="text-[11px] text-amber-300">Needs the free Gemini key (Settings).</span>}
          </div>
          <p className="text-[10px] text-neutral-500 mt-2 flex items-start gap-1.5"><Info className="w-3 h-3 mt-0.5 shrink-0" />Free voices use Microsoft's online voices, so you need internet. Characters are ClipForge's own blocky designs (Roblox-style, not Roblox).</p>
        </div>

        <div className="flex gap-1.5 flex-wrap mt-4 mb-3" role="tablist">{tabs.map(([id, t]) => (
          <button key={id} role="tab" aria-selected={tab === id} type="button" onClick={() => setTab(id)} className={`px-3.5 min-h-[36px] rounded-lg text-xs font-bold cursor-pointer border ${ring} ${tab === id ? 'bg-[#14231c] text-[#bef264] border-[#3f9a5a]' : 'bg-transparent text-neutral-300 border-[#1d3228] hover:border-[#3f9a5a]'}`}>{t}</button>))}</div>

        <div className={`${card} space-y-4`}>
          {tab === 'story' && <>
            <div><span className={lab}>Kind of story</span><Seg value={o.kind} onChange={v => set('kind', v)} items={[['auto', 'Auto'], ['scary', 'Scary'], ['heartwarming', 'Heartwarming'], ['funny', 'Funny'], ['adventure', 'Adventure']]} /></div>
            <div><span className={lab}>Who tells it</span><Seg value={o.teller} onChange={v => set('teller', v)} items={[['narrator', 'A narrator'], ['main', 'The main character']]} /></div>
            <div><span className={lab}>Ending</span><Seg value={o.ending} onChange={v => set('ending', v)} items={[['auto', 'Auto'], ['happy', 'Happy'], ['punchline', 'Punchline'], ['cliffhanger', 'Cliffhanger'], ['bittersweet', 'Bittersweet'], ['bad', 'Bad ending']]} /></div>
            <div><label className={lab} htmlFor="bk-fw">First words (optional)</label><input id="bk-fw" className={field} value={o.firstWords} onChange={e => set('firstWords', e.target.value)} placeholder="In this world," /></div>
            <Toggle on={o.follow} onChange={v => set('follow', v)} text="Ask viewers to follow at the end" />
            <Toggle on={o.skipCommon} onChange={v => set('skipCommon', v)} text="Skip story ideas everyone has already done" />
          </>}
          {tab === 'voice' && <>
            <div><label className={lab} htmlFor="bk-voice">Narrator voice</label>
              <VoicePicker id="bk-voice" value={o.voice} onChange={v => set('voice', v)} voices={voices} />
              <p className="text-[10px] text-neutral-500 mt-1">The story is written in the language of this voice.</p><ElevenKeyField voice={o.voice} onSettings={onSettings} /></div>
            <Toggle on={o.charVoices} onChange={v => set('charVoices', v)} text="Give each character their own voice" />
            <Slider text="Speaking speed" value={o.speed} min={-30} max={40} step={5} onChange={v => set('speed', v)} fmt={v => (v > 0 ? '+' : '') + v + '%'} />
            <div><span className={lab}>Sound effects</span><Seg value={o.sfx} onChange={v => set('sfx', v)} items={[['none', 'None'], ['some', 'Some'], ['lots', 'Lots']]} /></div>
            <div><span className={lab}>Free background music (made by ClipForge)</span><Seg value={o.musicMood} onChange={v => set('musicMood', v)} items={[['none', 'None'], ['calm', 'Calm'], ['tense', 'Tense'], ['upbeat', 'Upbeat'], ['funny', 'Funny']]} /><p className="text-[10px] text-neutral-500 mt-1">Your own song (below) replaces it. The music dips automatically when someone speaks.</p></div>
            <div className="flex items-center gap-2 flex-wrap"><button type="button" className={btn} onClick={async () => { const f = await api.blockyPickMusic?.(); if (f) setMusic(f); }}><Music className="w-4 h-4" />{music ? 'Change song' : 'Add your own song'}</button>
              {music && <><span className="text-[11px] text-[#8fd0a4] truncate max-w-[240px]">{music.name}</span><button type="button" aria-label="Remove song" className="p-1 text-neutral-400 hover:text-white cursor-pointer" onClick={() => setMusic(null)}><X className="w-4 h-4" /></button></>}</div>
            {(music || o.musicMood !== 'none') && <Slider text="Music volume" value={o.musicVol} min={4} max={50} onChange={v => set('musicVol', v)} fmt={v => v + '%'} />}
          </>}
          {tab === 'look' && <>
            <div><span className={lab}>Time of day</span><Seg value={o.time} onChange={v => set('time', v)} items={[['auto', 'Auto'], ['day', 'Day'], ['sunset', 'Sunset'], ['night', 'Night']]} /></div>
            <div><label className={lab} htmlFor="bk-place">Where it happens</label>
              <select id="bk-place" className={field} value={o.place} onChange={e => set('place', e.target.value)}><option value="auto">Auto (the story decides)</option>{(info?.sets || []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div><span className={lab}>Colour mood</span><Seg value={o.mood} onChange={v => set('mood', v)} items={[['clean', 'Clean'], ['warm', 'Warm'], ['cool', 'Cool'], ['faded', 'Faded']]} /></div>
            <div><label className={lab} htmlFor="bk-main">Main character</label>
              <select id="bk-main" className={field} value={o.main} onChange={e => set('main', e.target.value)}><option value="auto">Auto (the story decides)</option>{(info?.presets || []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <Slider text="Crowd in the background" value={o.crowd} min={0} max={6} onChange={v => set('crowd', v)} fmt={v => (v === 0 ? 'none' : String(v))} />
          </>}
          {tab === 'captions' && <>
            <Toggle on={o.caps.show} onChange={v => setCap('show', v)} text="Show captions" />
            <div><label className={lab} htmlFor="bk-font">Font</label>
              <select id="bk-font" className={field} value={o.caps.font} onChange={e => setCap('font', e.target.value)}>{(info?.fonts?.length ? info.fonts : ['Lilita One']).map((f: string) => <option key={f} value={f}>{f}</option>)}</select></div>
            <Slider text="Size" value={o.caps.size} min={60} max={150} step={5} onChange={v => setCap('size', v)} fmt={v => v + '%'} />
            <Slider text="Outline thickness" value={o.caps.outline} min={0} max={16} onChange={v => setCap('outline', v)} />
            <Slider text="Words per caption" value={o.caps.perChunk} min={1} max={4} onChange={v => setCap('perChunk', v)} />
            <Slider text="Move down the screen" value={100 - o.caps.bottomPct - 50 + 50} min={60} max={95} onChange={v => setCap('bottomPct', 100 - v)} fmt={v => (v >= 76 ? 'low' : v >= 68 ? 'middle' : 'high')} />
            <div className="flex gap-4 flex-wrap"><Color text="Normal words" value={o.caps.normal} onChange={v => setCap('normal', v)} /><Color text="Key words" value={o.caps.key} onChange={v => setCap('key', v)} /><Color text="Shock words" value={o.caps.shock} onChange={v => setCap('shock', v)} /></div>
            <Toggle on={o.caps.upper} onChange={v => setCap('upper', v)} text="ALL CAPS" />
            <Toggle on={o.caps.pop} onChange={v => setCap('pop', v)} text="Words pop in" />
          </>}
          {tab === 'camera' && <>
            <Slider text="Words per shot (shorter = faster cuts)" value={o.wordsPerShot} min={6} max={20} onChange={v => set('wordsPerShot', v)} />
            <Toggle on={o.closeUps} onChange={v => set('closeUps', v)} text="Close-ups on faces" />
            <Slider text="Camera shake" value={o.shake} min={0} max={1} step={0.1} onChange={v => set('shake', v)} fmt={v => (v === 0 ? 'off' : Math.round(v * 100) + '%')} />
            <Slider text="Slow zoom" value={o.zoom} min={0} max={1} step={0.1} onChange={v => set('zoom', v)} fmt={v => (v === 0 ? 'off' : Math.round(v * 100) + '%')} />
          </>}
          {tab === 'video' && <>
            <BlenderCard o={o} set={set} api={api} />
            <div><span className={lab}>Smoothness</span><Seg value={String(o.fps)} onChange={v => set('fps', +v)} items={[['24', '24 fps (faster)'], ['30', '30 fps (smooth)']]} /></div>
            <div><span className={lab}>Size</span><Seg value={String(o.size)} onChange={v => set('size', +v)} items={[['720', '720p (faster)'], ['1080', '1080p (sharper, slower)']]} /></div>
            <div><label className={lab} htmlFor="bk-handle">@name on screen (optional)</label><input id="bk-handle" className={field} value={o.handle} onChange={e => set('handle', e.target.value.replace(/\s+/g, ''))} placeholder="yourname" /></div>
            {o.engine !== 'blender' && <Toggle on={o.storyboard} onChange={v => set('storyboard', v)} text="Show a storyboard to approve before the video renders" />}
            <Toggle on={o.end} onChange={v => set('end', v)} text="End screen" />
            {o.end && <div className="grid sm:grid-cols-2 gap-3"><input aria-label="End screen text" className={field} value={o.endText} onChange={e => set('endText', e.target.value)} placeholder="THE END" /><input aria-label="End screen small text" className={field} value={o.endSub} onChange={e => set('endSub', e.target.value)} placeholder="Follow for more (optional)" /></div>}
          </>}
        </div>
      </div>
    </main>
  );
};
