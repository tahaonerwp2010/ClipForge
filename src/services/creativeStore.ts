// Runs of "Blocky Story" and "Motion Explainer" live here (not in a screen), so they keep going while you look at other screens,
// show up as normal projects, and can be continued after the app was closed (the engine keeps its finished work on disk).
import { useSyncExternalStore } from 'react';
import { AiService } from './aiService';
import { getElevenKey } from '../components/ElevenKeyField';

export type CreativeKind = 'blocky' | 'explainer';
export interface CreativeMeta { kind: CreativeKind; options: Record<string, any>; musicPath?: string | null; video?: string; outDir?: string; result?: any; }
export interface CreativeRunState {
  projectId: string; kind: CreativeKind; phase: 'running' | 'done' | 'error' | 'paused'; stage: string; msg: string; pct: number; pct0: number; step: number;
  options: any; board: any | null; stepAt: Record<number, number>; stepDur: Record<number, number>; result: any | null; error: string; startedAt: number; estSec: number; logs: string[];
}
export interface CStep { name: string; lo: number; hi: number }
// The steps of a video and which part of the 0-100% each one covers (the engine's percent is mapped onto them)
export function creativeSteps(kind: CreativeKind, o: any): CStep[] {
  if (kind === 'blocky' && o?.engine === 'stick3d') return [
    { name: 'Writing the script', lo: 0, hi: 10 }, { name: 'Recording the voices', lo: 10, hi: 50 }, { name: 'Planning the scenes', lo: 50, hi: 53 },
    { name: 'Drawing the 3D world', lo: 53, hi: 91 }, { name: 'Making the video', lo: 91, hi: 99 }, { name: 'Finishing', lo: 99, hi: 100 }];
  if (kind === 'blocky' && o?.engine === 'blender') return [
    { name: 'Writing the script', lo: 0, hi: 10 }, { name: 'Recording the voices', lo: 10, hi: 50 }, { name: 'Planning the scenes', lo: 50, hi: 53 },
    { name: 'Drawing the pictures (Blender)', lo: 53, hi: 91 }, { name: 'Making the video', lo: 91, hi: 99 }, { name: 'Finishing', lo: 99, hi: 100 }];
  return [
    { name: 'Writing the script', lo: 0, hi: 10 }, { name: 'Recording the voices', lo: 10, hi: 50 }, { name: 'Planning the scenes', lo: 50, hi: 55 },
    { name: 'Making the video', lo: 55, hi: 99 }, { name: 'Finishing', lo: 99, hi: 100 }];
}
export const stepIndex = (steps: CStep[], pct: number) => { let k = 0; steps.forEach((s, i) => { if (pct >= s.lo) k = i; }); return k; };

// First guess (seconds) before real progress gives a better one
export function firstEstimate(kind: CreativeKind, o: any): number {
  if (kind === 'blocky' && o?.engine === 'stick3d') return 2400 * (o.blenderQuality === 'draft' ? 0.5 : o.blenderQuality === 'best' ? 2 : 1);
  if (kind === 'blocky' && o?.engine === 'blender') return 3600 * (o.blenderQuality === 'draft' ? 0.35 : o.blenderQuality === 'best' ? 2.2 : 1);
  return kind === 'blocky' ? 420 : 300;
}

const runs = new Map<string, CreativeRunState>();
const subs = new Set<() => void>();
type Hook = (id: string, patch: any) => void;
let hook: Hook = () => {};
let activeId = '';
let listening = false;
let version = 0;
const api = () => (window as any).electronAPI;
const emit = () => { version++; subs.forEach(f => f()); };
const upd = (id: string, patch: Partial<CreativeRunState>) => { const r = runs.get(id); if (!r) return; runs.set(id, { ...r, ...patch }); emit(); };

// seconds still to go: first guess at the start, then measured from the speed of this session
export function etaSeconds(r: CreativeRunState): number | null {
  if (r.phase !== 'running') return null;
  const gained = r.pct - r.pct0, el = (Date.now() - Math.floor(r.startedAt)) / 1000;
  if (gained >= 4 && el > 20) return Math.max(5, Math.round(el / gained * (100 - r.pct)));
  return Math.max(5, Math.round(r.estSec * (100 - r.pct) / 100));
}

