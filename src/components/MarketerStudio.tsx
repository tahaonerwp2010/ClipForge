// "Marketer": for a dropshipping store. Per product: store pictures + link in, researched title / description and a set of different marketing pictures out.
// Every result can be regenerated or approved; "View info" shows the pictures zoomed together with the title and description.
// The screen stays mounted while hidden so a running job keeps going when you leave and come back.
import React, { useEffect, useRef, useState } from 'react';
import { card, ring, btn, lab, field, FOREST_BG } from './creative/shared';
import { ArrowLeft, ShoppingBag, Plus, Trash2, ImagePlus, Sparkles, RefreshCw, Check, Eye, FolderOpen, X, ChevronLeft, ChevronRight, Copy, Loader2, Pencil, Wand2, Zap, Cpu, CheckCircle2, AlertTriangle, Download, Play, Square, Images, Type, Package, HardDrive, MonitorCog } from 'lucide-react';
import { AiService } from '../services/aiService';
import { fileUrl } from '../utils/fileUrl';

type Img = { id: string; path: string; shot?: string; engine?: string };
type Prod = { id: string; name: string; link: string; notes: string; sources: string[]; title: string; description: string; titleOk: boolean; descOk: boolean; images: Img[]; selected: string[]; count: number; done: boolean };
type Busy = { kind: 'title' | 'description' | 'both' | 'images'; msg: string; done?: number; total?: number };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const blank = (): Prod => ({ id: uid(), name: '', link: '', notes: '', sources: [], title: '', description: '', titleOk: false, descOk: false, images: [], selected: [], count: 4, done: false });
const ENG: Record<string, string> = { comfy: 'ComfyUI', gemini: 'Gemini', design: 'poster design', local: 'basic local look' };
const green = 'px-3.5 min-h-[40px] rounded-xl bg-[#7ddc4a] hover:bg-[#8fe85c] text-[#06210a] font-bold text-xs cursor-pointer flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ' + ring;

const readFile = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(f); });

