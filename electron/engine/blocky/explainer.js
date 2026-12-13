// Motion Explainer page: draws one frame for any time t (window.init(plan) once, then window.seek(t)).
// Everything is a pure function of t, so the preview and the export are identical.
(function () {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = x => x * x * (3 - 2 * x), eo = x => 1 - Math.pow(1 - x, 3), eb = x => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  let P, cv, g, W, H, u, grain, glow, glowG, scenes, chunks = [], bars = [], PAL;
  const PALS = {
    signal: { bg: '#0b0a09', acc: '#ff5a26', acc2: '#ff3b1f', ink: '#eceae4', quiet: '#1b1d4a', dim: '#8a857c', light: false },
    ice: { bg: '#060b14', acc: '#35d0ff', acc2: '#6a7bff', ink: '#eaf4ff', quiet: '#101a33', dim: '#7e92ad', light: false },
    mint: { bg: '#04100a', acc: '#7dff6a', acc2: '#1fd1a0', ink: '#eafff0', quiet: '#0b2a1b', dim: '#7fa68e', light: false },
    paper: { bg: '#ece9e1', acc: '#ff4d2e', acc2: '#1a1a1a', ink: '#141414', quiet: '#d9d4c7', dim: '#77716a', light: true },
  };
  const F = (k, s) => `${s}px ${k === 'd' ? 'XDisplay' : k === 'm' ? 'XMono' : k === 's' ? 'XSerif' : 'XUi'}, sans-serif`;
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  function T(str, x, y, size, font, col, o = {}) {
    g.save(); g.translate(x, y); if (o.rot) g.rotate(o.rot); if (o.sx || o.sy) g.scale(o.sx || 1, o.sy || o.sx || 1); if (o.skew) g.transform(1, 0, o.skew, 1, 0, 0);
    g.font = F(font, size); g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; g.globalAlpha = o.a == null ? 1 : o.a;
    if (o.shadow) { g.fillStyle = o.shadow; g.fillText(str, o.sdx || 6 * u, o.sdy || 6 * u); }
    if (o.stroke) { g.lineWidth = o.lw || 3 * u; g.strokeStyle = o.stroke; g.lineJoin = 'round'; g.strokeText(str, 0, 0); }
    if (col) { g.fillStyle = col; g.fillText(str, 0, 0); }
    g.restore();
  }
  const fitSize = (str, font, size, maxW) => { g.font = F(font, size); const w = g.measureText(str).width; return w > maxW ? size * maxW / w : size; };
  function wrap(str, font, size, maxW) { g.font = F(font, size); const out = []; let cur = ''; str.split(' ').forEach(w => { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }); if (cur) out.push(cur); return out; }
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // hand-drawn stroke revealed to a fraction of its length (seeded wobble)
  function stroke(pts, frac, col, lw, seed) {
    if (frac <= 0) return; const L = []; let tot = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(d); tot += d; }
    let rem = tot * clamp(frac, 0, 1); g.save(); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length && rem > 0; i++) { const k = Math.min(1, rem / L[i - 1]); g.lineTo(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k + (hash(seed + i) - 0.5) * 2 * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k + (hash(seed + i + 9) - 0.5) * 2 * u); rem -= L[i - 1]; }
    g.stroke(); g.restore();
  }
  const ellipsePts = (cx, cy, rx, ry, turns = 1.08, n = 48, s = 3) => { const o = []; for (let i = 0; i <= n * turns; i++) { const a = -2.4 + i / n * Math.PI * 2; o.push([cx + Math.cos(a) * rx * (1 + 0.04 * Math.sin(i * 0.4 + s)), cy + Math.sin(a) * ry * (1 + 0.05 * Math.cos(i * 0.3 + s))]); } return o; };

  // ------------------------------------------------------------------ scenes (lt = seconds since scene start, d = scene length)
  const S = {
    slam(s, lt, d) {
      const word = String(s.data.word || '').toUpperCase(), sub = s.data.sub || '', e = clamp(lt / 0.28, 0, 1), sc = 1 + 0.7 * (1 - eb(e)) * (e < 1 ? 1 : 0), sh = lt < 0.4 ? Math.sin(lt * 90) * 14 * u * (1 - lt / 0.4) : 0;
      if (lt < 0.09) { g.fillStyle = PAL.acc; g.fillRect(0, 0, W, H); }
      const lines = word.split('\n'), size = Math.min(...lines.map(l => fitSize(l, 'd', 330 * u, W * 0.88)));
      lines.forEach((l, i) => T(l, W / 2 + sh, H * 0.42 + (i - (lines.length - 1) / 2) * size * 0.98, size, 'd', i === lines.length - 1 && lines.length > 1 ? PAL.acc : PAL.ink, { sx: sc, a: clamp(lt / 0.05, 0, 1), shadow: rgba(PAL.acc, 0.55), sdx: 9 * u, sdy: 9 * u }));
      if (sub) T(sub, W / 2, H * 0.42 + lines.length * size * 0.55 + 70 * u, 40 * u, 'm', PAL.dim, { a: ease(clamp((lt - 0.3) / 0.3, 0, 1)) });
    },
    stat(s, lt, d) {
      const v = +s.data.value || 0, k = eo(clamp(lt / 1.3, 0, 1)), cur = v * k, dec = (String(s.data.value).split('.')[1] || '').length, pre = s.data.prefix || '', suf = s.data.suffix || '';
      const str = pre + (dec ? cur.toFixed(dec) : Math.round(cur).toLocaleString('en-US')) + suf, size = fitSize(str, 'd', 300 * u, W * 0.8), cx = W / 2, cy = H * 0.4, R = Math.min(W * 0.42, size * 1.15);
      g.lineWidth = 12 * u; g.strokeStyle = rgba(PAL.ink, 0.12); g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = PAL.acc; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (suf === '%' ? clamp(cur / 100, 0, 1) : k)); g.stroke();
      T(str, cx, cy, size, 'd', PAL.ink, { sx: 1 + 0.06 * Math.max(0, 1 - Math.abs(lt - 1.3) * 6) });
      T(String(s.data.label || '').toUpperCase(), cx, cy + R + 70 * u, 44 * u, 'm', PAL.acc, { a: ease(clamp((lt - 1.1) / 0.35, 0, 1)) });
    },
    stack(s, lt) {
      const items = (s.data.items || []).slice(0, 4), tags = s.data.tags || [], size = Math.min(...items.map(w => fitSize(String(w).toUpperCase(), 'd', 210 * u, W * 0.86))), gap = size * 1.05, y0 = H * 0.4 - (items.length - 1) * gap / 2;
      items.forEach((w, i) => { const e = clamp((lt - i * 0.22) / 0.32, 0, 1); if (e <= 0) return; const x = W / 2 - (1 - eo(e)) * W * 0.6; const fill = i % 2 === 0;
        T(String(w).toUpperCase(), x, y0 + i * gap, size, 'd', fill ? PAL.ink : null, { stroke: fill ? null : PAL.acc, lw: 5 * u, skew: -0.12 * (1 - e), a: e });
        if (tags[i]) T(String(tags[i]), W / 2 + (1 - eo(e)) * 90 * u, y0 + i * gap + size * 0.62, 30 * u, 'm', PAL.acc, { a: e }); });
    },
    terminal(s, lt) {
      const lines = (s.data.lines || []).slice(0, 7), pw = W * 0.86, ph = Math.max(H * 0.3, lines.length * 74 * u + 150 * u), px = (W - pw) / 2, py = H * 0.4 - ph / 2, e = eb(clamp(lt / 0.3, 0, 1));
      g.save(); g.translate(W / 2, H * 0.4); g.scale(e, e); g.translate(-W / 2, -H * 0.4);
      rr(px, py, pw, ph, 26 * u); g.fillStyle = PAL.light ? '#fff' : '#0f0f12'; g.fill(); g.lineWidth = 2 * u; g.strokeStyle = rgba(PAL.ink, 0.18); g.stroke();
      ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(px + 44 * u + i * 36 * u, py + 44 * u, 11 * u, 0, 7); g.fill(); });
      let t = lt - 0.25; const cps = 34; lines.forEach((ln, i) => { const str = (i === lines.length - 1 && s.data.accentLast !== false ? '' : '$ ') + ln, shown = Math.floor(clamp(t * cps, 0, str.length)); t -= str.length / cps + 0.18;
        const col = i === lines.length - 1 ? PAL.acc : PAL.ink; T(str.slice(0, shown), px + 44 * u, py + 120 * u + i * 74 * u, 40 * u, 'm', col, { align: 'left' }); if (shown < str.length && shown > 0 || (i === lines.length - 1 && shown >= str.length && Math.floor(lt * 2) % 2 === 0)) { g.font = F('m', 40 * u); const w = g.measureText(str.slice(0, shown)).width; g.fillStyle = PAL.acc; g.fillRect(px + 44 * u + w + 6 * u, py + 120 * u + i * 74 * u - 22 * u, 20 * u, 44 * u); } });
      g.restore();
    },
    chart(s, lt) {
      const data = (s.data.bars || []).slice(0, 6), mx = Math.max(1, ...data.map(b => +b.value || 0)), cw = W * 0.8, x0 = (W - cw) / 2, base = H * 0.55, hmax = H * 0.3, bw = cw / data.length * 0.62;
      T(String(s.data.title || '').toUpperCase(), W / 2, H * 0.2, 46 * u, 'm', PAL.acc, { a: ease(clamp(lt / 0.3, 0, 1)) });
      g.fillStyle = rgba(PAL.ink, 0.15); g.fillRect(x0, base, cw, 4 * u);
      data.forEach((b, i) => { const k = eo(clamp((lt - 0.15 - i * 0.15) / 0.7, 0, 1)), h = hmax * (b.value / mx) * k, x = x0 + cw / data.length * (i + 0.5) - bw / 2, hi = i === data.indexOf(data.reduce((a, c) => (c.value > a.value ? c : a)));
        g.fillStyle = hi ? PAL.acc : rgba(PAL.ink, 0.85); rr(x, base - h, bw, Math.max(0, h), 10 * u); g.fill();
        T(String(Math.round(b.value * k)), x + bw / 2, base - h - 34 * u, 38 * u, 'm', PAL.ink, { a: k }); T(String(b.label), x + bw / 2, base + 50 * u, 32 * u, 'ui', PAL.dim); });
    },
    quote(s, lt) {
      const lines = wrap(String(s.data.quote || ''), 's', 82 * u, W * 0.78), y0 = H * 0.4 - (lines.length - 1) * 54 * u, a = ease(clamp(lt / 0.5, 0, 1));
      T('“', W * 0.12, y0 - 110 * u, 260 * u, 's', rgba(PAL.acc, 0.9), { a });
      lines.forEach((l, i) => T(l, W / 2, y0 + i * 108 * u, 82 * u, 's', PAL.ink, { a: ease(clamp((lt - i * 0.18) / 0.4, 0, 1)) }));
      if (s.data.by) T('— ' + s.data.by, W / 2, y0 + lines.length * 108 * u + 30 * u, 34 * u, 'm', PAL.acc, { a: ease(clamp((lt - 0.8) / 0.4, 0, 1)) });
    },
    doodle(s, lt) {
      const word = String(s.data.word || ''), line = String(s.data.line || word), size = fitSize(line.toUpperCase(), 'd', 190 * u, W * 0.86), cx = W / 2, cy = H * 0.4;
      T(line.toUpperCase(), cx, cy, size, 'd', PAL.ink, { a: ease(clamp(lt / 0.25, 0, 1)) });
      g.font = F('d', size); const full = g.measureText(line.toUpperCase()).width, i0 = line.toUpperCase().indexOf(word.toUpperCase()); let wx = cx, ww = full * 0.5;
      if (i0 >= 0) { const pre = g.measureText(line.toUpperCase().slice(0, i0)).width; ww = g.measureText(word.toUpperCase()).width; wx = cx - full / 2 + pre + ww / 2; }
      stroke(ellipsePts(wx, cy, ww / 2 + 50 * u, size * 0.75, 1.08, 56, 5), (lt - 0.45) / 0.6, PAL.acc, 11 * u, 1);
      stroke([[wx - ww / 2, cy + size * 0.95], [wx + ww * 0.1, cy + size * 1.0], [wx + ww / 2, cy + size * 0.93]], (lt - 1.1) / 0.35, PAL.acc2, 9 * u, 40);
      stroke([[cx + full * 0.1, cy - size * 1.7], [cx + full * 0.05, cy - size * 1.3], [wx, cy - size * 1.05]], (lt - 0.9) / 0.3, PAL.acc, 8 * u, 70); stroke([[wx - 28 * u, cy - size * 1.2], [wx, cy - size * 1.05], [wx + 28 * u, cy - size * 1.22]], (lt - 1.15) / 0.2, PAL.acc, 8 * u, 90);
      if (s.data.sub) T(s.data.sub, cx, cy + size * 1.7, 38 * u, 'm', PAL.dim, { a: ease(clamp((lt - 1) / 0.4, 0, 1)) });
    },
    cta(s, lt) {
      g.fillStyle = PAL.acc; g.fillRect(0, 0, W, H); g.save(); g.globalAlpha = 0.18; g.strokeStyle = PAL.light ? '#fff' : '#000'; g.lineWidth = 3 * u; for (let i = 1; i < 14; i++) { g.beginPath(); g.arc(W / 2, H * 0.45, i * 90 * u + (lt * 60 * u) % (90 * u), 0, 7); g.stroke(); } g.restore();
      const dark = PAL.light ? '#fff' : '#120805', word = String(s.data.word || 'GO').toUpperCase(), size = fitSize(word, 'd', 330 * u, W * 0.84);
      T(String(s.data.top || 'COMMENT').toUpperCase(), W / 2, H * 0.22, 78 * u, 'd', dark, { a: ease(clamp(lt / 0.2, 0, 1)) });
      T(word, W / 2, H * 0.4, size, 'd', dark, { sx: 1 + 0.5 * (1 - eb(clamp(lt / 0.3, 0, 1))) });
      const bw = W * 0.78, bh = 130 * u, bx = (W - bw) / 2, by = H * 0.6, e = ease(clamp((lt - 0.5) / 0.3, 0, 1)); g.save(); g.globalAlpha = e; rr(bx, by, bw, bh, 65 * u); g.fillStyle = '#fff'; g.fill();
      const typed = word.slice(0, Math.floor(clamp((lt - 1) * 8, 0, word.length))), done = lt > 1 + word.length / 8 + 0.3; T(typed + (!done && Math.floor(lt * 3) % 2 ? '|' : ''), bx + 56 * u, by + bh / 2, 48 * u, 'u', '#111', { align: 'left' });
      if (done) { rr(bx + bw - 190 * u, by + 25 * u, 150 * u, 80 * u, 40 * u); g.fillStyle = PAL.acc; g.fill(); T('Posted', bx + bw - 115 * u, by + bh / 2, 34 * u, 'u', '#fff'); } g.restore();
      T(String(s.data.sub || "→ AND I'LL SEND IT TO YOU").toUpperCase(), W / 2, H * 0.74, 34 * u, 'm', dark, { a: e });
    },
  };

  // ------------------------------------------------------------------ chrome: HUD, captions, post
  function hud(t) {
    const m = 54 * u, c = rgba(PAL.ink, 0.55), l = 40 * u; g.save(); g.strokeStyle = c; g.lineWidth = 3 * u;
    [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(([x, y, a, b]) => { g.beginPath(); g.moveTo(x, y + b * l); g.lineTo(x, y); g.lineTo(x + a * l, y); g.stroke(); }); g.restore();
    T(String(P.title || '').toUpperCase().slice(0, 28), m + 22 * u, m + 38 * u, 30 * u, 'm', PAL.ink, { align: 'left' }); T('AUTO-MOTION — 01', m + 22 * u, m + 78 * u, 20 * u, 'm', PAL.dim, { align: 'left' });
    const tc = `00:00:${String(Math.floor(t)).padStart(2, '0')}:${String(Math.floor((t % 1) * 30)).padStart(2, '0')}`; T(tc, W - m - 22 * u, m + 38 * u, 30 * u, 'm', PAL.ink, { align: 'right' });
    const nw = (P.words || []).filter(w => w.t0 <= t).length; T(`${Math.round(nw / Math.max(1, t) * 60)} WPM  W.${String(nw).padStart(3, '0')}`, W - m - 22 * u, m + 78 * u, 20 * u, 'm', PAL.dim, { align: 'right' });
    // bottom timeline strip: waveform + keyword marks + playhead
    const by = H - 150 * u, bh = 54 * u, x0 = m + 22 * u, x1 = W - m - 22 * u, n = bars.length; bars.forEach((v, i) => { const x = x0 + (x1 - x0) * i / n, on = i / n * P.dur <= t; g.fillStyle = on ? rgba(PAL.ink, 0.75) : rgba(PAL.ink, 0.22); g.fillRect(x, by + bh / 2 - v * bh / 2, Math.max(2, (x1 - x0) / n - 2 * u), Math.max(3 * u, v * bh)); });
    (P.words || []).forEach(w => { if (w.k) { g.fillStyle = PAL.acc; const x = x0 + (x1 - x0) * w.t0 / P.dur; g.fillRect(x, by - 14 * u, 4 * u, 8 * u); } });
    g.fillStyle = PAL.acc2; g.fillRect(x0 + (x1 - x0) * t / P.dur, by - 10 * u, 4 * u, bh + 20 * u);
    T(P.handle || '', m + 22 * u, H - m - 24 * u, 32 * u, 'u', PAL.ink, { align: 'left' });
    const sc = scenes.find(s => t >= s.t0 && t < s.t1) || scenes[scenes.length - 1]; T(`${String(scenes.indexOf(sc) + 1).padStart(2, '0')} / ${String(sc.type).toUpperCase()}`, W - m - 22 * u, H - m - 24 * u, 22 * u, 'm', PAL.dim, { align: 'right' });
  }
  function captions(t) {
    let ci = -1; for (let i = 0; i < chunks.length; i++) if (t >= chunks[i].t0 - 0.02 && t < chunks[i].hold) ci = i; if (ci < 0 || P.caps === false) return;
    const ch = chunks[ci], size = 64 * u, y = H * 0.77; g.font = F('u', size); const sp = 20 * u; const ws = ch.words.filter(w => t >= w.t0 - 0.01); if (!ws.length) return;
    const all = ch.words.map(w => g.measureText(w.w).width + (w.k ? 36 * u : 0)); const tot = all.reduce((a, c) => a + c, 0) + sp * (all.length - 1); let x = W / 2 - tot / 2;
    ch.words.forEach((w, i) => { const wd = all[i]; if (t >= w.t0 - 0.01) { const a = clamp((t - w.t0) / 0.1, 0, 1); if (w.k) { const bx = x, bw = wd, bh = size * 1.15; g.save(); g.strokeStyle = PAL.acc; g.lineWidth = 3 * u; g.globalAlpha = a; [[bx, y - bh / 2, 1, 1], [bx + bw, y - bh / 2, -1, 1], [bx, y + bh / 2, 1, -1], [bx + bw, y + bh / 2, -1, -1]].forEach(([px, py, aa, bb]) => { g.beginPath(); g.moveTo(px, py + bb * 14 * u); g.lineTo(px, py); g.lineTo(px + aa * 14 * u, py); g.stroke(); }); g.restore(); } T(w.w, x + wd / 2, y + (1 - a) * 14 * u, size, 'u', w.k ? PAL.acc : PAL.ink, { a, stroke: PAL.light ? null : 'rgba(0,0,0,.55)', lw: 8 * u }); } x += wd + sp; });
    const cur = ws[ws.length - 1]; T(`${t.toFixed(2).padStart(5, '0')}s ▸ ${cur.w.replace(/[^\p{L}\p{N}]/gu, '').toUpperCase()}`, W / 2, y + size * 0.95, 22 * u, 'm', PAL.dim);
  }
  function post(t, f) {
    // vignette + grain + soft bloom
    const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, PAL.light ? 'rgba(0,0,0,.16)' : 'rgba(0,0,0,.55)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    glow.getContext('2d').clearRect(0, 0, glow.width, glow.height); glowG.filter = 'blur(' + Math.round(10 * glow.width / 270) + 'px)'; glowG.drawImage(cv, 0, 0, glow.width, glow.height); glowG.filter = 'none';
    g.save(); g.globalCompositeOperation = PAL.light ? 'multiply' : 'lighter'; g.globalAlpha = PAL.light ? 0.0 : 0.3; g.drawImage(glow, 0, 0, W, H); g.restore();
    g.save(); g.globalAlpha = PAL.light ? 0.06 : 0.1; g.globalCompositeOperation = PAL.light ? 'multiply' : 'screen'; const ox = Math.floor(hash(f) * 256), oy = Math.floor(hash(f + 5) * 256); for (let x = -ox; x < W; x += 256) for (let y = -oy; y < H; y += 256) g.drawImage(grain, x, y); g.restore();
  }

  window.init = async function (p) {
    P = p; PAL = Object.assign({}, PALS[p.palette] || PALS.signal); W = p.W; H = p.H; u = W / 1080; scenes = p.scenes;
    cv = document.getElementById('c'); cv.width = W; cv.height = H; g = cv.getContext('2d');
    for (const [fam, url] of Object.entries(p.fonts || {})) { try { const f = new FontFace(fam, `url(${url})`); await f.load(); document.fonts.add(f); } catch (e) { /* fallback */ } }
    grain = document.createElement('canvas'); grain.width = grain.height = 256; const gg = grain.getContext('2d'), im = gg.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const v = hash(i * 1.3) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } gg.putImageData(im, 0, 0);
    glow = document.createElement('canvas'); glow.width = 270; glow.height = Math.round(270 * H / W); glowG = glow.getContext('2d');
    const per = Math.max(1, Math.min(4, p.perChunk || 3)); let cur = []; const flush = () => { if (cur.length) { chunks.push({ t0: cur[0].t0, t1: cur[cur.length - 1].t1, words: cur }); cur = []; } };
    (p.words || []).forEach(w => { cur.push(w); if (cur.length >= per || /[.!?]$/.test(w.w)) flush(); }); flush(); chunks.forEach((c, i) => { const nx = chunks[i + 1]; c.hold = nx ? Math.min(nx.t0, c.t1 + 0.35) : c.t1 + 0.35; });
    const N = 72; for (let i = 0; i < N; i++) { const tt = (i + 0.5) / N * p.dur, w = (p.words || []).find(x => tt >= x.t0 && tt <= x.t1); bars.push(w ? 0.3 + 0.7 * hash(i * 3.1) : 0.08); }
    await document.fonts.ready; window.seek(0); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return true;
  };
  window.seek = function (t) {
    const f = Math.round(t * P.fps), sc = scenes.find(s => t >= s.t0 && t < s.t1) || scenes[scenes.length - 1], lt = t - sc.t0, d = sc.t1 - sc.t0, p = clamp(lt / d, 0, 1);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = PAL.bg; g.fillRect(0, 0, W, H);
    if (sc.type === 'quote' || P.quietBg && sc.type === 'quote') { g.fillStyle = PAL.quiet; g.fillRect(0, 0, W, H); }
    g.fillStyle = rgba(PAL.ink, 0.06); for (let x = 0; x < W; x += 90 * u) for (let y = 0; y < H; y += 90 * u) g.fillRect(x, y, 3 * u, 3 * u);
    // slow push-in, with a glitch kick for the first moments of every scene
    const zoom = 1 + 0.045 * p; g.save(); g.translate(W / 2, H / 2); g.scale(zoom, zoom); g.translate(-W / 2, -H / 2);
    S[sc.type] ? S[sc.type](sc, lt, d) : S.slam({ data: { word: sc.data && sc.data.word || '' } }, lt, d); g.restore();
    if (lt < 0.14 && sc.type !== 'cta') { for (let i = 0; i < 4; i++) { const y = hash(f * 3 + i) * H, h = 30 * u + hash(f + i) * 90 * u, dx = (hash(f * 7 + i) - 0.5) * 70 * u * (1 - lt / 0.14); g.drawImage(cv, 0, y, W, h, dx, y, W, h); } }
    hud(t); captions(t); post(t, f);
    if (P.end && t > P.end.t0) { const o = clamp((t - P.end.t0) / 0.4, 0, 1); g.fillStyle = rgba(PAL.bg, o); g.fillRect(0, 0, W, H); T(P.end.text || 'THANKS', W / 2, H * 0.46, fitSize(String(P.end.text || 'THANKS').toUpperCase(), 's', 180 * u, W * 0.8), 's', rgba(PAL.ink, o)); T(P.handle || '', W / 2, H * 0.56, 38 * u, 'm', rgba(PAL.acc, o)); }
    return true;
  };
})();
