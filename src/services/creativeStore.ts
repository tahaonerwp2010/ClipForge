// Runs of "Blocky Story" and "Motion Explainer" live here (not in a screen), so they keep going while you look at other screens,
// show up as normal projects, and can be continued after the app was closed (the engine keeps its finished work on disk).
import { useSyncExternalStore } from 'react';
import { AiService } from './aiService';
import { getElevenKey } from '../components/ElevenKeyField';

export type CreativeKind = 'blocky' | 'explainer';
export interface CreativeMeta { kind: CreativeKind; options: Record<string, any>; musicPath?: string | null; video?: string; outDir?: string; result?: any; }
export interface CreativeRunState {
  projectId: string; kind: CreativeKind; phase: 'running' | 'done' | 'error' | 'paused'; stage: string; msg: string; pct: number; pct0: number; step: number;
  board: any | null; result: any | null; error: string; startedAt: number; estSec: number; logs: string[];
}
export const CREATIVE_STEPS = ['Writing the script', 'Recording the voices', 'Planning the scenes', 'Preparing the pictures', 'Making the video', 'Finishing'];
const STAGE_STEP: Record<string, number> = { Writing: 0, Voice: 1, Planning: 2, Blender: 3, Storyboard: 3, Rendering: 4, Done: 5 };

// First guess (seconds) before real progress gives a better one
export function firstEstimate(kind: CreativeKind, o: any): number {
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
  const gained = r.pct - r.pct0, el = (Date.now() - r.startedAt) / 1000;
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
      const step = Math.max(r.step, STAGE_STEP[ev.stage] ?? r.step), pct = Math.max(r.pct, Math.round(ev.pct));
      upd(activeId, { stage: ev.stage, msg: ev.msg, pct, pct0: r.pct0 < 0 ? pct : r.pct0, step });
      hook(activeId, { status: 'Processing', progressPercent: pct, stepsDone: step, stepsTotal: CREATIVE_STEPS.length });
    };
    api().onBlockyEvent?.(on); api().onExplainerEvent?.(on);
  },

  async start(projectId: string, c: CreativeMeta, fromPct = 0) {
    this.listen();
    activeId = projectId;
    runs.set(projectId, { projectId, kind: c.kind, phase: 'running', stage: 'Writing', msg: fromPct ? 'Continuing where it stopped' : 'Starting', pct: Math.max(1, fromPct), pct0: -1, step: 0, board: null, result: null, error: '', startedAt: Date.now(), estSec: firstEstimate(c.kind, c.options), logs: [] });
    emit();
    hook(projectId, { status: 'Processing', progressPercent: Math.max(1, fromPct), stepsDone: 0, stepsTotal: CREATIVE_STEPS.length });
    const job: any = { options: c.options, gemini: AiService.forJob(), elevenKey: getElevenKey(), resumeId: projectId };
    if (c.kind === 'blocky') job.musicPath = c.musicPath || null;
    let r: any;
    try { r = await (c.kind === 'blocky' ? api().blockyStart(job) : api().explainerStart(job)); } catch (e: any) { r = { ok: false, error: String(e?.message || e) }; }
    if (r?.ok) {
      upd(projectId, { phase: 'done', pct: 100, step: CREATIVE_STEPS.length, result: r.result, board: null, msg: 'Finished' });
      hook(projectId, { status: 'Finished', progressPercent: 100, stepsDone: CREATIVE_STEPS.length, stepsTotal: CREATIVE_STEPS.length, result: r.result });
    } else if (r?.cancelled) { upd(projectId, { phase: 'paused', board: null, error: '' }); hook(projectId, { status: 'Paused' }); }
    else { upd(projectId, { phase: 'error', board: null, error: r?.error || 'Something went wrong.' }); hook(projectId, { status: 'Failed' }); }
  },

  async cancel() { await api()?.storyCancel?.(); },
  decide(go: boolean, id: string) { upd(id, { board: null }); if (go) api()?.blockyDecision?.(true); else this.cancel(); },
  forget(id: string) { runs.delete(id); emit(); },
  async cleanup(id: string) { try { await api()?.creativeCleanup?.(id); } catch { /* ignore */ } }
};

export function useCreativeRun(id: string): CreativeRunState | undefined {
  return useSyncExternalStore(CreativeStore.subscribe, () => { void version; return runs.get(id); });
}