export const CreativeStore = {
  setProjectHook(f: Hook) { hook = f; },
  get: (id: string) => runs.get(id),
  isRunning: (id: string) => runs.get(id)?.phase === 'running',
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },

  listen() {
    if (listening || !api()) return; listening = true;
    const on = (ev: any) => {
      const r = runs.get(activeId); if (!r || r.phase !== 'running') return;
      if (ev.type === 'storyboard') { upd(activeId, { board: ev }); return; }
      if (ev.type === 'log') { upd(activeId, { logs: [...r.logs.slice(-80), String(ev.msg || '')] }); return; }
      if (ev.type !== 'progress') return;
      const pct = Math.max(r.pct, Math.round(ev.pct)), steps = creativeSteps(r.kind, r.options), step = Math.max(r.step, stepIndex(steps, pct));
      const now = Date.now(), stepAt = { ...r.stepAt }, stepDur = { ...r.stepDur };
      if (stepAt[step] == null) stepAt[step] = now;
      for (let k = r.step; k < step; k++) if (stepDur[k] == null) stepDur[k] = Math.round((now - (stepAt[k] ?? r.startedAt)) / 1000);
      upd(activeId, { stage: ev.stage, msg: ev.msg, pct, pct0: r.pct0 < 0 ? pct : r.pct0, step, stepAt, stepDur });
      hook(activeId, { status: 'Processing', progressPercent: pct, stepsDone: step, stepsTotal: steps.length });
    };
    api().onBlockyEvent?.(on); api().onExplainerEvent?.(on);
  },

  async start(projectId: string, c: CreativeMeta, fromPct = 0) {
    this.listen();
    activeId = projectId;
    const mine = Date.now() + Math.random();
    runs.set(projectId, { projectId, kind: c.kind, phase: 'running', stage: 'Writing', msg: fromPct ? 'Continuing where it stopped' : 'Starting', pct: Math.max(1, fromPct), pct0: -1, step: 0, options: c.options, board: null, stepAt: { 0: Date.now() }, stepDur: {}, result: null, error: '', startedAt: mine, estSec: firstEstimate(c.kind, c.options), logs: [] });
    emit();
    const nSteps = creativeSteps(c.kind, c.options).length;
    hook(projectId, { status: 'Processing', progressPercent: Math.max(1, fromPct), stepsDone: 0, stepsTotal: nSteps });
    const job: any = { options: c.options, gemini: AiService.forJob(), elevenKey: getElevenKey(), resumeId: projectId };
    if (c.kind === 'blocky') job.musicPath = c.musicPath || null;
    let r: any;
    for (let tries = 0; tries < 90; tries++) {   // the engine of a paused / deleted project may still be shutting down
      try { r = await (c.kind === 'blocky' ? api().blockyStart(job) : api().explainerStart(job)); } catch (e: any) { r = { ok: false, error: String(e?.message || e) }; }
      if (r?.ok || r?.cancelled || !/still running/i.test(String(r?.error || ''))) break;
      if (runs.get(projectId)?.startedAt !== mine || runs.get(projectId)?.phase !== 'running') return;
      await new Promise(res => setTimeout(res, 2000));
    }
    if (runs.get(projectId)?.startedAt !== mine || runs.get(projectId)?.phase !== 'running') return;   // paused / deleted meanwhile
    if (r?.ok) {
      upd(projectId, { phase: 'done', pct: 100, step: nSteps, result: r.result, board: null, msg: 'Finished' });
      hook(projectId, { status: 'Finished', progressPercent: 100, stepsDone: nSteps, stepsTotal: nSteps, result: r.result });
    } else if (r?.cancelled) { upd(projectId, { phase: 'paused', board: null, error: '' }); hook(projectId, { status: 'Paused' }); }
    else { upd(projectId, { phase: 'error', board: null, error: r?.error || 'Something went wrong.' }); hook(projectId, { status: 'Failed' }); }
  },

  async cancel() { await api()?.storyCancel?.(); },
  // Pause: the screen and the project change at once, the engine stops in the background
  pause(id: string) { const r = runs.get(id); if (!r || r.phase !== 'running') return; upd(id, { phase: 'paused', board: null, error: '' }); hook(id, { status: 'Paused' }); void this.cancel(); },
  // Delete: never waits for the engine; its files are removed as soon as it has stopped
  discard(id: string) { const r = runs.get(id); runs.delete(id); emit(); if (r && r.phase === 'running') { void this.cancel().finally(() => this.cleanup(id)); } else void this.cleanup(id); },
  decide(go: boolean, id: string) { upd(id, { board: null }); if (go) api()?.blockyDecision?.(true); else this.cancel(); },
  forget(id: string) { runs.delete(id); emit(); },
  async cleanup(id: string) { try { await api()?.creativeCleanup?.(id); } catch { /* ignore */ } }
};

export function useCreativeRun(id: string): CreativeRunState | undefined {
  return useSyncExternalStore(CreativeStore.subscribe, () => { void version; return runs.get(id); });
}
