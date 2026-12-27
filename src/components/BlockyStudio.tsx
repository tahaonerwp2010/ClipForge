// "Blocky Story": type an idea -> a Roblox-style animated short (blocky 3D characters, free voices, captions, sound).
// The screen stays mounted while hidden so a running job keeps showing its progress when you come back.
import React, { useEffect, useRef, useState } from 'react';
import { card, ring, btn, lab, field, Seg, Toggle, Slider, Color, StepTabs, FOREST_BG, FontSelect } from './creative/shared';
import { ArrowLeft, Blocks, Loader2, FolderOpen, Music, Sparkles, X, Copy, Check, RotateCcw, Info, Download, RefreshCw, CheckCircle2, AlertTriangle, Zap, Film, UserPlus, Ban, Users, Captions, CaseUpper, ScanFace, ListChecks, Flag, PersonStanding, Eye } from 'lucide-react';
import { AiService } from '../services/aiService';
import { fileUrl } from '../utils/fileUrl';
import { StoryboardPanel } from './StoryboardPanel';
import { ElevenKeyField, getElevenKey } from './ElevenKeyField';
import { VoicePicker } from './VoicePicker';


const DEFAULTS = {
  idea: '', kind: 'auto', teller: 'narrator', ending: 'auto', firstWords: '', follow: true, skipCommon: true, length: 'medium',
  voice: 'en-US-AndrewMultilingualNeural', charVoices: true, speed: 0, musicVol: 14, sfx: 'some', musicMood: 'none', storyboard: true,
  time: 'auto', place: 'auto', mood: 'clean', crowd: 2, main: 'auto',
  wordsPerShot: 7, closeUps: true, shake: 0.5, zoom: 0.5,
  engine: 'fast', blenderQuality: 'good', aiBuild: true, aiCheck: true, previewFirst: false,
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
        {eng('stick3d', '3D Stickman world', 'Cartoon stickmen who talk and act inside detailed 3D places (60+ places: forests, farms, lakes, snow, desert, railway, village, haunted woods and more) with a flying camera, like the viral stickman reels. Nothing extra to install. Slower than Fast: roughly 30 to 60 minutes for a 60 second video on a computer with a graphics card.', PersonStanding)}
        {eng('blender', 'Studio quality (Blender)', 'Real Roblox-style animation: detailed characters, sets, springy movement and automatic camera cuts. First use downloads the characters (about 140 MB, one time). Slow: about 1 hour for a 90 second video.', Film)}
      </div>
      {o.engine === 'stick3d' && (
        <div className="rounded-2xl border border-[#263c32] bg-[#0e1813] p-3.5 space-y-3">
          <div><span className={lab}>Picture quality</span><Seg value={o.blenderQuality} onChange={v => set('blenderQuality', v)} items={[['draft', 'Draft (fastest)'], ['good', 'Good (recommended)'], ['best', 'Best (slowest)']]} /></div>
          <p className="text-[11px] text-neutral-500 leading-snug">The places are picked from your story (the set of each scene decides if it is on a farm, at a lake, in the camp, in snow, rain or at night). Characters walk in, talk with hand gestures, react and the camera glides. It works best with a graphics card. You can keep working in other tabs while it renders.</p>
        </div>
      )}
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
          <Toggle Icon={Sparkles} on={o.aiBuild !== false} onChange={v => set('aiBuild', v)} text="Let the AI build anything missing (monsters, vehicles, fights) while it makes the video. Uses extra AI calls. If it fails, ready-made things are used." />
          <Toggle Icon={Eye} on={o.aiCheck !== false} onChange={v => set('aiCheck', v)} text="The AI looks at a small picture of every scene before drawing and fixes mistakes (face turned away, something in the way, empty picture, bodies inside each other). Needs an AI that can see pictures, otherwise it is skipped." />
          <Toggle Icon={Zap} on={!!o.previewFirst} onChange={v => set('previewFirst', v)} text="Quick preview: draw only the first 5 seconds (draft quality) to check the look. Turn this off for the full video; the same staging is used." />
          <p className="text-[11px] text-neutral-500 leading-snug">The video length follows your script and voice. You can keep working in other tabs while it renders. Close other heavy programs for a faster render.</p>
        </div>
      )}
    </div>
  );
};

