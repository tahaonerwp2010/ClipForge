// Designed ad pictures without any AI picture model: the store picture is placed into 8 different poster layouts (colours taken from the picture,
// big headline, feature badges, frames, stickers) and rendered by a hidden browser window. Needs no GPU and no download.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { run } = require('./proc.cjs');
const P = require('./paths.cjs');

const esc = (t) => String(t || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FONT = `'Montserrat','Segoe UI Black','Arial Black',Impact,'DejaVu Sans',sans-serif`;

async function avgColor(file, tmpDir) {
  try {
    const o = path.join(tmpDir, 'avg_' + Date.now().toString(36) + '.rgb');
    await run(P.binOrPath('ffmpeg'), ['-y', '-loglevel', 'error', '-i', file, '-vf', 'scale=1:1', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', o]);
    const b = fs.readFileSync(o); try { fs.unlinkSync(o); } catch {}
    if (b.length >= 3) return [b[0], b[1], b[2]];
  } catch { /* fall through */ }
  return [90, 120, 200];
}
function hsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [h, s, l]; }
const col = (h, s, l, a = 1) => `hsla(${Math.round(h)},${Math.round(s * 100)}%,${Math.round(l * 100)}%,${a})`;

// the first "number + unit" fact (40Hr, 50ms, 5.3 ...) makes a good giant number
function statOf(d) { const all = [d.headline, ...(d.badges || []), d.name].join(' '); const m = /(\d+(?:\.\d+)?)\s?(hrs?|hours?|ms|mah|w|gb|mp|%|x|m|min|days?)\b/i.exec(all); return m ? (m[1] + m[2].toUpperCase().replace('HOURS', 'HR').replace('HOUR', 'HR')) : ''; }

function page(t, d) {
  const [h, s0] = d.hsl, S = Math.max(0.6, s0), A = col(h, S, 0.52), A2 = col((h + 35) % 360, S, 0.58), D = col(h, Math.min(0.6, S), 0.12), D2 = col(h, Math.min(0.6, S), 0.22), L = col(h, 0.55, 0.94), M = col(h, S, 0.4);
  const im = d.imgs, i0 = im[0], i1 = im[1] || im[0], i2 = im[2] || im[0];
  const bd = (d.badges || []).slice(0, 4), stat = statOf(d), HL = esc(d.headline || d.name), TG = esc(d.tagline || '');
  const len = String(d.headline || d.name).length, k = len <= 14 ? 1 : len <= 20 ? 0.8 : len <= 28 ? 0.66 : 0.55, px = (n) => Math.round(n * k) + 'px';
  const pills = (bg, fg) => bd.map(b => `<span style="background:${bg};color:${fg};padding:14px 26px;border-radius:40px;font-size:30px;font-weight:800;white-space:nowrap">${esc(b)}</span>`).join('');
  const base = `*{box-sizing:border-box;margin:0}html,body{width:1080px;height:1080px;overflow:hidden;font-family:${FONT};font-weight:800}.abs{position:absolute}.cover{width:100%;height:100%;object-fit:cover;display:block}`;
  const T = [
    // 0 hero card tilted on a colour gradient
    `<body style="background:linear-gradient(135deg,${A},${D});color:#fff"><div class="abs" style="left:70px;top:56px;width:640px;display:flex;flex-direction:column;gap:14px"><div style="font-size:${px(92)};line-height:.98;text-transform:uppercase;text-shadow:0 6px 24px #0006">${HL}</div><div style="font-size:30px;font-weight:600;width:520px;opacity:.92">${TG}</div></div>
     <div class="abs" style="left:300px;top:430px;width:700px;height:560px;border-radius:44px;overflow:hidden;transform:rotate(-5deg);box-shadow:0 40px 80px #0009;border:10px solid #fff"><img class="cover" src="${i0}"></div>
     <div class="abs" style="left:60px;bottom:40px;display:flex;gap:14px;flex-wrap:wrap;width:520px">${pills('#fff', D)}</div>`,
    // 1 spotlight circle on dark
    `<body style="background:radial-gradient(circle at 50% 45%,${D2},#05070a 75%);color:#fff"><div class="abs" style="left:160px;top:50px;width:760px;height:760px;border-radius:50%;overflow:hidden;border:14px solid ${A};box-shadow:0 0 90px 10px ${col(h, S, 0.5, 0.65)}"><img class="cover" src="${i0}"></div>
     <div class="abs" style="left:0;right:0;top:870px;text-align:center;font-size:${px(60)};text-transform:uppercase;letter-spacing:2px">${HL}</div><div class="abs" style="left:50px;right:50px;top:960px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;font-size:0">${bd.slice(0, 3).map(b => `<span style="background:${A};color:#fff;padding:10px 20px;border-radius:30px;font-size:25px;font-weight:800;white-space:nowrap">${esc(b)}</span>`).join('')}</div>`,
    // 2 split: colour panel + diagonal picture
    `<body style="background:${A};color:#fff"><div class="abs" style="right:0;top:0;width:640px;height:1080px;clip-path:polygon(22% 0,100% 0,100% 100%,0 100%);overflow:hidden"><img class="cover" src="${i0}"></div>
     <div class="abs" style="left:56px;top:70px;width:470px;font-size:${px(70)};line-height:1;text-transform:uppercase;word-break:break-word">${HL}</div>
     <div class="abs" style="left:56px;top:470px;width:470px;display:flex;flex-direction:column;gap:18px">${bd.map(b => `<div style="display:flex;gap:14px;align-items:center;font-size:32px;background:#ffffff26;border-radius:18px;padding:14px 18px"><span style="width:38px;height:38px;border-radius:50%;background:#fff;color:${M};display:flex;align-items:center;justify-content:center;font-size:26px">✓</span>${esc(b)}</div>`).join('')}</div>`,
    // 3 light poster with floating callout circles
    `<body style="background:${L};color:${D}"><div class="abs" style="left:0;top:0;right:0;height:190px;background:${D};color:#fff;display:flex;align-items:center;justify-content:center;font-size:${px(66)};text-transform:uppercase;padding:0 50px;text-align:center;line-height:1">${HL}</div>
     <div class="abs" style="left:150px;top:250px;width:780px;height:700px;border-radius:50px;overflow:hidden;box-shadow:0 30px 70px ${col(h, S, 0.2, 0.5)}"><img class="cover" src="${i0}"></div>
     ${bd.slice(0, 3).map((b, k) => { const pos = [[30, 300], [830, 520], [50, 760]][k]; return `<div class="abs" style="left:${pos[0]}px;top:${pos[1]}px;width:200px;height:200px;border-radius:50%;background:${k % 2 ? A2 : A};color:#fff;display:flex;align-items:center;justify-content:center;text-align:center;font-size:30px;line-height:1.05;padding:18px;border:8px solid #fff;box-shadow:0 14px 30px #0005">${esc(b)}</div>`; }).join('')}
     <div class="abs" style="left:0;right:0;bottom:26px;text-align:center;font-size:30px;font-weight:600">${TG}</div>`,
    // 4 giant number behind the picture
    `<body style="background:linear-gradient(160deg,${D},${D2});color:#fff"><div class="abs" style="left:0;right:0;top:20px;text-align:center;font-size:${stat ? 400 : 200}px;line-height:1;color:transparent;-webkit-text-stroke:5px ${A2};opacity:.9;letter-spacing:-8px">${esc(stat || d.name.split(' ')[0])}</div>
     <div class="abs" style="left:190px;top:260px;width:700px;height:620px;border-radius:40px;overflow:hidden;box-shadow:0 0 80px ${col(h, S, 0.5, 0.6)};border:6px solid ${A2}"><img class="cover" src="${i0}"></div>
     <div class="abs" style="left:60px;right:60px;top:900px;text-align:center;font-size:${px(54)};text-transform:uppercase">${HL}</div><div class="abs" style="left:60px;right:60px;top:1000px;text-align:center;font-size:26px;font-weight:600;opacity:.85">${TG}</div>`,
    // 5 collage of the store pictures
    `<body style="background:${L};color:${D}"><div class="abs" style="left:40px;top:40px;right:40px;height:150px;background:${A};color:#fff;border-radius:28px;display:flex;align-items:center;justify-content:center;font-size:${px(56)};text-transform:uppercase;text-align:center;padding:0 30px;line-height:1">${HL}</div>
     <div class="abs" style="left:40px;top:215px;width:580px;height:640px;border-radius:30px;overflow:hidden;border:8px solid #fff;box-shadow:0 18px 40px #0003"><img class="cover" src="${i0}"></div>
     <div class="abs" style="left:640px;top:215px;width:400px;height:305px;border-radius:30px;overflow:hidden;border:8px solid #fff;box-shadow:0 18px 40px #0003"><img class="cover" src="${i1}" style="object-position:30% 30%"></div>
     <div class="abs" style="left:640px;top:550px;width:400px;height:305px;border-radius:30px;overflow:hidden;border:8px solid #fff;box-shadow:0 18px 40px #0003"><img class="cover" src="${i2}" style="object-position:70% 70%"></div>
     <div class="abs" style="left:40px;right:40px;top:885px;display:flex;gap:12px;justify-content:center;flex-wrap:wrap">${pills(D, '#fff')}</div><div class="abs" style="left:0;right:0;bottom:22px;text-align:center;font-size:26px;font-weight:600">${TG}</div>`,
    // 6 neon frame
    `<body style="background:#06060c;color:#fff"><div class="abs" style="left:50px;top:50px;right:50px;bottom:50px;border-radius:40px;border:6px solid ${A2};box-shadow:0 0 40px ${A2},inset 0 0 50px ${col(h, S, 0.5, 0.4)}"></div>
     <div class="abs" style="left:130px;top:110px;width:820px;height:600px;border-radius:30px;overflow:hidden;box-shadow:0 0 70px ${col(h, S, 0.55, 0.8)}"><img class="cover" src="${i0}"></div>
     <div class="abs" style="left:90px;right:90px;top:745px;text-align:center;font-size:${px(60)};text-transform:uppercase;color:${A2};text-shadow:0 0 22px ${A2},0 0 50px ${A}">${HL}</div><div class="abs" style="left:90px;right:90px;top:870px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap">${bd.slice(0, 3).map(b => `<span style="border:3px solid ${A2};color:#fff;padding:9px 20px;border-radius:30px;font-size:25px;font-weight:800;white-space:nowrap">${esc(b)}</span>`).join('')}</div>`,
    // 7 pop sticker on dots
    `<body style="background:#ffd23f;background-image:radial-gradient(${col(h, S, 0.5, 0.35)} 22%,transparent 23%);background-size:34px 34px;color:#111"><div class="abs" style="left:60px;top:40px;width:960px;font-size:${px(104)};line-height:.95;text-transform:uppercase;-webkit-text-stroke:3px #111;color:#fff;text-shadow:8px 8px 0 #111;transform:rotate(-2deg)">${HL}</div>
     <div class="abs" style="left:170px;top:${k < 0.7 ? 250 : 330}px;width:740px;height:${k < 0.7 ? 680 : 620}px;border-radius:36px;overflow:hidden;border:16px solid #fff;box-shadow:12px 14px 0 #111;transform:rotate(3deg)"><img class="cover" src="${i0}"></div>
     <div class="abs" style="right:30px;top:690px;width:250px;height:250px;background:${A};color:#fff;display:flex;align-items:center;justify-content:center;text-align:center;font-size:36px;line-height:1.05;padding:30px;clip-path:polygon(50% 0,61% 14%,79% 8%,82% 27%,100% 33%,90% 50%,100% 67%,82% 73%,79% 92%,61% 86%,50% 100%,39% 86%,21% 92%,18% 73%,0 67%,10% 50%,0 33%,18% 27%,21% 8%,39% 14%)">${esc(bd[0] || d.tagline || 'NEW')}</div>
     <div class="abs" style="left:0;right:0;bottom:24px;text-align:center;font-size:30px;font-weight:700">${TG}</div>`,
  ];
  return `<!doctype html><html><head><meta charset="utf-8"><style>${base}</style></head>${T[t % T.length]}</body></html>`;
}
const COUNT = 8;

// d: { imgs:[file paths], headline, tagline, badges:[], name }. Returns the png buffer.
async function render(t, d, { BrowserWindow, tmpDir }) {
  const dd = { ...d, imgs: d.imgs.map(f => pathToFileURL(f).toString()), name: d.name || '', long: (d.headline || '').length > 22 };
  const c = await avgColor(d.imgs[0], tmpDir); dd.hsl = hsl(c[0], c[1], c[2]);
  const htmlFile = path.join(tmpDir, 'ad_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) + '.html');
  fs.writeFileSync(htmlFile, page(t, dd));
  const win = new BrowserWindow({ show: false, width: 1080, height: 1080, useContentSize: true, enableLargerThanScreen: true, webPreferences: { webSecurity: false, contextIsolation: true, sandbox: false, backgroundThrottling: false, offscreen: true } });
  try {
    await win.loadFile(htmlFile);
    await win.webContents.executeJavaScript(`Promise.all([...document.images].map(i => i.decode().catch(() => {}))).then(() => document.fonts ? document.fonts.ready : 0).then(() => new Promise(r => setTimeout(r, 250)))`);
    const img = await win.webContents.capturePage({ x: 0, y: 0, width: 1080, height: 1080 });
    return img.toPNG();
  } finally { try { win.destroy(); } catch {} try { fs.unlinkSync(htmlFile); } catch {} }
}
module.exports = { render, COUNT };
