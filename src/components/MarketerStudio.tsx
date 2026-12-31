// "Marketer": for a dropshipping store. Per product: store pictures + link in, researched title / description and a set of different marketing pictures out.
// Every result can be regenerated or approved; "View info" shows the pictures zoomed together with the title and description.
// The screen stays mounted while hidden so a running job keeps going when you leave and come back.
import React, { useEffect, useRef, useState } from 'react';
import { card, ring, btn, lab, field, FOREST_BG } from './creative/shared';
import { ArrowLeft, ShoppingBag, Plus, Trash2, ImagePlus, Sparkles, RefreshCw, Check, Eye, FolderOpen, X, ChevronLeft, ChevronRight, Copy, Loader2, Pencil } from 'lucide-react';
import { AiService } from '../services/aiService';
import { fileUrl } from '../utils/fileUrl';

type Img = { id: string; path: string; shot?: string; engine?: string };
type Prod = { id: string; name: string; link: string; notes: string; sources: string[]; title: string; description: string; titleOk: boolean; descOk: boolean; images: Img[]; selected: string[]; count: number; done: boolean };
type Busy = { kind: 'title' | 'description' | 'both' | 'images'; msg: string; done?: number; total?: number };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const blank = (): Prod => ({ id: uid(), name: '', link: '', notes: '', sources: [], title: '', description: '', titleOk: false, descOk: false, images: [], selected: [], count: 4, done: false });
const ENG: Record<string, string> = { comfy: 'ComfyUI', gemini: 'Gemini', local: 'basic local look' };
const green = 'px-3.5 min-h-[40px] rounded-xl bg-[#7ddc4a] hover:bg-[#8fe85c] text-[#06210a] font-bold text-xs cursor-pointer flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ' + ring;

const readFile = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(f); });

