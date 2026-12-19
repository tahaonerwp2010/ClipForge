// Small status line under a voice picker: ElevenLabs keys are managed in Settings > Voices.
import React, { useEffect, useState } from 'react';
import { getElevenKeys, elevenKeyParam } from '../services/elevenKeys';
export const getElevenKey = elevenKeyParam;
export const ElevenKeyField: React.FC<{ voice: string; onSettings?: () => void }> = ({ voice, onSettings }) => {
  const [n, setN] = useState(getElevenKeys().length);
  useEffect(() => { const h = () => setN(getElevenKeys().length); window.addEventListener('clipforge-eleven-keys', h); return () => window.removeEventListener('clipforge-eleven-keys', h); }, []);
  const need = voice.startsWith('el:') && !n;
  return (
    <p className={`text-[10px] mt-1 ${need ? 'text-amber-300' : 'text-neutral-500'}`}>
      {n ? `${n} ElevenLabs key${n > 1 ? 's' : ''} saved (the next one is used when one runs out of credits). ` : need ? 'This voice needs a free ElevenLabs key. ' : 'Optional: add free ElevenLabs keys for the popular reel voices. '}
      {onSettings && <button type="button" onClick={onSettings} className="underline text-[#8fd0a4] cursor-pointer">Manage keys in Settings</button>}
    </p>
  );
};
