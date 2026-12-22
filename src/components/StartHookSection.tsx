import React from 'react';
import { Switch } from './common/Switch';
import { Zap } from 'lucide-react';
import { BrandingConfig } from '../types/clipper';

const TRANS: [string, string][] = [['flash', 'White flash'], ['dip', 'Dip to black'], ['zoom', 'Zoom'], ['glitch', 'Pixel glitch'], ['blur', 'Blur'], ['circle', 'Circle'], ['wipe', 'Wipe'], ['slide', 'Slide'], ['fade', 'Fade']];
const Chip: React.FC<{ on: boolean; onClick: () => void; children: React.ReactNode }> = ({ on, onClick, children }) => (
  <button type="button" onClick={onClick} className={`px-2.5 py-1 rounded-full text-[11px] cursor-pointer whitespace-nowrap ${on ? 'bg-[#12201a] border border-[#3f9a5a] text-[#8fd0a4] font-bold' : 'bg-[#0f1c16] border border-[#1d3228] text-neutral-400 hover:text-white'}`}>{children}</button>
);

// Starting hook: the most powerful sentence of the clip is played first (like many podcast shorts), then a riser / suspense sound and a transition lead into the clip from its very beginning.
export const StartHookSection: React.FC<{ branding: BrandingConfig; onBrandingChange: (b: BrandingConfig) => void }> = ({ branding, onBrandingChange }) => {
  const o = branding.startHook || { enabled: false };
  const on = !!o.enabled;
  const set = (patch: any) => onBrandingChange({ ...branding, startHook: { seconds: 4, transition: 'flash', transitionSec: 0.35, sfx: true, ...o, ...patch } });
  return (
    <section className={`p-4 rounded-xl border transition-all space-y-3 ${on ? 'bg-[#0e1a15] border-[#3f9a5a] shadow-md shadow-[#3f9a5a]/10' : 'bg-[#0b1410] border-[#1a2c24]'}`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-2"><span className={`w-6 h-6 rounded-lg flex items-center justify-center ${on ? 'bg-[#3f9a5a]/20 text-[#8fd0a4]' : 'bg-neutral-800 text-neutral-400'}`}><Zap size={13} /></span>Starting hook</div>
          <p className="text-[10px] text-neutral-400 mt-0.5">The strongest sentence of the clip plays first as a teaser. Then a riser sound and a transition lead into the clip, which starts from the beginning as normal.</p>
        </div>
        <Switch on={on} onToggle={() => set({ enabled: !on })} />
      </div>
      {on && (
        <div className="space-y-3 text-[11px]">
          <div className="flex items-center gap-3">
            <span className="text-neutral-400 w-24">Teaser length</span>
            <input type="range" min={2.5} max={8} step={0.5} value={o.seconds ?? 4} onChange={e => set({ seconds: parseFloat(e.target.value) })} className="w-40 h-1.5 bg-[#1d3228] rounded-lg appearance-none accent-[#bef264] cursor-pointer" />
            <span className="text-neutral-300 tabular-nums">up to {(o.seconds ?? 4).toFixed(1)}s</span>
          </div>
          <div className="space-y-1">
            <div className="text-neutral-400">Transition into the clip</div>
            <div className="flex gap-1.5 flex-wrap">{TRANS.map(([k, l]) => <Chip key={k} on={(o.transition || 'flash') === k} onClick={() => set({ transition: k })}>{l}</Chip>)}</div>
          </div>
          <div className="flex items-center justify-between"><span className="text-neutral-300">Riser + impact sound</span><Switch on={o.sfx !== false} onToggle={() => set({ sfx: o.sfx === false })} /></div>
          <p className="text-[10px] text-neutral-500 leading-relaxed">The sentence is picked from the clip's own words (the one that matches the hook and title best). If a clip has no strong sentence it simply starts normally. This makes every clip a few seconds longer.</p>
        </div>
      )}
    </section>
  );
};
