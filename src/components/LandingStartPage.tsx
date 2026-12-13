import { ProTag } from './common/ProTag';
import { fileUrl as toFileUrl, playableUrl } from '../utils/fileUrl';
import React, { useState, useRef, useEffect } from 'react';
import { VideoSource, SplitConfig, Rect01 } from '../types/clipper';
import { FacecamEditor } from './FacecamEditor';
import { 
  Clapperboard, 
  Scissors, 
  Link as LinkIcon, 
  Upload, 
  Check, 
  Youtube,
  Play,
  X,
  Download,
  AlertCircle,
  Rows2,
  Crop,
  Wand2,
  Gamepad2,
  Zap,
  Rocket,
  ArrowRight,
  UploadCloud
, Blocks } from 'lucide-react';

const MAX_SHORTS = 50;
const MAX_SHORT_SEC = 300;
interface ShortItem { id: string; name: string; path: string; url: string; duration: number; thumbnail: string }
const FALLBACK_THUMB = 'https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?w=600&auto=format&fit=crop&q=80';
const fmtBytes = (b = 0) => b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(0, Math.round(b / 1e3))} KB`;
const fmtEta = (s?: number | null) => s == null ? '' : s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m` : s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.round(s)}s`;
const fmtHMS = (s: number) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };

// Two dots on a line: drag them (or use the arrow keys) to choose which part of a video to download.
const RangePicker: React.FC<{ duration: number; start: number; end: number; onChange: (s: number, e: number) => void }> = ({ duration, start, end, onChange }) => {
  const ref = useRef<HTMLDivElement>(null);
  const grab = useRef<'s' | 'e' | null>(null);
  const pc = (t: number) => (duration ? Math.max(0, Math.min(100, t / duration * 100)) : 0);
  const timeAt = (x: number) => { const r = ref.current?.getBoundingClientRect(); return r && r.width ? Math.max(0, Math.min(duration, (x - r.left) / r.width * duration)) : 0; };
  const set = (w: 's' | 'e', t: number) => { if (w === 's') onChange(Math.max(0, Math.min(t, end - 1)), end); else onChange(start, Math.min(duration, Math.max(t, start + 1))); };
  const key = (w: 's' | 'e') => (e: React.KeyboardEvent) => {
    const d = (e.key === 'ArrowLeft' || e.key === 'ArrowDown') ? -1 : (e.key === 'ArrowRight' || e.key === 'ArrowUp') ? 1 : 0; if (!d) return;
    e.preventDefault(); set(w, (w === 's' ? start : end) + d * (e.shiftKey ? 10 : 1));
  };
  const dot = (w: 's' | 'e') => (
    <div role="slider" tabIndex={0} aria-label={w === 's' ? 'Start of the part' : 'End of the part'} aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(w === 's' ? start : end)}
      data-handle={w}
      onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); grab.current = w; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (grab.current === w) set(w, timeAt(e.clientX)); }}
      onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}
      onKeyDown={key(w)}
      className="absolute top-1/2 w-[18px] h-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#bef264] border-2 border-[#0c1611] shadow-[0_0_0_2px_#bef264] cursor-grab active:cursor-grabbing outline-none focus-visible:shadow-[0_0_0_3px_#fff] touch-none"
      style={{ left: `${pc(w === 's' ? start : end)}%`, zIndex: w === 's' && start > duration * 0.95 ? 3 : 2 }} />
  );
  return (
    <div className="space-y-1.5 select-none">
      <div ref={ref} className="relative h-8 cursor-pointer touch-none"
        onPointerDown={(e) => { const t = timeAt(e.clientX); set(Math.abs(t - start) <= Math.abs(t - end) ? 's' : 'e', t); }}>
        <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-[#1a2c23]" />
        <div className="absolute top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-[#bef264]" style={{ left: `${pc(start)}%`, width: `${Math.max(0, pc(end) - pc(start))}%` }} />
        {dot('s')}{dot('e')}
      </div>
      <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
        <span>From <span className="text-white">{fmtHMS(start)}</span></span>
        <span className="text-[#bef264]">{fmtHMS(end - start)} selected</span>
        <span>To <span className="text-white">{fmtHMS(end)}</span></span>
      </div>
    </div>
  );
};
const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/** Reads duration + a thumbnail frame from a video URL (blob: or file:). Never rejects. */
function readVideoMeta(url: string, thumbW = 480): Promise<{ duration: number; thumb: string; vertical: boolean; w: number; h: number; blank?: boolean }> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata'; v.muted = true; v.src = url;
    let done = false;
    let blank = false, tries = 0;
    const finish = (thumb: string) => { if (done) return; done = true; const meta = { duration: v.duration && isFinite(v.duration) ? v.duration : 0, vertical: v.videoWidth < v.videoHeight, w: v.videoWidth || 0, h: v.videoHeight || 0 };
      try { v.onloadedmetadata = null; v.onseeked = null; v.onerror = null; v.pause(); v.removeAttribute('src'); v.load(); } catch { /* free the decoder so many clips do not pile up */ }
      resolve({ ...meta, thumb, blank }); };
    const timer = setTimeout(() => finish(FALLBACK_THUMB), 20000);   // a 2 GB file can take a while to open
    v.onloadedmetadata = () => { v.currentTime = Math.min(1.0, (v.duration || 2) * 0.2); };
    v.onseeked = () => {
      let thumb = FALLBACK_THUMB;
      try {
        const c = document.createElement('canvas');
        c.width = thumbW; c.height = Math.round(thumbW * (v.videoHeight || 9) / (v.videoWidth || 16));
        const ctx = c.getContext('2d');
        if (ctx && v.videoWidth > 0) {
          ctx.drawImage(v, 0, 0, c.width, c.height); thumb = c.toDataURL('image/jpeg', 0.8);
          // the window opened the file but cannot draw its picture (unsupported codec / too heavy): a frame that stays completely black means "use the preview copy"
          const d = ctx.getImageData(0, 0, c.width, c.height).data; let sum = 0, n = 0;
          for (let i = 0; i < d.length; i += 64) { sum += d[i] + d[i + 1] + d[i + 2]; n += 3; }
          if (sum / Math.max(1, n) < 3 && tries++ < 1 && v.duration > 4) { v.currentTime = v.duration * 0.5; return; }   // one more look in the middle of the video
          blank = sum / Math.max(1, n) < 3;
        }
      } catch { /* fallback */ }
      clearTimeout(timer); finish(thumb);
    };
    v.onerror = () => { clearTimeout(timer); finish(FALLBACK_THUMB); };
  });
}

interface LandingStartPageProps {
  onVideoSelectedAndContinue: (source: VideoSource) => void;
  selectedVideo: VideoSource | null;
  onSelectVideo: (source: VideoSource) => void;
  aiBoostKeys?: number;
  onOpenSettings?: () => void;
  onOpenStory?: () => void;
  onOpenBlocky?: () => void;
  onOpenExplainer?: () => void;
}

export const LandingStartPage: React.FC<LandingStartPageProps> = ({
  onVideoSelectedAndContinue,
  selectedVideo,
  onSelectVideo,
  onOpenStory,
  onOpenBlocky,
  onOpenExplainer,
  aiBoostKeys = 0,
  onOpenSettings
}) => {
  const [drag, setDrag] = useState(false);
  const [activeCard, setActiveCard] = useState<'long' | 'gaming' | 'short' | 'split' | 'youtube'>('long');
  const isLong = activeCard === 'long' || activeCard === 'gaming';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const shortsInputRef = useRef<HTMLInputElement>(null);

  // ---- Upload short clips (multi-select) ----
  const [shortFiles, setShortFiles] = useState<ShortItem[]>([]);
  const [shortWarn, setShortWarn] = useState<string[]>([]);
  const [shortBusy, setShortBusy] = useState(false);

  // ---- YouTube ----
  const [ytUrl, setYtUrl] = useState('');
  const [ytState, setYtState] = useState<'idle' | 'reading' | 'pick' | 'downloading' | 'done' | 'error'>('idle');
  const [ytLen, setYtLen] = useState(0);
  const [ytRange, setYtRange] = useState<[number, number]>([0, 0]);
  const [ytProg, setYtProg] = useState<{ phase: string; percent: number; done?: number; total?: number; speed?: number; eta?: number | null; text?: string } | null>(null);
  const [ytError, setYtError] = useState('');
  const [ytVideo, setYtVideo] = useState<VideoSource | null>(null);
  const [ytFolder, setYtFolder] = useState('');
  const inDesktop = !!window.electronAPI?.ytDownload;
  const validUrl = /^https?:\/\/[^\s]+\.[^\s]+$/i.test(ytUrl.trim());

  useEffect(() => {
    const off = window.electronAPI?.onYtProgress?.((d) => setYtProg(d));
    window.electronAPI?.getFolders?.().then(f => setYtFolder(f.ytDir || '')).catch(() => {});
    return () => { if (typeof off === 'function') off(); };
  }, []);

  const handleShortFiles = async (list: FileList | null) => {
    if (!list || !list.length) return;
    setShortBusy(true);
    try {
    const warns: string[] = [];
    const room = MAX_SHORTS - shortFiles.length;
    const files = Array.from(list).filter(f => f.type.startsWith('video/') || /\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(f.name));
    if (files.length < list.length) warns.push(`${list.length - files.length} file(s) were skipped because they are not videos.`);
    const added: ShortItem[] = [];
    let tooLong = 0, dup = 0, over = 0;
    for (const file of files) {
      const realPath = window.electronAPI?.getPathForFile?.(file) || '';
      if (realPath && (shortFiles.some(x => x.path === realPath) || added.some(x => x.path === realPath))) { dup++; continue; }
      if (added.length >= room) { over++; continue; }
      const url = await playableUrl(realPath, URL.createObjectURL(file));
      let meta: Awaited<ReturnType<typeof readVideoMeta>>;
      try { meta = await readVideoMeta(url); } catch { URL.revokeObjectURL(url); warns.push(`“${file.name}” could not be read.`); continue; }
      if (meta.duration > MAX_SHORT_SEC + 0.5) {
        tooLong++; warns.push(`“${file.name}” is ${fmtClock(meta.duration)} long. Only clips of 5 minutes or less are allowed.`);
        URL.revokeObjectURL(url); continue;
      }
      added.push({ id: `${Date.now()}-${added.length}-${Math.random().toString(36).slice(2, 6)}`, name: file.name.replace(/\.[^/.]+$/, ''), path: realPath, url, duration: Math.max(1, Math.round(meta.duration)), thumbnail: meta.thumb });
    }
    if (over > 0) warns.unshift(`Limit reached: you can add at most ${MAX_SHORTS} clips at once. ${over} clip(s) were not added.`);
    if (dup > 0) warns.push(`${dup} clip(s) were already in the list.`);
    if (!window.electronAPI && added.length) warns.push('Real processing needs the desktop app.');
    setShortFiles(prev => [...prev, ...added]);
    setShortWarn(warns);
    } catch (e: any) {
      setShortWarn([`Could not read some clips (${String(e?.message || e).slice(0, 80)}). Please try adding them again.`]);
    } finally {
      setShortBusy(false);                                      // never leave the page stuck in the "adding" state
      if (shortsInputRef.current) shortsInputRef.current.value = '';
    }
  };
  const removeShort = (id: string) => { setShortFiles(prev => prev.filter(x => x.id !== id)); setShortWarn([]); };

  const shortsSource = (): VideoSource | null => {
    if (!shortFiles.length) return null;
    const first = shortFiles[0];
    return {
      id: `shorts-${Date.now()}`,
      title: shortFiles.length === 1 ? first.name : `${shortFiles.length} short clips`,
      url: first.url, duration: first.duration, thumbnail: first.thumbnail,
      type: 'upload', author: 'Local clips', originalAspect: 'short clips', filePath: first.path || undefined,
      shorts: shortFiles.map(x => ({ path: x.path, name: x.name, duration: x.duration }))
    };
  };

  // Download button: first read the length of the video so the part to download can be chosen
  const readYtInfo = async () => {
    if (!validUrl || ytState === 'downloading' || ytState === 'reading' || !window.electronAPI?.ytDownload) return;
    if (!window.electronAPI.ytInfo) return startYtDownload(null);
    setYtState('reading'); setYtError(''); setYtVideo(null); setYtProg({ phase: 'prepare', percent: 0, text: 'Reading video info…' });
    const r = await window.electronAPI.ytInfo(ytUrl.trim());
    if (!r.ok) {
      if (r.error === 'Cancelled') { setYtState('idle'); setYtProg(null); return; }
      setYtState('error'); setYtError(r.error || 'Could not read this video.'); return;
    }
    if (!r.duration || r.duration < 5) return startYtDownload(null);          // length unknown: download all of it
    setYtLen(r.duration); setYtRange([0, r.duration]); setYtProg(null); setYtState('pick');
  };
  const startYtDownload = async (part?: [number, number] | null) => {
    if (!validUrl || ytState === 'downloading' || !window.electronAPI?.ytDownload) return;
    const range = part && (part[0] > 0.5 || part[1] < ytLen - 0.5) ? { start: part[0], end: part[1] } : null;   // the whole video = no range
    setYtState('downloading'); setYtError(''); setYtVideo(null); setYtProg({ phase: 'prepare', percent: 0, text: range ? 'Preparing the selected part…' : 'Starting…' });
    const r = await window.electronAPI.ytDownload(ytUrl.trim(), range);
    if (!r.ok || !r.path) {
      if (r.error === 'Cancelled') { setYtState('idle'); setYtProg(null); return; }
      setYtState('error'); setYtError(r.error || 'Download failed.'); return;
    }
    const fileUrl = await playableUrl(r.path, toFileUrl(r.path));
    let duration = 0, w = 0, h = 0;
    try { const pr = await window.electronAPI.probeVideo?.(r.path); if (pr) { duration = pr.duration; w = pr.width; h = pr.height; } } catch { /* ignore */ }
    const meta = await readVideoMeta(fileUrl);
    setYtVideo({
      id: `yt-${Date.now()}`, title: r.title || r.path.split(/[\\/]/).pop() || 'Video', url: fileUrl,
      duration: Math.round(duration || meta.duration || 0), thumbnail: meta.thumb, type: 'youtube', author: /twitch\.tv/i.test(ytUrl) ? 'Twitch' : /youtu/i.test(ytUrl) ? 'YouTube' : 'Link',
      originalAspect: w && h && w < h ? '9:16 vertical' : '16:9 widescreen', filePath: r.path
    });
    setYtState('done');
  };
  const cancelYt = () => { window.electronAPI?.ytCancel?.(); setYtState('idle'); setYtProg(null); };


  // ---- Split screen ----
  type SplitFile = { name: string; path: string; url: string; duration: number; thumb: string; w: number; h: number };
  const splitMainRef = useRef<HTMLInputElement>(null);
  const splitSecondRef = useRef<HTMLInputElement>(null);
  const [spMode, setSpMode] = useState<'single' | 'two' | 'bg'>('single');
  const [spMain, setSpMain] = useState<SplitFile | null>(null);
  const [spSecond, setSpSecond] = useState<SplitFile | null>(null);
  const [spFrame, setSpFrame] = useState('');
  const [spRect, setSpRect] = useState<Rect01 | null>(null);
  const [prepBusy, setPrepBusy] = useState(false);
  const [prepErr, setPrepErr] = useState('');
  const [prepBg, setPrepBg] = useState(false);
  const [spDetect, setSpDetect] = useState<'idle' | 'detecting' | 'found' | 'notfound' | 'error'>('idle');
  const [spMsg, setSpMsg] = useState('');
  const [spEditor, setSpEditor] = useState(false);
  const [spOffset, setSpOffset] = useState(0);
  const [spSync, setSpSync] = useState<{ state: 'idle' | 'working' | 'done' | 'error'; text: string }>({ state: 'idle', text: '' });

  const readSplitFile = async (file: File): Promise<SplitFile> => {
    const rp = window.electronAPI?.getPathForFile?.(file) || '';
    const url = await playableUrl(rp, URL.createObjectURL(file));
    const m = await readVideoMeta(url, 960);
    return { name: file.name.replace(/\.[^/.]+$/, ''), path: rp, url, duration: m.duration, thumb: m.thumb, w: m.w, h: m.h };
  };
  const runDetect = async (f: SplitFile) => {
    setSpRect(null); setSpFrame(f.thumb); setSpMsg('');
    if (!window.electronAPI?.detectFacecam || !f.path) { setSpDetect('notfound'); setSpMsg('Automatic detection works in the desktop app.'); return; }
    setSpDetect('detecting');
    const r = await window.electronAPI.detectFacecam(f.path);
    if (r.frame) setSpFrame(r.frame);
    if (!r.ok) { setSpDetect('error'); setSpMsg(r.error || 'Could not analyse the video.'); return; }
    if (r.found && r.rect) { setSpRect(r.rect); setSpDetect('found'); }
    else { setSpDetect('notfound'); setSpMsg(r.error || ''); }
  };
  const pickSplitMain = async (list: FileList | null) => {
    const file = list && list[0]; if (!file) return;
    const f = await readSplitFile(file);
    setSpMain(f); setSpSync({ state: 'idle', text: '' });
    if (spMode === 'single') await runDetect(f);
    if (splitMainRef.current) splitMainRef.current.value = '';
  };
  const pickSplitSecond = async (list: FileList | null) => {
    const file = list && list[0]; if (!file) return;
    setSpSecond(await readSplitFile(file)); setSpSync({ state: 'idle', text: '' }); setSpOffset(0);
    if (splitSecondRef.current) splitSecondRef.current.value = '';
  };
  const switchSpMode = (m: 'single' | 'two' | 'bg') => {
    setSpMode(m);
    if (m === 'single' && spMain && spDetect === 'idle') runDetect(spMain);
  };
  const autoSync = async () => {
    if (!spMain?.path || !spSecond?.path || !window.electronAPI?.syncVideos) { setSpSync({ state: 'error', text: 'Auto sync works in the desktop app with both videos selected.' }); return; }
    setSpSync({ state: 'working', text: 'Matching the two recordings…' });
    const r = await window.electronAPI.syncVideos(spMain.path, spSecond.path);
    if (!r.ok || r.offset == null) { setSpSync({ state: 'error', text: r.error || 'Could not match the recordings.' }); return; }
    const good = (r.confidence || 0) >= 6;
    setSpOffset(+r.offset.toFixed(2));
    setSpSync({ state: good ? 'done' : 'error', text: good ? `Synced: offset ${r.offset >= 0 ? '+' : ''}${r.offset.toFixed(2)} s.` : `Low match (${r.confidence}). The recordings may not share the same sound — check the offset by hand.` });
  };
  const splitSource = (): VideoSource | null => {
    if (!spMain) return null;
    if (spMode === 'single' && !spRect) return null;
    if (spMode !== 'single' && !spSecond) return null;
    const cfg: SplitConfig = {
      mode: spMode, facecam: spMode === 'single' ? spRect : null,
      secondPath: spSecond?.path, secondUrl: spSecond?.url, secondName: spSecond?.name, secondDuration: spSecond?.duration,
      secondDims: spSecond ? [spSecond.w, spSecond.h] : undefined,
      offset: spMode === 'two' ? spOffset : 0, audio: 'face',
      splitPct: 40, swap: false, gap: 4, gapColor: '#000000', radius: 0, gameFit: 'fill',
      top: { zoom: 1, panX: 0, panY: 0 }, bottom: { zoom: 1, panX: 0, panY: 0 },
      frame: spFrame || spMain.thumb, mainDims: [spMain.w || 1920, spMain.h || 1080]
    };
    return {
      id: `split-${Date.now()}`, title: spMain.name, url: spMain.url, duration: Math.round(spMain.duration) || 120, thumbnail: spMain.thumb,
      type: 'upload', author: 'Split screen', originalAspect: 'split screen', filePath: spMain.path || undefined, split: cfg
    };
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    await processFile(file);
  };
  const processFile = async (file: File) => {
    const realPath = window.electronAPI?.getPathForFile?.(file) || undefined;
    setPrepBusy(true);
    const orig = URL.createObjectURL(file);
    const meta = await readVideoMeta(orig);
    let need = false;
    if (realPath) { try { const r = await (window as any).electronAPI?.makePreview?.(realPath, false, true); need = !!(r && r.need); } catch { /* ignore */ } }
    // the window could not draw a picture (stock placeholder / black): take a real still from the file with FFmpeg
    let still = '';
    if (realPath && (!meta.w || meta.blank || meta.thumb === FALLBACK_THUMB)) { try { const r = await (window as any).electronAPI?.makeStill?.(realPath); if (r && r.ok && r.path) still = toFileUrl(r.path); } catch { /* ignore */ } }
    const mk = (url: string, m: typeof meta): VideoSource => ({
      id: `local-${id0}`, title: file.name.replace(/\.[^/.]+$/, ''), url, duration: Math.round(m.duration) || 120, thumbnail: (still && (m.thumb === FALLBACK_THUMB || m.blank || !m.w)) ? still : m.thumb, type: 'upload', author: 'Local File',
      originalAspect: m.vertical ? '9:16 vertical' : '16:9 widescreen', filePath: realPath
    });
    const id0 = Date.now();
    const bad = need || !meta.w || meta.blank;
    if (!bad || !realPath) { setPrepBusy(false); setPrepErr(''); onSelectVideo(mk(orig, meta)); return; }
    if (!meta.w) {
      // the window cannot even read the file: the preview copy is needed before anything can be shown (size / length come from it)
      const u = await playableUrl(realPath, orig, true); const m2 = u !== orig ? await readVideoMeta(u) : meta;
      setPrepBusy(false); setPrepErr((window as any).__previewErr ? `Preview copy could not be made: ${(window as any).__previewErr}` : '');
      const sm = (window as any).__previewSample || null; onSelectVideo({ ...mk(u, sm ? { ...m2, duration: sm.dur || m2.duration } : m2), previewSample: sm }); return;
    }
    // readable but heavy / not playable here: carry on at once, the small preview copy is made in the background and swapped in when ready
    setPrepBusy(false); setPrepErr(''); setPrepBg(true);
    onSelectVideo({ ...mk(orig, meta), previewPending: true });
    const u = await playableUrl(realPath, orig, true);
    setPrepBg(false);
    if (u !== orig) { const m2 = await readVideoMeta(u); onSelectVideo({ ...mk(u, { ...m2, duration: meta.duration || m2.duration, vertical: meta.vertical }), previewSample: (window as any).__previewSample || null }); }
    else { onSelectVideo(mk(orig, meta)); setPrepErr((window as any).__previewErr ? `Preview copy could not be made: ${(window as any).__previewErr}` : 'This video opens but its picture cannot be shown here (preview stays black). The clips are still cut from your original file.'); }
  };

  const longSelected = selectedVideo && !selectedVideo.shorts && selectedVideo.type !== 'youtube' ? selectedVideo : null;
  const nextVideo: VideoSource | null = isLong ? (longSelected ? { ...longSelected, gaming: activeCard === 'gaming' } : null) : activeCard === 'short' ? shortsSource() : activeCard === 'split' ? splitSource() : (ytState === 'done' ? ytVideo : null);
  const nextHint = isLong ? 'Choose a video to continue.' : activeCard === 'short' ? 'Add at least one short clip to continue.' : activeCard === 'split' ? (spMode === 'single' ? 'Choose a video and select the facecam area to continue.' : 'Choose both videos to continue.') : (ytState === 'downloading' ? 'Downloading… Next unlocks when it finishes.' : ytState === 'pick' ? 'Choose the part of the video, then download it to continue.' : 'Paste a link and download the video to continue.');

  return (
    <div className="flex flex-col items-stretch w-full select-none text-neutral-200">
      {prepBg && <div className="mb-3 px-3 py-2 rounded-lg bg-[#16271f] border border-[#2a5a3a] text-[12px] text-brand-300">Making a small preview copy in the background. You can carry on; the preview picture appears when it is ready.</div>}
      {prepErr && !prepBusy && <div className="mb-3 px-3 py-2 rounded-lg bg-[#2a1616] border border-[#5a2a2a] text-[12px] text-red-300 break-words">{prepErr}</div>}
      {prepBusy && <div className="mb-3 px-3 py-2 rounded-lg bg-[#16271f] border border-[#2a4a39] text-[12px] text-[#bef264]">Preparing the preview for this video format… this can take a moment for long videos.</div>}
      <input 
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/mkv,video/x-matroska,video/x-msvideo,.mkv,.mov,.m4v,.avi"
        className="hidden"
        onChange={handleFileUpload}
      />
      <input
        ref={shortsInputRef}
        type="file"
        multiple
        accept="video/mp4,video/webm,video/quicktime,video/x-matroska,.mkv,.mov,.m4v"
        className="hidden"
        onChange={(e) => handleShortFiles(e.target.files)}
      />

      {/* HERO */}
      <section className="relative w-full overflow-hidden rounded-2xl border border-[#1f3d2b] bg-[#040a07] aspect-[2061/542] max-h-[290px]">
        <img src="./hero-banner.jpg" alt="" className="absolute inset-0 w-full h-full object-cover" draggable={false} />
        <h1 className="sr-only">Turn long videos into short, engaging clips</h1>
      </section>

      {/* START A NEW PROJECT */}
      <div className="w-full mt-4 flex items-center gap-3 px-1">
        <Rocket className="w-[22px] h-[22px] text-[#8fd13a]" strokeWidth={1.8} />
        <h2 className="text-[19px] font-semibold text-white tracking-tight leading-tight">Choose a feature to get started</h2>
      </div>

      <div className="grid grid-cols-2 min-[900px]:max-[1249px]:grid-cols-3 min-[1250px]:grid-cols-5 gap-2.5 w-full mt-3">
        {([
          { id: 'long' as const, Icon: Clapperboard, img: 'video', title: 'Clips from a Long Video', text: 'Find the best moments and cut them into short clips.', points: ['Auto moment finding', 'Smart captions', 'Face-tracking reframe'], badge: 'Popular' },
          { id: 'gaming' as const, Icon: Gamepad2, img: 'gaming', title: 'Gaming Clips', text: 'For gameplay with little or no talking.', points: ['Works with any game', 'Title, hook and description', 'Needs a Gemini key'], badge: 'New' },
          { id: 'short' as const, Icon: Scissors, img: 'scissors', title: 'Edit Already Cut Clips', text: 'Add captions and styling to clips you have already made.', points: ['Your edit stays untouched', 'Captions and style only', 'Up to 50 clips'] },
          { id: 'split' as const, Icon: Rows2, img: 'split', title: 'Split Screen', text: 'Facecam on top, game or footage below.', points: ['Finds the facecam', 'Two videos synced', 'Adjustable layout'] },
          { id: 'youtube' as const, Icon: LinkIcon, img: 'link', title: 'Paste a Video Link', text: 'YouTube videos and Twitch past broadcasts. For videos you own or have permission to use.', points: ['YouTube & Twitch (finished videos)', 'Imported up to 1080p', 'Works like a long video'] },
        ]).map(c => {
          const on = activeCard === c.id;
          return (
            <button key={c.id} type="button" onClick={() => setActiveCard(c.id)}
              className={`group relative text-left px-3.5 pt-3.5 pb-12 h-[240px] rounded-xl border transition-colors cursor-pointer flex flex-col overflow-hidden ${on ? 'bg-gradient-to-b from-[#0e2515] to-[#08140d] border-[#6fd44a] shadow-[0_0_0_1px_rgba(111,212,74,0.75),0_0_28px_-2px_rgba(111,212,74,0.55),inset_0_0_22px_-8px_rgba(111,212,74,0.4)]' : 'bg-[#09130d]/90 border-[#1d3326] hover:border-[#3f7a4a]'}`}>
              {c.badge && <span className="absolute top-0 right-3.5 text-[12px] font-semibold px-3 py-[3px] rounded-b-lg bg-[#7ddc4a] text-[#06210a] leading-tight">{c.badge}</span>}
              {c.id === 'split' && <span className="absolute top-2 right-3"><ProTag /></span>}
              <img src={`./feature-${c.img}.png`} alt="" className="w-[46px] h-[46px] shrink-0 object-contain mt-0.5 mb-3" draggable={false} />
              <h3 className="text-[15px] font-medium text-white leading-snug tracking-tight">{c.title}</h3>
              <p className="text-[12px] text-neutral-300 mt-1.5 leading-[1.4]">{c.text}</p>
              <ul className="mt-2.5 space-y-[3px]">
                {c.points.map(pt => (
                  <li key={pt} className="flex items-center gap-2 text-[11.5px] max-[1499px]:text-[11px] max-[1499px]:gap-1.5 text-neutral-200 leading-tight whitespace-nowrap"><Check className="w-3.5 h-3.5 text-[#7ddc4a] shrink-0" strokeWidth={3} />{pt}</li>
                ))}
              </ul>
              <span className={`absolute bottom-2.5 right-2.5 w-[24px] h-[24px] rounded-full flex items-center justify-center transition ${on ? 'border-2 border-white/90 text-white' : 'bg-[#2f9a3f] text-white group-hover:bg-[#3bb04c]'}`}><ArrowRight className="w-3.5 h-3.5" strokeWidth={2.5} /></span>
            </button>
          );
        })}
      </div>
      {onOpenBlocky && (
        <button type="button" onClick={onOpenBlocky} className="w-full mt-2.5 flex items-center gap-3 px-4 py-3 rounded-xl border border-[#1d3228] bg-[#0b1611] hover:border-[#6fd44a] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bef264]/70">
          <Blocks className="w-6 h-6 text-[#7ddc4a] shrink-0" strokeWidth={1.8} />
          <span className="min-w-0"><span className="block text-[14px] font-medium text-white">Blocky Story <span className="ml-1.5 text-[11px] font-semibold px-2 py-[2px] rounded-md bg-[#7ddc4a] text-[#06210a]">New</span></span>
            <span className="block text-[12px] text-neutral-300">Type an idea and get a Roblox-style animated short with voice, captions and sound.</span></span>
          <ArrowRight className="w-4 h-4 text-neutral-300 ml-auto shrink-0" />
        </button>
      )}

      {onOpenExplainer && (
        <button type="button" onClick={onOpenExplainer} className="w-full mt-2.5 flex items-center gap-3 px-4 py-3 rounded-xl border border-[#1d3228] bg-[#0b1611] hover:border-[#fb923c] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bef264]/70">
          <Clapperboard className="w-6 h-6 text-[#fb923c] shrink-0" strokeWidth={1.8} />
          <span className="min-w-0"><span className="block text-[14px] font-medium text-white">Motion Explainer <span className="ml-1.5 text-[11px] font-semibold px-2 py-[2px] rounded-md bg-[#fb923c] text-[#2a1203]">New</span></span>
            <span className="block text-[12px] text-neutral-300">Turn an idea or script into a designed motion-graphics video with big type, stats, charts and voice-over.</span></span>
          <ArrowRight className="w-4 h-4 text-neutral-300 ml-auto shrink-0" />
        </button>
      )}

      {/* DROP ZONE (long video and gaming only; the other cards have their own picker) */}
      {isLong && <div role="button" tabIndex={0}
        onClick={() => { if (!isLong) setActiveCard('long'); fileInputRef.current?.click(); }}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f && (/^video\//.test(f.type) || /\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(f.name))) { if (!isLong) setActiveCard('long'); processFile(f); } }}
        className={`relative mt-2.5 w-full min-h-[86px] overflow-hidden rounded-xl border-2 border-dashed px-6 py-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 cursor-pointer transition-colors bg-gradient-to-b from-[#0a160f] to-[#07110b] ${drag ? 'border-[#a6f04a] shadow-[0_0_26px_-2px_rgba(111,212,74,0.7),inset_0_0_20px_-8px_rgba(111,212,74,0.5)]' : 'border-[#6fd44a] shadow-[0_0_22px_-2px_rgba(111,212,74,0.6),inset_0_0_20px_-8px_rgba(111,212,74,0.5)] hover:border-[#a6f04a]'}`}>
        <svg className="absolute inset-x-0 bottom-0 w-full h-8 pointer-events-none" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden><path d="M0 40 C150 10 300 34 500 24 C700 14 850 36 1000 12 L1000 40Z" fill="#2f9a3f" opacity="0.28" /></svg>
        <UploadCloud className="relative w-11 h-11 text-[#7ddc4a] shrink-0" strokeWidth={1.5} />
        <div className="relative"><div className="text-[17px] font-medium text-white leading-tight">Drag and drop a video here</div><div className="text-[13px] text-neutral-300 mt-1">or click to browse</div></div>
        <div className="relative hidden sm:flex gap-1.5 2xl:absolute 2xl:right-6 2xl:top-1/2 2xl:-translate-y-1/2">{['MP4', 'MOV', 'AVI', 'MKV'].map(x => <span key={x} className="px-2 py-[2px] rounded-md border border-[#3a7a4e] bg-[#0b1a12] text-[11px] font-medium text-neutral-200">{x}</span>)}</div>
      </div>}

      {/* 5. DYNAMIC INPUT AREA BELOW CARDS */}
      <div className="w-full mt-2.5">
        {activeCard === 'short' && (
          <div className="rounded-xl bg-[#0c1611] border border-[#182a22] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => shortsInputRef.current?.click()}
                  disabled={shortBusy || shortFiles.length >= MAX_SHORTS}
                  className="px-5 py-2.5 rounded-xl bg-[#bef264] hover:bg-[#a3e635] disabled:opacity-50 disabled:cursor-not-allowed text-black font-extrabold text-xs shadow-md shadow-[#3f9a5a]/20 transition-all active:scale-95 flex items-center gap-2"
                >
                  <Upload className="w-4 h-4 stroke-[2.5]" />
                  <span>{shortBusy ? 'Reading clips...' : shortFiles.length ? 'Add more clips...' : 'Choose clips...'}</span>
                </button>
                <span className="text-xs text-neutral-400">Select several at once · up to {MAX_SHORT_SEC}s each · max {MAX_SHORTS} clips</span>
              </div>
              <span className={`font-mono text-[11px] ${shortFiles.length >= MAX_SHORTS ? 'text-amber-300' : 'text-neutral-400'}`}>{shortFiles.length} / {MAX_SHORTS}</span>
            </div>

            {shortWarn.length > 0 && (
              <div className="p-2 rounded-lg bg-amber-950/40 border border-amber-500/40 text-[11px] text-amber-200 space-y-0.5">
                {shortWarn.map((w, i) => (
                  <div key={i} className="flex items-start gap-1.5"><AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-px" /><span>{w}</span></div>
                ))}
              </div>
            )}

            {shortFiles.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                {shortFiles.map((f, i) => (
                  <div key={f.id} className="flex items-center gap-2 p-1.5 rounded-lg bg-[#0f1c16] border border-[#182a22]">
                    <img src={f.thumbnail} alt="" className="w-7 h-10 rounded object-cover bg-black shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] text-white truncate">{i + 1}. {f.name}</div>
                      <div className="text-[10px] text-neutral-500 font-mono">{fmtClock(f.duration)}</div>
                    </div>
                    <button onClick={() => removeShort(f.id)} title="Remove" className="p-1 rounded hover:bg-[#1d3228] text-neutral-500 hover:text-white cursor-pointer"><X className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeCard === 'split' && (
          <div className="rounded-xl bg-[#0c1611] border border-[#182a22] p-3 space-y-3">
            <input ref={splitMainRef} type="file" accept="video/*,.mkv,.mov,.m4v" className="hidden" onChange={(e) => pickSplitMain(e.target.files)} />
            <input ref={splitSecondRef} type="file" accept="video/*,.mkv,.mov,.m4v" className="hidden" onChange={(e) => pickSplitSecond(e.target.files)} />
            <div className="flex flex-wrap gap-1.5">
              {([['single', 'One video (facecam inside)'], ['two', 'Two videos (facecam + game)'], ['bg', 'Video + background footage']] as const).map(([m, label]) => (
                <button key={m} type="button" onClick={() => switchSpMode(m)}
                  className={`px-3 py-1.5 rounded-full text-xs cursor-pointer transition-colors ${spMode === m ? 'bg-[#12201a] border border-[#3f9a5a] text-[#8fd0a4] font-bold' : 'bg-[#0f1c16] border border-[#1d3228] text-neutral-400 hover:text-white'}`}>{label}</button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => splitMainRef.current?.click()} className="px-4 py-2 rounded-xl bg-[#bef264] hover:bg-[#a3e635] text-black font-extrabold text-xs flex items-center gap-2 cursor-pointer active:scale-95">
                <Upload className="w-4 h-4 stroke-[2.5]" />
                <span>{spMain ? 'Change' : 'Choose'} {spMode === 'single' ? 'video' : spMode === 'two' ? 'facecam video' : 'main video'}...</span>
              </button>
              {spMain && <span className="text-xs text-white truncate max-w-[16rem]">{spMain.name} <span className="text-neutral-500 font-mono">{fmtClock(spMain.duration)}</span></span>}
              {spMode !== 'single' && (
                <>
                  <button onClick={() => splitSecondRef.current?.click()} className="px-4 py-2 rounded-xl bg-[#14231c] hover:bg-[#21332a] border border-[#263c32] text-neutral-100 font-bold text-xs flex items-center gap-2 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>{spSecond ? 'Change' : 'Choose'} {spMode === 'two' ? 'game video' : 'background footage'}...</span>
                  </button>
                  {spSecond && <span className="text-xs text-white truncate max-w-[16rem]">{spSecond.name} <span className="text-neutral-500 font-mono">{fmtClock(spSecond.duration)}</span></span>}
                </>
              )}
            </div>

            {spMode === 'single' && spMain && (
              <div className="flex flex-wrap items-start gap-3">
                <div className="relative w-56 shrink-0 rounded-lg overflow-hidden bg-black border border-[#182a22]" style={{ aspectRatio: String((spMain.w || 16) / (spMain.h || 9)) }}>
                  <img src={spFrame || spMain.thumb} alt="" className="absolute inset-0 w-full h-full object-fill" />
                  {spRect && <div className="absolute border-2 border-[#3f9a5a]" style={{ left: `${spRect.x * 100}%`, top: `${spRect.y * 100}%`, width: `${spRect.w * 100}%`, height: `${spRect.h * 100}%` }} />}
                </div>
                <div className="space-y-2 text-xs min-w-[14rem] flex-1">
                  {spDetect === 'detecting' && <div className="text-neutral-300">Looking for a facecam…</div>}
                  {spDetect === 'found' && <div className="flex items-center gap-1.5 text-[#8fd0a4] font-semibold"><Check className="w-4 h-4" /> Facecam detected</div>}
                  {(spDetect === 'notfound' || spDetect === 'error') && (
                    <div className="p-2 rounded-lg bg-amber-950/40 border border-amber-500/40 text-amber-200 flex items-start gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-px" />
                      <span>{spDetect === 'error' ? 'Could not analyse the video.' : 'Face cam not detected.'} {spMsg}</span>
                    </div>
                  )}
                  {spDetect !== 'detecting' && (
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => setSpEditor(true)} className="px-3 py-1.5 rounded-lg bg-[#14231c] hover:bg-[#21332a] border border-[#263c32] text-neutral-100 font-bold flex items-center gap-1.5 cursor-pointer">
                        <Crop className="w-3.5 h-3.5 text-[#8fd0a4]" /> {spRect ? 'Adjust facecam area' : 'Select the facecam area manually'}
                      </button>
                      {spDetect !== 'found' && (
                        <button onClick={() => setSpMode('two')} className="px-3 py-1.5 rounded-lg bg-[#14231c] hover:bg-[#21332a] border border-[#263c32] text-neutral-100 font-bold cursor-pointer">Use two separate videos instead</button>
                      )}
                      <button onClick={() => runDetect(spMain)} className="px-3 py-1.5 rounded-lg bg-[#0f1c16] border border-[#1d3228] text-neutral-400 hover:text-white cursor-pointer">Detect again</button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {spMode === 'two' && spMain && spSecond && (
              <div className="space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={autoSync} disabled={spSync.state === 'working'} className="px-3 py-1.5 rounded-lg bg-[#14231c] hover:bg-[#21332a] border border-[#263c32] text-neutral-100 font-bold cursor-pointer disabled:opacity-50">Auto sync</button>
                  <span className="text-neutral-400">Game video offset</span>
                  <input type="number" step={0.1} value={spOffset} onChange={(e) => setSpOffset(parseFloat(e.target.value) || 0)}
                    className="w-24 bg-[#0f1c16] border border-[#1d3228] focus:border-[#3f9a5a] rounded-lg px-2 py-1 font-mono text-white text-center focus:outline-none" />
                  <span className="text-neutral-400">seconds</span>
                </div>
                {spSync.text && <div className={spSync.state === 'error' ? 'text-amber-300' : 'text-[#8fd0a4]'}>{spSync.text}</div>}
                <div className="text-[11px] text-neutral-500">Auto sync needs both recordings to share the same sound. Otherwise set it by hand: + skips ahead in the game video, − delays it.</div>
              </div>
            )}
            {spMode === 'bg' && <div className="text-[11px] text-neutral-500">The background footage loops under your video and is not synced. Its sound is muted.</div>}
          </div>
        )}

        {activeCard === 'youtube' && (
          <div className="rounded-xl bg-[#0c1611] border border-[#182a22] p-3 space-y-2.5">
            <input
              type="text"
              value={ytUrl}
              disabled={ytState === 'downloading' || ytState === 'reading'}
              onChange={(e) => { setYtUrl(e.target.value); if (ytState !== 'idle') { setYtState('idle'); setYtVideo(null); setYtError(''); setYtProg(null); } }}
              placeholder="Paste a video link: youtube.com/watch?v=… or twitch.tv/videos/…"
              className="w-full bg-[#0f1c16] border border-[#1d3228] focus:border-[#3f9a5a] rounded-lg px-3 py-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none disabled:opacity-60"
            />
            <p className="text-[11px] text-neutral-500 leading-relaxed">Works with <span className="text-neutral-300">YouTube</span> and <span className="text-neutral-300">Twitch</span> (past broadcasts and clips), and many other video sites. Only finished videos: a stream that is still live cannot be downloaded yet.</p>
            {ytState !== 'pick' && <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!validUrl || ytState === 'downloading' || ytState === 'reading' || !inDesktop}
                onClick={readYtInfo}
                className={`px-5 py-2 rounded-lg font-extrabold text-xs flex items-center gap-2 transition-all ${
                  validUrl && ytState !== 'downloading' && ytState !== 'reading' && inDesktop ? 'bg-[#bef264] hover:bg-[#a3e635] text-black cursor-pointer active:scale-95' : 'bg-[#13241b] text-neutral-500 cursor-not-allowed'
                }`}
              >
                <Download className="w-4 h-4" />
                <span>{ytState === 'downloading' ? 'Downloading...' : ytState === 'reading' ? 'Reading video…' : ytState === 'done' ? 'Download again' : 'Download'}</span>
              </button>
              {(ytState === 'downloading' || ytState === 'reading') && (
                <button type="button" onClick={cancelYt} className="px-3 py-2 rounded-lg bg-[#14231c] hover:bg-[#21332a] border border-[#263c32] text-xs text-neutral-300 cursor-pointer">Cancel</button>
              )}
              {!inDesktop && <span className="text-[11px] text-neutral-500">Downloading works in the desktop app.</span>}
              {inDesktop && ytFolder && ytState !== 'downloading' && ytState !== 'reading' && <span className="text-[11px] text-neutral-500 truncate">Saves to: <span className="text-neutral-400">{ytFolder}</span> (change in Settings → Folders)</span>}
            </div>}

            {ytState === 'pick' && (
              <div className="rounded-lg bg-[#0e1914] border border-[#3f9a5a]/40 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-neutral-200 font-semibold">Choose the part to download</span>
                  <span className="text-[11px] text-neutral-400 font-mono shrink-0">Video length {fmtHMS(ytLen)}</span>
                </div>
                <RangePicker duration={ytLen} start={ytRange[0]} end={ytRange[1]} onChange={(a, b) => setYtRange([a, b])} />
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button type="button" onClick={() => startYtDownload(ytRange)}
                    className="px-5 py-2 rounded-lg font-extrabold text-xs flex items-center gap-2 bg-[#bef264] hover:bg-[#a3e635] text-black cursor-pointer active:scale-95">
                    <Download className="w-4 h-4" />
                    <span>{ytRange[0] <= 0.5 && ytRange[1] >= ytLen - 0.5 ? 'Download full video' : `Download this part (${fmtHMS(ytRange[1] - ytRange[0])})`}</span>
                  </button>
                  {!(ytRange[0] <= 0.5 && ytRange[1] >= ytLen - 0.5) && (
                    <button type="button" onClick={() => setYtRange([0, ytLen])} className="px-3 py-2 rounded-lg bg-[#14231c] hover:bg-[#21332a] border border-[#263c32] text-xs text-neutral-300 cursor-pointer">Select all</button>
                  )}
                  <button type="button" onClick={() => { setYtState('idle'); setYtProg(null); }} className="px-3 py-2 rounded-lg bg-[#14231c] hover:bg-[#21332a] border border-[#263c32] text-xs text-neutral-300 cursor-pointer">Cancel</button>
                </div>
                <p className="text-[11px] text-neutral-500">Only the chosen part is downloaded, so it is faster and smaller (the start and end can differ by a few seconds). Drag the dots, or click a dot and use the arrow keys (Shift = 10 s).</p>
              </div>
            )}

            {(ytState === 'downloading' || ytState === 'reading') && ytProg && (
              <div className="space-y-1">
                <div className="h-1.5 rounded-full bg-[#16261e] overflow-hidden">
                  <div className="h-full bg-[#bef264] transition-all" style={{ width: `${Math.max(2, Math.min(100, ytProg.percent || 0))}%` }} />
                </div>
                <div className="flex flex-wrap justify-between gap-x-4 text-[11px] text-neutral-400 font-mono">
                  <span>{ytProg.phase === 'download' ? `${(ytProg.percent || 0).toFixed(1)}%` : (ytProg.text || 'Working…')}{ytProg.phase === 'prepare' && ytProg.percent > 0 ? ` ${Math.round(ytProg.percent)}%` : ''}</span>
                  {ytProg.phase === 'download' && ytProg.done != null && (
                    <span>
                      {fmtBytes(ytProg.done)}{ytProg.total ? ` / ${fmtBytes(ytProg.total)}` : ''}
                      {ytProg.speed ? ` · ${fmtBytes(ytProg.speed)}/s` : ''}
                      {ytProg.eta != null ? ` · ${fmtEta(ytProg.eta)} left` : ''}
                    </span>
                  )}
                </div>
              </div>
            )}
            {ytState === 'error' && (
              <div className="p-2 rounded-lg bg-rose-950/40 border border-rose-500/40 text-[11px] text-rose-300 flex items-start gap-1.5"><AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-px" /><span>{ytError}</span></div>
            )}
            {ytState === 'done' && ytVideo && (
              <div className="p-2 rounded-lg bg-[#0e1914] border border-[#3f9a5a]/40 flex items-center gap-2 text-xs">
                <Check className="w-4 h-4 text-[#8fd0a4] shrink-0" />
                <span className="text-white truncate">{ytVideo.title}</span>
                <span className="ml-auto font-mono text-[11px] text-neutral-400 shrink-0">{fmtClock(ytVideo.duration)}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Selected video indicator (long video) */}
      {isLong && longSelected && (
        <div className="w-full mt-2 p-2 px-4 rounded-xl bg-[#0e1914] border border-[#3f9a5a]/40 flex items-center justify-between text-xs text-neutral-200">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#bef264]" />
            <span className="font-semibold text-white">Selected:</span>
            <span className="text-[#8fd0a4] truncate max-w-md">{longSelected.title}</span>
          </div>
          <span className="font-mono text-[11px] text-neutral-400">{fmtClock(longSelected.duration)}</span>
        </div>
      )}

      {spEditor && spMain && (
        <FacecamEditor frame={spFrame || spMain.thumb} dims={[spMain.w || 16, spMain.h || 9]} rect={spRect}
          onApply={(r) => { setSpRect(r); if (spDetect !== 'found') setSpDetect('found'); setSpEditor(false); }} onClose={() => setSpEditor(false)} />
      )}

      {/* 6. NEXT BUTTON ROW */}
      <div className={`w-full mt-4 items-center gap-3 ${isLong && !longSelected ? 'hidden' : 'flex'}`}>
        <button
          disabled={!nextVideo}
          onClick={() => nextVideo && onVideoSelectedAndContinue(nextVideo)}
          className={`px-6 py-2.5 rounded-xl font-extrabold text-xs transition-all shadow-md flex items-center gap-2 ${
            nextVideo
              ? 'bg-[#bef264] hover:bg-[#a3e635] text-black shadow-[#3f9a5a]/20 cursor-pointer active:scale-95'
              : 'bg-[#13241b] text-neutral-500 cursor-not-allowed'
          }`}
        >
          <span>Next</span>
        </button>
        <span className="text-xs text-neutral-500">
          {nextVideo ? (activeCard === 'split' ? 'Ready! Click Next to set the layout, captions & style.' : activeCard === 'short' ? `Ready! ${shortFiles.length} clip${shortFiles.length > 1 ? 's' : ''} selected. Click Next to set captions & style.` : 'Ready! Click Next to configure aspect ratio, captions & grading.') : nextHint}
        </span>
      </div>
    </div>
  );
};
