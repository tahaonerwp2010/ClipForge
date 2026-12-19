// Project page of one "Blocky Story" / "Motion Explainer" video: steps, percent, time left, storyboard approval, and the result.
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Loader2, Circle, X, FolderOpen, Copy, RotateCcw, Play, Clock, PauseCircle } from 'lucide-react';
import type { ProjectItem } from '../types/clipper';
import { CreativeStore, CREATIVE_STEPS, useCreativeRun, etaSeconds } from '../services/creativeStore';
import { StoryboardPanel } from './StoryboardPanel';
import { fileUrl } from '../utils/fileUrl';

const card = 'rounded-2xl border border-[#1d3228] bg-[#0b1611] p-4';
const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bef264]/70';
const btn = `px-3.5 min-h-[40px] rounded-xl bg-[#14231c] hover:bg-[#21332a] border border-[#263c32] text-neutral-100 font-bold text-xs cursor-pointer flex items-center gap-2 ${ring}`;
export const fmtEta = (s: number) => s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : s >= 90 ? `${Math.round(s / 60)} min` : `${s} s`;

export const CreativeRun: React.FC<{ project: ProjectItem; onBack: () => void; onResume: () => void }> = ({ project, onBack, onResume }) => {
  const api = (window as any).electronAPI;
  const run = useCreativeRun(project.id);
  const c = project.creative!;
  const [, tick] = useState(0);
  const [copied, setCopied] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { logRef.current?.scrollTo({ top: 1e6 }); }, [run?.logs.length]);
  const title = c.kind === 'blocky' ? 'Blocky Story' : 'Motion Explainer';
  const Head = (
    <div className="flex items-center gap-3 mb-4">
      <button onClick={onBack} className={btn}><ArrowLeft className="w-4 h-4" />Back</button>
      <div className="min-w-0"><h1 className="text-lg font-extrabold text-white truncate">{project.name}</h1><p className="text-[11px] text-neutral-400">{title}</p></div>
    </div>
  );
  const result = run?.phase === 'done' ? run.result : (!run && project.status === 'Finished' && c.video ? c.result || { video: c.video, outDir: c.outDir, title: project.name, caption: '', duration: project.sourceDuration, shots: 0 } : null);
  if (result) return (
    <main className="flex-1 overflow-y-auto"><div className="max-w-[900px] mx-auto p-4 md:p-6">{Head}
      <div className={`${card} grid sm:grid-cols-[260px_1fr] gap-4`}>
        <video src={fileUrl(result.video)} controls className="w-full rounded-xl bg-black aspect-[9/16]" />
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold text-white">{result.title}</h2>
          {result.duration ? <p className="text-[11px] text-neutral-400 mt-0.5">{Math.round(result.duration)} s{result.shots ? ` - ${result.shots} ${c.kind === 'blocky' ? 'shots' : 'scenes'}` : ''}</p> : null}
          <p className="text-xs text-neutral-200 mt-3 whitespace-pre-wrap">{result.caption}</p>
          <div className="flex gap-2 flex-wrap mt-4">
            <button className={btn} onClick={() => api?.openFolder?.(result.outDir)}><FolderOpen className="w-4 h-4" />Open folder</button>
            {result.caption && <button className={btn} onClick={() => { try { navigator.clipboard.writeText(`${result.title}\n\n${result.caption}`); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ } }}>{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}Copy title and text</button>}
          </div>
          <p className="text-[10px] text-neutral-500 mt-3 break-all">{result.outDir}</p>
        </div>
      </div>
    </div></main>
  );

  const queued = project.status === 'Queued';
  const stopped = !run || run.phase === 'error' || run.phase === 'paused';
  if (queued || stopped) {
    const err = run?.phase === 'error' ? run.error : '';
    return (
      <main className="flex-1 overflow-y-auto"><div className="max-w-[760px] mx-auto p-4 md:p-6">{Head}
        <div className={card}>
          <p className="text-sm font-bold text-white flex items-center gap-2">{queued ? <><Clock className="w-4 h-4 text-[#bef264]" />Waiting for its turn</> : err ? 'This video stopped' : <><PauseCircle className="w-4 h-4 text-[#bef264]" />Paused</>}</p>
          <p className="text-xs text-neutral-400 mt-1.5 leading-relaxed">{queued ? 'ClipForge makes one project at a time. This one starts by itself as soon as the one before it is finished.' : err ? err : 'Nothing was lost. Your settings and everything that was already made (the script, the voices, the finished pictures) are saved. Press Continue to carry on from where it stopped.'}</p>
          {!queued && <button onClick={onResume} className={`${btn} mt-4 !bg-[#bef264] !text-black !border-[#bef264]`}><Play className="w-4 h-4" />Continue where it stopped</button>}
          {(project.progressPercent || 0) > 0 && !queued && <p className="text-[11px] text-neutral-500 mt-3">Reached about {project.progressPercent}% before it stopped.</p>}
        </div>
      </div></main>
    );
  }

  const eta = etaSeconds(run!);
  const el = Math.round((Date.now() - run!.startedAt) / 1000);
  const steps = c.kind === 'blocky' && c.options?.engine === 'blender' ? CREATIVE_STEPS : CREATIVE_STEPS.filter((_, i) => i !== 3);
  const stepNow = run!.step > 3 && steps !== CREATIVE_STEPS ? run!.step - 1 : run!.step;
  return (
    <main className="flex-1 overflow-y-auto"><div className="max-w-[860px] mx-auto p-4 md:p-6">{Head}
      <div className={card} role="status" aria-live="polite">
        <div className="flex items-center justify-between text-xs mb-2 gap-3"><span className="font-bold text-white truncate">{run!.msg || run!.stage}</span><span className="text-neutral-300 shrink-0">{run!.pct}%</span></div>
        <div className="h-2 rounded-full bg-[#14231c] overflow-hidden" role="progressbar" aria-valuenow={run!.pct} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-[#bef264] transition-all" style={{ width: `${Math.max(2, run!.pct)}%` }} /></div>
        <div className="flex items-center justify-between text-[11px] text-neutral-400 mt-2"><span>Time passed: {fmtEta(el)}</span><span>About {eta ? fmtEta(eta) : '-'} left</span></div>
        <ol className="mt-4 grid sm:grid-cols-2 gap-x-6 gap-y-1.5">
          {steps.map((s, i) => { const done = i < stepNow, active = i === stepNow; return (
            <li key={s} className={`flex items-center gap-2.5 text-xs ${done ? 'text-[#8fd0a4]' : active ? 'text-white font-bold' : 'text-neutral-500'}`}>
              {done ? <Check className="w-4 h-4 shrink-0" /> : active ? <Loader2 className="w-4 h-4 shrink-0 animate-spin text-[#bef264]" /> : <Circle className="w-4 h-4 shrink-0" />}{s}</li>); })}
        </ol>
        <p className="text-[11px] text-neutral-500 mt-3">Keep ClipForge open. If the computer is switched off, nothing is lost: open the project and press Continue.</p>
      </div>
      {run!.board && <div className="mt-4"><StoryboardPanel board={run!.board} onGo={() => CreativeStore.decide(true, project.id)} onCancel={() => CreativeStore.decide(false, project.id)} /></div>}
      <div className={`${card} mt-4`}>
        <div ref={logRef} className="max-h-48 overflow-y-auto space-y-1 text-[11px] font-mono text-neutral-400" aria-live="off">{run!.logs.map((l, i) => <div key={i}>{l}</div>)}</div>
        <button onClick={() => CreativeStore.cancel()} className={`${btn} mt-3`}><X className="w-4 h-4" />Pause</button>
      </div>
    </div></main>
  );
};
