// Project page of one "Blocky Story" / "Motion Explainer" video: steps, percent, time left, storyboard approval, and the result.
import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, FolderOpen, Copy, Play, Pause, Download, Terminal, ChevronUp, ChevronDown } from 'lucide-react';
import type { ProjectItem } from '../types/clipper';
import { CreativeStore, creativeSteps, useCreativeRun, etaSeconds } from '../services/creativeStore';
import { StoryboardPanel } from './StoryboardPanel';
import { fileUrl } from '../utils/fileUrl';

const card = 'rounded-2xl border border-[#1d3228] bg-[#0b1611] p-4';
const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bef264]/70';
const btn = `px-3.5 min-h-[40px] rounded-xl bg-[#14231c] hover:bg-[#21332a] border border-[#263c32] text-neutral-100 font-bold text-xs cursor-pointer flex items-center gap-2 ${ring}`;
const fmtS = (t: number) => { t = Math.max(0, t); return t >= 3600 ? `${Math.floor(t / 3600)}h ${Math.floor((t % 3600) / 60)}m` : t >= 60 ? `${Math.floor(t / 60)}m ${String(t % 60).padStart(2, '0')}s` : `${t}s`; };
export const fmtEta = (s: number) => s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : s >= 90 ? `${Math.round(s / 60)} min` : `${s} s`;

