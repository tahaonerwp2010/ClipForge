import React from 'react';
import DATA from '../../electron/engine/classic-styles.json';
import { cssFont } from '../services/fontService';
import { ANIM_CSS, ANIM_MS } from './DynCaption';

/** Extra classic caption styles (shared with the video engine through electron/engine/classic-styles.json). */
export interface ClassicSpec {
  id: string; name: string; tagline: string; font: string; base: string; active: string[]; outline: number; outlineColor: string; sample: string[];
  upper?: boolean; anim?: string; glow?: boolean; box?: { color: string; text: string; pad: number }; rot?: number; sizeMul?: number; emoji?: boolean; lines?: number; italic?: boolean; chunk?: boolean; shadow?: number;
}
export const CLASSIC_EXTRA = (DATA as any).styles as ClassicSpec[];
// "Crimson Punch" is built into the engine; it only needs a phone-preview spec
const RED_PUNCH: ClassicSpec = { id: 'red-punch', name: 'Crimson Punch Outline', tagline: '', font: 'Arial Black', base: '#FFFFFF', active: ['#EF4444'], outline: 6, outlineColor: '#000000', sample: ['STOP', 'THIS', 'NOW'], upper: true, anim: 'pop' };
export const getClassic = (id?: string) => CLASSIC_EXTRA.find(c => c.id === id) || (id === 'red-punch' ? RED_PUNCH : undefined);

// Simple Pop: short chunks stay on one line, longer ones wrap onto two balanced lines (same rule as the video engine)
const chunkBreak = (ws: string[]) => {
  if (ws.length < 2 || ws.join(' ').length <= 15) return -1;
  let best = 1, bd = 1e9;
  for (let q = 1; q < ws.length; q++) { const d = Math.abs(ws.slice(0, q).join(' ').length - ws.slice(q).join(' ').length); if (d < bd) { bd = d; best = q; } }
  return best;
};
const ring = (r: number, color: string) => {
  const a: string[] = [];
  for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2; a.push(`${(Math.cos(t) * r).toFixed(2)}px ${(Math.sin(t) * r).toFixed(2)}px 0 ${color}`); }
  a.push(`0 ${(r * 0.9).toFixed(1)}px ${(r * 1.6).toFixed(1)}px rgba(0,0,0,.55)`);
  return a.join(',');
};

/** Live preview of an extra classic style: words in a row, the spoken one coloured / boxed / animated like the exported video. */
export function ClassicCaption({ spec, words, active, colorIdx = 0, size, uppercase, fontOverride }: { spec: ClassicSpec; words: string[]; active: number; colorIdx?: number; size: number; uppercase?: boolean; fontOverride?: string }) {
  const px = Math.max(4, size * (spec.sizeMul || 1));
  const up = spec.upper === true ? true : spec.upper === false ? false : !!uppercase;
  const ow = Math.max(0, spec.outline * px / 34);
  const col = spec.active[Math.max(0, colorIdx) % spec.active.length];
  const anim = spec.anim && spec.anim !== 'none' && spec.anim !== 'pop' && ANIM_MS[spec.anim] ? `dynA-${spec.anim} ${ANIM_MS[spec.anim]}ms ease-out` : undefined;
  const cb = spec.chunk ? chunkBreak(words) : -1;
  return (
    <div className="flex flex-wrap items-center justify-center text-center" style={{ gap: `${px * 0.04}px ${px * 0.28}px`, transform: spec.rot ? `rotate(${spec.rot}deg)` : undefined }}>
      <style>{ANIM_CSS}</style>
      {words.map((w, i) => {
        const brk = spec.chunk ? (cb > 0 && i === cb) : spec.lines === 2 && words.length >= 3 && i === Math.ceil(words.length / 2);
        const on = !spec.chunk && i === active, boxed = on && !!spec.box;
        const glow = on && spec.glow ? `, 0 0 ${px * 0.35}px ${col}, 0 0 ${px * 0.7}px ${col}` : '';
        return (
          <React.Fragment key={i}>{brk && <span style={{ flexBasis: '100%', height: 0 }} />}<span style={{
            fontFamily: `${cssFont(fontOverride || spec.font)}, "Montserrat", Arial, sans-serif`, fontSize: px, lineHeight: 1.1, fontWeight: 400, fontStyle: spec.italic ? 'italic' : undefined, whiteSpace: 'pre', display: 'inline-block',
            color: boxed ? spec.box!.text : on ? col : spec.base,
            background: boxed ? spec.box!.color : 'transparent', borderRadius: boxed ? px * 0.16 : 0, padding: boxed ? `0 ${px * 0.14}px` : 0,
            textShadow: boxed ? 'none' : spec.chunk ? `${ow}px ${ow}px 0 ${spec.outlineColor}, 0 0 ${ow}px ${spec.outlineColor}, ${px * 0.06}px ${px * 0.08}px 0 #000` : ring(ow, spec.outlineColor) + glow,
            transform: on && (!anim || spec.anim === 'pop') ? 'scale(1.1)' : undefined, transition: 'transform .12s',
            animation: on ? anim : undefined,
          }}>{up ? w.toUpperCase() : w}</span></React.Fragment>
        );
      })}
    </div>
  );
}
