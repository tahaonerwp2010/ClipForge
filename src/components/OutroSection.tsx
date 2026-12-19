import React, { useRef } from 'react';
import { Switch, Disclose } from './common/Switch';
import { Clapperboard, ImagePlus, Trash2 } from 'lucide-react';
import { BrandingConfig } from '../types/clipper';
import { FontPicker } from './common/FontPicker';
import { ColorPicker } from './common/ColorPicker';

// End screen: at the end of every clip a transition leads to a plain / gradient screen with your text and optional logo.
export const TRANSITIONS: [string, string][] = [['fade', 'Fade'], ['dip', 'Dip to black'], ['dissolve', 'Dissolve'], ['slideup', 'Slide up'], ['slideleft', 'Slide left'], ['wipe', 'Wipe'], ['circle', 'Circle open'], ['zoom', 'Zoom in'], ['pixel', 'Pixelate'], ['blur', 'Blur']];
const BGS: [string, string][] = [['black', 'Black'], ['dark', 'Dark'], ['color', 'Colour'], ['gradient', 'Gradient']];
const ANIMS: [string, string][] = [['pop', 'Pop'], ['fade', 'Fade in'], ['rise', 'Rise'], ['slide', 'Slide in'], ['none', 'None']];
const PRESETS: { name: string; text: string; subtext: string }[] = [
  { name: 'Full episode', text: 'Full episode on YouTube', subtext: '@yourchannel' },
  { name: 'Follow', text: 'Follow for more', subtext: '@yourhandle' },
  { name: 'Watch full video', text: 'Watch the full video', subtext: 'Link in bio' },
  { name: 'Part 2', text: 'Part 2 coming soon', subtext: 'Follow so you don’t miss it' },
];

const Chip: React.FC<{ on: boolean; onClick: () => void; children: React.ReactNode }> = ({ on, onClick, children }) => (
  <button type="button" onClick={onClick} className={`px-2.5 py-1 rounded-full text-[11px] cursor-pointer whitespace-nowrap ${on ? 'bg-[#12201a] border border-[#3f9a5a] text-[#8fd0a4] font-bold' : 'bg-[#0f1c16] border border-[#1d3228] text-neutral-400 hover:text-white'}`}>{children}</button>
);

