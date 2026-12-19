import React, { useEffect, useState } from 'react';
import { Switch, Disclose } from './common/Switch';
import { Mic } from 'lucide-react';
import { BrandingConfig, CaptionConfig } from '../types/clipper';
import { VoicePicker } from './VoicePicker';
import { ElevenKeyField } from './ElevenKeyField';
import { CaptionStylePicker } from './tabs/CaptionStylePicker';
import { elevenKeyParam } from '../services/elevenKeys';

const CAP0: CaptionConfig = { enabled: true, style: 'capcut-emoji' as any, fontSize: 24, positionX: 50, positionY: 72, uppercase: true, maxWordsPerBeat: 2, highlightColor: '#FACC15', showEmoji: true, outlineWidth: 3 };
const Chip: React.FC<{ on: boolean; onClick: () => void; title: string; sub: string }> = ({ on, onClick, title, sub }) => (
  <button type="button" onClick={onClick} aria-pressed={on} className={`flex-1 min-w-[150px] text-left p-2.5 rounded-xl border cursor-pointer transition ${on ? 'bg-[#12201a] border-[#3f9a5a]' : 'bg-[#0f1c16] border-[#1d3228] hover:bg-[#122219]'}`}>
    <span className={`block text-[11px] font-extrabold ${on ? 'text-[#8fd0a4]' : 'text-neutral-300'}`}>{title}</span>
    <span className="block text-[10px] text-neutral-500 leading-snug mt-0.5">{sub}</span>
  </button>
);

// Voice-over: a spoken text added at the start of every clip, with its own captions.
export const VoiceoverSection: React.FC<{ branding: BrandingConfig; onBrandingChange: (b: BrandingConfig) => void; onSettings?: () => void }> = ({ branding, onBrandingChange, onSettings }) => {
  const o: any = branding.voiceover || {};
  const on = !!o.enabled;
  const [open, setOpen] = useState(true);
  const [voices, setVoices] = useState<any[]>([]);
  const set = (patch: any) => onBrandingChange({ ...branding, voiceover: { text: '', voice: 'en-US-AndrewMultilingualNeural', mode: 'over', dim: 55, captionsOn: true, ...o, ...patch } });
  useEffect(() => { if (on && !voices.length) (window as any).electronAPI?.blockyInfo?.().then((i: any) => setVoices(i?.voices || [])).catch(() => {}); /* eslint-disable-next-line */ }, [on]);
  const voice = o.voice || 'en-US-AndrewMultilingualNeural';
  useEffect(() => { if (on && voice.startsWith('el:') && o.elevenKey !== elevenKeyParam()) set({ elevenKey: elevenKeyParam() }); /* eslint-disable-next-line */ }, [on, voice]);
  const mode = o.mode === 'pause' ? 'pause' : 'over';
  const capsOn = o.captionsOn !== false;
  const caps: CaptionConfig = { ...CAP0, ...(o.captions || {}) };
  return (
    <section className={`p-4 rounded-xl border transition-all space-y-3 ${on ? 'bg-[#0e1a15] border-[#3f9a5a] shadow-md shadow-[#3f9a5a]/10' : 'bg-[#0b1410] border-[#1a2c24]'}`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-2"><span className={`w-6 h-6 rounded-lg flex items-center justify-center ${on ? 'bg-[#3f9a5a]/20 text-[#8fd0a4]' : 'bg-neutral-800 text-neutral-400'}`}><Mic className="w-3.5 h-3.5" /></span> Voice-over</div>
          <p className="text-[10px] text-neutral-400 mt-0.5">Type or paste a text and an AI voice reads it at the start of every clip, with its own captions.</p>
        </div>
        <Switch on={on} onToggle={() => set({ enabled: !on })} />
      </div>
      {on && <Disclose open={open} onToggle={() => setOpen(v => !v)} label="voice-over settings" />}
      {on && open && (
        <div className="space-y-3.5 text-[11px]">
          <div className="space-y-1">
            <label className="text-neutral-400" htmlFor="vo-text">Voice-over text</label>
            <textarea id="vo-text" value={o.text || ''} rows={4} maxLength={4000} onChange={e => set({ text: e.target.value })} placeholder="Type or paste the words the voice should say…"
              className="w-full bg-black border border-[#20322a] rounded-lg px-2.5 py-2 text-xs text-white outline-none focus:border-[#3f9a5a] resize-y" />
            <p className="text-[10px] text-neutral-500">{(o.text || '').trim() ? `About ${Math.max(1, Math.round((o.text || '').trim().split(/\s+/).length / 2.6))} seconds of speech.` : 'The voice-over is skipped while this is empty.'}</p>
          </div>
          <div className="space-y-1">
            <span className="text-neutral-400">Voice</span>
            <VoicePicker id="vo-voice" value={voice} onChange={v => set({ voice: v })} voices={voices} />
            <ElevenKeyField voice={voice} onSettings={onSettings} />
          </div>
          <div className="space-y-1.5">
            <span className="text-neutral-400">While the voice-over speaks</span>
            <div className="flex gap-2 flex-wrap">
              <Chip on={mode === 'over'} onClick={() => set({ mode: 'over' })} title="Play over the clip" sub="The clip keeps playing, darker and muted, until the voice-over ends." />
              <Chip on={mode === 'pause'} onClick={() => set({ mode: 'pause' })} title="Pause the clip" sub="The clip waits on its first picture (darker), then plays after the voice-over." />
            </div>
            <label className="flex items-center gap-2 text-neutral-400">Clip brightness drop <input type="range" min={0} max={90} step={5} value={o.dim ?? 55} onChange={e => set({ dim: +e.target.value })} className="flex-1 accent-[#bef264]" /><span className="font-mono text-neutral-300 w-9 text-right">{o.dim ?? 55}%</span></label>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div><div className="text-xs font-bold text-neutral-300">Voice-over captions</div><p className="text-[10px] text-neutral-500">Turn off to hear the voice-over without words on screen.</p></div>
              <Switch on={capsOn} onToggle={() => set({ captionsOn: !capsOn })} />
            </div>
            {capsOn && <CaptionStylePicker captions={caps} onCaptionsChange={c => set({ captions: c })} noBehind />}
          </div>
        </div>
      )}
    </section>
  );
};
