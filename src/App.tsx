/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { playableUrl } from './utils/fileUrl';
import React, { useState, useRef, useEffect } from 'react';
import { AiService } from './services/aiService';
import { 
  OuterCanvasRatio, 
  InnerFramingConfig, 
  CaptionConfig, 
  VideoGradingConfig, 
  BrandingConfig, 
  VideoSource, 
  GeneratedClip, 
  SafeZoneGuide, 
  ProjectItem,
  SplitConfig
} from './types/clipper';
import { SAMPLE_VIDEOS, DEFAULT_TRANSCRIPT_SEGMENTS, INITIAL_PRESET_CLIPS } from './data/sampleVideos';
import { INITIAL_PROJECTS } from './data/projectsData';
import { Sidebar, ActiveNavView } from './components/SidebarRail';
import { RecentProjects, TipCard, HomeAside } from './components/HomeExtras';
import { StatusBar } from './components/StatusBar';
import { LandingStartPage } from './components/LandingStartPage';
import { StoryStudio, StoryStart } from './components/StoryStudio';
import { StoryRun } from './components/StoryRun';
import { BlockyStudio } from './components/BlockyStudio';
import { ExplainerStudio } from './components/ExplainerStudio';
import { MarketerStudio } from './components/MarketerStudio';
import { StoryStore } from './services/storyStore';
import { CreativeStore, CreativeMeta } from './services/creativeStore';
import { CreativeRun } from './components/CreativeRun';
import { fileUrl } from './utils/fileUrl';
import { StudioHeader } from './components/StudioHeader';
import { PhonePreview } from './components/PhonePreview';
import { footageRectFor } from './utils/captionHelpers';
import { FormatTab } from './components/tabs/FormatTab';
import { CaptionsTab } from './components/tabs/CaptionsTab';
import { VideoGradeTab } from './components/tabs/VideoGradeTab';
import { BrandingTab } from './components/tabs/BrandingTab';
import { GenerateModal } from './components/GenerateModal';
import { MyProjectsView } from './components/MyProjectsView';
import { GenerationProgressView } from './components/GenerationProgressView';
import { ClipsLibrary } from './components/ClipsLibrary';
import { ClipEditor } from './components/ClipEditor';
import { EditJobView, EditJob, editJobPct } from './components/EditJobView';
import { getHardware } from './services/hardwareMode';
import { SettingsView } from './components/SettingsModal';
import { Check } from 'lucide-react';
import { ConfirmDialog, ModelRequiredDialog } from './components/Dialogs';
import { BuyProModal, OwnerLogin, OwnerPanel, ProBlockedModal } from './components/ProOwner';
import { LicenseService, useLicense } from './services/licenseService';
import { X, Gem, Zap } from 'lucide-react';
import { PRO_ENFORCED, TRIAL_ENABLED } from './config/proConfig';
import { isDynStyle } from './utils/dynCaptions';
import { SoftwareManager } from './services/softwareManager';
import { PipelineRunner } from './services/pipelineRunner';

// Soft forest picture behind Projects, Settings and Studio (the dark layer on top keeps it faint so text stays easy to read)
const FOREST_BG: React.CSSProperties = { backgroundColor: '#030806', backgroundImage: 'linear-gradient(rgba(3,8,6,0.50), rgba(3,8,6,0.64)), url(./main-bg.jpg)', backgroundSize: 'cover', backgroundPosition: 'center bottom', backgroundAttachment: 'local' };

