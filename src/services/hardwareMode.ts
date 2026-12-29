// Which hardware does the heavy work: processor, graphics card, or both together. Remembered on this computer.
export type HardwareMode = 'cpu' | 'gpu' | 'both';
const KEY = 'cf_hardware_mode';
export const getHardware = (): HardwareMode => {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'gpu' || v === 'both' || v === 'cpu') return v;
  } catch { /* storage not available */ }
  // Default: the graphics card does the video encoding (it falls back to the processor by itself when there is no usable graphics encoder).
  // The old default "processor" gave every core to x264 and froze strong PCs for no reason.
  return 'gpu';
};
export const setHardware = (m: HardwareMode) => { try { localStorage.setItem(KEY, m); } catch { /* storage not available */ } };
