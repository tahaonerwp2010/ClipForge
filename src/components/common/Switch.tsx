// One on/off switch used everywhere in the app, so every option looks and behaves the same.
import React from 'react';
export const Switch: React.FC<{ on: boolean; onToggle: () => void; label?: string; title?: string; disabled?: boolean }> = ({ on, onToggle, label, title, disabled }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label || title} title={title} disabled={disabled} onClick={onToggle}
    className={`w-12 h-7 rounded-full p-1 transition-colors duration-200 shrink-0 cursor-pointer relative shadow-inner focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bef264]/70 disabled:opacity-40 disabled:cursor-not-allowed ${on ? 'bg-[#bef264]' : 'bg-[#1d3228]'}`}>
    <span className={`w-5 h-5 rounded-full bg-black shadow-md transition-transform duration-200 flex items-center justify-center ${on ? 'translate-x-5' : 'translate-x-0'}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${on ? 'bg-[#bef264]' : 'bg-neutral-500'}`} />
    </span>
  </button>
);
// Open/close a block of settings WITHOUT touching the option's on/off switch.
export const Disclose: React.FC<{ open: boolean; onToggle: () => void; label?: string }> = ({ open, onToggle, label = 'settings' }) => (
  <button type="button" onClick={onToggle} aria-expanded={open} className="mt-3 text-[11px] font-bold text-[#8fd0a4] hover:underline cursor-pointer flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bef264]/70 rounded">
    {open ? `Hide ${label} ▴` : `Show ${label} ▾`}
  </button>
);