export const MarketerStudio: React.FC<{ visible: boolean; onBack: () => void; onSettings: () => void }> = ({ visible, onBack, onSettings }) => {
  const api = (window as any).electronAPI;
  const [prods, setProds] = useState<Prod[]>([blank()]);
  const [comfy, setComfy] = useState('http://127.0.0.1:8188');
  const [engine, setEngine] = useState<'auto' | 'basic' | 'comfy'>('auto');
  const [comfyDir, setComfyDir] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<Record<string, Busy | undefined>>({});
  const [msg, setMsg] = useState<Record<string, { t: string; bad?: boolean } | undefined>>({});
  const [view, setView] = useState<string | null>(null);
  const prodsRef = useRef(prods); prodsRef.current = prods;

  useEffect(() => { api?.marketerLoad?.().then((s: any) => { if (s?.products?.length) setProds(s.products); if (s?.comfy) setComfy(s.comfy); if (s?.engine) setEngine(s.engine); if (s?.comfyDir) setComfyDir(s.comfyDir); }).catch(() => {}).finally(() => setLoaded(true)); }, []);
  useEffect(() => { if (!loaded) return; const t = setTimeout(() => { api?.marketerSave?.({ products: prods, comfy, engine, comfyDir }); }, 500); return () => clearTimeout(t); }, [prods, comfy, engine, comfyDir, loaded]);
  const hasAi = (() => { try { return !!AiService.forJob(); } catch { return false; } })();

  const upd = (id: string, patch: Partial<Prod> | ((p: Prod) => Partial<Prod>)) => setProds(ps => ps.map(p => p.id === id ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch) } : p));
  const setB = (id: string, b?: Busy) => setBusy(x => ({ ...x, [id]: b }));
  const say = (id: string, t: string, bad = false) => setMsg(x => ({ ...x, [id]: t ? { t, bad } : undefined }));

  // pictures arriving while the engine works
  useEffect(() => api?.onMarketerEvent?.((ev: any) => {
    if (ev?.type === 'info' && ev.productId) { setB(ev.productId, { kind: 'images', msg: ev.msg }); return; }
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
    const r = await api.marketerGenerate({ ai: (() => { try { return AiService.forJob(); } catch { return null; } })(), comfy, comfyDir, engine, slots, skip: kept.map(i => i.shot).filter(Boolean),
      hint: p.notes.slice(0, 120), offset: p.images.length, product: { id: p.id, name: p.name || p.title, title: p.title, description: p.description, sources: p.sources } });
    setB(p.id, undefined);
    if (!r?.ok) { say(p.id, r?.cancelled ? 'Stopped.' : (r?.error || 'Picture making failed.'), !r?.cancelled); return; }
    const e = r.engines || {}; const used = Object.keys(e).filter(k => e[k]).map(k => `${e[k]} by ${ENG[k]}`).join(', ');
    const basic = (e.local || e.design) && !e.comfy && !e.gemini;
    say(p.id, `Done: ${used}.${basic ? ' These are designed ad posters made from your own pictures (no AI picture engine was available). New photo scenes need ComfyUI (Studio quality) or a Gemini key with picture quota.' : ''}${r.errors?.length ? ' Notes: ' + r.errors.join(' | ') : ''}`, !!basic);
  };

  const viewP = prods.find(p => p.id === view) || null;

  const renderCard = (p: Prod, idx: number) => {
    const b = busy[p.id], m = msg[p.id], locked = !!b;
    const setSel = (id: string) => upd(p.id, q => ({ selected: q.selected.includes(id) ? q.selected.filter(x => x !== id) : [...q.selected, id] }));
    const thumb = p.images[0]?.path || p.sources[0];
    const Pill: React.FC<{ on: boolean; t: string }> = ({ on, t }) => <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${on ? 'bg-[#16301f] border-emerald-500/60 text-emerald-300' : 'bg-[#101a15] border-[#263c32] text-neutral-500'}`}>{on && '✓ '}{t}</span>;
    return (
      <div key={p.id} className={`rounded-2xl border bg-[#0b1611]/95 mb-5 overflow-hidden ${p.done ? 'border-emerald-500/50 shadow-[0_0_0_1px_rgba(111,212,74,0.25)]' : 'border-[#1d3228]'}`} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!locked && !p.done) onDrop(p, e.dataTransfer.files); }}>
        <div className="flex items-center gap-3 p-3.5 bg-gradient-to-r from-[#10231a] to-[#0b1611] border-b border-[#1d3228]">
          <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#0f1c16] border border-[#263c32] shrink-0 flex items-center justify-center">{thumb ? <img src={fileUrl(thumb)} alt="" className="w-full h-full object-cover" draggable={false} /> : <Package className="w-6 h-6 text-neutral-600" />}</div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-bold text-[#7ddc4a] tracking-wide">PRODUCT {idx + 1}</div>
            <h2 className="text-[15px] font-extrabold text-white truncate">{p.title || p.name || 'New product'}</h2>
            <div className="flex gap-1.5 mt-1 flex-wrap"><Pill on={p.sources.length > 0} t={`${p.sources.length} store pictures`} /><Pill on={p.titleOk} t="Title" /><Pill on={p.descOk} t="Description" /><Pill on={p.done} t={p.images.length ? `${p.images.length} pictures` : 'Pictures'} /></div>
          </div>
          {(p.images.length > 0 || p.title) && <button type="button" onClick={() => setView(p.id)} className={btn}><Eye className="w-4 h-4" />View info</button>}
          <button type="button" aria-label="Remove product" onClick={() => removeProduct(p)} disabled={locked} className={`p-2 rounded-lg hover:bg-[#2a1515] text-neutral-500 hover:text-red-300 cursor-pointer disabled:opacity-40 ${ring}`}><Trash2 className="w-4 h-4" /></button>
        </div>

        <div className="p-3.5 space-y-3.5">
          {!p.done && (
            <Sect Icon={Package} n={1} title="Product" sub="Tell the AI what it is. The link and notes make the text better.">
              <div className="grid sm:grid-cols-2 gap-3">
                <div><label className={lab} htmlFor={`n${p.id}`}>Product name</label><input id={`n${p.id}`} className={field} value={p.name} disabled={locked} onChange={e => upd(p.id, { name: e.target.value.slice(0, 80) })} placeholder="e.g. Neon running sneaker" /></div>
                <div><label className={lab} htmlFor={`l${p.id}`}>Product link (optional, the AI reads the page)</label><input id={`l${p.id}`} className={field} value={p.link} disabled={locked} onChange={e => upd(p.id, { link: e.target.value.trim() })} placeholder="https://your-store.com/products/..." /></div>
              </div>
              <label className={`${lab} mt-3`} htmlFor={`o${p.id}`}>Notes for the AI (optional: who buys it, key features, style you want)</label>
              <input id={`o${p.id}`} className={field} value={p.notes} disabled={locked} onChange={e => upd(p.id, { notes: e.target.value.slice(0, 2500) })} placeholder="e.g. for gym girls, lightweight, available in 3 colours" />
              <div className="mt-3 flex items-center justify-between"><span className={lab + ' !mb-0'}>Store pictures - add every picture the store has</span>
                <button type="button" disabled={locked} onClick={() => addFiles(p)} className={btn}><ImagePlus className="w-4 h-4" />Add pictures</button></div>
              <div className="mt-2 flex gap-2 flex-wrap min-h-[84px] rounded-xl border-2 border-dashed border-[#263c32] bg-[#0a130e] p-2.5 hover:border-[#3f7a4a] focus:border-[#3f9a5a] outline-none" onPaste={e => { const fl = Array.from(e.clipboardData?.files || []); if (fl.length) { e.preventDefault(); onDrop(p, fl); } }} tabIndex={0} aria-label="Product pictures, you can drop or paste pictures here">
                {p.sources.length === 0 && <div className="m-auto text-center text-[11px] text-neutral-500"><ImagePlus className="w-6 h-6 mx-auto mb-1 text-neutral-600" />Drop or paste pictures here, or press Add pictures</div>}
                {p.sources.map(f => (
                  <div key={f} className="relative w-[72px] h-[72px] rounded-lg overflow-hidden border border-[#1d3228] group">
                    <img src={fileUrl(f)} alt="" className="w-full h-full object-cover" draggable={false} />
                    <button type="button" aria-label="Remove picture" disabled={locked} onClick={() => removeSource(p, f)} className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 focus:opacity-100 flex items-center justify-center cursor-pointer"><X className="w-3 h-3" /></button>
                  </div>))}
              </div>
            </Sect>)}

          <Sect Icon={Type} n={2} title="Title and description" sub="Researched for what buyers search and click on. Write again until you like it, then approve.">
            <div>
              <div className="flex items-center justify-between mb-1.5 gap-2 flex-wrap"><span className={lab + ' !mb-0'}>Title {p.titleOk && <span className="text-[#7ddc4a]">- approved</span>}</span>
                <div className="flex gap-1.5">
                  {!p.title && !p.done && <button type="button" disabled={locked} onClick={() => write(p, 'both')} className={green}>{b?.kind === 'both' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}Research and write title + description</button>}
                  {p.title && !p.titleOk && !p.done && <>
                    <button type="button" disabled={locked} onClick={() => write(p, 'title')} className={btn}>{b?.kind === 'title' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}Generate again</button>
                    <button type="button" disabled={locked} onClick={() => upd(p.id, { titleOk: true })} className={green}><Check className="w-4 h-4" />Approve</button></>}
                  {p.titleOk && !p.done && <button type="button" onClick={() => upd(p.id, { titleOk: false })} className="text-[11px] text-neutral-400 hover:text-white flex items-center gap-1 cursor-pointer"><Pencil className="w-3 h-3" />Edit</button>}
                </div></div>
              <input className={`${field} ${p.titleOk ? 'opacity-80' : ''}`} value={p.title} readOnly={p.titleOk || p.done} onChange={e => upd(p.id, { title: e.target.value.slice(0, 140) })} placeholder="The AI writes a trending, eye-catching title here (you can also type your own)" aria-label="Title" />
            </div>
            <div className="mt-3">
              <div className="flex items-center justify-between mb-1.5 gap-2 flex-wrap"><span className={lab + ' !mb-0'}>Description {p.descOk && <span className="text-[#7ddc4a]">- approved</span>}</span>
                <div className="flex gap-1.5">
                  {p.title && !p.description && !p.done && <button type="button" disabled={locked} onClick={() => write(p, 'description')} className={green}><Wand2 className="w-4 h-4" />Write description</button>}
                  {p.description && !p.descOk && !p.done && <>
                    <button type="button" disabled={locked} onClick={() => write(p, 'description')} className={btn}>{b?.kind === 'description' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}Generate again</button>
                    <button type="button" disabled={locked} onClick={() => upd(p.id, { descOk: true })} className={green}><Check className="w-4 h-4" />Approve</button></>}
                  {p.descOk && !p.done && <button type="button" onClick={() => upd(p.id, { descOk: false })} className="text-[11px] text-neutral-400 hover:text-white flex items-center gap-1 cursor-pointer"><Pencil className="w-3 h-3" />Edit</button>}
                </div></div>
              <textarea rows={p.description ? 8 : 3} className={`${field} ${p.descOk ? 'opacity-80' : ''}`} value={p.description} readOnly={p.descOk || p.done} onChange={e => upd(p.id, { description: e.target.value.slice(0, 1600) })} placeholder="Hook, benefits and a call to action appear here" aria-label="Description" />
            </div>
            {b && (b.kind === 'title' || b.kind === 'description' || b.kind === 'both') && <p className="text-[11px] text-neutral-300 mt-2 flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />{b.msg}</p>}
          </Sect>

          <Sect Icon={Images} n={3} title="Marketing pictures" sub={p.images.length && !p.done ? 'Tap the pictures you do NOT like, then Generate again. Only those are made again. When you are happy press Approve.' : 'Different angles and scenes of your product, made from your store pictures.'}
            right={<>
              {!p.done && p.images.length === 0 && <>
                <label className="text-[11px] text-neutral-300 flex items-center gap-2">Pictures to make
                  <input type="number" min={1} max={10} value={p.count} disabled={locked} onChange={e => upd(p.id, { count: Math.min(10, Math.max(1, parseInt(e.target.value) || 1)) })} className={`${field} !w-16 !min-h-[34px] text-center`} aria-label="Pictures per product" /></label>
                <button type="button" disabled={locked || !p.sources.length} onClick={() => makeImages(p, false)} className={green}>{b?.kind === 'images' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}Generate images</button></>}
              {!p.done && p.images.length > 0 && <>
                <button type="button" disabled={locked} onClick={() => makeImages(p, true)} className={btn}>{b?.kind === 'images' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}{p.selected.length ? `Generate again (${p.selected.length} selected)` : 'Generate again (all)'}</button>
                <button type="button" disabled={locked} onClick={() => upd(p.id, { done: true, selected: [], titleOk: p.titleOk || !!p.title, descOk: p.descOk || !!p.description })} className={green}><Check className="w-4 h-4" />Approve</button></>}
              {p.done && <><button type="button" onClick={() => api.marketerOpenFolder(p.id)} className={btn}><FolderOpen className="w-4 h-4" />Open folder</button>
                <button type="button" onClick={() => upd(p.id, { done: false })} className="text-[11px] text-neutral-400 hover:text-white flex items-center gap-1 cursor-pointer"><Pencil className="w-3 h-3" />Reopen</button></>}
            </>}>
            {p.images.length === 0 && !b && <div className="rounded-xl border border-dashed border-[#263c32] py-6 text-center text-[11px] text-neutral-500"><Images className="w-6 h-6 mx-auto mb-1 text-neutral-600" />{p.sources.length ? 'Choose how many pictures and press Generate images' : 'Add the store pictures first (step 1)'}</div>}
            {(p.images.length > 0 || b?.kind === 'images') && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {p.images.map(im => { const on = p.selected.includes(im.id); return (
                  <button key={im.id} type="button" disabled={p.done || locked} onClick={() => setSel(im.id)} aria-pressed={on} aria-label="Select picture" className={`relative aspect-square rounded-xl overflow-hidden border-2 cursor-pointer disabled:cursor-default transition ${ring} ${on ? 'border-[#fb923c] scale-[0.97]' : 'border-[#1d3228] hover:border-[#3f7a4a]'}`}>
                    <img src={fileUrl(im.path)} alt="" className="w-full h-full object-cover" draggable={false} />
                    {on && <span className="absolute inset-0 bg-[#fb923c]/25 flex items-start justify-end p-1.5"><span className="w-5 h-5 rounded-full bg-[#fb923c] text-black flex items-center justify-center"><Check className="w-3 h-3" /></span></span>}
                  </button>); })}
                {b?.kind === 'images' && Array.from({ length: Math.max(0, (b.total || 0) - (b.done || 0)) }).map((_, i) => <div key={'s' + i} className="aspect-square rounded-xl border border-[#1d3228] bg-gradient-to-br from-[#0f1c16] to-[#0b1611] flex items-center justify-center animate-pulse"><Loader2 className="w-5 h-5 animate-spin text-neutral-500" /></div>)}
              </div>)}
            {b?.kind === 'images' && <div className="mt-2.5 flex items-center gap-3"><div className="flex-1"><p className="text-[11px] text-neutral-300 mb-1">{b.msg}</p><div className="h-1.5 rounded-full bg-[#13241b] overflow-hidden"><div className="h-full bg-[#7ddc4a] transition-all" style={{ width: `${Math.round(((b.done || 0) / Math.max(1, b.total || 1)) * 100)}%` }} /></div></div><button type="button" onClick={() => api.marketerCancel()} className={btn}><Square className="w-3.5 h-3.5" />Stop</button></div>}
          </Sect>
          {m && <p className={`text-[11px] whitespace-pre-wrap rounded-lg border px-3 py-2 ${m.bad ? 'border-amber-500/40 bg-amber-500/10 text-amber-200' : 'border-[#1d3228] bg-[#0c1712] text-neutral-300'}`} role={m.bad ? 'alert' : undefined}>{m.t}</p>}
        </div>
      </div>
    );
  };

  const eng = (id: 'auto' | 'basic' | 'comfy', title: string, sub: string, Icon: any) => (
    <button type="button" onClick={() => setEngine(id)} aria-pressed={engine === id} className={`text-left p-3.5 rounded-2xl border cursor-pointer flex gap-3 items-start transition ${ring} ${engine === id ? 'bg-[#16301f] border-emerald-500/70 shadow-[0_0_22px_-6px_rgba(111,212,74,0.5)]' : 'bg-[#101a15] border-[#263c32] hover:bg-[#14231c]'}`}>
      <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${engine === id ? 'text-emerald-300' : 'text-neutral-400'}`} />
      <span><span className="block text-sm font-extrabold text-neutral-100">{title}</span><span className="block text-[11px] text-neutral-400 mt-0.5 leading-snug">{sub}</span></span>
    </button>);

  return (
    <main className={visible ? 'flex-1 overflow-y-auto bg-[#030806]' : 'hidden'} style={visible ? FOREST_BG : undefined}>
      <div className="max-w-[980px] mx-auto px-4 md:px-6 pt-14 pb-10">
        <div className="flex items-center gap-3 mb-5">
          <button type="button" onClick={onBack} aria-label="Back" className={`p-2 rounded-lg hover:bg-[#13241b] text-neutral-300 cursor-pointer ${ring}`}><ArrowLeft className="w-5 h-5" /></button>
          <span className="w-11 h-11 rounded-2xl bg-[#16301f] border border-emerald-500/50 text-[#7ddc4a] flex items-center justify-center shadow-[0_0_18px_-4px_rgba(111,212,74,0.6)]"><ShoppingBag className="w-6 h-6" /></span>
          <div><h1 className="text-lg font-extrabold text-white">Marketer</h1>
            <p className="text-[11px] text-neutral-400">Add your store pictures and link: get a researched title, a description and marketing pictures for every product.</p></div>
        </div>

        <div className={`${card} mb-5`}>
          <div className="flex items-center gap-2 mb-3"><span className="w-8 h-8 rounded-lg bg-[#1b3a28] text-[#bef264] flex items-center justify-center"><MonitorCog className="w-4 h-4" /></span><div><h2 className="text-sm font-extrabold text-white">Picture engine</h2><p className="text-[11px] text-neutral-400">How the marketing pictures are made. The title and description only need your AI key.</p></div></div>
          <div className="grid sm:grid-cols-3 gap-3">
            {eng('auto', 'Automatic (recommended)', 'Uses ComfyUI if it is running, then your Gemini key, then basic looks. Nothing to set up.', Zap)}
            {eng('basic', 'Poster designs only', 'Designed ad posters from your own pictures: headline, feature badges, frames and stickers in 8 layouts. Works on any computer.', Images)}
            {eng('comfy', 'Studio quality (ComfyUI)', 'Real AI scenes made on your own graphics card. The app installs and starts it for you. Needs a strong NVIDIA card.', Cpu)}
          </div>
          {engine === 'comfy' && <ComfyPanel api={api} visible={visible} url={comfy} setUrl={setComfy} dir={comfyDir} setDir={setComfyDir} />}
          {!hasAi && <p className="text-[11px] text-amber-300 mt-3 flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" />No AI key yet: <button type="button" onClick={onSettings} className="underline text-[#bef264] cursor-pointer">add a free one in Settings</button> to write titles and descriptions.</p>}
        </div>

        {prods.map((p, i) => renderCard(p, i))}
        <button type="button" onClick={() => setProds(ps => [...ps, blank()])} className={`${btn} w-full justify-center !min-h-[52px] border-dashed`}><Plus className="w-4 h-4" />Add another product</button>
        {anyBusy && <p className="text-[11px] text-neutral-500 text-center mt-3">Working... you can leave this screen, it keeps going.</p>}
      </div>
      {viewP && <InfoModal p={viewP} onClose={() => setView(null)} />}
    </main>
  );
};

// numbered section inside a product card
const Sect: React.FC<{ Icon: React.ElementType; n: number; title: string; sub?: string; right?: React.ReactNode; children: React.ReactNode }> = ({ Icon, n, title, sub, right, children }) => (
  <section className="rounded-xl border border-[#1d3228] bg-[#0c1712] p-3.5">
    <div className="flex items-start gap-2.5 mb-3 flex-wrap">
      <span className="w-8 h-8 rounded-lg bg-[#1b3a28] text-[#bef264] flex items-center justify-center shrink-0"><Icon className="w-4 h-4" /></span>
      <div className="flex-1 min-w-[180px]"><h3 className="text-[13px] font-extrabold text-white">{n}. {title}</h3>{sub && <p className="text-[11px] text-neutral-400 leading-snug">{sub}</p>}</div>
      {right && <div className="flex items-center gap-2 flex-wrap">{right}</div>}
    </div>
    {children}
  </section>
);

// ComfyUI: check the computer, install, start / stop (like the Blender helper in the story studio)
const ComfyPanel: React.FC<{ api: any; visible: boolean; url: string; setUrl: (v: string) => void; dir: string; setDir: (v: string) => void }> = ({ api, visible, url, setUrl, dir, setDir }) => {
  const [st, setSt] = useState<any>(null);
  const [prog, setProg] = useState<any>(null);
  const [working, setWorking] = useState<'install' | 'start' | null>(null);
  const [err, setErr] = useState('');
  const refresh = async () => { try { setSt(await api.marketerComfyStatus({ dir, url })); } catch { /* ignore */ } };
  useEffect(() => { if (!visible) return; refresh(); const t = setInterval(() => { if (!working) refresh(); }, 6000); return () => clearInterval(t); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [visible, dir, url, working]);
  useEffect(() => api.onMarketerComfyEvent?.((e: any) => setProg(e)), []);
  const GB = (n: number) => (n / 1e9).toFixed(1);
  const install = async () => {
    if (!st?.canInstall) return;
    if (!window.confirm(`Install ComfyUI and the Flux Kontext picture model?\n\n- download: about 20 GB (can take an hour or more)\n- disk space: about ${st.needGB} GB in\n${st.dir}\n- your graphics card: ${st.gpu.name}, ${st.gpu.vramGB} GB\n\nIt is free. The model has its own licence (limited commercial use). You can stop and continue later, the download resumes.`)) return;
    setErr(''); setWorking('install'); setProg({ stage: 'Starting', pct: -1 });
    const r = await api.marketerComfyInstall({ dir });
    setWorking(null); setProg(null);
    if (!r?.ok) setErr(r?.cancelled ? 'Stopped. Press Install again to continue where it stopped.' : (r?.error || 'The install failed.'));
    refresh();
  };
  const start = async () => { setErr(''); setWorking('start'); setProg({ stage: 'Starting ComfyUI', pct: -1 }); const r = await api.marketerComfyStart({ dir, url }); setWorking(null); setProg(null); if (!r?.ok) setErr(r?.error || 'Could not start ComfyUI.'); refresh(); };
  const stop = async () => { await api.marketerComfyStop(); setTimeout(refresh, 1200); };
  const pick = async () => { const d = await api.marketerComfyPickDir(); if (d) setDir(d); };
  const Row: React.FC<{ ok: boolean | null; t: string; sub?: string }> = ({ ok, t, sub }) => (
    <div className="flex items-start gap-2 text-xs">{ok === null ? <Loader2 className="w-4 h-4 mt-0.5 animate-spin text-neutral-500" /> : ok ? <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-300 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 text-amber-300 shrink-0" />}<span><span className={ok === false ? 'text-amber-200 font-bold' : 'text-neutral-200 font-bold'}>{t}</span>{sub && <span className="block text-[11px] text-neutral-400 leading-snug">{sub}</span>}</span></div>);
  const fitText: Record<string, string> = { great: 'Plenty of video memory, runs well.', ok: 'Enough video memory, a picture takes about a minute or two.', tight: 'Possible but slow: several minutes per picture, and it may run out of memory.', no: 'Too little video memory for this model. Use Automatic or Basic looks.', none: 'No NVIDIA graphics card found.' };
  return (
    <div className="mt-3 rounded-2xl border border-[#263c32] bg-[#0e1813] p-3.5 space-y-3">
      <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-[11px] text-amber-100 leading-relaxed"><b>This is heavy.</b> It needs a computer with an <b>NVIDIA graphics card (12 GB video memory or more is comfortable, 8 GB is the minimum), 16-32 GB RAM and about 32 GB free disk</b>. The download is about 20 GB. Laptops with built-in graphics, AMD cards and Macs cannot use this: pick Automatic instead.</div>
      {!st && <div className="flex items-center gap-2 text-xs text-neutral-300"><Loader2 className="w-4 h-4 animate-spin" />Checking this computer...</div>}
      {st && !st.error && <>
        <div className="grid sm:grid-cols-2 gap-2.5">
          <Row ok={st.win} t="Windows computer" sub={st.win ? undefined : 'The automatic setup is for Windows only.'} />
          <Row ok={st.gpu.ok && st.fit !== 'no'} t={st.gpu.ok ? `${st.gpu.name} - ${st.gpu.vramGB} GB video memory` : 'NVIDIA graphics card'} sub={fitText[st.fit]} />
          <Row ok={st.ramGB >= 15} t={`${st.ramGB} GB RAM`} sub={st.ramGB >= 15 ? (st.ramGB < 30 ? '32 GB is better but this works.' : undefined) : 'Too little memory, ComfyUI will be very slow or crash.'} />
          <Row ok={st.installed ? true : st.diskGB == null ? true : st.diskGB >= st.needGB} t={st.diskGB == null ? 'Free disk space' : `${st.diskGB} GB free on the install drive`} sub={st.installed ? 'Already installed.' : `About ${st.needGB} GB are needed.`} />
        </div>
        <div className="flex items-center gap-2 text-[11px] text-neutral-400 flex-wrap"><HardDrive className="w-3.5 h-3.5" />Install folder: <span className="text-neutral-200 break-all">{st.dir}</span>{!st.installed && !working && <button type="button" onClick={pick} className="underline text-[#bef264] cursor-pointer">Change</button>}</div>

        {st.ready ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs text-emerald-300 font-bold"><CheckCircle2 className="w-4 h-4" />ComfyUI and the Kontext model are installed. {st.running ? 'ComfyUI is running.' : 'It starts by itself when you generate pictures.'}</div>
            <div className="flex gap-2 flex-wrap">
              {!st.running && <button type="button" disabled={!!working} onClick={start} className={green}>{working === 'start' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}Start ComfyUI now</button>}
              {st.running && st.startedByApp && <button type="button" onClick={stop} className={btn}><Square className="w-4 h-4" />Stop ComfyUI</button>}
              <button type="button" onClick={refresh} className={btn}><RefreshCw className="w-4 h-4" />Check again</button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {st.installed && <div className="text-[11px] text-neutral-300">Missing: {st.models.filter((m: any) => !m.ok).map((m: any) => m.name).join(', ')}.</div>}
            {st.running && !st.installed && <div className="text-[11px] text-neutral-300">Another ComfyUI is already running on this computer. The app will use it if it has the Flux Kontext models; otherwise install here.</div>}
            <div className="flex gap-2 flex-wrap items-center">
              {!working && <button type="button" disabled={!st.canInstall} onClick={install} className={green}><Download className="w-4 h-4" />{st.installed ? 'Download the missing models' : 'Install for me (about 20 GB)'}</button>}
              {working === 'install' && <button type="button" onClick={() => api.marketerComfyCancel()} className={btn}><Square className="w-4 h-4" />Stop (continue later)</button>}
              <button type="button" onClick={refresh} className={btn}><RefreshCw className="w-4 h-4" />Check again</button>
            </div>
            {!st.canInstall && <p className="text-[11px] text-amber-300">The install button is off because this computer does not meet the requirements above.</p>}
          </div>)}
        {working && prog && (
          <div>
            <div className="flex items-center justify-between text-[11px] text-neutral-300 mb-1"><span>{prog.steps ? `Step ${Math.min((prog.step || 0) + 1, prog.steps)} of ${prog.steps}: ` : ''}{prog.stage}{prog.total ? ` - ${GB(prog.got)} / ${GB(prog.total)} GB` : ''}</span><span>{prog.pct >= 0 ? `${Math.round(prog.pct * 100)}%` : '...'}</span></div>
            <div className="h-2 rounded-full bg-[#13241b] overflow-hidden"><div className={`h-full bg-[#7ddc4a] transition-all ${prog.pct < 0 ? 'w-full animate-pulse opacity-60' : ''}`} style={prog.pct >= 0 ? { width: `${Math.round(prog.pct * 100)}%` } : undefined} /></div>
            <p className="text-[10px] text-neutral-500 mt-1">Keep the app open. If the connection drops it retries; if you close the app, press Install again and it continues.</p>
          </div>)}
        <details className="text-[11px] text-neutral-400"><summary className="cursor-pointer">Advanced</summary>
          <label className={`${lab} mt-2`} htmlFor="mk-comfy">ComfyUI address (change only if it runs on another computer)</label><input id="mk-comfy" className={field} value={url} onChange={e => setUrl(e.target.value.trim())} /></details>
        <p className="text-[10px] text-neutral-500">Licence: FLUX.1 Kontext [dev] is free to use but its licence limits commercial use. Check it before you use the pictures in paid ads.</p>
      </>}
      {err && <p className="text-[11px] text-amber-200 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 whitespace-pre-wrap" role="alert">{err}</p>}
    </div>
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