export const MarketerStudio: React.FC<{ visible: boolean; onBack: () => void; onSettings: () => void }> = ({ visible, onBack, onSettings }) => {
  const api = (window as any).electronAPI;
  const [prods, setProds] = useState<Prod[]>([blank()]);
  const [comfy, setComfy] = useState('http://127.0.0.1:8188');
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<Record<string, Busy | undefined>>({});
  const [msg, setMsg] = useState<Record<string, { t: string; bad?: boolean } | undefined>>({});
  const [view, setView] = useState<string | null>(null);
  const [comfyOk, setComfyOk] = useState<boolean | null>(null);
  const prodsRef = useRef(prods); prodsRef.current = prods;

  useEffect(() => { api?.marketerLoad?.().then((s: any) => { if (s?.products?.length) setProds(s.products); if (s?.comfy) setComfy(s.comfy); }).catch(() => {}).finally(() => setLoaded(true)); }, []);
  useEffect(() => { if (!loaded) return; const t = setTimeout(() => { api?.marketerSave?.({ products: prods, comfy }); }, 500); return () => clearTimeout(t); }, [prods, comfy, loaded]);
  useEffect(() => { if (!visible) return; let on = true; api?.marketerComfyCheck?.(comfy).then((v: boolean) => on && setComfyOk(!!v)).catch(() => {}); return () => { on = false; }; }, [visible, comfy]);
  const hasAi = (() => { try { return !!AiService.forJob(); } catch { return false; } })();

  const upd = (id: string, patch: Partial<Prod> | ((p: Prod) => Partial<Prod>)) => setProds(ps => ps.map(p => p.id === id ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch) } : p));
  const setB = (id: string, b?: Busy) => setBusy(x => ({ ...x, [id]: b }));
  const say = (id: string, t: string, bad = false) => setMsg(x => ({ ...x, [id]: t ? { t, bad } : undefined }));

  // pictures arriving while the engine works
  useEffect(() => api?.onMarketerEvent?.((ev: any) => {
    if (ev?.type !== 'image' || !ev.productId) return;
    const im: any = ev.image;
    const cur = prodsRef.current.find(q => q.id === ev.productId);
    const old = cur && im.slot >= 0 && cur.images[im.slot] ? cur.images[im.slot].path : null;
    setProds(ps => ps.map(p => {
      if (p.id !== ev.productId) return p;
      const img: Img = { id: im.id, path: im.path, shot: im.shot, engine: im.engine };
      if (im.slot >= 0 && p.images[im.slot]) { const a = [...p.images]; a[im.slot] = img; return { ...p, images: a, selected: p.selected.filter(s => s !== p.images[im.slot].id) }; }
      return { ...p, images: [...p.images, img] };
    }));
    if (old) api?.marketerDeleteFiles?.([old]);
    setB(ev.productId, { kind: 'images', msg: `Making picture ${ev.done + 1 > ev.total ? ev.total : ev.done + 1} of ${ev.total}...`, done: ev.done, total: ev.total });
  }), []);

  if (!api?.marketerGenerate) return <div className={visible ? 'flex-1 p-6 text-sm text-neutral-300' : 'hidden'}>Marketer is available in the desktop app.</div>;

  const anyBusy = Object.values(busy).some(Boolean);
  const addFiles = async (p: Prod, blobs?: { name: string; dataUrl: string }[]) => {
    const r = await api.marketerAddSources({ productId: p.id, blobs });
    if (!r?.ok) { say(p.id, r?.error || 'Could not add the pictures.', true); return; }
    if (r.files?.length) upd(p.id, q => ({ sources: [...q.sources, ...r.files] }));
  };
  const onDrop = async (p: Prod, files: FileList | File[]) => {
    const list = Array.from(files).filter(f => /^image\//.test(f.type)); if (!list.length) return;
    const blobs = await Promise.all(list.map(async f => ({ name: f.name, dataUrl: await readFile(f) })));
    addFiles(p, blobs);
  };
  const removeSource = (p: Prod, f: string) => { upd(p.id, q => ({ sources: q.sources.filter(x => x !== f) })); api.marketerDeleteFiles([f]); };
  const removeProduct = (p: Prod) => {
    if (busy[p.id]) return;
    if (!window.confirm(`Remove "${p.name || 'this product'}" and all its pictures?`)) return;
    api.marketerDeleteProduct(p.id); setProds(ps => ps.length > 1 ? ps.filter(x => x.id !== p.id) : [blank()]);
  };

  const write = async (p: Prod, mode: 'both' | 'title' | 'description') => {
    if (!hasAi) { say(p.id, 'Add a free AI key in Settings first (Gemini is free).', true); return; }
    if (!p.name.trim() && !p.sources.length && !p.link.trim()) { say(p.id, 'Type the product name or add a picture / link first.', true); return; }
    say(p.id, ''); setB(p.id, { kind: mode, msg: p.link.trim() ? 'Reading the product page and researching...' : 'Researching the product...' });
    const r = await api.marketerResearch({ ai: AiService.forJob(), name: p.name, link: p.link, notes: p.notes, title: p.title, description: p.description, mode, previous: mode === 'description' ? [p.description].filter(Boolean) : [p.title].filter(Boolean), images: p.sources.slice(0, 2) });
    setB(p.id, undefined);
    if (!r?.ok) { say(p.id, r?.error || 'Could not write it. Try again.', true); return; }
    upd(p.id, { title: r.title, description: r.description, ...(mode !== 'description' ? { titleOk: false } : {}), ...(mode !== 'title' ? { descOk: false } : {}) });
    if (p.link.trim() && !r.usedPage) say(p.id, 'The link could not be read (the shop may block it), so the AI used the name, notes and pictures.');
  };

  const makeImages = async (p: Prod, again: boolean) => {
    if (!p.sources.length) { say(p.id, 'Add at least one picture of the product first.', true); return; }
    const count = Math.min(10, Math.max(1, p.count || 4));
    let slots: number[], kept: Img[];
    if (again && p.images.length) {
      const sel = p.images.map((im, i) => p.selected.includes(im.id) ? i : -1).filter(i => i >= 0);
      slots = sel.length ? sel : p.images.map((_, i) => i);
      kept = p.images.filter((_, i) => !slots.includes(i));
    } else { slots = Array(count).fill(-1); kept = p.images; }
    say(p.id, ''); setB(p.id, { kind: 'images', msg: 'Starting...', done: 0, total: slots.length });
    const r = await api.marketerGenerate({ ai: (() => { try { return AiService.forJob(); } catch { return null; } })(), comfy, slots, skip: kept.map(i => i.shot).filter(Boolean),
      hint: p.notes.slice(0, 160), offset: p.images.length, product: { id: p.id, name: p.name || p.title, title: p.title, description: p.description, sources: p.sources } });
    setB(p.id, undefined);
    if (!r?.ok) { say(p.id, r?.cancelled ? 'Stopped.' : (r?.error || 'Picture making failed.'), !r?.cancelled); return; }
    const e = r.engines || {}; const used = Object.keys(e).filter(k => e[k]).map(k => `${e[k]} by ${ENG[k]}`).join(', ');
    const basic = e.local && !e.comfy && !e.gemini;
    say(p.id, `Done: ${used}.${basic ? ' These are basic looks (no AI engine was available). For real marketing scenes start ComfyUI (Flux Kontext) or add a Gemini key that can make pictures.' : ''}${r.errors?.length ? ' Notes: ' + r.errors.join(' | ') : ''}`, !!basic);
  };

  const viewP = prods.find(p => p.id === view) || null;

  const renderCard = (p: Prod, idx: number) => {
    const b = busy[p.id], m = msg[p.id], locked = !!b;
    const setSel = (id: string) => upd(p.id, q => ({ selected: q.selected.includes(id) ? q.selected.filter(x => x !== id) : [...q.selected, id] }));
    return (
      <div key={p.id} className={`${card} mb-4`} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!locked && !p.done) onDrop(p, e.dataTransfer.files); }}>
        <div className="flex items-center gap-2 mb-3">
          <span className="w-7 h-7 rounded-lg bg-[#1b3a28] text-[#bef264] text-xs font-extrabold flex items-center justify-center">{idx + 1}</span>
          <h2 className="text-sm font-extrabold text-white flex-1 truncate">{p.title || p.name || 'New product'}</h2>
          {p.done && <span className="text-[11px] font-bold px-2 py-1 rounded-lg bg-[#7ddc4a] text-[#06210a] flex items-center gap-1"><Check className="w-3 h-3" />Complete</span>}
          {(p.images.length > 0 || p.title) && <button type="button" onClick={() => setView(p.id)} className={btn}><Eye className="w-4 h-4" />View info</button>}
          <button type="button" aria-label="Remove product" onClick={() => removeProduct(p)} disabled={locked} className={`p-2 rounded-lg hover:bg-[#2a1515] text-neutral-400 hover:text-red-300 cursor-pointer disabled:opacity-40 ${ring}`}><Trash2 className="w-4 h-4" /></button>
        </div>

        {!p.done && <>
          <div className="grid sm:grid-cols-2 gap-3">
            <div><label className={lab} htmlFor={`n${p.id}`}>Product name</label><input id={`n${p.id}`} className={field} value={p.name} disabled={locked} onChange={e => upd(p.id, { name: e.target.value.slice(0, 80) })} placeholder="e.g. Neon running sneaker" /></div>
            <div><label className={lab} htmlFor={`l${p.id}`}>Product link (optional, the AI reads the page)</label><input id={`l${p.id}`} className={field} value={p.link} disabled={locked} onChange={e => upd(p.id, { link: e.target.value.trim() })} placeholder="https://your-store.com/products/..." /></div>
          </div>
          <label className={`${lab} mt-3`} htmlFor={`o${p.id}`}>Notes for the AI (optional: who buys it, key features, style you want)</label>
          <input id={`o${p.id}`} className={field} value={p.notes} disabled={locked} onChange={e => upd(p.id, { notes: e.target.value.slice(0, 400) })} placeholder="e.g. for gym girls, lightweight, available in 3 colours" />

          <div className="mt-3 flex items-center justify-between"><span className={lab}>Store pictures ({p.sources.length}) - add every picture the store has</span>
            <button type="button" disabled={locked} onClick={() => addFiles(p)} className={btn}><ImagePlus className="w-4 h-4" />Add pictures</button></div>
          <div className="flex gap-2 flex-wrap min-h-[64px] rounded-xl border border-dashed border-[#263c32] p-2" onPaste={e => { const fl = Array.from(e.clipboardData?.files || []); if (fl.length) { e.preventDefault(); onDrop(p, fl); } }} tabIndex={0} aria-label="Product pictures, you can drop or paste pictures here">
            {p.sources.length === 0 && <span className="text-[11px] text-neutral-500 m-auto">Drop or paste pictures here, or press Add pictures</span>}
            {p.sources.map(f => (
              <div key={f} className="relative w-16 h-16 rounded-lg overflow-hidden border border-[#1d3228] group">
                <img src={fileUrl(f)} alt="" className="w-full h-full object-cover" draggable={false} />
                <button type="button" aria-label="Remove picture" disabled={locked} onClick={() => removeSource(p, f)} className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 focus:opacity-100 flex items-center justify-center cursor-pointer"><X className="w-3 h-3" /></button>
              </div>))}
          </div>
        </>}

        {/* title + description */}
        <div className="mt-4 grid gap-3">
          <div>
            <div className="flex items-center justify-between mb-1.5"><span className={lab + ' !mb-0'}>Title {p.titleOk && <span className="text-[#7ddc4a]">- approved</span>}</span>
              <div className="flex gap-1.5">
                {!p.title && !p.done && <button type="button" disabled={locked} onClick={() => write(p, 'both')} className={green}>{b && (b.kind === 'both') ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}Research and write title + description</button>}
                {p.title && !p.titleOk && !p.done && <>
                  <button type="button" disabled={locked} onClick={() => write(p, 'title')} className={btn}>{b?.kind === 'title' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}Generate again</button>
                  <button type="button" disabled={locked} onClick={() => upd(p.id, { titleOk: true })} className={green}><Check className="w-4 h-4" />Approve</button></>}
                {p.titleOk && !p.done && <button type="button" onClick={() => upd(p.id, { titleOk: false })} className="text-[11px] text-neutral-400 hover:text-white flex items-center gap-1 cursor-pointer"><Pencil className="w-3 h-3" />Edit</button>}
              </div></div>
            <input className={`${field} ${p.titleOk ? 'opacity-80' : ''}`} value={p.title} readOnly={p.titleOk || p.done} onChange={e => upd(p.id, { title: e.target.value.slice(0, 120) })} placeholder="The AI writes a trending, eye-catching title here (you can also type your own)" aria-label="Title" />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5"><span className={lab + ' !mb-0'}>Description {p.descOk && <span className="text-[#7ddc4a]">- approved</span>}</span>
              <div className="flex gap-1.5">
                {p.title && !p.description && !p.done && <button type="button" disabled={locked} onClick={() => write(p, 'description')} className={green}><Sparkles className="w-4 h-4" />Write description</button>}
                {p.description && !p.descOk && !p.done && <>
                  <button type="button" disabled={locked} onClick={() => write(p, 'description')} className={btn}>{b?.kind === 'description' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}Generate again</button>
                  <button type="button" disabled={locked} onClick={() => upd(p.id, { descOk: true })} className={green}><Check className="w-4 h-4" />Approve</button></>}
                {p.descOk && !p.done && <button type="button" onClick={() => upd(p.id, { descOk: false })} className="text-[11px] text-neutral-400 hover:text-white flex items-center gap-1 cursor-pointer"><Pencil className="w-3 h-3" />Edit</button>}
              </div></div>
            <textarea rows={p.description ? 7 : 3} className={`${field} ${p.descOk ? 'opacity-80' : ''}`} value={p.description} readOnly={p.descOk || p.done} onChange={e => upd(p.id, { description: e.target.value.slice(0, 1600) })} placeholder="Hook, benefits and a call to action appear here" aria-label="Description" />
          </div>
        </div>
        {b && (b.kind === 'title' || b.kind === 'description' || b.kind === 'both') && <p className="text-[11px] text-neutral-300 mt-2 flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />{b.msg}</p>}

        {/* pictures */}
        <div className="mt-4 border-t border-[#1d3228] pt-3">
          <div className="flex items-center gap-2 flex-wrap mb-2">
            <span className={lab + ' !mb-0 flex-1'}>Marketing pictures {p.images.length > 0 && `(${p.images.length})`}</span>
            {!p.done && p.images.length === 0 && <>
              <label className="text-[11px] text-neutral-300 flex items-center gap-2">Pictures to make
                <input type="number" min={1} max={10} value={p.count} disabled={locked} onChange={e => upd(p.id, { count: Math.min(10, Math.max(1, parseInt(e.target.value) || 1)) })} className={`${field} !w-16 !min-h-[34px] text-center`} aria-label="Pictures per product" /></label>
              <button type="button" disabled={locked || !p.sources.length} onClick={() => makeImages(p, false)} className={green}>{b?.kind === 'images' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}Generate images</button></>}
            {!p.done && p.images.length > 0 && <>
              <button type="button" disabled={locked} onClick={() => makeImages(p, true)} className={btn}>{b?.kind === 'images' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}{p.selected.length ? `Generate again (${p.selected.length} selected)` : 'Generate again (all)'}</button>
              <button type="button" disabled={locked} onClick={() => upd(p.id, { done: true, selected: [], titleOk: p.titleOk || !!p.title, descOk: p.descOk || !!p.description })} className={green}><Check className="w-4 h-4" />Approve</button></>}
            {p.done && <><button type="button" onClick={() => api.marketerOpenFolder(p.id)} className={btn}><FolderOpen className="w-4 h-4" />Open folder</button>
              <button type="button" onClick={() => upd(p.id, { done: false })} className="text-[11px] text-neutral-400 hover:text-white flex items-center gap-1 cursor-pointer"><Pencil className="w-3 h-3" />Reopen</button></>}
          </div>
          {!p.done && p.images.length > 0 && <p className="text-[11px] text-neutral-400 mb-2">Tap the pictures you do NOT like, then press Generate again: only those are made again, the others stay. When you are happy press Approve.</p>}
          {p.images.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {p.images.map(im => { const on = p.selected.includes(im.id); return (
                <button key={im.id} type="button" disabled={p.done || locked} onClick={() => setSel(im.id)} aria-pressed={on} aria-label="Select picture" className={`relative aspect-square rounded-xl overflow-hidden border-2 cursor-pointer disabled:cursor-default ${ring} ${on ? 'border-[#fb923c]' : 'border-[#1d3228] hover:border-[#3f7a4a]'}`}>
                  <img src={fileUrl(im.path)} alt="" className="w-full h-full object-cover" draggable={false} />
                  {on && <span className="absolute inset-0 bg-[#fb923c]/25 flex items-start justify-end p-1.5"><span className="w-5 h-5 rounded-full bg-[#fb923c] text-black flex items-center justify-center"><Check className="w-3 h-3" /></span></span>}
                </button>); })}
              {b?.kind === 'images' && Array.from({ length: Math.max(0, (b.total || 0) - (b.done || 0)) }).map((_, i) => <div key={'s' + i} className="aspect-square rounded-xl border border-[#1d3228] bg-[#0f1c16] flex items-center justify-center"><Loader2 className="w-5 h-5 animate-spin text-neutral-500" /></div>)}
            </div>)}
          {b?.kind === 'images' && <div className="mt-2 flex items-center gap-3"><p className="text-[11px] text-neutral-300 flex-1">{b.msg}</p><button type="button" onClick={() => api.marketerCancel()} className="text-[11px] text-red-300 hover:text-red-200 cursor-pointer">Stop</button></div>}
        </div>
        {m && <p className={`text-[11px] mt-2 whitespace-pre-wrap ${m.bad ? 'text-amber-300' : 'text-neutral-300'}`} role={m.bad ? 'alert' : undefined}>{m.t}</p>}
      </div>
    );
  };

  return (
    <main className={visible ? 'flex-1 overflow-y-auto bg-[#030806]' : 'hidden'} style={visible ? FOREST_BG : undefined}>
      <div className="max-w-[980px] mx-auto px-4 md:px-6 pt-14 pb-10">
        <div className="flex items-center gap-3 mb-4">
          <button type="button" onClick={onBack} aria-label="Back" className={`p-2 rounded-lg hover:bg-[#13241b] text-neutral-300 cursor-pointer ${ring}`}><ArrowLeft className="w-5 h-5" /></button>
          <div><h1 className="text-lg font-extrabold text-white flex items-center gap-2"><ShoppingBag className="w-6 h-6 text-[#7ddc4a]" />Marketer</h1>
            <p className="text-[11px] text-neutral-400">Add your store pictures and link: get a researched title, a description and marketing pictures for every product.</p></div>
        </div>
        <div className={`${card} mb-4`}>
          <div className="grid sm:grid-cols-2 gap-3 items-end">
            <div className="text-[11px] text-neutral-300 leading-relaxed">
              <b className="text-white">Picture engine:</b> {comfyOk ? <span className="text-[#7ddc4a]">ComfyUI is running (best quality).</span> : <span>ComfyUI not found.</span>} {hasAi ? 'Your AI key writes the text and is tried for pictures too.' : <button type="button" onClick={onSettings} className="underline text-[#bef264] cursor-pointer">Add a free AI key in Settings</button>}
              <br />Without an engine the pictures are basic local looks. Real marketing scenes need ComfyUI (Flux Kontext) or a Gemini key that can make pictures.
            </div>
            <div><label className={lab} htmlFor="mk-comfy">ComfyUI address (optional)</label><input id="mk-comfy" className={field} value={comfy} onChange={e => setComfy(e.target.value.trim())} /></div>
          </div>
        </div>
        {prods.map((p, i) => renderCard(p, i))}
        <button type="button" onClick={() => setProds(ps => [...ps, blank()])} className={`${btn} w-full justify-center !min-h-[48px]`}><Plus className="w-4 h-4" />Add another product</button>
        {anyBusy && <p className="text-[11px] text-neutral-500 text-center mt-3">Working... you can leave this screen, it keeps going.</p>}
      </div>
      {viewP && <InfoModal p={viewP} onClose={() => setView(null)} />}
    </main>
  );
};