export const BlockyStudio: React.FC<{ visible: boolean; onBack: () => void; onSettings: () => void; onCreate: (name: string, options: any, musicPath: string | null) => void }> = ({ visible, onBack, onSettings, onCreate }) => {
  const api = (window as any).electronAPI;
  const [o, setO] = useState<any>(load);
  const [tab, setTab] = useState<'story' | 'voice' | 'look' | 'captions' | 'camera' | 'video'>('story');
  const [info, setInfo] = useState<any>(null);
  const [music, setMusic] = useState<{ path: string; name: string } | null>(null);
  const set = (k: string, v: any) => setO((p: any) => ({ ...p, [k]: v }));
  const setCap = (k: string, v: any) => setO((p: any) => ({ ...p, caps: { ...p.caps, [k]: v } }));

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* ignore */ } }, [o]);
  useEffect(() => { api?.blockyInfo?.().then(setInfo).catch(() => {}); }, []);

  if (!api?.blockyStart) return <div className={visible ? 'flex-1 p-6 text-sm text-neutral-300' : 'hidden'}>Blocky Story is available in the desktop app.</div>;

  const start = () => {
    if (!o.idea.trim() && !window.confirm('No idea typed - the AI will invent a story for you. Continue?')) return;
    const src = o.idea.trim().replace(/\s+/g, ' ');
    onCreate(src ? src.slice(0, 42) + (src.length > 42 ? '...' : '') : 'Blocky Story', o, music?.path || null);
  };
  const voices: any[] = info?.voices || [];
  const tabs3: [typeof tab, string, string][] = [['story', 'Story', 'kind, ending'], ['voice', 'Voice & sound', 'voices, music'], ['look', 'Look & cast', 'place, mood'], ['captions', 'Captions', 'font, colours'], ['camera', 'Camera', 'cuts, zoom'], ['video', 'Video', 'engine, size']];
  const aiOk = (() => { try { return !!AiService.forJob(); } catch { return false; } })();

  return (
    <main className={visible ? 'flex-1 overflow-y-auto bg-[#030806]' : 'hidden'} style={visible ? FOREST_BG : undefined}>
      <div className="max-w-[920px] mx-auto px-4 md:px-6 pt-14 pb-10">
        <div className="flex items-center gap-3 mb-4">
          <button type="button" onClick={onBack} aria-label="Back" className={`p-2 rounded-lg hover:bg-[#13241b] text-neutral-300 cursor-pointer ${ring}`}><ArrowLeft className="w-5 h-5" /></button>
          <div><h1 className="text-lg font-extrabold text-white flex items-center gap-2"><img src="./feature-blocky.png" alt="" className="w-7 h-7 object-contain" draggable={false} />Blocky Story</h1>
            <p className="text-[11px] text-neutral-400">Type an idea. Get a Roblox-style animated short with voice, captions and sound.</p></div>
        </div>

        <div className={card}>
          <label className={lab} htmlFor="bk-idea">Your story idea</label>
          <textarea id="bk-idea" rows={3} value={o.idea} onChange={e => set('idea', e.target.value)} placeholder="e.g. A boy finds a door in his school that was never there before... (leave empty and the AI invents one). Paste a full script and the video is exactly as long as your script." className={field} />
          <div className="flex items-center gap-3 mt-3 flex-wrap">
            <button type="button" onClick={start} className={`px-6 min-h-[44px] rounded-xl font-extrabold text-sm flex items-center gap-2 ${ring} ${false ? '' : 'bg-[#bef264] hover:bg-[#a3e635] text-black cursor-pointer'}`}><Sparkles className="w-4 h-4" />Make my story</button>
            {!aiOk && <span className="text-[11px] text-amber-300">Needs the free Gemini key (Settings).</span>}
          </div>
          <p className="text-[10px] text-neutral-500 mt-2 flex items-start gap-1.5"><Info className="w-3 h-3 mt-0.5 shrink-0" />Free voices use Microsoft's online voices, so you need internet. Characters are ClipForge's own blocky designs (Roblox-style, not Roblox).</p>
        </div>

        <div className="mt-4 mb-3"><StepTabs value={tab} onChange={setTab} tabs={tabs3} /></div>

        <div className={`${card} space-y-4`}>
          {tab === 'story' && <>
            <div><span className={lab}>Kind of story</span><Seg value={o.kind} onChange={v => set('kind', v)} items={[['auto', 'Auto'], ['scary', 'Scary'], ['heartwarming', 'Heartwarming'], ['funny', 'Funny'], ['adventure', 'Adventure']]} /></div>
            <div><span className={lab}>Who tells it</span><Seg value={o.teller} onChange={v => set('teller', v)} items={[['narrator', 'A narrator'], ['main', 'The main character']]} /></div>
            <div><span className={lab}>Ending</span><Seg value={o.ending} onChange={v => set('ending', v)} items={[['auto', 'Auto'], ['happy', 'Happy'], ['punchline', 'Punchline'], ['cliffhanger', 'Cliffhanger'], ['bittersweet', 'Bittersweet'], ['bad', 'Bad ending']]} /></div>
            <div><label className={lab} htmlFor="bk-fw">First words (optional)</label><input id="bk-fw" className={field} value={o.firstWords} onChange={e => set('firstWords', e.target.value)} placeholder="In this world," /></div>
            <Toggle Icon={UserPlus} on={o.follow} onChange={v => set('follow', v)} text="Ask viewers to follow at the end" />
            <Toggle Icon={Ban} on={o.skipCommon} onChange={v => set('skipCommon', v)} text="Skip story ideas everyone has already done" />
          </>}
          {tab === 'voice' && <>
            <div><label className={lab} htmlFor="bk-voice">Narrator voice</label>
              <VoicePicker id="bk-voice" value={o.voice} onChange={v => set('voice', v)} voices={voices} />
              <p className="text-[10px] text-neutral-500 mt-1">The story is written in the language of this voice.</p><ElevenKeyField voice={o.voice} onSettings={onSettings} /></div>
            <Toggle Icon={Users} on={o.charVoices} onChange={v => set('charVoices', v)} text="Give each character their own voice" />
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
            <Toggle Icon={Captions} on={o.caps.show} onChange={v => setCap('show', v)} text="Show captions" />
            <div><label className={lab} htmlFor="bk-font">Font</label>
              <FontSelect id="bk-font" value={o.caps.font} fonts={info?.fonts || []} onChange={f => setCap('font', f)} /></div>
            <Slider text="Size" value={o.caps.size} min={60} max={150} step={5} onChange={v => setCap('size', v)} fmt={v => v + '%'} />
            <Slider text="Outline thickness" value={o.caps.outline} min={0} max={16} onChange={v => setCap('outline', v)} />
            <Slider text="Words per caption" value={o.caps.perChunk} min={1} max={4} onChange={v => setCap('perChunk', v)} />
            <Slider text="Move down the screen" value={100 - o.caps.bottomPct - 50 + 50} min={60} max={95} onChange={v => setCap('bottomPct', 100 - v)} fmt={v => (v >= 76 ? 'low' : v >= 68 ? 'middle' : 'high')} />
            <div className="flex gap-4 flex-wrap"><Color text="Normal words" value={o.caps.normal} onChange={v => setCap('normal', v)} /><Color text="Key words" value={o.caps.key} onChange={v => setCap('key', v)} /><Color text="Shock words" value={o.caps.shock} onChange={v => setCap('shock', v)} /></div>
            <Toggle Icon={CaseUpper} on={o.caps.upper} onChange={v => setCap('upper', v)} text="ALL CAPS" />
            <Toggle Icon={Sparkles} on={o.caps.pop} onChange={v => setCap('pop', v)} text="Words pop in" />
          </>}
          {tab === 'camera' && <>
            <Slider text="Words per shot (shorter = faster cuts)" value={o.wordsPerShot} min={6} max={20} onChange={v => set('wordsPerShot', v)} />
            <Toggle Icon={ScanFace} on={o.closeUps} onChange={v => set('closeUps', v)} text="Close-ups on faces" />
            <Slider text="Camera shake" value={o.shake} min={0} max={1} step={0.1} onChange={v => set('shake', v)} fmt={v => (v === 0 ? 'off' : Math.round(v * 100) + '%')} />
            <Slider text="Slow zoom" value={o.zoom} min={0} max={1} step={0.1} onChange={v => set('zoom', v)} fmt={v => (v === 0 ? 'off' : Math.round(v * 100) + '%')} />
          </>}
          {tab === 'video' && <>
            <BlenderCard o={o} set={set} api={api} />
            <div><span className={lab}>Smoothness</span><Seg value={String(o.fps)} onChange={v => set('fps', +v)} items={[['24', '24 fps (faster)'], ['30', '30 fps (smooth)']]} /></div>
            <div><span className={lab}>Size</span><Seg value={String(o.size)} onChange={v => set('size', +v)} items={[['720', '720p (faster)'], ['1080', '1080p (sharper, slower)']]} /></div>
            <div><label className={lab} htmlFor="bk-handle">@name on screen (optional)</label><input id="bk-handle" className={field} value={o.handle} onChange={e => set('handle', e.target.value.replace(/\s+/g, ''))} placeholder="yourname" /></div>
            {o.engine !== 'blender' && o.engine !== 'stick3d' && <Toggle Icon={ListChecks} on={o.storyboard} onChange={v => set('storyboard', v)} text="Show a storyboard to approve before the video renders" />}
            <Toggle Icon={Flag} on={o.end} onChange={v => set('end', v)} text="End screen" />
            {o.end && <div className="grid sm:grid-cols-2 gap-3"><input aria-label="End screen text" className={field} value={o.endText} onChange={e => set('endText', e.target.value)} placeholder="THE END" /><input aria-label="End screen small text" className={field} value={o.endSub} onChange={e => set('endSub', e.target.value)} placeholder="Follow for more (optional)" /></div>}
          </>}
        </div>
      </div>
    </main>
  );
};