export const OutroSection: React.FC<{ branding: BrandingConfig; onBrandingChange: (b: BrandingConfig) => void; previewVideo?: string; framing?: any }> = ({ branding, onBrandingChange, previewVideo, framing }) => {
  const o: any = branding.outro || {};
  const on = !!o.enabled;
  const set = (patch: any) => onBrandingChange({ ...branding, outro: { text: '', subtext: '', duration: 2.5, transition: 'fade', transitionSec: 0.6, bg: 'black', textColor: '#FFFFFF', accentColor: '#BEF264', anim: 'pop', size: 100, imageSize: 40, upper: true, color: '#0b3d2a', color2: '#000000', ...o, ...patch } });
  const pickImage = async () => {
    const img = await (window as any).electronAPI?.pickImage?.();
    if (img) { set({ image: img }); return; }
    if ((window as any).electronAPI?.pickImage) return;
    const input = document.createElement('input'); input.type = 'file'; input.accept = '.png,.jpg,.jpeg,.jfif,.webp,image/*';
    input.onchange = () => { const f = input.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => set({ image: { path: '', name: f.name, dataUrl: String(r.result) } }); r.readAsDataURL(f); };
    input.click();
  };
  const bgCss = o.bg === 'gradient' ? `linear-gradient(180deg, ${o.color || '#0b3d2a'}, ${o.color2 || '#000000'})` : o.bg === 'color' ? (o.color || '#0b3d2a') : o.bg === 'dark' ? '#0b0f0d' : '#000';
  const dur = Math.max(1, Math.min(8, +o.duration || 2.5));
  const overlay = o.mode === 'overlay';
  const px = o.posX ?? 50, py = o.posY ?? (o.image && !overlay ? 58 : 47);
  const boxRef = useRef<HTMLDivElement>(null);
  const [bodyOpen, setBodyOpen] = React.useState(true);
  const place = (e: React.PointerEvent) => { const r = boxRef.current?.getBoundingClientRect(); if (!r) return; set({ posX: Math.round(Math.max(10, Math.min(90, (e.clientX - r.left) / r.width * 100))), posY: Math.round(Math.max(5, Math.min(95, (e.clientY - r.top) / r.height * 100))) }); };
  const half = Math.min(42, px, 100 - px), unit = 7.22 * (o.size ?? 100) / 100;      // 1080-wide video: font = 78 px = 7.22% of the width (same maths as the renderer)
  const outPx = overlay ? Math.max(0, (o.outline ?? 6)) / 1080 * 100 : 0;
  return (
    <section className={`p-4 rounded-xl border transition-all space-y-3 ${on ? 'bg-[#0e1a15] border-[#3f9a5a] shadow-md shadow-[#3f9a5a]/10' : 'bg-[#0b1410] border-[#1a2c24]'}`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-2"><span className={`w-6 h-6 rounded-lg flex items-center justify-center ${on ? 'bg-[#3f9a5a]/20 text-[#8fd0a4]' : 'bg-neutral-800 text-neutral-400'}`}><Clapperboard className="w-3.5 h-3.5" /></span> End screen</div>
          <p className="text-[10px] text-neutral-400 mt-0.5">At the end of every clip a transition leads to a screen with your message (call to action, channel name, logo…).</p>
        </div>
        <Switch on={Boolean(on)} onToggle={() => set({ enabled: !on })} />
      </div>
      {on && <Disclose open={bodyOpen} onToggle={() => setBodyOpen(v => !v)} label="end screen settings" />}
      {on && bodyOpen && (
        <div className="flex gap-4 flex-wrap md:flex-nowrap">
          <div className="flex-1 min-w-[240px] space-y-3 text-[11px]">
            <div className="flex gap-1.5 flex-wrap">{PRESETS.map(p => <Chip key={p.name} on={o.text === p.text} onClick={() => set({ text: p.text, subtext: p.subtext })}>{p.name}</Chip>)}</div>
            <div className="space-y-1">
              <label className="text-neutral-400">Main text</label>
              <textarea value={o.text || ''} rows={2} maxLength={120} onChange={e => set({ text: e.target.value })} placeholder="Full episode: Global Southing on YouTube" className="w-full bg-[#09100d] border border-[#20322a] rounded-lg px-2 py-1.5 text-xs text-white outline-none resize-none" />
            </div>
            <div className="space-y-1">
              <label className="text-neutral-400">Second line (handle, link, …)</label>
              <input value={o.subtext || ''} maxLength={80} onChange={e => set({ subtext: e.target.value })} placeholder="@globalsouthing" className="w-full bg-[#09100d] border border-[#20322a] rounded-lg px-2 py-1.5 text-xs text-white outline-none" />
            </div>
            <div className="space-y-1"><div className="text-neutral-400">How it appears</div>
              <div className="flex gap-1.5 flex-wrap"><Chip on={!overlay} onClick={() => set({ mode: 'screen' })}>Separate screen after the clip</Chip><Chip on={overlay} onClick={() => set({ mode: 'overlay' })}>On the clip (no black screen)</Chip></div>
              {overlay && <p className="text-[10px] text-neutral-500">The message shows on the last seconds of the clip. The clip does not get longer. If your hook is in the same place, it is hidden for those seconds.</p>}</div>
            {overlay && <>
              <label className="flex items-center gap-2 text-neutral-400">Show for the last <input type="range" min={1} max={8} step={0.5} value={o.overlaySec ?? 3} onChange={e => set({ overlaySec: +e.target.value })} className="flex-1 accent-[#bef264]" /><span className="font-mono text-[#8fd0a4] w-10 text-right">{o.overlaySec ?? 3}s</span></label>
              <label className="flex items-center gap-2 text-neutral-400">Darken the clip behind <input type="range" min={0} max={80} step={5} value={o.dim ?? 0} onChange={e => set({ dim: +e.target.value })} className="flex-1 accent-[#bef264]" /><span className="font-mono text-[#8fd0a4] w-10 text-right">{o.dim ?? 0}%</span></label>
              <label className="flex items-center gap-2 text-neutral-400">Text outline <input type="range" min={0} max={14} value={o.outline ?? 6} onChange={e => set({ outline: +e.target.value })} className="flex-1 accent-[#bef264]" /><span className="font-mono text-[#8fd0a4] w-10 text-right">{o.outline ?? 6}</span></label>
            </>}
            <div className="grid grid-cols-2 gap-3">
              <label className="flex items-center gap-2 text-neutral-400">Left / right <input type="range" min={10} max={90} value={px} onChange={e => set({ posX: +e.target.value })} className="flex-1 accent-[#bef264]" /></label>
              <label className="flex items-center gap-2 text-neutral-400">Up / down <input type="range" min={5} max={95} value={py} onChange={e => set({ posY: +e.target.value })} className="flex-1 accent-[#bef264]" /></label>
            </div>
            <p className="text-[10px] text-neutral-500 -mt-1">You can also click or drag inside the preview to place the text.{overlay ? ' The preview shows your own video with only this message on it (the hook, banner and watermark are not shown here).' : ''}</p>
            {!overlay && <div className="flex items-center gap-2 flex-wrap">
              <span className="text-neutral-400">Logo / picture</span>
              {o.image ? (<>
                <img src={o.image.dataUrl} alt="" className="h-8 w-8 object-contain rounded bg-black/40" />
                <button type="button" onClick={() => set({ image: undefined })} className="text-[10px] text-rose-400 hover:underline cursor-pointer font-bold flex items-center gap-1"><Trash2 className="w-3 h-3" /> Remove</button>
              </>) : (
                <button type="button" onClick={pickImage} className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#12201a] border border-[#3f9a5a] text-[#8fd0a4] font-bold cursor-pointer"><ImagePlus className="w-3.5 h-3.5" /> Add picture</button>
              )}
            </div>}
            {!overlay && o.image && <label className="flex items-center gap-2 text-neutral-400">Picture size <input type="range" min={10} max={80} value={o.imageSize ?? 40} onChange={e => set({ imageSize: +e.target.value })} className="flex-1 accent-[#bef264]" /><span className="font-mono text-[#8fd0a4] w-9 text-right">{o.imageSize ?? 40}%</span></label>}
            {!overlay && <>
            <div className="space-y-1"><div className="text-neutral-400">Transition into the end screen</div><div className="flex gap-1.5 flex-wrap">{TRANSITIONS.map(([id, l]) => <Chip key={id} on={(o.transition || 'fade') === id} onClick={() => set({ transition: id })}>{l}</Chip>)}</div></div>
            <div className="space-y-1"><div className="text-neutral-400">Background</div><div className="flex gap-1.5 flex-wrap">{BGS.map(([id, l]) => <Chip key={id} on={(o.bg || 'black') === id} onClick={() => set({ bg: id })}>{l}</Chip>)}</div></div>
            {(o.bg === 'color' || o.bg === 'gradient') && (
              <div className="flex gap-4 flex-wrap">
                <ColorPicker label={o.bg === 'gradient' ? 'Top colour:' : 'Colour:'} value={o.color || '#0b3d2a'} onChange={(c: string) => set({ color: c })} />
                {o.bg === 'gradient' && <ColorPicker label="Bottom colour:" value={o.color2 || '#000000'} onChange={(c: string) => set({ color2: c })} />}
              </div>
            )}
            </>}
            <div className="space-y-1"><div className="text-neutral-400">Text animation</div><div className="flex gap-1.5 flex-wrap">{ANIMS.map(([id, l]) => <Chip key={id} on={(o.anim || 'pop') === id} onClick={() => set({ anim: id })}>{l}</Chip>)}</div></div>
            <FontPicker label="Font" value={o.fontFamily || 'Montserrat Black'} onChange={(f?: string) => set({ fontFamily: f || 'Montserrat Black' })} />
            <div className="flex gap-4 flex-wrap">
              <ColorPicker label="Text colour:" value={o.textColor || '#FFFFFF'} onChange={(c: string) => set({ textColor: c })} />
              <ColorPicker label="Second line colour:" value={o.accentColor || '#BEF264'} onChange={(c: string) => set({ accentColor: c })} />
            </div>
            <label className="flex items-center gap-2 text-neutral-400">Text size <input type="range" min={50} max={160} value={o.size ?? 100} onChange={e => set({ size: +e.target.value })} className="flex-1 accent-[#bef264]" /><span className="font-mono text-[#8fd0a4] w-10 text-right">{o.size ?? 100}%</span></label>
            {!overlay && <><label className="flex items-center gap-2 text-neutral-400">Length <input type="range" min={1.5} max={6} step={0.5} value={dur} onChange={e => set({ duration: +e.target.value })} className="flex-1 accent-[#bef264]" /><span className="font-mono text-[#8fd0a4] w-10 text-right">{dur}s</span></label>
            <label className="flex items-center gap-2 text-neutral-400">Transition speed <input type="range" min={0.3} max={1.2} step={0.1} value={o.transitionSec ?? 0.6} onChange={e => set({ transitionSec: +e.target.value })} className="flex-1 accent-[#bef264]" /><span className="font-mono text-[#8fd0a4] w-10 text-right">{(o.transitionSec ?? 0.6).toFixed(1)}s</span></label></>}
            <label className="flex items-center gap-2 text-neutral-300 cursor-pointer"><input type="checkbox" checked={o.upper !== false} onChange={e => set({ upper: e.target.checked })} className="accent-[#bef264]" /> CAPITAL LETTERS</label>
            {!overlay && <p className="text-[10px] text-neutral-500">The end screen is added after the last second of the clip, so nothing that is said gets cut. The clip gets {dur - (o.transitionSec ?? 0.6) > 0 ? (dur - (o.transitionSec ?? 0.6)).toFixed(1) : 0}s longer.</p>}
          </div>
          <div className="shrink-0 mx-auto md:mx-0">
            <div className="text-[10px] text-neutral-500 mb-1 text-center">Preview</div>
            <div ref={boxRef} onPointerDown={e => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); place(e); }} onPointerMove={e => { if (e.buttons) place(e); }}
              className="relative w-[160px] rounded-xl overflow-hidden border border-[#20322a] cursor-crosshair select-none touch-none" style={{ aspectRatio: '9 / 16', containerType: 'inline-size', background: overlay ? 'linear-gradient(160deg,#5b7a8c,#2d3f4a 55%,#6b5a48)' : bgCss }}>
              {overlay && previewVideo && (() => {
                const fr: any = framing || {}, mode = fr.mode || 'fit-blur', bgOn = fr.fitBackground !== 'black', bl = Math.round((fr.blurIntensity ?? 18) * 0.5), cs = fr.customScale ?? 100, rad = Math.round((fr.innerBorderRadius ?? 12) * 0.4);
                const seek = (e: React.SyntheticEvent<HTMLVideoElement>) => { try { const v = e.currentTarget; if (v.duration > 8) v.currentTime = v.duration * 0.3; } catch { /* ignore */ } };
                const V = (cls: string, st?: React.CSSProperties) => <video src={previewVideo} muted loop autoPlay playsInline aria-hidden onLoadedMetadata={seek} className={cls + ' pointer-events-none'} style={st} />;
                const back = bgOn && mode !== 'fill-crop' ? V('absolute inset-0 w-full h-full object-cover scale-125', { filter: `blur(${bl}px) brightness(${1 - (fr.backdropDarken ?? 0.3)})` }) : null;
                if (mode === 'fill-crop') return V('absolute inset-0 w-full h-full object-cover', { objectPosition: `${Math.max(0, Math.min(100, 50 + (fr.panX ?? 0)))}% center` });
                if (mode === 'custom-scale') return <>{back}<div className="absolute left-1/2 top-1/2 overflow-hidden" style={{ width: `${cs}%`, transform: `translate(calc(-50% + ${fr.offsetX ?? 0}% * 100 / ${cs}), calc(-50% + ${fr.offsetY ?? 0}% * 100 / ${cs}))`, borderRadius: rad, boxShadow: fr.innerShadow ? '0 4px 10px rgba(0,0,0,.9)' : 'none' }}>{V('w-full block')}</div></>;
                return <>{back}<div className="absolute left-0 right-0 top-1/2 overflow-hidden" style={{ transform: `translateY(calc(-50% + ${fr.offsetY ?? 0}%))`, borderRadius: rad, boxShadow: fr.innerShadow ? '0 4px 10px rgba(0,0,0,.9)' : 'none' }}>{V('w-full block')}</div></>;
              })()}
              {overlay && (o.dim ?? 0) > 0 && <div className="absolute inset-0 bg-black" style={{ opacity: (o.dim ?? 0) / 100 }} />}
              <div className="absolute text-center" style={{ left: `${px}%`, top: `${py}%`, transform: 'translate(-50%,-50%)', width: `${half * 2}%` }}>
                {!overlay && o.image && <img src={o.image.dataUrl} alt="" draggable={false} className="absolute left-1/2 object-contain" style={{ bottom: '100%', transform: 'translateX(-50%)', width: `${o.imageSize ?? 40}cqw`, marginBottom: `${unit * 0.35}cqw` }} />}
                {o.text && <div style={{ color: o.textColor || '#fff', fontFamily: `'${o.fontFamily || 'Montserrat Black'}', sans-serif`, fontSize: `${unit}cqw`, lineHeight: 1.2, whiteSpace: 'pre-line', wordBreak: 'break-word', textTransform: o.upper === false ? 'none' : 'uppercase', WebkitTextStroke: outPx ? `${outPx * 2}cqw #000` : undefined, paintOrder: 'stroke fill' }}>{o.text}</div>}
                {o.subtext && <div style={{ color: o.accentColor || '#bef264', fontFamily: `'${o.fontFamily || 'Montserrat Black'}', sans-serif`, fontSize: `${unit * 0.52}cqw`, lineHeight: 1.2, whiteSpace: 'pre-line', marginTop: o.text ? `${unit * 0.35}cqw` : 0, WebkitTextStroke: outPx ? `${outPx * 2 * 0.6}cqw #000` : undefined, paintOrder: 'stroke fill' }}>{o.subtext}</div>}
              </div>
              <div className="absolute w-2 h-2 rounded-full border border-white/70 pointer-events-none" style={{ left: `${px}%`, top: `${py}%`, transform: 'translate(-50%,-50%)' }} />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