export default function App() {
  // Navigation & View: 'home' | 'my_projects' | 'settings' | 'studio'
  const [activeView, setActiveView] = useState<ActiveNavView>('home');
  const [activeStudioTab, setActiveStudioTab] = useState<'format' | 'captions' | 'grade' | 'branding'>('format');

  // Video Selection
  const [selectedVideo, setSelectedVideo] = useState<VideoSource | null>(null);
  // heavy video: the preview shows a short part only -> one small popup, and a slider to pick another part
  const [heavyToast, setHeavyToast] = useState(false);
  const heavyToastFor = useRef('');
  const [partPct, setPartPct] = useState(15);
  const [partBusy, setPartBusy] = useState(false);
  useEffect(() => { const v = selectedVideo; if (v?.previewSample && heavyToastFor.current !== v.id) { heavyToastFor.current = v.id; setHeavyToast(true); } }, [selectedVideo]);
  // Safety net: if the preview video shows no picture 15 s after the Studio page opened (for whatever reason), switch to a short preview part automatically.
  const frameOkUrl = useRef('');
  useEffect(() => {
    const v = selectedVideo;
    if (activeView !== 'studio' || !v || !v.filePath || v.previewSample || v.previewPending) return;
    const url = v.url;
    const t = setTimeout(async () => {
      if (frameOkUrl.current === url) return;
      setPartBusy(true);
      const u = await playableUrl(v.filePath, url, true, 0.15); const sm = (window as any).__previewSample || null;
      setPartBusy(false);
      if (u !== url) { heavyToastFor.current = ''; setSelectedVideo(cur => cur && cur.id === v.id ? { ...cur, url: u, previewSample: sm || { start: 0, len: v.duration, dur: v.duration } } : cur); }
    }, 15000);
    return () => clearTimeout(t);
  }, [activeView, selectedVideo?.url, selectedVideo?.id]);
  const changePreviewPart = async () => {
    const v = selectedVideo; if (!v || !v.filePath || partBusy) return;
    setPartBusy(true);
    const u = await playableUrl(v.filePath, v.url, true, partPct / 100); const sm = (window as any).__previewSample || null;
    setPartBusy(false);
    if (u !== v.url || sm) setSelectedVideo(cur => cur && cur.id === v.id ? { ...cur, url: u, previewSample: sm } : cur);
  };
  const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const [projectName, setProjectName] = useState('');   // empty = the video's own name
  useEffect(() => { setProjectName(''); }, [selectedVideo?.id]);

  // Projects State
  const [projects, setProjects] = useState<ProjectItem[]>(INITIAL_PROJECTS);
  const projectsLoaded = useRef(false);
  // Pro licence + owner access
  const lic = useLicense();
  const [ownerLoginOpen, setOwnerLoginOpen] = useState(false);
  const [cmsOpen, setCmsOpen] = useState(false);
  const versionTaps = useRef<number[]>([]);
  const onVersionTap = () => {
    if (lic.ownerPw) return;
    const now = Date.now();
    versionTaps.current = [...versionTaps.current.filter(t => now - t < 2500), now];
    if (versionTaps.current.length >= 5) { versionTaps.current = []; setOwnerLoginOpen(true); }
  };
  useEffect(() => { LicenseService.refresh(); const t = setInterval(() => LicenseService.refresh(), 600000); return () => clearInterval(t); }, []);
  // Projects are saved to disk and restored on the next start
  useEffect(() => {
    (async () => {
      try {
        const list = window.electronAPI?.projectsLoad ? await window.electronAPI.projectsLoad() : JSON.parse(localStorage.getItem('clipforge_projects') || '[]');
        if (Array.isArray(list) && list.length) setProjects(prev => {
          const ids = new Set(prev.map(p => p.id));
          const old = list.filter((p: ProjectItem) => !ids.has(p.id)).map((p: ProjectItem) => (p.status === 'Processing' || p.status === 'Queued') ? { ...p, status: 'Paused' as const } : p);
          return [...prev, ...old];
        });
      } catch { /* ignore */ }
      projectsLoaded.current = true;
    })();
  }, []);
  useEffect(() => {
    if (!projectsLoaded.current) return;
    const t = setTimeout(() => {
      try { if (window.electronAPI?.projectsSave) window.electronAPI.projectsSave(projects); else localStorage.setItem('clipforge_projects', JSON.stringify(projects)); } catch { /* ignore */ }
    }, 500);
    return () => clearTimeout(t);
  }, [projects]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');

  // Theme

  // Modals & Generation
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [modelDialogOpen, setModelDialogOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ProjectItem | null>(null);
  // Job queue: only ONE project processes at a time; the rest wait as 'Queued'.
  const [queue, setQueue] = useState<string[]>([]);
  const [runKeys, setRunKeys] = useState<Record<string, number>>({});   // projectId -> run counter (mounted runners)
  const settingsRef = useRef<Record<string, any>>({});                  // settings snapshot taken when Generate was pressed
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Playback State
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(184);
  const [isPlaying, setIsPlaying] = useState(false);

  // Canvas & Framing Configurations (9:16 default for Reels/Shorts)
  const [canvasRatio, setCanvasRatio] = useState<OuterCanvasRatio>('9:16');
  const [framing, setFraming] = useState<InnerFramingConfig>({
    mode: 'fit-blur',
    panX: 0,
    customScale: 100,
    offsetY: 0,
    blurIntensity: 18,
    backdropDarken: 0.35,
    splitRatio: 50,
    secondaryVideoType: 'gameplay',
    innerBorderRadius: 12,
    innerShadow: true,
    autoReframing: false,
    trackingStyle: 'smart-cut'
  });

  const [captions, setCaptions] = useState<CaptionConfig>({
    enabled: true,
    style: 'capcut-emoji',
    fontSize: 22,
    positionX: 50,
    positionY: 72,
    uppercase: true,
    maxWordsPerBeat: 3,
    highlightColor: '#bef264',
    showEmoji: true,
    outlineWidth: 3
  });

  const [grading, setGrading] = useState<VideoGradingConfig>({
    brightness: 100,
    contrast: 100,
    saturation: 100,
    warmth: 100,
    grain: false,
    vignette: false,
    speedBoost: 1.0,
    fx: { enabled: true, intensity: 'balanced', zoom: true, flash: true, shake: true, glitch: true, color: true, sfx: true, sfxDb: -6 }   // viral pace on by default: punch-in zooms, flashes and sounds on the key moments
  } as VideoGradingConfig);

  const [branding, setBranding] = useState<BrandingConfig>({
    autoTitle: {
      enabled: false,
      title: 'THE VIRAL TRUTH ABOUT CODING IN 2026',
      fontFamily: 'Montserrat',
      color: '#ffffff',
      fontSize: 16,
      positionX: 50,
      positionY: 10
    },
    showHookTitle: true,
    hookTitle: 'WAIT TILL THE END 😱',
    bannerShowBackground: true,
    hookBgColor: '#bef264',
    bannerPositionX: 50,
    bannerPositionY: 6,
    showWatermark: true,
    creatorHandle: '@viralclips',
    watermarkPositionX: 22,
    watermarkPositionY: 92
  });

  const [clipLength, setClipLength] = useState<'auto' | '15s' | '30s' | '45s' | '60s' | '90s'>('auto');
  const [targetClipsCount, setTargetClipsCount] = useState(3);
  const [language, setLanguage] = useState('auto');
  const [aiPrompt, setAiPrompt] = useState('');
  const [split, setSplit] = useState<SplitConfig | null>(null);
  const [safeZone, setSafeZone] = useState<SafeZoneGuide>('none');

  const [editClipId, setEditClipId] = useState<string | null>(null);
  // ---- "edit clips" job: runs in the background (engine), one at a time; its progress page looks like the normal pipeline page ----
  const [editJob, setEditJob] = useState<EditJob | null>(null);
  const editJobRef = useRef<EditJob | null>(null); editJobRef.current = editJob;
  const startEditJob = async (projectId: string, outDir: string, items: { index: number; overrides: any }[], labels: string[]) => {
    const api: any = window.electronAPI; if (!api?.editBatchStart) return;
    const job: EditJob = { projectId, outDir, labels, total: items.length, done: 0, inflight: {}, paused: false, status: 'running', startedAt: Date.now() };
    setEditJob(job);
    const r = await api.editBatchStart({ outDir, items, hardware: getHardware() });
    if (!r?.ok) { setEditJob({ ...job, status: 'error', error: r?.error || 'Could not start.' }); return; }
    setActiveProjectId(projectId); setActiveView('progress');
  };
  useEffect(() => {
    const api: any = window.electronAPI; if (!api?.onEditBatch) return;
    return api.onEditBatch((d: any) => {
      const j = editJobRef.current; if (!j || d.outDir !== j.outDir) return;
      if (d.type === 'progress') { const f = d.p <= 1 ? d.p : d.p / 100; setEditJob(x => x && { ...x, inflight: { ...x.inflight, [d.index]: Math.max(0, Math.min(1, f)) } }); }
      else if (d.type === 'clip') {
        const v = '?v=' + Date.now();
        const engIdx = (c: any) => { const m = /-clip-(\d+)$/.exec(String(c.id)); return m ? parseInt(m[1], 10) - 1 : -1; };
        setProjects(prev => prev.map(p => p.id !== j.projectId ? p : { ...p, clips: getProjectClips(p).map(c => engIdx(c) !== d.index ? c : { ...c, outputPath: d.outputPath, thumbnailUrl: d.thumbnailUrl || c.thumbnailUrl, videoUrl: (c.videoUrl || '').split('?')[0] + v }) }));
        setEditJob(x => { if (!x) return x; const inf = { ...x.inflight }; delete inf[d.index]; return { ...x, done: d.done, inflight: inf }; });
      }
      else if (d.type === 'done') setEditJob(x => x && { ...x, status: 'done', done: x.total, inflight: {} });
      else if (d.type === 'cancelled') setEditJob(null);
      else if (d.type === 'error') setEditJob(x => x && { ...x, status: 'error', error: d.error });
    });
  }, []);
  const editBusy = (projectId?: string) => !!editJob && editJob.status === 'running' && (!projectId || editJob.projectId === projectId);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Window drag and drop
  useEffect(() => {
    const handleWindowDrop = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer?.files && e.dataTransfer.files[0]) {
        const file = e.dataTransfer.files[0];
        if (file.type.startsWith('video/')) {
          const newSource: VideoSource = {
            id: `drop-${Date.now()}`,
            title: file.name.replace(/\.[^/.]+$/, ''),
            url: URL.createObjectURL(file),
            duration: 120,
            thumbnail: 'https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?w=600&auto=format&fit=crop&q=80',
            type: 'upload',
            author: 'Local File',
            originalAspect: '16:9',
            filePath: window.electronAPI?.getPathForFile?.(file) || undefined
          };
          setSelectedVideo(newSource);
          showToast(`File loaded: ${file.name}`);
        }
      }
    };

    const handleDragOver = (e: DragEvent) => e.preventDefault();
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('drop', handleWindowDrop);
    return () => {
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('drop', handleWindowDrop);
    };
  }, []);

  const handleProceedToStudio = async (video: VideoSource) => {
    if (!(await hasModel())) { setModelDialogOpen(true); return; }   // no speech model yet: stay here until it is downloaded
    setSelectedVideo(video);
    if (video.shorts || video.split) setCanvasRatio('9:16');
    setSplit(video.split || null);
    if (video.split) setCaptions(c => ({ ...c, positionY: video.split!.splitPct }));   // captions sit on the divider by default
    setFraming(prev => video.split ? { ...prev, mode: 'split-screen' } : (prev.mode === 'split-screen' ? { ...prev, mode: 'fit-blur' } : prev));
    setCurrentTime(0);
    setIsPlaying(false);

    // The project is only created when "Generate clips" is pressed (handleStartGeneration).
    setActiveProjectId(`draft-${Date.now()}`);

    setActiveView('studio');
    showToast(`Entering Clip settings: ${video.title}`);
  };

  const getProjectClips = (proj: ProjectItem): GeneratedClip[] => {
    if (proj.clips && proj.clips.length > 0) {
      return proj.clips.map(c => ({
        ...c,
        videoUrl: c.videoUrl || proj.sourceVideoUrl
      }));
    }
    const cleanName = proj.name || 'Video Highlights';
    const totalDur = proj.sourceDuration || 120;
    const seg1End = Math.min(25, totalDur * 0.35);
    const seg2Start = +(totalDur * 0.4).toFixed(1);
    const seg2End = Math.min(totalDur - 5, +(seg2Start + 22).toFixed(1));

    return [
      {
        id: `${proj.id}-clip-1`,
        sourceId: proj.id,
        title: `${cleanName.slice(0, 24).toUpperCase()} HIGHLIGHT 🔥`,
        hookText: `Watch what happened during ${cleanName}...`,
        startTime: 0,
        endTime: seg1End,
        duration: +(seg1End).toFixed(1),
        viralityScore: 97,
        reason: 'Instant opening hook captures immediate viewer attention within the first 3 seconds.',
        category: 'High Energy',
        thumbnailTime: 3,
        words: [
          { word: 'Watch', start: 0.2, end: 0.6, emoji: '👀' },
          { word: 'closely', start: 0.65, end: 1.1, emoji: '⚡' },
          { word: 'what', start: 1.15, end: 1.4 },
          { word: 'happened', start: 1.45, end: 1.9, emoji: '🤯' },
          { word: 'right', start: 2.0, end: 2.3 },
          { word: 'here', start: 2.35, end: 2.7, emoji: '🎯' }
        ]
      },
      {
        id: `${proj.id}-clip-2`,
        sourceId: proj.id,
        title: `KEY MOMENT IN ${cleanName.slice(0, 20).toUpperCase()} 💡`,
        hookText: `The turning point of ${cleanName}!`,
        startTime: seg2Start,
        endTime: seg2End,
        duration: +(seg2End - seg2Start).toFixed(1),
        viralityScore: 94,
        reason: 'Strong narrative contrast that creates anticipation and high watch-time completion.',
        category: 'Deep Insight',
        thumbnailTime: +(seg2Start + 2).toFixed(1),
        words: [
          { word: 'This', start: 0.2, end: 0.5 },
          { word: 'was', start: 0.55, end: 0.8 },
          { word: 'the', start: 0.85, end: 1.0 },
          { word: 'biggest', start: 1.05, end: 1.5, emoji: '🚀' },
          { word: 'breakthrough', start: 1.55, end: 2.2, emoji: '🔥' },
          { word: 'yet', start: 2.25, end: 2.7 }
        ]
      }
    ];
  };

  const activeProject = projects.find(p => p.id === activeProjectId) || projects[0];
  // ---- Script to Short: runs live in StoryStore, the project card follows along ----
  useEffect(() => {
    StoryStore.setProjectHook((id, patch) => setProjects(prev => prev.map(p => {
      if (p.id !== id) return p;
      const { result, ...rest } = patch;
      const next: ProjectItem = { ...p, ...rest, lastEdited: 'Just now' };
      if (result) {
        next.clipCount = 1; next.sourceDuration = result.duration || p.sourceDuration;
        if (result.thumbs?.[0]) next.thumbnail = fileUrl(result.thumbs[0]);
        next.story = { ...(p.story as any), video: result.video, outDir: result.outDir, thumbs: result.thumbs || [], platforms: result.platforms || null, duration: result.duration };
      }
      return next;
    })));
  }, []);
  useEffect(() => {
    CreativeStore.setProjectHook((id, patch) => setProjects(prev => prev.map(p => {
      if (p.id !== id) return p;
      const { result, ...rest } = patch;
      const next: ProjectItem = { ...p, ...rest, lastEdited: 'Just now' };
      if (result) {
        next.clipCount = 1; next.sourceDuration = result.duration || p.sourceDuration;
        next.creative = { ...(p.creative as any), video: result.video, outDir: result.outDir, result: { video: result.video, outDir: result.outDir, title: result.title, caption: result.caption, duration: result.duration, shots: result.shots } };
      }
      return next;
    })));
  }, []);
  // a Blocky / Explainer video becomes a normal project; one project runs at a time, the others wait their turn
  const launchCreative = (p: ProjectItem) => { if (p.creative) CreativeStore.start(p.id, p.creative as CreativeMeta, p.status === 'Paused' || p.status === 'Failed' ? p.progressPercent : 0); };
  const startCreative = (kind: 'blocky' | 'explainer', name: string, options: any, musicPath: string | null) => {
    const id = kind + '_' + Date.now();
    const busy = isBusy();
    const proj: ProjectItem = { id, name, sourceVideoName: name, sourceVideoUrl: '', thumbnail: '', diskSize: '', sourceDuration: 0, clipCount: 0, status: busy ? 'Queued' : 'Processing', currentStep: 1, progressPercent: busy ? 0 : 1, createdAt: 'today', lastEdited: 'Just now', framingMode: 'fill-crop', creative: { kind, options, musicPath } } as any;
    setProjects(prev => [proj, ...prev]);
    setActiveProjectId(id); setActiveView('creative_run');
    if (busy) setQueue(q => [...q, id]); else launchCreative(proj);
  };
  const resumeCreative = (p: ProjectItem) => {
    CreativeStore.forget(p.id);
    if (isBusy(p.id)) { setProjects(prev => prev.map(x => x.id === p.id ? { ...x, status: 'Queued' } : x)); setQueue(q => q.includes(p.id) ? q : [...q, p.id]); showToast('Waiting for the running project'); return; }
    setProjects(prev => prev.map(x => x.id === p.id ? { ...x, status: 'Processing' } : x));
    launchCreative(p);
  };
  const launchStory = (id: string, s: StoryStart) => StoryStore.start(id, { voicePath: s.voicePath, musicPath: s.musicPath, recordings: s.recordings, name: s.name, options: s.options });
  const startStory = (s: StoryStart) => {
    const id = 'story_' + Date.now();
    const proj: ProjectItem = { id, name: s.name, sourceVideoName: s.name, sourceVideoUrl: '', thumbnail: '', diskSize: '', sourceDuration: 0, clipCount: 0, status: 'Processing', currentStep: 1, progressPercent: 1, createdAt: 'today', lastEdited: 'Just now', framingMode: 'fill-crop', story: { voicePath: s.voicePath, musicPath: s.musicPath, recordings: s.recordings, options: s.options } };
    setProjects(prev => [proj, ...prev]);
    setActiveProjectId(id); setActiveView('story_run');
    launchStory(id, s);
  };
  const restartStory = (p: ProjectItem) => {
    if (!p.story) return;
    StoryStore.forget(p.id);
    setProjects(prev => prev.map(x => x.id === p.id ? { ...x, status: 'Processing', progressPercent: 1 } : x));
    launchStory(p.id, { name: p.name, voicePath: p.story.voicePath, musicPath: p.story.musicPath || null, recordings: p.story.recordings, options: p.story.options });
  };

  const handleOpenProject = (project: ProjectItem) => {
    const matched = SAMPLE_VIDEOS.find(s => s.url === project.sourceVideoUrl) || {
      id: project.id,
      title: project.name,
      url: project.sourceVideoUrl,
      duration: project.sourceDuration,
      thumbnail: project.thumbnail,
      type: 'preset' as const
    };
    setSelectedVideo(matched);
    setActiveProjectId(project.id);
    setActiveView('studio');
    showToast(`Opened project: ${project.name}`);
  };

  const requestDelete = (projectId: string) => {
    const p = projects.find(x => x.id === projectId);
    if (p) setPendingDelete(p);
  };

  const confirmDelete = async () => {
    const p = pendingDelete;
    setPendingDelete(null);
    if (!p) return;
    const wasRunning = p.status === 'Processing' && runKeys[p.id] !== undefined;
    if (wasRunning) {
      PipelineRunner.cancel();
      await new Promise(r => setTimeout(r, 800));   // let ffmpeg release its files
    }
    if (p.creative) CreativeStore.discard(p.id);
    try { await window.electronAPI?.discardCheckpoint?.({ id: p.id, name: p.name }); } catch { /* ignore */ }
    try {
      await window.electronAPI?.deleteProjectFiles?.({
        id: p.id,
        name: p.name,
        outputDir: p.outputDir,
        files: (p.clips || []).map(c => c.outputPath).filter(Boolean) as string[]
      });
    } catch { /* files may already be gone */ }
    setProjects(prev => prev.filter(x => x.id !== p.id));
    setQueue(q => q.filter(id => id !== p.id));
    setRunKeys(prev => { const n = { ...prev }; delete n[p.id]; return n; });
    delete settingsRef.current[p.id];
    showToast('Project deleted');
  };

  // Check that a speech model is installed before allowing generation
  const hasModel = async (): Promise<boolean> => {
    if (!window.electronAPI?.modelStatus) return true;   // browser preview: nothing to check
    const models = await SoftwareManager.syncModelStatus();
    return models.some(m => (m as any).kind !== 'aligner' && (m.status === 'downloaded' || m.status === 'active'));
  };
  // Pro features this project uses right now (used to stop a render when the trial is over and there is no Pro)
  const studioFootage = selectedVideo && !selectedVideo.split && !selectedVideo.shorts ? footageRectFor(framing, /9:16|vertical/.test(selectedVideo.originalAspect || '') ? 9 / 16 : 16 / 9) : null;
  const proUsage = (q: number = 0) => ({ autoReframe: !!framing.autoReframing, ai: (() => { try { const c = AiService.getConfig(); return !!c.enabled && Object.values(c.providers).some((p: any) => (p.keys || []).some((k: any) => k.status !== 'invalid')); } catch { return false; } })(), highRes: q > 1080, dynamicCaptions: isDynStyle(captions.style), split: !!selectedVideo?.split, customFormat: framing.mode === 'custom-scale', autoHook: !!branding.autoTitle?.enabled, fx: !!(grading as any).fx?.enabled });
  const requestGenerate = async () => {
    if (!(await hasModel())) { setModelDialogOpen(true); return; }
    if (LicenseService.blockIfLocked(proUsage())) return;
    setIsGenerateModalOpen(true);
  };
  useEffect(() => { AiService.refreshAll().catch(() => {}); const t = setInterval(() => AiService.refreshAll().catch(() => {}), 180000); return () => clearInterval(t); }, []);
  useEffect(() => { hasModel().then(ok => { if (!ok) setModelDialogOpen(true); }); }, []);

  const startRun = (id: string) => {
    setProjects(prev => prev.map(p => p.id === id ? { ...p, status: 'Processing', currentStep: 1, progressPercent: 0 } : p));
    setRunKeys(prev => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
  };
  const isBusy = (exceptId?: string) => projects.some(p => p.id !== exceptId && p.status === 'Processing' && (runKeys[p.id] !== undefined || !!p.creative || !!p.story));

  // When the running project ends (finished / failed / paused), start the next queued one automatically
  useEffect(() => {
    if (isBusy()) return;
    const nextId = queue.find(id => projects.some(p => p.id === id && p.status === 'Queued'));
    if (!nextId) return;
    setQueue(q => q.filter(id => id !== nextId));
    const np = projects.find(p => p.id === nextId);
    if (np?.creative) { setProjects(prev => prev.map(x => x.id === nextId ? { ...x, status: 'Processing' } : x)); launchCreative(np); } else startRun(nextId);
    showToast('Next queued project started');
  }, [projects, queue, runKeys]);

  const handleStartGeneration = (quality: number = 1080) => {
    setIsGenerateModalOpen(false);
    if (LicenseService.blockIfLocked(proUsage(quality))) return;

    const projTitle = (projectName.trim() || (selectedVideo ? selectedVideo.title : '')) || 'Untitled project';
    const existing = projects.find(p => p.id === activeProjectId);
    const id = existing ? existing.id : `proj-${Date.now()}`;

    settingsRef.current[id] = { framing, captions, grading, branding, canvasRatio: (selectedVideo?.shorts || selectedVideo?.split) ? '9:16' : canvasRatio, quality, clipLength, targetClipsCount, language, aiPrompt, split: selectedVideo?.split ? split : undefined };
    const busy = isBusy(id);

    if (!existing) {
      const newProj: ProjectItem = {
        id,
        name: projTitle,
        sourceVideoName: projTitle,
        sourceVideoUrl: selectedVideo?.url || '',
        sourceFilePath: selectedVideo?.filePath,
        shortsFiles: selectedVideo?.shorts,
        gaming: !!selectedVideo?.gaming,
        thumbnail: selectedVideo?.thumbnail || '',
        diskSize: '',
        sourceDuration: selectedVideo?.duration || 0,
        clipCount: 0,
        status: busy ? 'Queued' : 'Processing',
        currentStep: 1,
        progressPercent: 0,
        createdAt: 'today',
        lastEdited: 'Just now',
        framingMode: framing.mode
      };
      setProjects(prev => [newProj, ...prev]);
      setActiveProjectId(id);
    } else {
      setProjects(prev => prev.map(p => p.id === id ? { ...p, status: busy ? 'Queued' : 'Processing', currentStep: 1, progressPercent: 0 } : p));
    }

    { const snap = settingsRef.current[id]; setProjects(prev => prev.map(p => p.id === id ? { ...p, settings: snap } : p)); }
    if (busy) {
      setQueue(q => [...q.filter(x => x !== id), id]);
      showToast('Another project is processing. This one was added to the queue and will start automatically.');
      setActiveView('my_projects');
    } else {
      setRunKeys(prev => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
      setActiveView('progress');
      showToast('Processing started...');
    }
  };

  return (
    <div className="h-[100dvh] w-screen flex flex-col pt-[env(safe-area-inset-top)] pb-[calc(52px+env(safe-area-inset-bottom))] md:pb-0 md:pt-0 bg-[#07100c] text-neutral-100 font-sans overflow-hidden select-none">
      {/* Main body: sidebar + content */}
      <div className="flex-1 relative flex overflow-hidden">
        <Sidebar
          activeView={activeView}
          onSelectView={(view) => setActiveView(view)}
          projectsCount={projects.length}
          busy={queue.length > 0 || projects.some(p => p.status === 'Processing')}
          pro={lic.pro}
          proLabel={lic.forever ? 'Pro · forever' : lic.proDaysLeft != null ? `Pro · ${lic.proDaysLeft} day${lic.proDaysLeft === 1 ? '' : 's'} left` : 'Pro unlocked'}
          showBuy={PRO_ENFORCED}
          owner={!!lic.ownerPw}
          onBuyPro={() => LicenseService.openBuy()}
          onVersionTap={onVersionTap}
          onOpenCms={() => setCmsOpen(true)}
        />
        {PRO_ENFORCED && TRIAL_ENABLED && lic.loaded && !lic.pro && !lic.ownerPw && (
          <button type="button" onClick={() => LicenseService.openBuy()} title="Get Pro"
            className={`fixed top-[19px] right-[26px] max-md:right-2 max-md:top-2 z-[70] flex items-center gap-1.5 px-3 h-[34px] max-md:p-1.5 rounded-full border text-[11px] font-bold cursor-pointer ${lic.trial ? 'bg-[#bef264]/15 hover:bg-[#bef264]/25 border-[#bef264]/50 text-[#bef264]' : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-200'}`}>
            <Gem className="w-3 h-3" /><span className="max-md:hidden">{lic.trial ? `${lic.trialDaysLeft} day${lic.trialDaysLeft === 1 ? '' : 's'} left` : 'Trial ended · Get Pro'}</span>
          </button>
        )}
        {lic.ownerPw && (
          <button type="button" onClick={() => { LicenseService.setOwner(null); setCmsOpen(false); }} title="Leave owner access"
            className="fixed top-1.5 right-5 z-[70] flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-[10px] font-bold text-red-300 cursor-pointer">
            <X className="w-3 h-3" />Exit owner
          </button>
        )}

        {/* VIEW 1: HOME LANDING PAGE */}
        {activeView === 'home' && (
          <main className="flex-1 overflow-y-auto bg-[#030806] bg-[radial-gradient(900px_500px_at_85%_-5%,rgba(40,120,70,0.14),transparent_60%)]">
            <div className="flex flex-col min-[1500px]:flex-row gap-5 px-3 md:px-5 pt-12 min-[1500px]:pt-3.5 pb-3.5 max-w-[1700px] mx-auto">
              <div className="flex-1 min-w-0">
                <LandingStartPage
                  aiBoostKeys={(() => { try { const c = AiService.getConfig(); return c.enabled ? Object.values(c.providers || {}).reduce((t: number, p: any) => t + (p.keys || []).filter((k: any) => k.status !== 'invalid').length, 0) : 0; } catch { return 0; } })()}
                  onOpenSettings={() => setActiveView('settings')}
                  selectedVideo={selectedVideo}
                  onSelectVideo={(video) => setSelectedVideo(video)}
                  onVideoSelectedAndContinue={handleProceedToStudio}
                  onOpenStory={() => setActiveView('story')}
                  onOpenBlocky={() => setActiveView('blocky')}
                  onOpenExplainer={() => setActiveView('explainer')}
                  onOpenMarketer={() => setActiveView('marketer')}
                />
                <RecentProjects
                  projects={projects}
                  onOpen={(p) => { setActiveProjectId(p.id); setActiveView(p.creative ? (p.status === 'Finished' ? 'creative_result' : 'creative_run') : p.story ? 'story_run' : p.status === 'Finished' ? 'clips' : 'progress'); }}
                  onViewAll={() => setActiveView('my_projects')}
                />
                <TipCard />
              </div>
              <HomeAside aiBoostKeys={(() => { try { const c = AiService.getConfig(); return c.enabled ? Object.values(c.providers || {}).reduce((t: number, p: any) => t + (p.keys || []).filter((k: any) => k.status !== 'invalid').length, 0) : 0; } catch { return 0; } })()} showPro={PRO_ENFORCED && !lic.pro} onBuyPro={() => LicenseService.openBuy()} projects={projects} onNew={() => document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' })} onSettings={() => setActiveView('settings')} />
            </div>
          </main>
        )}

        <BlockyStudio onCreate={(n, o, m) => startCreative('blocky', n, o, m)} visible={activeView === 'blocky'} onBack={() => setActiveView('home')} onSettings={() => setActiveView('settings')} />

        <ExplainerStudio onCreate={(n, o) => startCreative('explainer', n, o, null)} visible={activeView === 'explainer'} onBack={() => setActiveView('home')} onSettings={() => setActiveView('settings')} />
        <MarketerStudio visible={activeView === 'marketer'} onBack={() => setActiveView('home')} onSettings={() => setActiveView('settings')} />
        {activeView === 'story' && <StoryStudio onBack={() => setActiveView('home')} onSettings={() => setActiveView('settings')} onStart={startStory} />}
        {(activeView === 'creative_run' || activeView === 'creative_result') && activeProject?.creative && <CreativeRun key={activeProject.id + activeView} project={activeProject} mode={activeView === 'creative_result' ? 'result' : 'progress'} onBack={() => setActiveView('my_projects')} onResume={() => resumeCreative(activeProject)} onShowResult={() => setActiveView('creative_result')} onShowProgress={() => setActiveView('creative_run')} />}
        {activeView === 'story_run' && activeProject?.story && <StoryRun key={activeProject.id} project={activeProject} onBack={() => setActiveView('my_projects')} onRestart={() => restartStory(activeProject)} />}

        {/* VIEW 2: MY PROJECTS */}
        {activeView === 'my_projects' && (
          <main className="flex-1 flex flex-col overflow-y-auto" style={FOREST_BG}>
            <MyProjectsView
              projects={projects}
              onOpenClips={(proj) => {
                setActiveProjectId(proj.id);
                setActiveView(proj.creative ? 'creative_result' : proj.story ? 'story_run' : 'clips');
              }}
              onOpenProgress={(proj) => {
                setActiveProjectId(proj.id);
                setActiveView(proj.creative ? 'creative_run' : proj.story ? 'story_run' : 'progress');
              }}
              onDeleteProject={requestDelete}
              onNewProject={() => setActiveView('home')}
            />
          </main>
        )}

        {/* VIEW 5: GENERATION PROGRESS (Matching screenshots 1 & 2) */}
        {/* Background runners: stay mounted (hidden) so processing continues while you browse other screens */}
        {Object.keys(runKeys).map(id => {
          const p = projects.find(x => x.id === id);
          if (!p) return null;
          const visible = activeView === 'progress' && activeProjectId === id;
          return (
            <main key={`${id}:${runKeys[id]}`} className={`${visible ? 'flex' : 'hidden'} flex-1 flex-col overflow-hidden`}>
              <GenerationProgressView
                project={p}
                onBack={() => setActiveView('my_projects')}
                onViewClips={() => { setActiveProjectId(id); setActiveView('clips'); }}
                onNewProject={() => setActiveView('home')}
                onUpdateProject={(updated) => setProjects(prev => prev.map(x => x.id === updated.id ? updated : x))}
                settingsKnown={!!(settingsRef.current[id] || p.settings)}
                {...(settingsRef.current[id] || p.settings || {})}
              />
            </main>
          );
        })}

        {/* Edit pipeline of this project (hook / caption changes applied to finished clips) */}
        {activeView === 'progress' && activeProject && editJob && editJob.projectId === activeProject.id && (
          <main className="flex-1 flex flex-col overflow-hidden">
            <EditJobView job={editJob} name={activeProject.name}
              onPause={() => { window.electronAPI?.editBatchPause?.(); setEditJob(j => j && { ...j, paused: true }); }}
              onResume={() => { window.electronAPI?.editBatchResume?.(); setEditJob(j => j && { ...j, paused: false }); }}
              onCancel={() => { window.electronAPI?.editBatchCancel?.(); setEditJob(null); setActiveView('clips'); showToast('Edit pipeline cancelled'); }}
              onViewClips={() => { setActiveView('clips'); if (editJob.status !== 'running') setEditJob(null); }}
              onBack={() => setActiveView('my_projects')} />
          </main>
        )}

        {/* Queued project: waiting screen */}
        {activeView === 'progress' && activeProject && activeProject.status === 'Queued' && (
          <main className="flex-1 flex flex-col items-center justify-center text-center space-y-3">
            <div className="text-lg font-bold text-white">Waiting in queue</div>
            <p className="text-xs text-neutral-400 max-w-sm">
              ClipForge processes one project at a time to keep your computer responsive. This project will start automatically when the current one finishes.
            </p>
            <button type="button" onClick={() => setActiveView('my_projects')} className="px-4 py-2 rounded-xl bg-[#111e18] hover:bg-[#192c23] text-neutral-200 font-bold text-xs border border-[#1d3228] cursor-pointer">
              Back to Projects
            </button>
          </main>
        )}

        {activeView === 'progress' && activeProject && !(editJob && editJob.projectId === activeProject.id) && runKeys[activeProject.id] === undefined && activeProject.status !== 'Queued' && (
          <main className="flex-1 flex flex-col overflow-hidden">
            <GenerationProgressView
              project={activeProject}
              onBack={() => setActiveView('my_projects')}
              onViewClips={() => setActiveView('clips')}
              onNewProject={() => setActiveView('home')}
              onUpdateProject={(updated) => {
                setProjects(prev => prev.map(p => p.id === updated.id ? updated : p));
              }}
              framing={framing}
              captions={captions}
              grading={grading}
              branding={branding}
              canvasRatio={canvasRatio}
              clipLength={clipLength}
              targetClipsCount={targetClipsCount}
              language={language}
              aiPrompt={aiPrompt}
              settingsKnown={!!(settingsRef.current[activeProject.id] || activeProject.settings)}
              {...(settingsRef.current[activeProject.id] || activeProject.settings || {})}
            />
          </main>
        )}

        {/* VIEW 6: DEDICATED CLIPS LIBRARY */}
        {activeView === 'clips' && activeProject && (
          <main className="flex-1 flex flex-col overflow-hidden">
            <ClipsLibrary
              clips={getProjectClips(activeProject)}
              projectName={activeProject.name}
              projectId={activeProject.id}
              sourceVideoUrl={activeProject.sourceVideoUrl || selectedVideo?.url}
              onBack={() => setActiveView('my_projects')}
              editLock={editBusy() ? { mine: editJob!.projectId === activeProject.id, pct: editJobPct(editJob!), paused: editJob!.paused } : null}
              onViewEditProgress={() => setActiveView('progress')}
              onSelectClipToEdit={(clip) => {
                if (editBusy()) { showToast(editJob!.projectId === activeProject.id ? 'An edit pipeline is in progress for this project. Cancel it first (or wait until it finishes).' : 'An edit pipeline of another project is in progress. Cancel it first (or wait until it finishes).'); return; }
                if (!activeProject.outputDir || !clip.outputPath) { showToast('This clip cannot be edited (no rendered file).'); return; }
                setEditClipId(clip.id);
              }}
              onDeleteClip={(clipId) => {
                const gone = getProjectClips(activeProject).find(c => c.id === clipId);
                if (gone?.outputPath) window.electronAPI?.deleteClipFile?.({ outputPath: gone.outputPath, outputDir: activeProject.outputDir });   // also remove the file from the clips folder
                setProjects(prev => prev.map(p => {
                  if (p.id === activeProject.id) {
                    const currentClips = getProjectClips(p);
                    const filtered = currentClips.filter(c => c.id !== clipId);
                    return { ...p, clips: filtered, clipCount: filtered.length };
                  }
                  return p;
                }));
                showToast('Clip deleted');
              }}
              canvasRatio={canvasRatio}
              framing={framing}
              captions={captions}
              grading={grading}
              branding={branding}
            />
          
            {editClipId && activeProject && (() => {
              // a clip keeps its engine number (clip_NN.mp4) even after other clips were deleted, so never use the position in the list
              const engIdx = (c: any) => { const m = /-clip-(\d+)$/.exec(String(c.id)); return m ? parseInt(m[1], 10) - 1 : -1; };
              const cl = getProjectClips(activeProject); const k = cl.findIndex(c => c.id === editClipId); if (k < 0) return null;
              return <ClipEditor key={editClipId} clip={cl[k]} index={engIdx(cl[k])} outDir={activeProject.outputDir || ''} total={cl.length} allIdx={cl.map(engIdx).filter(n => n >= 0)} fallback={{ captions, branding, grading, framing }}
                onClose={() => setEditClipId(null)}
                onStart={(items, labels) => startEditJob(activeProject.id, activeProject.outputDir || '', items, labels)}
                onSaved={(i, r) => { const v = '?v=' + Date.now(); setProjects(prev => prev.map(p => p.id !== activeProject.id ? p : { ...p, clips: getProjectClips(p).map(c => engIdx(c) !== i ? c : { ...c, outputPath: r.outputPath, thumbnailUrl: r.thumbnailUrl || c.thumbnailUrl, videoUrl: (c.videoUrl || '').split('?')[0] + v }) })); }} />;
            })()}
          </main>
        )}

        {/* VIEW 3: SETTINGS */}
        {activeView === 'settings' && (
          <main className="flex-1 flex flex-col overflow-y-auto bg-[#030806]" style={FOREST_BG}>
            <SettingsView />
          </main>
        )}

        {/* VIEW 4: STUDIO WORKSTATION (SINGLE UNIFIED SCROLL CONTAINER AS REQUESTED!) */}
        {activeView === 'studio' && selectedVideo && (
          <main className="flex-1 flex flex-col overflow-hidden" style={FOREST_BG}>
            
            {/* Studio Header (floating) */}
            <StudioHeader
              videoTitle={selectedVideo.title}
              onBack={() => setActiveView('home')}
              activeTab={activeStudioTab}
              onSelectTab={setActiveStudioTab}
            />

            {selectedVideo.gaming && (() => {
              let hasKey = false;
              try { const c = AiService.getConfig(); hasKey = !!c.enabled && Object.entries(c.providers).some(([id, p]: [string, any]) => /gemini/i.test(id) && (p.keys || []).some((k: any) => k.status !== 'invalid')); } catch {}
              return (
                <div className={`mx-3 md:mx-8 mt-2 px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${hasKey ? 'bg-[#0e1b15] border-[#2c4439] text-[#bef264]' : 'bg-[#2a1a0c] border-[#a8611f] text-[#ffb866]'}`}>
                  <span>{hasKey ? 'Gaming clips use your Gemini key to look at the video frames and pick the best moments.' : 'Gaming clips need a Gemini key. Add one in Settings, otherwise the moments and titles will be basic.'}</span>
                </div>
              );
            })()}
            {/* SINGLE UNIFIED SCROLL CONTAINER (Both settings & mobile preview scroll together!) */}
            <div className="flex-1 overflow-y-auto px-3 md:px-8 py-4">
              <div className="flex flex-col lg:flex-row items-start justify-between gap-8 max-w-6xl mx-auto pb-16">
                
                {/* Left Column: Tab Settings */}
                <div className="flex-1 min-w-0 w-full">
                  {activeStudioTab === 'format' && (
                    <FormatTab
                      shortsMode={!!selectedVideo.shorts}
                      gaming={!!selectedVideo.gaming}
                      split={split}
                      onSplitChange={setSplit}
                      canvasRatio={canvasRatio}
                      onCanvasRatioChange={setCanvasRatio}
                      framing={framing}
                      onFramingChange={setFraming}
                      clipLength={clipLength}
                      onClipLengthChange={setClipLength}
                      clipsCount={targetClipsCount}
                      onClipsCountChange={setTargetClipsCount}
                      language={language}
                      onLanguageChange={setLanguage}
                      aiPrompt={aiPrompt}
                      onAiPromptChange={setAiPrompt}
                    />
                  )}

                  {activeStudioTab === 'captions' && (
                    <CaptionsTab
                      captions={captions}
                      onCaptionsChange={setCaptions}
                    />
                  )}

                  {activeStudioTab === 'grade' && (
                    <VideoGradeTab
                      grading={grading}
                      onGradingChange={setGrading}
                      framing={framing}
                      onFramingChange={setFraming}
                    />
                  )}

                  {activeStudioTab === 'branding' && (
                    <BrandingTab
                      branding={branding}
                      onBrandingChange={setBranding}
                      clipTitle={selectedVideo.title}
                      footageRect={studioFootage}
                      previewVideo={selectedVideo.url}
                    />
                  )}
                </div>

                {/* Right Column: Phone Mockup (Merged into the same scroll flow!) */}
                <div className="shrink-0 w-full lg:w-[300px] flex flex-col items-center sticky top-2">
                  <div className="w-full mb-3">
                    <label className="block text-[10px] font-mono uppercase tracking-widest text-neutral-500 mb-1">Project name</label>
                    <input type="text" value={projectName} maxLength={80} onChange={(e) => setProjectName(e.target.value)} placeholder={selectedVideo.title}
                      className="w-full px-3 py-2 rounded-lg bg-[#0a130f] border border-[#1d3228] focus:border-[#3f9a5a] outline-none text-xs text-white placeholder:text-neutral-500" />
                  </div>
                  {heavyToast && <div className="fixed bottom-6 right-6 z-[300] max-w-sm px-4 py-3 rounded-xl bg-[#0f1f17] border border-[#2a5a3a] shadow-2xl text-[12px] text-neutral-200 leading-snug">
                    <div className="font-bold text-brand-300 mb-1">Preview shows a short part</div>
                    <div>This video is heavy or in a format the preview cannot play in full, so the preview shows only a short part of it. Your clips are still cut from the full video.</div>
                    <button type="button" onClick={() => setHeavyToast(false)} className="mt-2 px-3 py-1 rounded-md bg-[#a3e635] text-black font-bold cursor-pointer">OK</button>
                  </div>}
                  {selectedVideo.previewSample && !selectedVideo.previewPending && <div className="w-full mb-3 px-3 py-2 rounded-lg bg-[#16271f] border border-[#2a5a3a] text-[11px] leading-snug text-brand-300">
                    <div>Preview part: the preview shows only {mmss(selectedVideo.previewSample.start)}–{mmss(selectedVideo.previewSample.start + selectedVideo.previewSample.len)} of {mmss(selectedVideo.previewSample.dur)}. Your clips are cut from the full video.</div>
                    <div className="flex items-center gap-2 mt-2">
                      <input type="range" min={0} max={95} step={5} value={partPct} onChange={e => setPartPct(+e.target.value)} className="flex-1 accent-[#a3e635]" disabled={partBusy} aria-label="Preview part" />
                      <button type="button" onClick={changePreviewPart} disabled={partBusy} className="px-2 py-1 rounded-md bg-[#2a5a3a] text-white font-bold cursor-pointer disabled:opacity-50">{partBusy ? 'Making…' : 'Show this part'}</button>
                    </div>
                  </div>}
                  {selectedVideo.previewPending && <div className="w-full mb-3 px-3 py-2 rounded-lg bg-[#16271f] border border-[#2a5a3a] text-[11px] leading-snug text-brand-300">Making a small preview copy of this video. The preview picture appears when it is ready. Your clips are always cut from the original file.</div>}
                  <PhonePreview
                    videoUrl={selectedVideo.url}
                    poster={selectedVideo.thumbnail}
                    onFirstFrame={(u) => { frameOkUrl.current = u; }}
                    canvasRatio={canvasRatio}
                    framing={framing}
                    captions={captions}
                    grading={grading}
                    branding={branding}
                    words={DEFAULT_TRANSCRIPT_SEGMENTS}
                    currentTime={currentTime}
                    duration={duration}
                    isPlaying={isPlaying}
                    onTimeUpdate={setCurrentTime}
                    onDurationChange={setDuration}
                    onTogglePlay={() => setIsPlaying(!isPlaying)}
                    safeZone={safeZone}
                    onSafeZoneChange={setSafeZone}
                    onPanChange={(newPan) => setFraming(prev => ({ ...prev, panX: newPan }))}
                    onFramingChange={setFraming}
                    onCaptionsChange={setCaptions}
                    onBrandingChange={setBranding}
                    clipTitle={selectedVideo.title}
                    footageRect={studioFootage}
                    split={split}
                    onSplitChange={setSplit}
                  />
                </div>
              </div>
            </div>

            {/* Pinned Bottom Bar: Generate clips */}
            <div className="h-14 bg-[#09100d] border-t border-[#111e18] px-8 flex items-center justify-between shrink-0 select-none">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => requestGenerate()}
                  className="px-6 py-2 rounded-xl bg-[#bef264] hover:bg-[#a3e635] text-black font-extrabold text-xs shadow-md shadow-[#3f9a5a]/20 transition-all active:scale-95 cursor-pointer"
                >
                  Generate clips
                </button>

                <div className="text-xs text-neutral-400 font-mono">
                  <span>{(window as any).electronAPI?.isMobile ? 'on this phone, about ' : 'on this computer, about '}</span>
                  <span className="text-white font-bold">82–188 min </span>
                  <span>estimate</span>
                </div>
              </div>
            </div>
          </main>
        )}
      </div>

      {/* 3. Bottom Status Bar */}
      <StatusBar />

      {/* Generate Resolution Modal */}
      <GenerateModal
        isOpen={isGenerateModalOpen}
        onClose={() => setIsGenerateModalOpen(false)}
        onStartGeneration={handleStartGeneration}
        canvasRatio={canvasRatio}
        filePath={selectedVideo?.filePath}
        shortsPath={selectedVideo?.shorts?.[0]?.path}
        shortsPaths={selectedVideo?.shorts?.map(x => x.path).filter(Boolean) as string[] | undefined}
        extraPaths={selectedVideo?.split?.secondPath ? [selectedVideo.split.secondPath] : undefined}
        mainDims={selectedVideo?.split?.mainDims}
      />

      {lic.buyOpen && !lic.pro && <BuyProModal onClose={() => LicenseService.closeBuy()} />}
      {lic.blocked && <ProBlockedModal features={lic.blocked} onClose={() => LicenseService.closeBlocked()} />}
      {ownerLoginOpen && <OwnerLogin onClose={() => setOwnerLoginOpen(false)} onOk={() => { setOwnerLoginOpen(false); showToast('Owner access on'); }} />}
      {cmsOpen && lic.ownerPw && <OwnerPanel onClose={() => setCmsOpen(false)} />}
      <ConfirmDialog
        open={!!pendingDelete}
        danger
        title="Delete this project?"
        message={<>
          <p><span className="text-neutral-200 font-semibold break-all">{pendingDelete?.name}</span> will be permanently deleted, together with all of its generated clips and their files on disk.</p>
          <p className="mt-1.5">Your original video file will not be touched. This cannot be undone.</p>
        </>}
        confirmLabel="Yes, delete"
        cancelLabel="Cancel"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
      <ModelRequiredDialog
        open={modelDialogOpen}
        onClose={() => setModelDialogOpen(false)}
        onOpenSettings={() => { setModelDialogOpen(false); setActiveView('settings'); }}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-10 right-6 z-50 bg-[#111e18] border border-[#3f9a5a]/60 text-white text-xs px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2">
          <Check className="w-4 h-4 text-[#8fd0a4]" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
