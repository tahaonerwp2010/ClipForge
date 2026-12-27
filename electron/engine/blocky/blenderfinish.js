// Studio-quality finish: shows the picture Blender drew for each frame, then puts the captions, handle and end card on top.
// window.init(plan) once, then window.seek(t) (returns a promise that resolves when the picture is ready).
(function () {
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = x => 1 - Math.pow(1 - x, 3);
  let plan, bg, flashEl, capEl, endEl, handleEl, chunks = [], curChunk = -1, curFrame = -1;
  const url = (n) => plan.frames.base + String(n).padStart(plan.frames.pad || 4, '0') + '.' + (plan.frames.ext || 'png');
  window.init = async function (p) {
    plan = p; bg = document.getElementById('bg');
    if (p.caps && p.caps.fontUrl) { try { const f = new FontFace('RBFont', `url(${p.caps.fontUrl})`); await f.load(); document.fonts.add(f); } catch (e) { /* fallback font */ } }
    capEl = document.getElementById('cap'); endEl = document.getElementById('end'); handleEl = document.getElementById('handle');
    handleEl.textContent = p.handle || '';
    const per = Math.max(1, Math.min(4, (p.caps && p.caps.perChunk) || 2)); let cur = [];
    const flush = () => { if (cur.length) { chunks.push({ t0: cur[0].t0, t1: cur[cur.length - 1].t1, words: cur }); cur = []; } };
    (p.words || []).forEach(w => { cur.push(w); if (cur.length >= per || /[.!?…]$/.test(w.w) || /[,;:]$/.test(w.w) && cur.length >= 2) flush(); }); flush();
    chunks.forEach((c, i) => { const nx = chunks[i + 1]; c.hold = nx ? Math.min(nx.t0, c.t1 + 0.4) : c.t1 + 0.4; });
    const cp = p.caps || {};
    capEl.style.bottom = `calc(var(--u) * ${Math.round(1920 * ((cp.bottomPct ?? 24) / 100))})`; capEl.style.fontSize = `calc(var(--u) * ${Math.round(92 * ((cp.size || 100) / 100))})`;
    capEl.style.fontWeight = '900'; capEl.style.textTransform = cp.upper === false ? 'none' : 'uppercase';
    capEl.style.webkitTextStroke = `calc(var(--u) * ${(cp.outline ?? 9)}) #000`; capEl.style.paintOrder = 'stroke fill';
    capEl.style.textShadow = `0 calc(var(--u) * 6) calc(var(--u) * 10) rgba(0,0,0,.55)`;
    if (p.end) { endEl.querySelector('.t').textContent = p.end.text || 'THE END'; endEl.querySelector('.s').textContent = p.end.sub || ''; }
    flashEl = document.createElement('div'); flashEl.style.cssText = 'position:absolute;left:0;top:0;right:0;bottom:0;background:#fff;opacity:0;pointer-events:none;z-index:50'; (document.getElementById('bg').parentElement || document.body).appendChild(flashEl);
    await window.seek(0); return true;
  };
  window.seek = async function (t) {
    const n = clamp(Math.round(t * plan.fps) + 1, 1, plan.frames.count);
    if (n !== curFrame) { curFrame = n; bg.src = url(n); try { await bg.decode(); } catch (e) { /* missing frame: keep the last picture */ } }
    const caps = plan.caps || {}; let ci = -1;
    for (let i = 0; i < chunks.length; i++) if (t >= chunks[i].t0 - 0.02 && t < chunks[i].hold) { ci = i; }
    if (!(caps.show === false) && ci !== curChunk) {
      curChunk = ci; capEl.innerHTML = '';
      if (ci >= 0) chunks[ci].words.forEach(w => { const s = document.createElement('span'); s.textContent = w.w; const col = w.k === 2 ? (caps.shock || '#ff3b3b') : w.k === 1 ? (caps.key || '#ffd23f') : (caps.normal || '#ffffff'); s.style.color = col; capEl.appendChild(s); });
    }
    if (ci >= 0 && !(caps.show === false)) {
      const kids = capEl.children;
      for (let i = 0; i < kids.length; i++) { const w = chunks[ci].words[i], a = clamp((t - w.t0) / 0.16, 0, 1); kids[i].style.visibility = t >= w.t0 - 0.01 ? 'visible' : 'hidden'; const sc = caps.pop === false ? 1 : (a < 1 ? 0.55 + 0.6 * ease(a) : 1 + 0.07 * Math.max(0, 1 - (t - w.t0 - 0.16) / 0.12)); kids[i].style.transform = `scale(${sc.toFixed(3)})`; }
    }
    if (flashEl) { let fa = 0; for (const f of (plan.flashes || [])) { const dt = (t - f.t) * 30; if (dt < -1e-6 || dt > (f.frames || 30)) continue; fa = Math.max(fa, (f.peak ?? 1) * Math.pow(0.5, dt / Math.max(0.1, f.half || 3))); } flashEl.style.opacity = fa >= 0.02 ? String(Math.min(1, fa)) : '0'; }
    if (plan.end && plan.end.show) { const e = plan.end, o = clamp((t - e.t0) / 0.45, 0, 1); endEl.style.opacity = String(o); capEl.style.opacity = String(1 - o); handleEl.style.opacity = String(0.92 * (1 - o)); }
    return true;
  };
})();
