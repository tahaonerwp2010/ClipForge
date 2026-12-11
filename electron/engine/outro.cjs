// End screen ("outro"): after the clip, a transition into a plain / gradient screen with your text (and an optional logo).
// Built into the same ffmpeg graph as the clip, so it costs no extra encode. Needs ffmpeg's xfade filter (every build since 2019).
const path = require('path');
const bgr = hex => { const h = String(hex || '#FFFFFF').replace('#', '').padEnd(6, '0'); return `&H${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}&`; };
const rgb = hex => { const h = String(hex || '#000000').replace('#', '').padEnd(6, '0'); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
const esc = t => String(t || '').replace(/[{}\\]/g, '').replace(/\r/g, '');
const TRANS = { fade: 'fade', dip: 'fadeblack', dissolve: 'dissolve', slideup: 'slideup', slideleft: 'slideleft', wipe: 'wipeleft', circle: 'circleopen', zoom: 'zoomin', pixel: 'pixelize', blur: 'hblur' };
const BG = { black: ['#000000'], dark: ['#0b0f0d'], color: null, gradient: null };

// config from the branding object (null = no end screen)
function config(br) {
  const o = br && br.outro;
  if (!o || !o.enabled) return null;
  const hasImg = !!(o.image && o.image.path);
  if (!String(o.text || '').trim() && !String(o.subtext || '').trim() && !hasImg) return null;
  return { ...o, imagePath: hasImg ? o.image.path : '' };
}

function build(o, W, H, fps, imgAr = 1) {
  const D = Math.max(1, Math.min(8, +o.duration || 2.5)), tsec = Math.max(0.2, Math.min(D - 0.2, Math.min(1.5, +o.transitionSec || 0.6)));
  const k = W / 1080, size = Math.round(78 * k * ((+o.size || 100) / 100)), sub = Math.round(size * 0.52);
  const font = o.fontFamily || 'Montserrat Black';
  const tc = o.textColor || '#FFFFFF', ac = o.accentColor || '#BEF264';
  const text = (o.upper === false ? String(o.text || '') : String(o.text || '').toUpperCase()).trim(), subtext = String(o.subtext || '').trim();
  const maxW = W * 0.84, lines = (s, px) => { let n = 0; for (const part of String(s).split(/\n/)) n += Math.max(1, Math.ceil(part.length * px * 0.6 / maxW)); return n; };
  const tl = text ? lines(text, size) : 0, sl = subtext ? lines(subtext, sub) : 0;
  const th = tl * size * 1.18, sh = sl * sub * 1.25, gap = Math.round(size * 0.35);
  const logoW = o.imagePath ? Math.round(W * Math.max(10, Math.min(80, +o.imageSize || 40)) / 100) : 0, logoH = Math.round(logoW * imgAr);
  const parts = [logoH, th, sh].filter(x => x > 0), total = parts.reduce((a, b) => a + b, 0) + gap * (parts.length - 1);
  let y = Math.round(H * 0.47 - total / 2);
  const logoY = logoH ? y : 0; if (logoH) y += logoH + gap;
  const mainY = Math.round(y + th / 2); if (th) y += th + gap;
  const subY = Math.round(y + sh / 2);
  const cx = Math.round(W / 2), anim = o.anim || 'pop';
  const ent = (yy, delay) => {
    if (anim === 'none') return `{\\an5\\pos(${cx},${yy})}`;
    if (anim === 'fade') return `{\\an5\\pos(${cx},${yy})\\fad(400,250)}`;
    if (anim === 'rise') return `{\\an5\\move(${cx},${yy + Math.round(60 * k)},${cx},${yy},${delay},${delay + 450})\\fad(350,250)}`;
    if (anim === 'slide') return `{\\an5\\move(${-Math.round(W * 0.3)},${yy},${cx},${yy},${delay},${delay + 450})\\fad(200,250)}`;
    return `{\\an5\\pos(${cx},${yy})\\fad(120,250)\\fscx55\\fscy55\\t(${delay},${delay + 280},\\fscx110\\fscy110)\\t(${delay + 280},${delay + 430},\\fscx100\\fscy100)}`;   // pop
  };
  const ts = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return `${h}:${String(m).padStart(2, '0')}:${x.toFixed(2).padStart(5, '0')}`; };
  const L = ['[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${W}`, `PlayResY: ${H}`, 'WrapStyle: 0', '', '[V4+ Styles]',
    'Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding',
    `Style: Main,${font},${size},${bgr(tc)},&H000000&,&H000000&,&H00000000&,0,0,0,0,100,100,0,0,1,0,0,5,${Math.round(W * 0.08)},${Math.round(W * 0.08)},0,1`,
    `Style: Sub,${font},${sub},${bgr(ac)},&H000000&,&H000000&,&H00000000&,0,0,0,0,100,100,0,0,1,0,0,5,${Math.round(W * 0.08)},${Math.round(W * 0.08)},0,1`,
    '', '[Events]', 'Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text'];
  const t0 = Math.max(0, tsec * 0.55);                                   // the words appear while the transition is finishing
  if (text) L.push(`Dialogue: 1,${ts(t0)},${ts(D)},Main,,0,0,0,,${ent(mainY, 0)}${esc(text).replace(/\n/g, '\\N')}`);
  if (subtext) L.push(`Dialogue: 1,${ts(t0 + 0.25)},${ts(D)},Sub,,0,0,0,,${ent(subY, 0)}${esc(subtext).replace(/\n/g, '\\N')}`);
  // background
  const sz = `s=${W}x${H}:r=${fps}:d=${D}`;
  let bg;
  if (o.bg === 'gradient') {
    const a = rgb(o.color || '#0b3d2a'), b = rgb(o.color2 || '#000000');
    bg = `color=c=black:${sz},format=gbrp,geq=r='${a[0]}+(${b[0] - a[0]})*Y/H':g='${a[1]}+(${b[1] - a[1]})*Y/H':b='${a[2]}+(${b[2] - a[2]})*Y/H'`;
  } else {
    const c = o.bg === 'color' ? (o.color || '#0b3d2a') : o.bg === 'dark' ? '#0b0f0d' : '#000000';
    bg = `color=c=0x${c.replace('#', '').padEnd(6, '0')}:${sz}`;
  }
  return { ass: L.join('\n'), bg, dur: D, tsec, trans: TRANS[o.transition] || 'fade', logo: logoW ? { w: logoW, y: logoY } : null };
}
module.exports = { config, build, TRANS };
