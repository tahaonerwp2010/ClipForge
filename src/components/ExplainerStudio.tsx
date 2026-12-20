// "Motion Explainer": a script or idea -> a designed motion-graphics video (kinetic type, stats, charts, doodles) with free voice-over.
// The screen stays mounted while hidden so a running job keeps showing its progress when you come back.
import React, { useEffect, useRef, useState } from 'react';
import { card, ring, btn, lab, field, Seg, Toggle, Slider, Color, StepTabs, FOREST_BG } from './creative/shared';
import { ArrowLeft, Clapperboard, Info, Captions, ListChecks, Sparkles } from 'lucide-react';
import { AiService } from '../services/aiService';
import { fileUrl } from '../utils/fileUrl';
import { ElevenKeyField, getElevenKey } from './ElevenKeyField';
import { VoicePicker } from './VoicePicker';


const DEFAULTS = { idea: '', script: '', ctaWord: '', handle: '', palette: 'signal', length: 'medium', voice: 'en-US-AndrewMultilingualNeural', speed: 5, musicMood: 'upbeat', musicVol: 12, sfx: 'lots', storyboard: true, fps: 30, size: 1080, endText: '', perChunk: 3, caps: true };
const KEY = 'clipforge_explainer_opts';
const load = () => { try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j) return { ...DEFAULTS, ...j }; } catch { /* storage may be blocked */ } return DEFAULTS; };

