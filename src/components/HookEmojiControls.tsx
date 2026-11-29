import React from 'react';

// "Hook emoji" settings: on/off, where it sits (above the hook / after its last line) and an optional emoji of your own that is used on every clip.
const QUICK = ['🔥', '😱', '🤯', '😂', '💀', '👀', '🚀', '💰'];
export const HookEmojiControls: React.FC<{ at: any; onChange: (patch: any) => void }> = ({ at, onChange }) => {
  const on = at?.showEmoji !== false, pos = at?.emojiPos === 'after' ? 'after' : 'above';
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
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-neutral-400">Position</span>
          {([['above', 'Above the hook'], ['after', 'After the text']] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => onChange({ emojiPos: id })}
              className={`px-3 py-1 rounded-full text-[11px] cursor-pointer ${pos === id ? 'bg-[#12201a] border border-[#3f9a5a] text-[#8fd0a4] font-bold' : 'bg-[#0f1c16] border border-[#1d3228] text-neutral-400 hover:text-white'}`}>{label}</button>
          ))}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] text-neutral-400">My emoji</span>
          <input value={at?.customEmoji || ''} onChange={e => onChange({ customEmoji: e.target.value })} placeholder="e.g. 🔥 (empty = from the hook)" maxLength={24}
            className="w-44 bg-[#09100d] border border-[#20322a] rounded-lg px-2 py-1 text-xs text-white outline-none" />
          {QUICK.map(q => <button key={q} type="button" onClick={() => onChange({ customEmoji: q })} className="text-base leading-none px-1 cursor-pointer hover:scale-125 transition-transform">{q}</button>)}
          {at?.customEmoji ? <button type="button" onClick={() => onChange({ customEmoji: '' })} className="text-[10px] text-neutral-500 hover:text-white cursor-pointer underline">clear</button> : null}
        </div>
        <p className="text-[10px] text-neutral-500">Your emoji is used on every clip (up to 3). Leave it empty to use the emoji the AI wrote in each hook.</p>
      </>)}
    </div>
  );
};
