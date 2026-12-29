import React, { useEffect, useRef, useState } from 'react';
import { Switch } from './common/Switch';
import { HookEmojiControls } from './HookEmojiControls';
import { X, Loader2, Save, Pause, Play, Check, Square, Type, Sparkles, PanelTop, Stamp, Clapperboard, Mic, Rocket, Music, ListChecks, Zap, Layers, Crop, SlidersHorizontal } from 'lucide-react';
import { PhonePreview } from './PhonePreview';
import { CaptionsTab } from './tabs/CaptionsTab';
import { BrandingTab } from './tabs/BrandingTab';
import { AutoFxCard, DEFAULT_FX, FxState } from './tabs/AutoFxCard';
import { FontPicker } from './common/FontPicker';
import { ColorPicker } from './common/ColorPicker';
import { hookLines, hookWordTokens, remapHookColors, hookFitMax } from '../utils/captionHelpers';
import { fileUrl } from '../utils/fileUrl';
import { LicenseService } from '../services/licenseService';
import { isDynStyle } from '../utils/dynCaptions';
import { BrandingConfig, CaptionConfig, GeneratedClip, InnerFramingConfig, VideoGradingConfig } from '../types/clipper';

interface Props {
  clip: GeneratedClip;
  index: number;
  outDir: string;
  total: number;
  allIdx: number[];          // engine indexes of every clip still in the project (a clip keeps its number after others are deleted)
  onClose: () => void;
  onSaved: (index: number, r: { outputPath: string; thumbnailUrl?: string }) => void;
  onStart: (items: { index: number; overrides: any }[], labels: string[]) => void;   // the apply runs as a background pipeline job (progress page), not inside this window
  fallback: { captions: CaptionConfig; branding: BrandingConfig; grading: VideoGradingConfig; framing: InnerFramingConfig };
}

