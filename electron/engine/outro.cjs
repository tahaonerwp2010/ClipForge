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
  if (!o || !o.enabled || o.mode === 'overlay') return null;   // 'overlay' mode is drawn with the captions (ass.cjs), not as an extra screen
  const hasImg = !!(o.image && o.image.path);
  if (!String(o.text || '').trim() && !String(o.subtext || '').trim() && !hasImg) return null;
  return { ...o, imagePath: hasImg ? o.image.path : '' };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Where the text block sits (shared by the end screen and the "over the clip" mode, and mirrored by the preview in the UI).
function geom(o, W, H, imgAr = 1) {
  const k = W / 1080, size = Math.round(78 * k * ((+o.size || 100) / 100)), sub = Math.round(size * 0.52);
  const px = clamp(isFinite(+o.posX) && o.posX !== '' && o.posX != null ? +o.posX : 50, 10, 90);
  const py = clamp(isFinite(+o.posY) && o.posY !== '' && o.posY != null ? +o.posY : (o.imagePath ? 58 : 47), 5, 95);
  const cx = Math.round(px / 100 * W), cy = Math.round(py / 100 * H);
  const half = Math.min(W * 0.42, cx, W - cx), maxW = Math.max(W * 0.2, half * 2);
  const text = (o.upper === false ? String(o.text || '') : String(o.text || '').toUpperCase()).trim(), subtext = String(o.subtext || '').trim();
  const lines = (s, p) => { let n = 0; for (const part of String(s).split(/\n/)) n += Math.max(1, Math.ceil(part.length * p * 0.6 / maxW)); return n; };
  const th = text ? lines(text, size) * size * 1.18 : 0, sh = subtext ? lines(subtext, sub) * sub * 1.25 : 0, gap = Math.round(size * 0.35);
  const estH = th + sh + (th && sh ? gap : 0);
  const logoW = o.imagePath ? Math.round(W * clamp(+o.imageSize || 40, 10, 80) / 100) : 0, logoH = Math.round(logoW * imgAr);
  const logoY = logoH ? Math.round(cy - estH / 2 - gap - logoH) : 0;
  return { k, size, sub, cx, cy, half, maxW, text, subtext, gap, estH, logoW, logoH, logoY, y0: cy - estH / 2 - (logoH ? gap + logoH : 0), y1: cy + estH / 2 };
}
const ts = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return `${h}:${String(m).padStart(2, '0')}:${x.toFixed(2).padStart(5, '0')}`; };
// The text as ONE ASS block (real centring by the renderer, so it matches the preview): main line, gap, second line.
function textBlock(o, g, anim) {
  if (!g.text && !g.subtext) return '';
  const cx = g.cx, yy = g.cy, k = g.k;
  const ent = anim === 'none' ? `{\\an5\\pos(${cx},${yy})}`
    : anim === 'fade' ? `{\\an5\\pos(${cx},${yy})\\fad(400,250)}`
    : anim === 'rise' ? `{\\an5\\move(${cx},${yy + Math.round(60 * k)},${cx},${yy},0,450)\\fad(350,250)}`
    : anim === 'slide' ? `{\\an5\\move(${-Math.round(g.maxW * 0.4)},${yy},${cx},${yy},0,450)\\fad(200,250)}`
    : `{\\an5\\pos(${cx},${yy})\\fad(120,250)\\fscx55\\fscy55\\t(0,280,\\fscx110\\fscy110)\\t(280,430,\\fscx100\\fscy100)}`;
  const tc = o.textColor || '#FFFFFF', ac = o.accentColor || '#BEF264';
  let body = '';
  if (g.text) body += `{\\fs${g.size}\\1c${bgr(tc)}}${esc(g.text).replace(/\n/g, '\\N')}`;
  if (g.text && g.subtext) body += `\\N{\\fs${Math.max(4, g.gap)}} \\N`;
  if (g.subtext) body += `{\\fs${g.sub}\\1c${bgr(ac)}}${esc(g.subtext).replace(/\n/g, '\\N')}`;
  return ent + body;
}
const isOverlay = br => !!(br && br.outro && br.outro.enabled && br.outro.mode === 'overlay' && (String(br.outro.text || '').trim() || String(br.outro.subtext || '').trim()));
// "Over the clip" mode: the message appears on the last seconds of the clip itself (no black screen, the clip does not get longer).
function overlayLines(o, W, H, dur, styleName, fontName) {
  const g = geom({ ...o, imagePath: '' }, W, H);
  const sec = clamp(+o.overlaySec || 3, 1, 8), t0 = Math.max(0, dur - sec), L = [];
  const dim = clamp(+o.dim || 0, 0, 80);
  if (dim > 0) L.push(`Dialogue: 1,${ts(t0)},${ts(dur)},${styleName},,0,0,0,,{\\an7\\pos(0,0)\\1c&H000000&\\1a&H${Math.round(255 * (1 - dim / 100)).toString(16).padStart(2, '0').toUpperCase()}&\\bord0\\shad0\\fad(300,0)\\p1}m 0 0 l ${W} 0 ${W} ${H} 0 ${H}{\\p0}`);
  const sh = Math.max(1, Math.round(5 * g.k)), ol = Math.max(1, Math.round(((+o.outline >= 0 && o.outline != null) ? +o.outline : 6) * g.k));
  L.push(`Dialogue: 3,${ts(t0)},${ts(dur)},${styleName},,${Math.round(Math.max(0, g.cx - g.half))},${Math.round(Math.max(0, W - g.cx - g.half))},0,,{\\fn${fontName}\\bord${ol}\\3c&H000000&\\shad${sh}\\q0}${(() => { const b = textBlock(o, g, o.anim || 'pop'); return b; })()}`);
  return { lines: L, t0, y0: g.y0, y1: g.y1, g };
}

function build(o, W, H, fps, imgAr = 1) {
  const D = Math.max(1, Math.min(8, +o.duration || 2.5)), tsec = Math.max(0.2, Math.min(D - 0.2, Math.min(1.5, +o.transitionSec || 0.6)));
  const g = geom(o, W, H, imgAr), k = g.k;
  const font = o.fontFamily || 'Montserrat Black';
  const ml = Math.round(Math.max(0, g.cx - g.half)), mr = Math.round(Math.max(0, W - g.cx - g.half));
  const L = ['[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${W}`, `PlayResY: ${H}`, 'WrapStyle: 0', '', '[V4+ Styles]',
    'Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding',
    `Style: Main,${font},${g.size},${bgr(o.textColor || '#FFFFFF')},&H000000&,&H000000&,&H00000000&,0,0,0,0,100,100,0,0,1,0,0,5,${ml},${mr},0,1`,
    '', '[Events]', 'Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text'];
  const t0 = Math.max(0, tsec * 0.55);                                   // the words appear while the transition is finishing
  const blk = textBlock(o, g, o.anim || 'pop');
  if (blk) L.push(`Dialogue: 1,${ts(t0)},${ts(D)},Main,,0,0,0,,${blk}`);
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
  return { ass: L.join('\n'), bg, dur: D, tsec, trans: TRANS[o.transition] || 'fade', logo: g.logoW ? { w: g.logoW, y: g.logoY } : null };
}
module.exports = { config, build, TRANS, isOverlay, overlayLines, geom };
