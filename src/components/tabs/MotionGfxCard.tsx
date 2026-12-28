import React from 'react';
import { Sparkles } from 'lucide-react';

export interface MotionGfxState { enabled: boolean; count?: number }
const DEFAULT: MotionGfxState = { enabled: false, count: 3 };

// Motion graphics: the AI reads what is said and, in every clip, cuts away for a few seconds to an animated graphic that shows it (a number, steps, a comparison, a checklist, a key idea). The voice keeps playing.
export const MotionGfxCard: React.FC<{ motion?: MotionGfxState; setMotion: (m: MotionGfxState) => void }> = ({ motion, setMotion }) => {
  const m: MotionGfxState = { ...DEFAULT, ...(motion || {}) };
  const set = (patch: Partial<MotionGfxState>) => setMotion({ ...m, ...patch });
  const n = Math.max(1, Math.min(10, m.count || 3));
  return (
    <section className="space-y-3 p-4 rounded-xl bg-[#0b1410] border border-[#172820]">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-300 flex items-center gap-2"><Sparkles className="w-3.5 h-3.5" />Motion graphics</h3>
          <p className="text-[11px] text-neutral-400 mt-0.5 max-w-md">The AI reads what is said and, somewhere in every clip, cuts away for 3 to 4 seconds to an animated graphic that shows it, exactly when the words are spoken. It uses the same 140+ scene designs as the Motion Explainer (numbers, steps, flows, comparisons, charts, maps, chats, code ...) and draws a custom one when none fits. The voice keeps playing.</p>
        </div>
        <button type="button" onClick={() => set({ enabled: !m.enabled })}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${m.enabled ? 'bg-[#3f9a5a] border-[#3f9a5a] text-black' : 'bg-[#111e18] border-[#20322a] text-neutral-300'}`}>{m.enabled ? 'ON' : 'OFF'}</button>
      </div>
      {m.enabled && (
        <div className="space-y-2 text-[11px]">
          <div className="flex items-center justify-between text-neutral-300"><span>Motion graphics in each clip</span><span className="font-black text-[#bef264]">{n}</span></div>
          <input type="range" min={1} max={10} step={1} value={n} onChange={e => set({ count: parseInt(e.target.value) })} className="w-full h-1.5 bg-[#1d3228] rounded-lg appearance-none accent-[#bef264] cursor-pointer" />
          <div className="flex justify-between text-[10px] text-neutral-500"><span>1</span><span>10</span></div>
          <p className="text-[10px] text-neutral-500 leading-relaxed">A short clip gets fewer than you choose, so the speaker still stays on screen most of the time. Never in the first 3 seconds and never over the Starting hook. Needs the free AI key; without it simple graphics are made from the numbers and key sentences.</p>
        </div>
      )}
    </section>
  );
};
