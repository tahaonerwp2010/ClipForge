import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Smile } from 'lucide-react';
import { HOOK_EMOJI_GROUPS } from '../data/hookEmojis';
import { splitEmojiList } from '../utils/captionHelpers';

// "Hook emoji" settings: on/off, where it sits (above the hook / after its last line) and which emoji to use.
// Pick one emoji -> every hook gets it. Pick several -> each hook gets one (or 2-3) of them. Pick none -> the AI's own emoji from each hook text.
const GROUP_ICON: Record<string, string> = { Popular: '🔥', Smileys: '😀', Gestures: '👍', Hearts: '❤️', 'Fire & Money': '💰', Animals: '🐶', Food: '🍔', 'Gaming & Sport': '🎮', 'Travel & Things': '🚗', Symbols: '✅' };

export const HookEmojiControls: React.FC<{ at: any; onChange: (patch: any) => void }> = ({ at, onChange }) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('Popular');
  const on = at?.showEmoji !== false, pos = at?.emojiPos === 'after' ? 'after' : 'above';
  const chosen = splitEmojiList(at?.customEmoji || '');
  const count = Math.max(1, Math.min(3, Math.floor(at?.emojiCount || 1)));
  const set = (list: string[]) => onChange({ customEmoji: list.join('') });
  const toggle = (e: string) => set(chosen.includes(e) ? chosen.filter(x => x !== e) : [...chosen, e]);
  const group = HOOK_EMOJI_GROUPS.find(g => g.name === tab) || HOOK_EMOJI_GROUPS[0];
  return (
    <div className="pt-2 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-semibold text-neutral-300">Hook emoji</span>
        <button type="button" onClick={() => onChange({ showEmoji: !on })}
          className={`w-12 h-6 rounded-full p-0.5 cursor-pointer transition-colors flex items-center ${on ? 'bg-[#bef264]' : 'bg-[#1d3228]'}`} title={on ? 'Hook emoji: ON' : 'Hook emoji: OFF'}>
          <span className={`block w-5 h-5 rounded-full bg-black/80 transition-transform ${on ? 'translate-x-6' : 'translate-x-0'}`} />
        </button>
      </div>
      {on && (<>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] text-neutral-400">Position</span>
          {([['above', 'Above the hook'], ['after', 'After the text']] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => onChange({ emojiPos: id })}
              className={`px-3 py-1 rounded-full text-[11px] cursor-pointer ${pos === id ? 'bg-[#12201a] border border-[#3f9a5a] text-[#8fd0a4] font-bold' : 'bg-[#0f1c16] border border-[#1d3228] text-neutral-400 hover:text-white'}`}>{label}</button>
          ))}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#12201a] border border-[#3f9a5a] text-[#8fd0a4] text-xs font-bold cursor-pointer hover:bg-[#183024]">
            <Smile className="w-3.5 h-3.5" /> Choose emoji
          </button>
          {chosen.length === 0
            ? <span className="text-[11px] text-neutral-500">None chosen: the emoji the AI wrote in each hook is used.</span>
            : <span className="flex items-center gap-1 flex-wrap text-lg leading-none">{chosen.slice(0, 12).map(e => <span key={e}>{e}</span>)}{chosen.length > 12 && <span className="text-[11px] text-neutral-400">+{chosen.length - 12}</span>}</span>}
        </div>
        {chosen.length > 1 && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-neutral-400">Emoji per hook</span>
            {[1, 2, 3].map(n => <button key={n} type="button" onClick={() => onChange({ emojiCount: n })}
              className={`w-7 h-7 rounded-full text-xs cursor-pointer ${count === n ? 'bg-[#12201a] border border-[#3f9a5a] text-[#8fd0a4] font-bold' : 'bg-[#0f1c16] border border-[#1d3228] text-neutral-400 hover:text-white'}`}>{n}</button>)}
          </div>
        )}
      </>)}

      {open && createPortal(
        <div className="fixed inset-0 z-[320] flex items-center justify-center bg-black/70 p-4" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md rounded-2xl border border-[#1d3228] bg-[#0b140f] shadow-2xl flex flex-col max-h-[85vh]" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 pt-3">
              <div className="text-sm font-extrabold text-white">Choose hook emoji</div>
              <button type="button" onClick={() => setOpen(false)} className="text-neutral-400 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <p className="px-4 text-[11px] text-neutral-400 mt-1">Pick one: every hook uses it. Pick several: each hook uses {count === 1 ? 'one' : count} of them.</p>
            <div className="flex gap-1 px-3 mt-2 overflow-x-auto pb-1">
              {HOOK_EMOJI_GROUPS.map(g => (
                <button key={g.name} type="button" title={g.name} onClick={() => setTab(g.name)}
                  className={`shrink-0 w-9 h-9 rounded-lg text-lg cursor-pointer ${tab === g.name ? 'bg-[#183024] border border-[#3f9a5a]' : 'bg-[#0f1c16] border border-transparent hover:bg-[#13211a]'}`}>{GROUP_ICON[g.name] || g.emojis[0]}</button>
              ))}
            </div>
            <div className="px-4 pt-2 text-[10px] uppercase tracking-wider text-neutral-500 font-bold">{group.name}</div>
            <div className="px-3 py-2 overflow-y-auto grid grid-cols-8 gap-1 min-h-[160px]">
              {group.emojis.map(e => {
                const sel = chosen.includes(e);
                return <button key={e} type="button" onClick={() => toggle(e)}
                  className={`h-10 rounded-lg text-2xl leading-none cursor-pointer transition-colors ${sel ? 'bg-[#1f4a2e] ring-2 ring-[#bef264]' : 'hover:bg-[#13211a]'}`}>{e}</button>;
              })}
            </div>
            <div className="border-t border-[#1d3228] px-4 py-3 flex items-center gap-2">
              <div className="flex-1 min-w-0 text-xl leading-none truncate">{chosen.length ? chosen.join(' ') : <span className="text-[11px] text-neutral-500">Nothing selected</span>}</div>
              {chosen.length > 0 && <button type="button" onClick={() => set([])} className="text-[11px] text-neutral-400 hover:text-white underline cursor-pointer">Clear</button>}
              <button type="button" onClick={() => setOpen(false)} className="px-4 py-1.5 rounded-lg bg-[#bef264] text-black text-xs font-extrabold cursor-pointer">Done ({chosen.length})</button>
            </div>
          </div>
        </div>, document.body)}
    </div>
  );
};
