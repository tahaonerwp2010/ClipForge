// Pieces shared by the Blocky Story and Motion Explainer studios, styled like the normal studio (forest background, step tabs, option cards with icon + glow).
import React from 'react';
import { Switch } from '../common/Switch';
import { SlidersHorizontal, ChevronDown } from 'lucide-react';
import { FontService } from '../../services/fontService';

export const FOREST_BG: React.CSSProperties = { backgroundColor: '#030806', backgroundImage: 'linear-gradient(rgba(3,8,6,0.50), rgba(3,8,6,0.64)), url(./main-bg.jpg)', backgroundSize: 'cover', backgroundPosition: 'center bottom', backgroundAttachment: 'local' };
export const card = 'rounded-2xl border border-[#1d3228] bg-[#0b1611] p-4';
export const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bef264]/70';
export const btn = `px-3.5 min-h-[40px] rounded-xl bg-[#14231c] hover:bg-[#21332a] border border-[#263c32] text-neutral-100 font-bold text-xs cursor-pointer flex items-center gap-2 ${ring}`;
export const lab = 'text-[11px] font-bold text-neutral-300 mb-1.5 block';
export const field = `w-full min-h-[40px] rounded-lg bg-[#0f1c16] border border-[#1d3228] px-3 py-2 text-xs text-white outline-none focus:border-[#3f9a5a] ${ring}`;

export const Seg: React.FC<{ value: string; onChange: (v: string) => void; items: [string, string][] }> = ({ value, onChange, items }) => (
  <div className="flex gap-1.5 flex-wrap" role="radiogroup">{items.map(([v, t]) => (
    <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={`px-3 min-h-[34px] rounded-lg text-[11px] font-bold border cursor-pointer ${ring} ${value === v ? 'bg-[#bef264] text-black border-[#bef264]' : 'bg-[#0f1c16] text-neutral-200 border-[#1d3228] hover:bg-[#162a21]'}`}>{t}</button>
  ))}</div>
);
// An on/off option: icon chip + switch, and the card glows green while it is on (same as the Branding options)
export const Toggle: React.FC<{ on: boolean; onChange: (v: boolean) => void; text: string; hint?: string; disabled?: boolean; Icon?: React.ComponentType<{ className?: string }> }> = ({ on, onChange, text, hint, disabled, Icon = SlidersHorizontal }) => {
  const lit = on && !disabled;
  return (
    <div className={`flex items-center gap-3 w-full rounded-xl border p-3 transition ${lit ? 'bg-[#0e1a15] border-[#3f9a5a] shadow-md shadow-[#3f9a5a]/10' : 'bg-[#0c1712] border-[#182a22]'}`}>
      <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${lit ? 'bg-[#1b3a28] text-[#bef264]' : 'bg-[#13241b] text-neutral-400'}`}><Icon className="w-4 h-4" /></span>
      <button type="button" disabled={disabled} onClick={() => onChange(!on)} className="text-left min-w-0 flex-1 cursor-pointer disabled:cursor-not-allowed"><span className="block text-xs font-bold text-neutral-100">{text}</span>{hint && <span className="block text-[10px] text-neutral-500">{hint}</span>}</button>
      <Switch on={lit} onToggle={() => onChange(!on)} label={text} disabled={disabled} />
    </div>
  );
};
export const Slider: React.FC<{ value: number; min: number; max: number; step?: number; onChange: (v: number) => void; text: string; fmt?: (v: number) => string }> = ({ value, min, max, step = 1, onChange, text, fmt }) => (
  <label className="block"><span className={lab}>{text}: <span className="text-[#bef264]">{fmt ? fmt(value) : value}</span></span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} className="w-full accent-[#7ddc4a]" /></label>
);
export const Color: React.FC<{ value: string; onChange: (v: string) => void; text: string }> = ({ value, onChange, text }) => (
  <label className="flex items-center gap-2 text-[11px] font-bold text-neutral-300"><input type="color" value={value} onChange={e => onChange(e.target.value)} className="w-8 h-8 rounded cursor-pointer bg-transparent border border-[#1d3228]" />{text}</label>
);
// The numbered step cards ("1 Story / 2 Voice ..."), like the tabs of the normal studio
export function StepTabs<T extends string>({ tabs, value, onChange }: { tabs: [T, string, string][]; value: T; onChange: (t: T) => void }) {
  return (
    <div className={`grid grid-cols-2 ${tabs.length > 4 ? 'md:grid-cols-3 lg:grid-cols-6' : 'md:grid-cols-4'} gap-2`} role="tablist">
      {tabs.map(([id, title, sub], i) => { const on = value === id; return (
        <button key={id} type="button" role="tab" aria-selected={on} onClick={() => onChange(id)} className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${ring} ${on ? 'bg-[#0f1c16] border-[#3f9a5a] ring-1 ring-[#3f9a5a]/40 shadow-sm' : 'bg-[#0c1712] border-[#182a22] hover:border-[#263c32]'}`}>
          <div className="flex items-center gap-2"><span className={`w-5 h-5 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${on ? 'bg-[#bef264] text-black' : 'bg-[#192c23] text-neutral-400'}`}>{i + 1}</span><span className={`font-bold text-xs truncate ${on ? 'text-white' : 'text-neutral-300'}`}>{title}</span></div>
          <div className="text-[10px] text-neutral-500 mt-1 pl-7 truncate">{sub}</div>
        </button>); })}
    </div>
  );
}

// Font list where every name is written in its own font (like the font picker of the normal studio)
export const FontSelect: React.FC<{ id?: string; value: string; fonts: string[]; onChange: (f: string) => void }> = ({ id, value, fonts, onChange }) => {
  const [open, setOpen] = React.useState(false);
  const [, force] = React.useState(0);
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { FontService.init(); return FontService.subscribe(() => force(n => n + 1)); }, []);
  React.useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const list = fonts.length ? fonts : ['Lilita One'];
  return (
    <div ref={box} className="relative">
      <button id={id} type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(o => !o)} className={`${field} flex items-center justify-between cursor-pointer text-left`} style={{ fontFamily: `"${value}", sans-serif`, fontSize: 15 }}>
        <span className="truncate">{value}</span><ChevronDown className="w-4 h-4 text-neutral-400 shrink-0" />
      </button>
      {open && (
        <ul role="listbox" className="absolute z-30 mt-1 w-full max-h-72 overflow-y-auto rounded-xl border border-[#263c32] bg-[#0b1611] shadow-xl py-1">
          {list.map(f => (
            <li key={f} role="option" aria-selected={f === value}>
              <button type="button" onClick={() => { onChange(f); setOpen(false); }} className={`w-full text-left px-3 py-2 text-[17px] cursor-pointer hover:bg-[#14231c] ${f === value ? 'text-[#bef264] bg-[#102019]' : 'text-neutral-100'}`} style={{ fontFamily: `"${f}", sans-serif` }}>{f}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
