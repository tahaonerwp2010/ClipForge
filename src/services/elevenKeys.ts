// Several ElevenLabs keys can be saved (when one runs out of credits the next is used). Stored only on this computer.
const LIST = 'clipforge_eleven_keys', OLD = 'clipforge_eleven_key';
const clean = (a: string[]) => Array.from(new Set(a.map(x => x.trim()).filter(Boolean)));
export const getElevenKeys = (): string[] => {
  try {
    const j = JSON.parse(localStorage.getItem(LIST) || 'null');
    if (Array.isArray(j)) return clean(j);
    const old = localStorage.getItem(OLD); if (old) return clean([old]);
  } catch { /* storage may be blocked */ }
  return [];
};
export const setElevenKeys = (keys: string[]) => { try { localStorage.setItem(LIST, JSON.stringify(clean(keys))); localStorage.removeItem(OLD); window.dispatchEvent(new Event('clipforge-eleven-keys')); } catch { /* ignore */ } };
/** one string for the engine (comma separated) */
export const elevenKeyParam = (): string => getElevenKeys().join(',');

export interface ElevenVoice { id: string; name: string; labels: Record<string, string>; preview: string; category: string }
let cache: { key: string; voices: ElevenVoice[] } | null = null;
/** the voices of the first working key (premade + own voices); cached until the keys change */
export const loadElevenVoices = async (): Promise<ElevenVoice[]> => {
  const keys = getElevenKeys(); const api = (window as any).electronAPI;
  if (!keys.length || !api?.elevenVoices) return [];
  const sig = keys.join('|'); if (cache && cache.key === sig) return cache.voices;
  for (const k of keys) { try { const r = await api.elevenVoices(k); if (r?.ok) { cache = { key: sig, voices: r.voices }; return r.voices; } } catch { /* try next key */ } }
  return [];
};
