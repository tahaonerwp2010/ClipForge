// Shown while a job waits for the "storyboard check": one contact sheet of the scenes, then Go / Cancel.
import React from 'react';
import { Check, X, LayoutGrid } from 'lucide-react';
import { fileUrl } from '../utils/fileUrl';

export const StoryboardPanel: React.FC<{ board: { image: string; items: (string | { label?: string; text?: string })[] }; onGo: () => void; onCancel: () => void }> = ({ board, onGo, onCancel }) => (
  <div className="rounded-2xl border border-[#3f9a5a] bg-[#0b1611] p-4 mb-4" role="region" aria-label="Storyboard preview">
    <div className="flex items-center gap-2 text-sm font-bold text-white"><LayoutGrid className="w-4 h-4 text-[#bef264]" />Storyboard check</div>
    <p className="text-[11px] text-neutral-400 mt-1">One frame per scene. If it looks right, render the video. If not, cancel and change your idea or settings (this saves time).</p>
    <img src={fileUrl(board.image)} alt="Storyboard: one picture per scene" className="w-full mt-3 rounded-xl bg-black" />
    {board.items?.length > 0 && <ol className="mt-3 space-y-1 text-[11px] text-neutral-300 list-decimal pl-5 max-h-40 overflow-y-auto">{board.items.map((it, i) => <li key={i}>{typeof it === 'string' ? it : (it.label || it.text)}</li>)}</ol>}
    <div className="flex gap-2 mt-4">
      <button type="button" onClick={onGo} className="px-5 min-h-[40px] rounded-xl bg-[#bef264] hover:bg-[#a3e635] text-black font-extrabold text-xs flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bef264]/70"><Check className="w-4 h-4" />Looks good - render video</button>
      <button type="button" onClick={onCancel} className="px-3.5 min-h-[40px] rounded-xl bg-[#14231c] hover:bg-[#21332a] border border-[#263c32] text-neutral-100 font-bold text-xs flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bef264]/70"><X className="w-4 h-4" />Cancel</button>
    </div>
  </div>
);
