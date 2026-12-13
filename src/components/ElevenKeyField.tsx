// Optional free ElevenLabs key: unlocks the popular "Adam" style voices. Stored only on this computer.
import React, { useState } from 'react';
const KEY = 'clipforge_eleven_key';
export const getElevenKey = (): string => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export const ElevenKeyField: React.FC<{ voice: string }> = ({ voice }) => {
  const [v, setV] = useState(getElevenKey);
  const need = voice.startsWith('el:');
  return (
    <div className="mt-2">
      <label className="text-[11px] font-bold text-neutral-300 mb-1 block" htmlFor="el-key">ElevenLabs key {need ? <span className="text-amber-300">(needed for this voice)</span> : '(optional)'}</label>
      <input id="el-key" type="password" autoComplete="off" value={v} onChange={e => { setV(e.target.value.trim()); try { localStorage.setItem(KEY, e.target.value.trim()); } catch { /* ignore */ } }} placeholder="paste your free key to use Adam, Josh, Rachel..." className="w-full min-h-[40px] rounded-lg bg-[#0f1c16] border border-[#1d3228] px-3 py-2 text-xs text-white outline-none focus:border-[#3f9a5a]" />
      <p className="text-[10px] text-neutral-500 mt-1">Free account at elevenlabs.io gives about 10 minutes of voice per month. The key stays on this computer. If it fails, ClipForge falls back to a free voice automatically.</p>
    </div>
  );
};