export const CreativeRun: React.FC<{ project: ProjectItem; mode?: 'progress' | 'result'; onBack: () => void; onResume: () => void; onShowResult?: () => void; onShowProgress?: () => void }> = ({ project, mode = 'progress', onBack, onResume, onShowResult, onShowProgress }) => {
  const api = (window as any).electronAPI;
  const run = useCreativeRun(project.id);
  const c = project.creative!;
  const [, tick] = useState(0);
  const [copied, setCopied] = useState(false);
  const [showLogs, setShowLogs] = useState(false);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, []);
  const title = c.kind === 'blocky' ? 'Blocky Story' : 'Motion Explainer';
  const Head = (
    <div className="flex items-center gap-3 mb-4">
      <button onClick={onBack} className={btn}><ArrowLeft className="w-4 h-4" />Back</button>
      <div className="min-w-0"><h1 className="text-lg font-extrabold text-white truncate">{project.name}</h1><p className="text-[11px] text-neutral-400">{title}</p></div>
    </div>
  );
  const result = run?.phase === 'done' ? run.result : (!run && project.status === 'Finished' && c.video ? c.result || { video: c.video, outDir: c.outDir, title: project.name, caption: '', duration: project.sourceDuration, shots: 0 } : null);
  if (result && mode === 'result') return (
    <main className="flex-1 overflow-y-auto"><div className="max-w-[900px] mx-auto p-4 md:p-6">{Head}
      <div className={`${card} grid sm:grid-cols-[260px_1fr] gap-4`}>
        <video src={fileUrl(result.video)} controls className="w-full rounded-xl bg-black aspect-[9/16]" />
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold text-white">{result.title}</h2>
          {result.duration ? <p className="text-[11px] text-neutral-400 mt-0.5">{Math.round(result.duration)} s{result.shots ? ` - ${result.shots} ${c.kind === 'blocky' ? 'shots' : 'scenes'}` : ''}</p> : null}
          <p className="text-xs text-neutral-200 mt-3 whitespace-pre-wrap">{result.caption}</p>
          <div className="flex gap-2 flex-wrap mt-4">
            <a className={btn} href={fileUrl(result.video)} download={`${(result.title || project.name || 'video').replace(/[\\/:*?"<>|]+/g, ' ').trim()}.mp4`}><Download className="w-4 h-4" />Download</a>
            <button className={btn} onClick={() => api?.openFolder?.(result.outDir)}><FolderOpen className="w-4 h-4" />Open folder</button>
            {onShowProgress && <button className={btn} onClick={onShowProgress}>Progress</button>}
            {result.caption && <button className={btn} onClick={() => { try { navigator.clipboard.writeText(`${result.title}\n\n${result.caption}`); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ } }}>{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}Copy title and text</button>}
          </div>
          <p className="text-[10px] text-neutral-500 mt-3 break-all">{result.outDir}</p>
        </div>
      </div>
    </div></main>
  );

  const queued = project.status === 'Queued';
  const steps = creativeSteps(c.kind, c.options);
  const live = !!run && run.phase === 'running' && !queued;
  const paused = !queued && !live && !result;                       // paused, stopped, or not started after a restart
  const err = run?.phase === 'error' ? run.error : '';
  const pct = result ? 100 : live ? run!.pct : (project.progressPercent || 0);
  const stepNow = result ? steps.length : live ? run!.step : Math.max(0, steps.findIndex((_, i) => (i === steps.length - 1 || pct < steps[i + 1].lo)) );
  const eta = live ? etaSeconds(run!) : null;
  const el = live ? Math.round((Date.now() - Math.floor(run!.startedAt)) / 1000) : 0;
  const stepPct = (i: number) => i < stepNow ? 100 : i > stepNow ? 0 : Math.max(0, Math.min(100, Math.round((pct - steps[i].lo) / Math.max(1, steps[i].hi - steps[i].lo) * 100)));
  const stepTime = (i: number) => i < stepNow ? (run?.stepDur?.[i] != null ? fmtS(run.stepDur[i]) : '') : i === stepNow && live ? fmtS(Math.round((Date.now() - (run!.stepAt?.[i] ?? Math.floor(run!.startedAt))) / 1000)) : '';
  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="h-12 border-b border-[#111e18] bg-[#050b08]/80 px-4 flex items-center gap-3 shrink-0">
        <button onClick={onBack} className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-white hover:bg-[#111e18] cursor-pointer" title="Back to Projects"><ArrowLeft className="w-4 h-4" /></button>
        <span className="text-xs font-bold text-neutral-200 tracking-wide">{title} <span className="text-[10px] font-semibold text-[#8fd0a4]">by taha.ai</span></span>
        <button type="button" onClick={() => setShowLogs(v => !v)} className={`ml-auto px-3 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${showLogs ? 'bg-[#3f9a5a]/20 text-[#8fd0a4] border border-[#3f9a5a]/40' : 'text-neutral-400 hover:text-white bg-[#0c1611] border border-[#192c23]'}`}><Terminal className="w-3 h-3" /><span>Logs ({run?.logs?.length || 0})</span>{showLogs ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}</button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-8"><div className="max-w-3xl mx-auto space-y-4">
        <div className="bg-[#09110e] border border-[#15251e] rounded-2xl p-7 space-y-4 shadow-xl">
          <h1 className="text-xl md:text-2xl font-bold text-white tracking-tight break-all leading-snug">{project.name.endsWith('.mp4') ? project.name : `${project.name}.mp4`}</h1>
          <div className="text-xs text-neutral-400 font-medium">{result ? `All ${steps.length} steps completed · Ready to view & download` : queued ? 'Waiting for its turn' : paused ? (err ? 'Stopped' : 'Processing paused') : steps[stepNow]?.name}</div>
          <div className="w-full h-1.5 bg-[#13211a] rounded-full overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-[#bef264] rounded-full transition-all duration-300" style={{ width: `${pct}%` }} /></div>
          <div className="flex items-baseline gap-3 pt-1">
            <span className="text-4xl md:text-5xl font-black text-white tracking-tight font-mono-num">{pct}%</span>
            <span className="text-sm text-neutral-400 font-medium">{result ? 'Finished' : queued ? 'Queued' : paused ? (err ? 'Stopped' : 'Paused') : `${stepNow} of ${steps.length} steps done`}</span>
          </div>
          <div className="text-[11px] text-neutral-400 font-mono-num pt-1 flex items-center justify-between gap-3">
            <span>{result ? 'Done.' : queued ? 'Starts by itself when the running project is finished.' : paused ? 'Paused. Continue carries on from where it stopped.' : eta ? `Estimated time left: ${fmtEta(eta)}  (passed: ${fmtEta(el)})` : 'Estimating remaining time…'}</span>
            <span className="text-neutral-500 shrink-0">{c.kind === 'blocky' && c.options?.engine === 'stick3d' ? '3D engine + FFmpeg' : c.options?.engine === 'blender' ? 'Blender + FFmpeg' : 'Free voices + FFmpeg'}</span>
          </div>
          {result && onShowResult && <button className={btn} onClick={onShowResult}><Play className="w-4 h-4" />View result</button>}
          {err && <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200 whitespace-pre-wrap" role="alert">{err}</div>}
        </div>

        {showLogs && <div className="bg-[#09110e] border border-[#15251e] rounded-2xl p-4 shadow-xl">
          <div className="flex items-center justify-between mb-2"><span className="text-xs font-bold text-neutral-200">Logs</span>
            <button type="button" className="text-[11px] text-[#8fd0a4] hover:underline cursor-pointer" onClick={() => { try { navigator.clipboard.writeText([...(run?.logs || []), err].filter(Boolean).join('\n')); } catch { /* ignore */ } }}>Copy</button></div>
          <div className="max-h-72 overflow-y-auto font-mono text-[11px] leading-relaxed text-neutral-300 space-y-0.5">
            {(run?.logs?.length || err) ? <>{(run?.logs || []).map((l, i) => <div key={i} className="break-words">{l}</div>)}{err && <div className="text-red-300 break-words">{err}</div>}</> : <div className="text-neutral-500">No log lines yet. They appear here while the video is made (they are cleared when the app restarts).</div>}
          </div></div>}

        {live && run!.board && <StoryboardPanel board={run!.board} onGo={() => CreativeStore.decide(true, project.id)} onCancel={() => CreativeStore.decide(false, project.id)} />}

        <div className="bg-[#09110e] border border-[#15251e] rounded-2xl overflow-hidden shadow-xl divide-y divide-[#13211a]">
          {steps.map((st, i) => { const done = i < stepNow, running = live && i === stepNow, sp = stepPct(i); return (
            <div key={st.name} className="p-4 px-6 hover:bg-[#0d1913]/50">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-5 h-5 flex items-center justify-center shrink-0">{done ? <Check className="w-4 h-4 text-[#8fd0a4] stroke-[3]" /> : running ? <div className="w-2.5 h-2.5 rounded-full bg-[#bef264] animate-ping" /> : paused && i === stepNow ? <div className="w-2 h-2 rounded-full bg-amber-400" /> : <div className="w-2 h-2 rounded-full bg-neutral-600" />}</div>
                  <span className={`text-xs font-semibold ${done ? 'text-white' : running ? 'text-[#8fd0a4]' : 'text-neutral-400'}`}>{st.name}</span>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono text-neutral-400">
                  <div className="w-24 h-1 bg-[#13211a] rounded-full overflow-hidden"><div className={`h-full rounded-full transition-all duration-300 ${done ? 'bg-[#bef264]' : paused && i === stepNow ? 'bg-amber-400' : 'bg-[#3f9a5a]/80'}`} style={{ width: `${sp}%` }} /></div>
                  <span className={`w-9 text-right ${running ? 'text-[#8fd0a4]' : ''}`}>{sp}%</span>
                  <span className="w-16 text-right">{stepTime(i)}</span>
                </div>
              </div>
              {running && run!.msg && <div className="pl-8 text-[11px] font-mono text-neutral-400 mt-1">{run!.msg}</div>}
            </div>); })}
        </div>

        <div className="pt-2 flex items-center gap-3">
          {live && <button type="button" onClick={() => CreativeStore.pause(project.id)} className="px-6 py-2.5 rounded-xl font-extrabold text-xs bg-[#12201a] hover:bg-[#1a2e25] text-white border border-[#273d33] flex items-center gap-2 cursor-pointer"><Pause className="w-3.5 h-3.5 fill-current" />Pause</button>}
          {paused && <button type="button" onClick={onResume} className="px-6 py-2.5 rounded-xl font-extrabold text-xs bg-[#bef264] hover:bg-[#a3e635] text-black shadow-lg shadow-[#3f9a5a]/20 flex items-center gap-2 cursor-pointer"><Play className="w-3.5 h-3.5 fill-current" />Continue where it stopped</button>}
          <button type="button" onClick={onBack} className="px-5 py-2.5 rounded-xl bg-[#0f1c16] hover:bg-[#172820] text-neutral-200 text-xs font-bold border border-[#1d3228] cursor-pointer">Back to projects</button>
        </div>
      </div></div>
    </div>
  );
};