// All pictures of a product, zoomable, with the title and description
const InfoModal: React.FC<{ p: Prod; onClose: () => void }> = ({ p, onClose }) => {
  const list = p.images.length ? p.images.map(i => i.path) : p.sources;
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [copied, setCopied] = useState('');
  const go = (d: number) => { setZoom(null); setI(v => (v + d + list.length) % Math.max(1, list.length)); };
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [list.length]);
  const copy = (k: string, t: string) => { try { navigator.clipboard.writeText(t); setCopied(k); setTimeout(() => setCopied(''), 1200); } catch { /* ignore */ } };
  return (
    <div className="fixed inset-0 z-[80] bg-black/85 flex items-center justify-center p-3 md:p-6" role="dialog" aria-modal="true" aria-label="Product info" onClick={onClose}>
      <div className="w-full max-w-[1100px] max-h-full overflow-y-auto rounded-2xl border border-[#1d3228] bg-[#07110c] p-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2 mb-3"><h2 className="text-base font-extrabold text-white flex-1 truncate">{p.name || p.title || 'Product'}</h2><button type="button" aria-label="Close" onClick={onClose} className={`p-2 rounded-lg hover:bg-[#13241b] text-neutral-300 cursor-pointer ${ring}`}><X className="w-5 h-5" /></button></div>
        <div className="grid md:grid-cols-[1.4fr_1fr] gap-4">
          <div>
            {list.length > 0 ? <>
              <div className="relative rounded-xl overflow-hidden bg-black aspect-square flex items-center justify-center" style={{ cursor: zoom ? 'zoom-out' : 'zoom-in' }}
                onClick={e => { if (zoom) { setZoom(null); return; } const r = e.currentTarget.getBoundingClientRect(); setZoom({ x: (e.clientX - r.left) / r.width * 100, y: (e.clientY - r.top) / r.height * 100 }); }}
                onMouseMove={e => { if (!zoom) return; const r = e.currentTarget.getBoundingClientRect(); setZoom({ x: (e.clientX - r.left) / r.width * 100, y: (e.clientY - r.top) / r.height * 100 }); }}>
                <img src={fileUrl(list[i])} alt="" className="max-w-full max-h-full object-contain transition-transform duration-150" style={zoom ? { transform: 'scale(2.6)', transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined} draggable={false} />
                {list.length > 1 && <>
                  <button type="button" aria-label="Previous" onClick={e => { e.stopPropagation(); go(-1); }} className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center cursor-pointer"><ChevronLeft className="w-5 h-5" /></button>
                  <button type="button" aria-label="Next" onClick={e => { e.stopPropagation(); go(1); }} className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center cursor-pointer"><ChevronRight className="w-5 h-5" /></button></>}
              </div>
              <p className="text-[10px] text-neutral-500 mt-1">{i + 1} / {list.length} - click the picture to zoom, move the mouse to look around, arrow keys to browse{p.images.length === 0 ? ' (your store pictures, no marketing pictures yet)' : ''}</p>
              <div className="flex gap-1.5 mt-2 overflow-x-auto pb-1">{list.map((f, k) => <button key={f} type="button" aria-label={`Picture ${k + 1}`} onClick={() => { setZoom(null); setI(k); }} className={`w-14 h-14 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${k === i ? 'border-[#7ddc4a]' : 'border-[#1d3228]'}`}><img src={fileUrl(f)} alt="" className="w-full h-full object-cover" draggable={false} /></button>)}</div>
            </> : <p className="text-xs text-neutral-400">No pictures yet.</p>}
          </div>
          <div className="min-w-0">
            <div className="flex items-center justify-between"><span className={lab + ' !mb-1'}>Title</span>{p.title && <button type="button" onClick={() => copy('t', p.title)} className="text-[11px] text-[#bef264] flex items-center gap-1 cursor-pointer"><Copy className="w-3 h-3" />{copied === 't' ? 'Copied' : 'Copy'}</button>}</div>
            <p className="text-sm font-bold text-white mb-3 whitespace-pre-wrap">{p.title || <span className="text-neutral-500 font-normal">Not written yet</span>}</p>
            <div className="flex items-center justify-between"><span className={lab + ' !mb-1'}>Description</span>{p.description && <button type="button" onClick={() => copy('d', p.description)} className="text-[11px] text-[#bef264] flex items-center gap-1 cursor-pointer"><Copy className="w-3 h-3" />{copied === 'd' ? 'Copied' : 'Copy'}</button>}</div>
            <p className="text-xs text-neutral-200 whitespace-pre-wrap leading-relaxed">{p.description || <span className="text-neutral-500">Not written yet</span>}</p>
            {p.link && <p className="text-[11px] text-neutral-400 mt-3 break-all">Link: {p.link}</p>}
          </div>
        </div>
      </div>
    </div>
  );
};