export const ExplainerStudio: React.FC<{ visible: boolean; onBack: () => void; onSettings: () => void; onCreate: (name: string, options: any) => void }> = ({ visible, onBack, onSettings, onCreate }) => {
  const api = (window as any).electronAPI;
  const [o, setO] = useState<any>(load);
  const [info, setInfo] = useState<any>(null);
  const [mode, setMode] = useState<'idea' | 'script'>('idea');
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<'look' | 'voice' | 'caps' | 'video'>('look');
  const set = (k: string, v: any) => setO((p: any) => ({ ...p, [k]: v }));

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* ignore */ } }, [o]);
  useEffect(() => { api?.blockyInfo?.().then(setInfo).catch(() => {}); }, []);

  if (!api?.explainerStart) return <div className={visible ? 'flex-1 p-6 text-sm text-neutral-300' : 'hidden'}>Motion Explainer is available in the desktop app.</div>;

  const start = () => {
    if (mode === 'script' && !o.script.trim()) { setErr('Paste your script first.'); return; }
    if (mode === 'idea' && !o.idea.trim() && !window.confirm('No topic typed - the AI will pick one for you. Continue?')) return;
    setErr('');
    const opts = { ...o, script: mode === 'script' ? o.script : '', idea: mode === 'idea' ? o.idea : '' };
    const src = (mode === 'script' ? o.script : o.idea).trim().replace(/\s+/g, ' ');
    onCreate(src ? src.slice(0, 42) + (src.length > 42 ? '...' : '') : 'Motion Explainer', opts);
  };
  const voices: any[] = info?.voices || [];
  const aiOk = (() => { try { return !!AiService.forJob(); } catch { return false; } })();
  const busy = false;

  return (
    <main className={visible ? 'flex-1 overflow-y-auto bg-[#030806]' : 'hidden'} style={visible ? FOREST_BG : undefined}>
      <div className="max-w-[920px] mx-auto px-4 md:px-6 pt-14 pb-10">
        <div className="flex items-center gap-3 mb-4">
          <button type="button" onClick={onBack} aria-label="Back" className={`p-2 rounded-lg hover:bg-[#13241b] text-neutral-300 cursor-pointer ${ring}`}><ArrowLeft className="w-5 h-5" /></button>
          <div><h1 className="text-lg font-extrabold text-white flex items-center gap-2"><img src="./feature-explainer.png" alt="" className="w-7 h-7 object-contain" draggable={false} />Motion Explainer</h1>
            <p className="text-[11px] text-neutral-400">Turn an idea or script into a designed motion-graphics video: big type, stats, charts, doodles, free voice-over.</p></div>
        </div>

        {err && <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 mb-4 text-xs text-red-200 whitespace-pre-wrap" role="alert">{err}</div>}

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

        <div className="mt-4 mb-3"><StepTabs value={tab} onChange={setTab} tabs={[['look', 'Look', 'colour, length'], ['voice', 'Voice & sound', 'voice, music, effects'], ['caps', 'Captions', 'words on screen'], ['video', 'Video', 'size, end card']]} /></div>
        <div className={`${card} space-y-4`}>
          {tab === 'look' && <>
            <div><span className={lab}>Colour style</span><Seg value={o.palette} onChange={v => set('palette', v)} items={[['signal', 'Signal (dark + orange)'], ['ice', 'Ice (dark + blue)'], ['mint', 'Mint (dark + green)'], ['paper', 'Paper (light)']]} /></div>
            <div><span className={lab}>Length</span><Seg value={o.length} onChange={v => set('length', v)} items={[['short', 'Short (~20 s)'], ['medium', 'Medium (~35 s)'], ['long', 'Long (~55 s)']]} /></div>
            <Toggle Icon={ListChecks} on={o.storyboard} onChange={v => set('storyboard', v)} text="Show a storyboard to approve before the video renders" />
          </>}
          {tab === 'voice' && <>
            <div><label className={lab} htmlFor="ex-voice">Voice</label>
              <VoicePicker id="ex-voice" value={o.voice} onChange={v => set('voice', v)} voices={voices} />
              <p className="text-[10px] text-neutral-500 mt-1">The script is written in the language of this voice.</p><ElevenKeyField voice={o.voice} onSettings={onSettings} /></div>
            <Slider text="Speaking speed" value={o.speed} min={-20} max={30} step={5} onChange={v => set('speed', v)} fmt={v => (v > 0 ? '+' : '') + v + '%'} />
            <div><span className={lab}>Free background music (made by ClipForge)</span><Seg value={o.musicMood} onChange={v => set('musicMood', v)} items={[['none', 'None'], ['calm', 'Calm'], ['tense', 'Tense'], ['upbeat', 'Upbeat'], ['funny', 'Funny']]} /></div>
            {o.musicMood !== 'none' && <Slider text="Music volume" value={o.musicVol} min={4} max={40} onChange={v => set('musicVol', v)} fmt={v => v + '%'} />}
            <div><span className={lab}>Sound effects</span><Seg value={o.sfx} onChange={v => set('sfx', v)} items={[['none', 'None'], ['some', 'Some'], ['lots', 'Lots']]} /></div>
          </>}
          {tab === 'caps' && <>
            <Toggle Icon={Captions} on={o.caps} onChange={v => set('caps', v)} text="Word-by-word captions" />
            {o.caps && <Slider text="Words per caption" value={o.perChunk} min={1} max={5} onChange={v => set('perChunk', v)} />}
          </>}
          {tab === 'video' && <>
            <div className="grid sm:grid-cols-2 gap-3">
              <div><span className={lab}>Smoothness</span><Seg value={String(o.fps)} onChange={v => set('fps', +v)} items={[['24', '24 fps (faster)'], ['30', '30 fps (smooth)']]} /></div>
              <div><span className={lab}>Size</span><Seg value={String(o.size)} onChange={v => set('size', +v)} items={[['720', '720p (fast)'], ['1080', '1080p HD'], ['2160', '4K (slow, big file)']]} /></div>
            </div>
            <div><label className={lab} htmlFor="ex-end">End card text (optional)</label><input id="ex-end" className={field} value={o.endText} onChange={e => set('endText', e.target.value.slice(0, 28))} placeholder="FOLLOW FOR MORE" /></div>
          </>}
        </div>
      </div>
    </main>
  );
};