type Cat = 'captions' | 'effects' | 'hook' | 'layout' | 'banner' | 'watermark' | 'outro' | 'voiceover' | 'starthook' | 'music';
const CATS: { id: Cat; label: string; Icon: React.ElementType }[] = [
  { id: 'captions', label: 'Captions', Icon: Type },
  { id: 'effects', label: 'Effects', Icon: Zap },
  { id: 'hook', label: 'Hook', Icon: Sparkles },
  { id: 'layout', label: 'Layout', Icon: Layers },
  { id: 'banner', label: 'Banner', Icon: PanelTop },
  { id: 'watermark', label: 'Watermark', Icon: Stamp },
  { id: 'outro', label: 'End screen', Icon: Clapperboard },
  { id: 'voiceover', label: 'Voice-over', Icon: Mic },
  { id: 'starthook', label: 'Starting hook', Icon: Rocket },
  { id: 'music', label: 'Music', Icon: Music },
];

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export const ClipEditor: React.FC<Props> = ({ clip, index, outDir, total, allIdx, onClose, onSaved, onStart, fallback }) => {
  const api: any = (window as any).electronAPI;
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [err, setErr] = useState('');
  const [url, setUrl] = useState('');
  const [footage, setFootage] = useState<{ y: number; h: number } | null>(null);
  const [captions, setCaptions] = useState<CaptionConfig>(fallback.captions);
  const [branding, setBranding] = useState<BrandingConfig>(fallback.branding);
  const [fx, setFxState] = useState<FxState>({ ...DEFAULT_FX, ...((fallback.grading as any)?.fx || {}) });
  const [cat, setCat] = useState<Cat>('captions');
  const [fr, setFr] = useState<any>({ ...(fallback.framing as any), mode: (fallback.framing as any)?.mode || 'fit-blur' });
  const fr0 = useRef('');
  const [isSplit, setIsSplit] = useState(false);
  const [showTx, setShowTx] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pct, setPct] = useState(0);
  const [job, setJob] = useState('');
  const [paused, setPaused] = useState(false);
  const [steps, setSteps] = useState<string[]>([]);
  const snapPending = useRef(false);
  const ctl = useRef<{ paused: boolean; cancel: boolean; wake: (() => void) | null }>({ paused: false, cancel: false, wake: null });
  const snap = useRef('');
  const snapOf = (c: any, b: any, f: any) => { const { autoTitle, ...rest } = b || {}; const { title: _t, wordColors: _w, ...hk } = autoTitle || {}; return { out: (rest.outro ? { ...rest.outro, image: rest.outro.image?.path } : null), cap: c, hook: { ...hk, w: (autoTitle || {}).wordColors, t: (autoTitle || {}).title }, ban: { s: rest.showHookTitle, h: rest.hookTitle, bg: rest.bannerShowBackground, bx: rest.bannerPositionX, by: rest.bannerPositionY, bc: rest.hookBgColor, bt: rest.hookTextColor, bf: rest.hookFontFamily }, wm: { s: rest.showWatermark, h: rest.creatorHandle, t: rest.watermarkType, i: rest.watermarkImage?.path, x: rest.watermarkPositionX, y: rest.watermarkPositionY, z: rest.watermarkFontSize, c: rest.watermarkColor, f: rest.watermarkFontFamily }, mu: { m: rest.bgMusic, v: rest.musicVolume }, fx: f }; };
  const cur = useRef(0), doneBefore = useRef(0), span = useRef(1);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(clip.duration || 0);
  const [playing, setPlaying] = useState(true);
  const [safe, setSafe] = useState<any>('none');
  const base = useRef<{ grading: VideoGradingConfig; framing: InnerFramingConfig }>({
    grading: { ...fallback.grading, brightness: 100, contrast: 100, saturation: 100, warmth: 100, grain: false, vignette: false, speedBoost: 1, fx: undefined } as any,
    framing: { ...fallback.framing, mode: 'fill-crop', panX: 0, autoReframing: false } as any,
  });
  useEffect(() => { if (state === 'ready' && snapPending.current) { snapPending.current = false; snap.current = JSON.stringify(snapOf(captions, branding, fx)); } }, [state, captions, branding, fx]);
  const hook = branding.autoTitle || ({} as any);
  const hookText = hook.title || clip.hookText || clip.title || '';

  useEffect(() => {
    let off: any;
    (async () => {
      try {
        const st = await api?.editLoad?.(outDir);
        if (!st?.ok) throw new Error('This project was made with an older version, so its clips cannot be edited. Generate it again to enable editing.');
        if (st.grading?.fx) setFxState(f => ({ ...f, ...st.grading.fx }));
        if (st.captions) setCaptions({ ...fallback.captions, ...st.captions });
        const b = { ...fallback.branding, ...(st.branding || {}) } as any;
        if (b.outro?.image?.path && !b.outro.image.dataUrl) b.outro = { ...b.outro, image: { ...b.outro.image, dataUrl: fileUrl(b.outro.image.path) } };
        if (b.watermarkImage?.path && !b.watermarkImage.dataUrl) b.watermarkImage = { ...b.watermarkImage, dataUrl: fileUrl(b.watermarkImage.path) };
        const h = st.clips?.[index]?.hookText || clip.hookText;
        setBranding({ ...b, autoTitle: { ...fallback.branding.autoTitle, ...(b.autoTitle || {}), enabled: b.autoTitle ? b.autoTitle.enabled !== false : true, title: h, wordColors: st.clips?.[index]?.hookColors || undefined } });
        const f0 = { ...(fallback.framing as any), ...(st.framing || {}), ...(st.clips?.[index]?.framing || {}) }; setFr(f0); fr0.current = JSON.stringify(f0); setIsSplit(!!st.split);
        const r = await api.editPrepare(outDir, index);
        if (!r?.ok) throw new Error(r?.error || 'Could not prepare the preview.');
        setUrl(r.url); setFootage(r.footage || null); setState('ready');
        snapPending.current = true;

      } catch (e: any) { setErr(String(e.message || e)); setState('error'); }
    })();
    off = api?.onEditProgress?.((d: any) => { if (d.index === cur.current) { const f = d.p <= 1 ? d.p : d.p / 100; setPct(Math.round((doneBefore.current + f) / span.current * 100)); } });
    return () => { try { off && off(); } catch {} };
  }, []);

  const [sel, setSel] = useState({ s: 0, e: 0 });                     // selection inside the hook text box (kept while a colour is picked)
  const selIdx = hookWordTokens(hookText).map((t, i) => ({ t, i })).filter(({ t }) => sel.e > sel.s && t.s < sel.e && t.e > sel.s).map(x => x.i);
  const applyHookColor = (hex: string) => {
    if (selIdx.length) {
      const n = hookWordTokens(hookText).length; const wc: (string | null)[] = Array.from({ length: n }, (_, i) => (hook.wordColors || [])[i] ?? null);
      selIdx.forEach(i => { wc[i] = hex; }); setHook({ wordColors: wc });
    } else setHook({ color: hex, wordColors: undefined, accent: false } as any);             // nothing selected: the whole hook
  };
  const setHook = (patch: any) => setBranding(b => ({ ...b, autoTitle: { ...b.autoTitle, ...patch } }));
  const hookOn = hook.enabled !== false;
  const layoutChanged = () => !isSplit && JSON.stringify(fr) !== fr0.current;
  const brandingOut = () => {
    const b: any = { ...branding };
    if (b.watermarkImage) b.watermarkImage = { path: b.watermarkImage.path, name: b.watermarkImage.name };
    if (b.outro?.image) b.outro = { ...b.outro, image: { path: b.outro.image.path, name: b.outro.image.name } };
    if (!b.bgMusic) b.bgMusic = null;                                   // null = remove the music
    delete b.autoTitle;
    return b;
  };
  // which parts the user changed (only these are listed in the progress window)
  const changedParts = () => {
    let o: any = null; try { o = snap.current && snap.current !== 'pending' ? JSON.parse(snap.current) : null; } catch {}
    const n: any = JSON.parse(JSON.stringify(snapOf(captions, branding, fx)));
    const lab: Record<string, string> = { cap: 'Captions', hook: 'Hook', ban: 'Banner', wm: 'Watermark', mu: 'Music', out: 'End screen', fx: 'Effects' };
    if (!o) return Object.values(lab);
    return [...Object.keys(lab).filter(k => JSON.stringify(o[k]) !== JSON.stringify(n[k])).map(k => lab[k]), ...(layoutChanged() ? ['Layout'] : [])];
  };
  const waitResume = () => new Promise<void>(res => { ctl.current.wake = res; });
  const pauseNow = () => { ctl.current.paused = true; setPaused(true); try { api?.editCancel?.(); } catch {} };
  const resumeNow = () => { ctl.current.paused = false; setPaused(false); const w = ctl.current.wake; ctl.current.wake = null; w && w(); };
  const cancelNow = () => { ctl.current.cancel = true; ctl.current.paused = false; setPaused(false); try { api?.editCancel?.(); } catch {} const w = ctl.current.wake; ctl.current.wake = null; w && w(); };
  const save = async (all: boolean) => {
    if (LicenseService.blockIfLocked({ dynamicCaptions: isDynStyle(captions.style), fx: !!fx.enabled })) return;
    ctl.current = { paused: false, cancel: false, wake: null }; setPaused(false);
    setSteps(changedParts());
    setSaving(true); setPct(0); setErr('');
    const idx = all ? allIdx : [index];
    span.current = idx.length;
    const at = { ...branding.autoTitle, enabled: branding.autoTitle?.enabled !== false };
    const lay = layoutChanged() ? { framing: fr } : {};
    const bo = brandingOut();
    // colours the user gave to words of THIS hook -> a rule by line / word position, so every other clip gets the same lines / first words coloured
    const wcs = (at as any).wordColors as (string | null)[] | undefined;
    const hookRule: any[] = [];
    if (all && wcs && wcs.some(Boolean)) {
      let p = 0;
      hookLines(hookText, (at as any).lines || 2).forEach((l: string, li: number) => {
        const n = hookWordTokens(l).length, cs = wcs.slice(p, p + n); p += n;
        if (!cs.some(Boolean)) return;
        if (n > 0 && cs.every(c => c && c === cs[0])) hookRule.push({ line: li, whole: cs[0] });
        else { const words: any = {}; cs.forEach((c, j) => { if (c) words[j] = c; }); hookRule.push({ line: li, words }); }
      });
    }
    const items = idx.map(i => {
      const { title: _t, wordColors: _wc, ...atNoTitle } = at as any;
      return { index: i, overrides: i === index ? { captions, hookText, autoTitle: at, branding: bo, fx, ...lay } : { captions, autoTitle: atNoTitle, branding: bo, fx, hookRule, ...lay } };
    });
    const labels = changedParts();
    setSaving(false); onStart(items, labels); onClose(); return;
  };

  const ls = hookLines(hookText || 'THE VIRAL TRUTH', hook.lines || 2);
  const maxLen = Math.max(4, ...ls.map((l: string) => l.length));
  const fitMax = Math.max(40, Math.min(400, hookFitMax(ls, hook.fontFamily, (hook.positionY ?? 10) / 100 * 1920, footage, hook.showEmoji !== false && /\p{Extended_Pictographic}/u.test(hookText || ''))));
  const Chip = (p: { on: boolean; onClick: () => void; children: any }) => (
    <button type="button" onClick={p.onClick} className={`px-3 py-1 rounded-full text-[11px] cursor-pointer ${p.on ? 'bg-[#12201a] border border-[#3f9a5a] text-[#8fd0a4] font-bold' : 'bg-[#0f1c16] border border-[#1d3228] text-neutral-400 hover:text-white'}`}>{p.children}</button>
  );
  const Slider = (p: { label: string; v: number; min: number; max: number; on: (n: number) => void }) => (
    <div><div className="flex justify-between text-[11px] text-neutral-300"><span>{p.label}</span><span className="text-[#8fd0a4] font-mono">{p.v}</span></div>
      <input type="range" min={p.min} max={p.max} value={p.v} onChange={e => p.on(parseInt(e.target.value))} className="w-full h-1.5 bg-[#1d3228] rounded-lg appearance-none accent-[#bef264] cursor-pointer" /></div>
  );

  // transcript lines with timestamps (CapCut style)
  const lines = (() => {
    const w = clip.words || []; const out: { t: number; text: string }[] = []; let cur: string[] = [], st = 0;
    w.forEach((x, i) => {
      if (!cur.length) st = x.start;
      cur.push(x.word.trim());
      const next = w[i + 1];
      if (!next || next.start - x.end > 0.6 || cur.length >= 9 || /[.!?؟।]$/.test(x.word.trim())) { out.push({ t: st, text: cur.join(' ') }); cur = []; }
    });
    return out;
  })();

  const [copied, setCopied] = useState('');
  const copyTx = async (withTimes: boolean) => {
    const text = withTimes ? lines.map(l => `[${clock(l.t)}] ${l.text}`).join('\n') : lines.map(l => l.text).join(' ');
    try { await navigator.clipboard.writeText(text); }
    catch { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch {} document.body.removeChild(ta); }
    setCopied(withTimes ? 'times' : 'text'); setTimeout(() => setCopied(''), 1800);
  };

  return (
    <div className="fixed inset-0 z-[300] bg-black/80 flex items-center justify-center p-0 md:p-4">
      <div className="w-full max-w-5xl h-full md:h-[92vh] bg-[#060b09] border border-[#172820] md:rounded-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-[#13211a]">
          <div className="text-sm font-black text-white uppercase tracking-wider truncate">Edit clip <span className="text-[#8fd0a4] normal-case font-semibold ml-2">{clip.title}</span></div>
          <button onClick={onClose} disabled={saving} className="text-neutral-400 hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        {state === 'loading' && <div className="flex-1 flex items-center justify-center text-neutral-400 text-sm gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Preparing preview…</div>}
        {state === 'error' && <div className="flex-1 flex flex-col items-center justify-center gap-3 text-rose-300 text-sm p-8 text-center"><p>{err}</p><button onClick={onClose} className="px-4 py-2 rounded-lg bg-[#12201a] text-white cursor-pointer">Close</button></div>}
        {state === 'ready' && (
          <div className="flex-1 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden">
            <div className="w-full md:w-[380px] shrink-0 flex items-center justify-center p-2 md:p-4 border-b md:border-b-0 md:border-r border-[#13211a]">
              <PhonePreview
                videoUrl={url} canvasRatio={'9:16' as any} framing={base.current.framing} footageRect={footage} captions={captions} grading={base.current.grading} branding={branding}
                words={clip.words || []} currentTime={t} duration={dur} isPlaying={playing} onTimeUpdate={setT} onDurationChange={setDur} onTogglePlay={() => setPlaying(p => !p)}
                safeZone={safe} onSafeZoneChange={setSafe} onPanChange={() => {}} onFramingChange={() => {}} onCaptionsChange={setCaptions} onBrandingChange={setBranding}
                clipTitle={hookText} split={undefined as any} onSplitChange={() => {}}
              />
            </div>
            <div className="flex-1 flex flex-col md:overflow-hidden min-w-0">
              <div className="flex gap-1 px-3 pt-3 border-b border-[#13211a] overflow-x-auto shrink-0">
                {CATS.filter(c => !(c.id === 'layout' && isSplit)).map(({ id, label, Icon }) => (
                  <button key={id} type="button" onClick={() => setCat(id)}
                    className={`px-3.5 py-2 text-xs font-bold flex items-center gap-2 border-b-2 cursor-pointer whitespace-nowrap transition-colors ${cat === id ? 'border-[#bef264] text-[#bef264]' : 'border-transparent text-neutral-400 hover:text-white'}`}>
                    <Icon className="w-4 h-4" />{label}
                  </button>
                ))}
              </div>
              <div className="flex-1 md:overflow-y-auto p-3 md:p-4 space-y-4">
                {cat === 'captions' && (<>
                  <button type="button" onClick={() => setShowTx(true)} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#12201a] border border-[#3f9a5a] text-[#8fd0a4] text-xs font-bold hover:bg-[#183024] cursor-pointer">
                    <ListChecks className="w-4 h-4" /> See transcript of this clip
                  </button>
                  <CaptionsTab captions={captions} onCaptionsChange={setCaptions} hideLanguage />
                </>)}
                {cat === 'effects' && (<>
                  <AutoFxCard fx={fx} setFx={p => setFxState(f => ({ ...f, ...p }))} />
                  <p className="text-[11px] text-neutral-400">Effects are added while the clip renders, so they show in the saved clip, not in this preview. Press Save to apply them.</p>
                </>)}
                {cat === 'hook' && (
                  <section className="p-4 rounded-xl bg-[#0b1410] border border-[#172820] space-y-3 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <div><div className="text-[12px] font-bold text-white">Show the hook</div><div className="text-[10px] text-neutral-500">Turn it off to remove the hook text from this clip.</div></div>
                      <Switch on={Boolean(hookOn)} onToggle={() => setHook({ enabled: !hookOn })} />
                    </div>
                    {hookOn && (<>
                    <div>
                      <label className="text-[11px] font-semibold text-neutral-300">Hook text (this clip)</label>
                      <textarea value={hookText} rows={2} onChange={e => { const nt = e.target.value; setHook({ title: nt, wordColors: remapHookColors(hookText, nt, hook.wordColors) }); setSel({ s: e.target.selectionStart, e: e.target.selectionEnd }); }} onSelect={e => setSel({ s: e.currentTarget.selectionStart, e: e.currentTarget.selectionEnd })} className="mt-1 w-full bg-[#09100d] border border-[#20322a] rounded-lg px-3 py-2 text-xs text-white outline-none resize-none" />
                    </div>
                    <HookEmojiControls at={hook} onChange={patch => setHook(patch)} />
                    <FontPicker label="Hook Font" value={hook.fontFamily} onChange={f => setHook({ fontFamily: f || 'Montserrat Black' })} />
                    <div className="space-y-1">
                      <ColorPicker label={selIdx.length ? 'Colour of the selected words' : 'Hook Colour'} value={(selIdx.length && hook.wordColors?.[selIdx[0]]) || hook.color || '#ffffff'} onChange={applyHookColor} />
                      <p className="text-[10px] text-neutral-500">Select some words in the box above, then pick a colour to change only those words. With nothing selected the colour changes the whole hook.</p>
                      {hook.wordColors?.some(Boolean) && <button type="button" onClick={() => setHook({ wordColors: undefined })} className="text-[10px] text-[#8fd0a4] underline cursor-pointer">Remove the colours of single words</button>}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap"><span className="text-[11px] text-neutral-300">Lines</span>
                      {[1, 2, 3].map(n => <Chip key={n} on={(hook.lines || 2) === n} onClick={() => setHook({ lines: n })}>{n}</Chip>)}</div>
                    <div className="flex items-center gap-2 flex-wrap"><span className="text-[11px] text-neutral-300">Size</span>
                      <Chip on={!hook.size} onClick={() => setHook({ size: hook.size ? undefined : 90 })}>Auto</Chip>
                      {hook.size ? <><input type="range" min={30} max={fitMax} value={Math.min(hook.size, fitMax)} onChange={e => setHook({ size: parseInt(e.target.value) })} className="w-40 h-1.5 bg-[#1d3228] rounded-lg appearance-none accent-[#bef264] cursor-pointer" /><span className="text-[#8fd0a4] font-mono text-[11px]">{Math.min(hook.size, fitMax)}</span></> : null}</div>
                    <Slider label="Position X (%)" v={hook.positionX ?? 50} min={0} max={100} on={n => setHook({ positionX: n })} />
                    <Slider label="Position Y (%)" v={hook.positionY ?? 10} min={0} max={100} on={n => setHook({ positionY: n })} />
                    </>)}
                  </section>
                )}
                {cat === 'layout' && (
                  <section className="space-y-2">
                    {([
                      { id: 'fit-blur', title: 'Fit', Ic: Layers, text: 'Shows the full widescreen video inside the frame. Great for podcasts and interviews.' },
                      { id: 'fill-crop', title: 'Full Crop & Pan', Ic: Crop, text: 'Fills the full frame. Pan left or right to frame the speaker.' },
                      { id: 'custom-scale', title: 'Custom', Ic: SlidersHorizontal, text: 'Set the zoom and position yourself.' },
                    ] as const).map(m => {
                      const on = fr.mode === m.id; const bg = fr.fitBackground || 'blur';
                      const Bg = (<div className="flex items-center gap-2 flex-wrap"><span className="text-[11px] text-neutral-300">Background</span><Chip on={bg === 'blur'} onClick={() => setFr((f: any) => ({ ...f, fitBackground: 'blur' }))}>Blurred</Chip><Chip on={bg === 'black'} onClick={() => setFr((f: any) => ({ ...f, fitBackground: 'black' }))}>Black</Chip></div>);
                      return (
                        <div key={m.id} onClick={() => setFr((f: any) => ({ ...f, mode: m.id }))} className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${on ? 'bg-[#0e1b15] border-[#3f9a5a] ring-1 ring-[#3f9a5a]/40' : 'bg-[#0b1410] border-[#172820] hover:border-[#263c32]'}`}>
                          <div className="flex items-center gap-2 text-[13px] font-bold text-white"><m.Ic className="w-4 h-4 text-[#8fd0a4]" />{m.title}</div>
                          <p className="text-[11px] text-neutral-400 mt-1">{m.text}</p>
                          {on && (
                            <div className="mt-3 pt-3 border-t border-[#1d3228] space-y-3" onClick={e => e.stopPropagation()}>
                              {m.id === 'fit-blur' && (<>{Bg}{bg === 'blur' && <Slider label="Backdrop blur (px)" v={fr.blurIntensity ?? 18} min={0} max={48} on={n => setFr((f: any) => ({ ...f, blurIntensity: n }))} />}<Slider label="Corner radius (px)" v={fr.innerBorderRadius ?? 12} min={0} max={24} on={n => setFr((f: any) => ({ ...f, innerBorderRadius: n }))} /></>)}
                              {m.id === 'fill-crop' && <Slider label="Horizontal pan (%)" v={fr.panX ?? 0} min={-50} max={50} on={n => setFr((f: any) => ({ ...f, panX: n, autoReframing: false }))} />}
                              {m.id === 'custom-scale' && (<><Slider label="Zoom (%)" v={fr.customScale ?? 100} min={50} max={250} on={n => setFr((f: any) => ({ ...f, customScale: n }))} /><Slider label="Horizontal position (%)" v={fr.offsetX ?? 0} min={-50} max={50} on={n => setFr((f: any) => ({ ...f, offsetX: n }))} /><Slider label="Vertical position (%)" v={fr.offsetY ?? 0} min={-50} max={50} on={n => setFr((f: any) => ({ ...f, offsetY: n }))} /><Slider label="Corner radius (px)" v={fr.innerBorderRadius ?? 12} min={0} max={24} on={n => setFr((f: any) => ({ ...f, innerBorderRadius: n }))} />{Bg}</>)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <p className="text-[11px] text-neutral-400">The new layout is applied while the clip renders, so it shows in the saved clip, not in this preview. Press Apply to use it.</p>
                  </section>
                )}
                {cat === 'banner' && <BrandingTab branding={branding} onBrandingChange={setBranding} clipTitle={hookText} only="banner" />}
                {cat === 'watermark' && <BrandingTab branding={branding} onBrandingChange={setBranding} clipTitle={hookText} only="watermark" />}
                {cat === 'outro' && <BrandingTab branding={branding} onBrandingChange={setBranding} clipTitle={hookText} only="outro" previewVideo={url} previewFraming={fr} />}
                {cat === 'starthook' && <BrandingTab branding={branding} onBrandingChange={setBranding} clipTitle={hookText} only="starthook" />}
                {cat === 'voiceover' && <BrandingTab branding={branding} onBrandingChange={setBranding} clipTitle={hookText} only="voiceover" />}
                {cat === 'music' && <BrandingTab branding={branding} onBrandingChange={setBranding} clipTitle={hookText} only="music" />}
              </div>
            </div>
          </div>
        )}
        {state === 'ready' && (
          <div className="px-5 py-3 border-t border-[#13211a] flex items-center justify-between gap-3 flex-wrap">
            {saving ? (
              <div className="flex-1 text-xs text-[#8fd0a4]">Applying your changes…</div>
            ) : (<>
              <span className="text-[10px] text-neutral-500 max-w-xs">Applying to all keeps each clip's own hook text; style, banner, watermark and music are shared.</span>
              <div className="flex gap-2">
                <button onClick={() => save(false)} className="px-4 py-2 rounded-lg bg-[#12201a] border border-[#3f9a5a] text-[#8fd0a4] text-xs font-black flex items-center gap-2 cursor-pointer"><Save className="w-4 h-4" /> Apply to this clip</button>
                {total > 1 && <button onClick={() => save(true)} className="px-4 py-2 rounded-lg bg-[#bef264] text-black text-xs font-black cursor-pointer">Apply to all clips ({total})</button>}
              </div>
            </>)}
          </div>
        )}
        {saving && (
          <div className="fixed inset-0 z-[320] bg-[#050b08] flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl bg-[#0a130f] border border-[#172820] p-6">
              <div className="text-[11px] font-black uppercase tracking-wider text-[#8fd0a4] mb-1">Updating your clips</div>
              <div className="text-white text-lg font-black mb-1">{paused ? 'Paused' : (job || 'Rendering this clip')}</div>
              <div className="h-2 rounded-full bg-[#13211a] overflow-hidden mb-1"><div className="h-full bg-[#bef264] transition-all" style={{ width: pct + '%' }} /></div>
              <div className="text-[11px] text-neutral-400 font-mono mb-4">{pct}%</div>
              <div className="space-y-2 mb-5">
                {['Preparing the clip', ...steps.map(x => 'Applying ' + x.toLowerCase()), 'Rendering ' + (job ? 'clips' : 'the clip'), 'Saving'].map((lab, i, arr) => {
                  const last = i === arr.length - 1, render = i === arr.length - 2;
                  const done = i === 0 ? true : render ? false : last ? false : pct > 0 || !paused;
                  return (
                    <div key={lab} className="flex items-center gap-3 text-sm">
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center ${done ? 'bg-[#bef264] text-black' : render && !paused ? 'bg-[#12201a] border border-[#3f9a5a]' : 'bg-[#12201a] border border-[#20322a]'}`}>{done ? <Check className="w-3 h-3" /> : render && !paused ? <Loader2 className="w-3 h-3 animate-spin text-[#8fd0a4]" /> : null}</span>
                      <span className={done ? 'text-neutral-300' : render ? 'text-white font-bold' : 'text-neutral-500'}>{lab}{render ? ` · ${pct}%` : ''}</span>
                    </div>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={paused ? resumeNow : pauseNow} className="flex-1 py-2.5 rounded-lg bg-[#12201a] border border-[#3f9a5a] text-[#8fd0a4] text-xs font-black flex items-center justify-center gap-2 cursor-pointer">{paused ? <><Play className="w-4 h-4" /> Resume pipeline</> : <><Pause className="w-4 h-4" /> Pause pipeline</>}</button>
                <button type="button" onClick={cancelNow} className="flex-1 py-2.5 rounded-lg bg-[#2a1414] border border-[#6b2a2a] text-[#f3a0a0] text-xs font-black flex items-center justify-center gap-2 cursor-pointer"><Square className="w-4 h-4" /> Cancel pipeline</button>
              </div>
              <p className="text-[10px] text-neutral-500 mt-3">Clips that are already finished keep their new look. Pausing restarts the clip that is being rendered when you resume.</p>
            </div>
          </div>
        )}
        {showTx && (
          <div className="fixed inset-0 z-[310] bg-black/70 flex items-center justify-center p-4" onMouseDown={e => { if (e.target === e.currentTarget) setShowTx(false); }}>
            <div className="w-full max-w-md max-h-[80vh] flex flex-col rounded-2xl bg-[#0a130f] border border-[#172820] overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-[#13211a]">
                <span className="text-xs font-black uppercase tracking-wider text-white">Transcript</span>
                <button onClick={() => setShowTx(false)} className="text-neutral-400 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              {lines.length > 0 && (
                <div className="flex gap-2 px-4 py-2 border-b border-[#13211a]">
                  <button type="button" onClick={() => copyTx(true)} className="flex-1 py-1.5 rounded-lg text-[11px] font-bold bg-[#bef264] text-black cursor-pointer">{copied === 'times' ? 'Copied!' : 'Copy with timestamps'}</button>
                  <button type="button" onClick={() => copyTx(false)} className="flex-1 py-1.5 rounded-lg text-[11px] font-bold bg-[#12201a] border border-[#20322a] text-neutral-200 cursor-pointer">{copied === 'text' ? 'Copied!' : 'Copy as paragraph'}</button>
                </div>
              )}
              <div className="overflow-y-auto p-2">
                {lines.length === 0 && <p className="p-4 text-xs text-neutral-400">No transcript for this clip.</p>}
                {lines.map((l, i) => (
                  <button key={i} type="button" onClick={() => { setT(l.t); setShowTx(false); }} className="w-full flex gap-3 text-left px-3 py-2 rounded-lg hover:bg-[#12201a] cursor-pointer">
                    <span className="text-[11px] font-mono text-[#bef264] w-10 shrink-0 pt-0.5">{clock(l.t)}</span>
                    <span className="text-[13px] text-neutral-200 leading-snug">{l.text}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
