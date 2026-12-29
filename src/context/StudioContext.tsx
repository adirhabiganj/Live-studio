import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { audioEngine } from '../engine/audioEngine';
import { mediaRegistry } from '../engine/mediaRegistry';
import {
  renderProgramWithTransition,
  renderSceneToCanvas,
  type TransitionState,
} from '../engine/videoCompositor';
import { TRANSLATIONS } from '../i18n/translations';
import type {
  AudioChannelState,
  BroadcastHistoryEntry,
  BroadcastPlatformConfig,
  GraphicOverlay,
  LocalRecording,
  MediaSourceItem,
  MultiviewMode,
  MultiviewPreset,
  MultiviewTileLayout,
  NavSection,
  PairingInviteRecord,
  RemoteDevice,
  RemoteDeviceTelemetry,
  SavedMultiviewLayout,
  Scene,
  SceneItemTransform,
  ServerHealthInfo,
  SourceKind,
  StudioSettings,
  TransitionType,
} from '../types/studio';

const DEFAULT_SETTINGS: StudioSettings = {
  language: 'en',
  projectName: 'Live Production 01',
  outputResolution: '1080p',
  outputFps: 30,
  videoBitrateKbps: 4500,
  audioBitrateKbps: 128,
  encoderPreference: 'auto',
  recordingFormat: 'video/webm;codecs=vp9,opus',
  recordingQuality: 'high',
  recordingFolderLabel: 'Browser Downloads / Local Studio',
  separateAudioTracks: false,
  quickTakeEnabled: false,
  confirmBeforeStopStream: true,
  shortcuts: {
    take: 'Space',
    cut: 'KeyC',
    toggleRecord: 'KeyR',
    toggleStream: 'KeyL',
    toggleMultiview: 'KeyM',
    muteMaster: 'KeyU',
  },
};

const DEFAULT_SCENES: Scene[] = [
  {
    id: 'scene-main',
    name: 'Main Camera',
    backgroundColor: '#070A10',
    transitionType: 'dissolve',
    transitionDurationMs: 450,
    items: [],
  },
  {
    id: 'scene-news',
    name: 'News Presenter',
    backgroundColor: '#0A0F1A',
    transitionType: 'fade',
    transitionDurationMs: 500,
    items: [],
  },
  {
    id: 'scene-interview',
    name: 'Two-Person Split Screen',
    backgroundColor: '#0B1018',
    transitionType: 'dissolve',
    transitionDurationMs: 400,
    items: [],
  },
  {
    id: 'scene-fourcam',
    name: 'Four-Camera View',
    backgroundColor: '#07090F',
    transitionType: 'cut',
    transitionDurationMs: 250,
    items: [],
  },
  {
    id: 'scene-breaking',
    name: 'Breaking News',
    backgroundColor: '#12080D',
    transitionType: 'stinger',
    transitionDurationMs: 650,
    items: [],
  },
  {
    id: 'scene-screen',
    name: 'Screen Presentation',
    backgroundColor: '#080C14',
    transitionType: 'dissolve',
    transitionDurationMs: 400,
    items: [],
  },
];

const DEFAULT_GRAPHICS: GraphicOverlay[] = [
  {
    id: 'gfx-logo',
    name: 'Channel Logo',
    kind: 'channel_logo',
    visible: false,
    title: 'LIVE STUDIO',
    accentColor: '#E11D48',
    bgColor: 'rgba(11, 14, 20, 0.88)',
    textColor: '#F8FAFC',
    x: 84,
    y: 4,
    width: 13,
    height: 7,
    fontSize: 18,
    opacity: 0.95,
    animation: 'fade',
    isTemplate: true,
  },
  {
    id: 'gfx-lower3',
    name: 'Presenter Lower Third',
    kind: 'lower_third',
    visible: false,
    title: 'Anchor Desk · Live Studio',
    subtitle: 'Senior Broadcast Correspondent',
    accentColor: '#3B82F6',
    bgColor: 'rgba(15, 23, 42, 0.92)',
    textColor: '#F8FAFC',
    x: 4,
    y: 77,
    width: 44,
    height: 11,
    fontSize: 22,
    opacity: 1,
    animation: 'slide',
    isTemplate: true,
  },
  {
    id: 'gfx-breaking',
    name: 'Breaking News Banner',
    kind: 'breaking_news',
    visible: false,
    title: 'BREAKING NEWS',
    subtitle: 'Live remote field report connected from Dhaka to Habiganj studio',
    accentColor: '#E11D48',
    bgColor: 'rgba(11, 14, 20, 0.94)',
    textColor: '#FFFFFF',
    x: 4,
    y: 74,
    width: 92,
    height: 14,
    fontSize: 24,
    opacity: 1,
    animation: 'slide',
    isTemplate: true,
  },
  {
    id: 'gfx-ticker',
    name: 'Scrolling News Ticker',
    kind: 'news_ticker',
    visible: false,
    title: 'LATEST',
    tickerText:
      'Windows Live Studio · Multi-camera live production · Remote Android cameras connected via encrypted WebRTC · Simultaneous YouTube & Facebook Live broadcasting',
    accentColor: '#E11D48',
    bgColor: 'rgba(11, 14, 20, 0.94)',
    textColor: '#F1F5F9',
    x: 0,
    y: 92,
    width: 100,
    height: 8,
    fontSize: 18,
    opacity: 1,
    animation: 'none',
    isTemplate: true,
  },
  {
    id: 'gfx-clock',
    name: 'Date & Time',
    kind: 'date_time',
    visible: false,
    title: 'Clock',
    accentColor: '#3B82F6',
    bgColor: 'rgba(11, 14, 20, 0.85)',
    textColor: '#E2E8F0',
    x: 3,
    y: 4,
    width: 19,
    height: 6,
    fontSize: 15,
    opacity: 0.95,
    animation: 'fade',
    isTemplate: true,
  },
  {
    id: 'gfx-location',
    name: 'Location Tag',
    kind: 'location',
    visible: false,
    title: 'DHAKA · REMOTE LIVE',
    subtitle: 'FIELD UNIT 01',
    accentColor: '#10B981',
    bgColor: 'rgba(15, 23, 42, 0.88)',
    textColor: '#F8FAFC',
    x: 3,
    y: 12,
    width: 24,
    height: 6,
    fontSize: 14,
    opacity: 0.95,
    animation: 'fade',
    isTemplate: true,
  },
];

const DEFAULT_PLATFORMS: BroadcastPlatformConfig[] = [
  {
    id: 'youtube',
    enabled: false,
    oauthConnected: false,
    destinations: [],
    title: 'Live Studio Broadcast',
    description: 'Produced with Windows Live Studio',
    rtmpUrl: 'rtmp://a.rtmp.youtube.com/live2',
    streamKey: '',
    status: 'idle',
    bytesSent: 0,
  },
  {
    id: 'facebook',
    enabled: false,
    oauthConnected: false,
    destinations: [],
    title: 'Live Studio Broadcast',
    description: 'Produced with Windows Live Studio',
    rtmpUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
    streamKey: '',
    status: 'idle',
    bytesSent: 0,
  },
];

function getResolutionDims(res: StudioSettings['outputResolution']): { w: number; h: number } {
  switch (res) {
    case '720p':
      return { w: 1280, h: 720 };
    case '1440p':
      return { w: 2560, h: 1440 };
    case '4k':
      return { w: 3840, h: 2160 };
    case '1080p':
    default:
      return { w: 1920, h: 1080 };
  }
}

export interface PendingRemoteRequest {
  deviceId: string;
  name: string;
  role: 'mobile' | 'guest';
  requestedAt: number;
}

interface StudioContextValue {
  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  studioSubMode: 'studio' | 'multiview';
  setStudioSubMode: (mode: 'studio' | 'multiview') => void;
  t: (typeof TRANSLATIONS)['en'];

  // Settings & Project
  settings: StudioSettings;
  updateSettings: (patch: Partial<StudioSettings>) => void;
  serverHealth: ServerHealthInfo;
  signalingConnected: boolean;
  saveProjectToServer: () => Promise<void>;
  exportProjectJson: () => void;
  importProjectJson: (file: File) => Promise<void>;
  resetNewProject: () => void;
  lastSavedAt: number | null;
  toastMessage: { text: string; tone: 'info' | 'error' | 'success' } | null;
  showToast: (text: string, tone?: 'info' | 'error' | 'success') => void;

  // Sources
  sources: MediaSourceItem[];
  selectedSourceId: string | null;
  setSelectedSourceId: (id: string | null) => void;
  addCameraSource: (kind: SourceKind, label?: string, deviceId?: string) => Promise<MediaSourceItem | null>;
  addScreenCaptureSource: (kind?: 'display_capture' | 'window_capture') => Promise<MediaSourceItem | null>;
  addFileSource: (file: File, kind: 'video_file' | 'image_file' | 'audio_file') => Promise<MediaSourceItem | null>;
  addNetworkOrBrowserSource: (params: {
    name: string;
    kind: 'browser_source' | 'rtmp_source' | 'srt_source' | 'webrtc_source';
    url: string;
  }) => MediaSourceItem;
  addAudioDeviceSource: (kind: SourceKind, label?: string, deviceId?: string) => Promise<MediaSourceItem | null>;
  updateSource: (id: string, patch: Partial<MediaSourceItem>) => void;
  duplicateSource: (id: string) => void;
  removeSource: (id: string) => void;
  reconnectSource: (id: string) => Promise<void>;

  // Scenes & Preview/Program
  scenes: Scene[];
  previewSceneId: string;
  programSceneId: string;
  setPreviewSceneId: (id: string) => void;
  selectedSceneItemId: string | null;
  setSelectedSceneItemId: (id: string | null) => void;
  transitionType: TransitionType;
  setTransitionType: (t: TransitionType) => void;
  transitionDurationMs: number;
  setTransitionDurationMs: (ms: number) => void;
  triggerTake: (overrideType?: TransitionType, targetSceneId?: string) => void;
  sendSourceToPreview: (sourceId: string) => void;
  quickTakeSource: (sourceId: string) => void;
  createScene: (name: string) => Scene;
  renameScene: (id: string, name: string) => void;
  duplicateScene: (id: string) => void;
  deleteScene: (id: string) => void;
  updateScene: (id: string, patch: Partial<Scene>) => void;
  addSourceToScene: (sceneId: string, sourceId: string) => void;
  addGraphicToScene: (sceneId: string, graphicId: string) => void;
  updateSceneItem: (sceneId: string, itemId: string, patch: Partial<SceneItemTransform>) => void;
  removeSceneItem: (sceneId: string, itemId: string) => void;
  reorderSceneItem: (sceneId: string, itemId: string, direction: 'up' | 'down') => void;
  applySplitScreenLayout: (sceneId: string, sourceIds: string[]) => void;

  // Compositor Canvas Refs (mounted in Studio or hidden offscreen so Program always runs)
  registerPreviewCanvas: (el: HTMLCanvasElement | null) => void;
  registerProgramCanvas: (el: HTMLCanvasElement | null) => void;
  openPopoutProgramMonitor: () => void;

  // Graphics
  graphics: GraphicOverlay[];
  addGraphic: (gfx: Omit<GraphicOverlay, 'id'>) => GraphicOverlay;
  updateGraphic: (id: string, patch: Partial<GraphicOverlay>) => void;
  deleteGraphic: (id: string) => void;

  // Audio Mixer
  audioChannels: AudioChannelState[];
  audioLevels: { channels: Record<string, number>; master: number };
  masterVolume: number;
  masterMuted: boolean;
  setMasterVolume: (v: number) => void;
  setMasterMuted: (m: boolean) => void;
  updateAudioChannel: (id: string, patch: Partial<AudioChannelState>) => void;

  // Multiview
  multiviewMode: MultiviewMode;
  setMultiviewMode: (m: MultiviewMode) => void;
  multiviewPreset: MultiviewPreset;
  setMultiviewPreset: (p: MultiviewPreset) => void;
  multiviewTiles: MultiviewTileLayout[];
  updateMultiviewTile: (sourceId: string, patch: Partial<MultiviewTileLayout>) => void;
  reorderMultiviewTiles: (fromSourceId: string, toSourceId: string) => void;
  savedMultiviewLayouts: SavedMultiviewLayout[];
  saveCurrentMultiviewLayout: (name: string) => void;
  restoreMultiviewLayout: (layoutId: string) => void;
  deleteMultiviewLayout: (layoutId: string) => void;

  // Remote Devices & Guests & Intercom
  invites: PairingInviteRecord[];
  remoteDevices: RemoteDevice[];
  pendingRequests: PendingRemoteRequest[];
  generateInvite: (role: 'mobile' | 'guest', label: string, expiryMinutes: number) => Promise<{ invite: PairingInviteRecord; inviteUrl: string } | null>;
  deleteInvite: (id: string) => Promise<void>;
  approveDevice: (deviceId: string) => Promise<void>;
  rejectDevice: (deviceId: string) => Promise<void>;
  revokeDevice: (deviceId: string) => Promise<void>;
  renameDevice: (deviceId: string, name: string) => Promise<void>;
  updateDevicePermissions: (deviceId: string, perms: Partial<RemoteDevice['permissions']>) => Promise<void>;
  deleteDevice: (deviceId: string) => Promise<void>;
  sendRemoteCommand: (deviceId: string, command: string, value?: unknown) => void;
  intercomActiveTargets: Record<string, boolean>;
  intercomVolume: Record<string, number>;
  toggleIntercom: (deviceId: string) => Promise<void>;
  setIntercomDeviceVolume: (deviceId: string, vol: number) => void;

  // Broadcasting & Recording & History
  platforms: BroadcastPlatformConfig[];
  updatePlatform: (id: 'youtube' | 'facebook', patch: Partial<BroadcastPlatformConfig>) => void;
  refreshOAuthStatus: () => Promise<void>;
  isStreaming: boolean;
  streamStartedAt: number | null;
  startStreaming: () => Promise<void>;
  stopStreaming: (specificPlatformId?: 'youtube' | 'facebook') => Promise<void>;

  recordingState: 'idle' | 'recording' | 'paused';
  recordingStartedAt: number | null;
  recordingElapsedSec: number;
  startRecording: () => void;
  pauseRecording: () => void;
  resumeRecording: () => void;
  stopRecording: () => void;
  recordings: LocalRecording[];
  deleteRecording: (id: string) => void;

  history: BroadcastHistoryEntry[];
  deleteHistoryEntry: (id: string) => Promise<void>;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeNav, setActiveNav] = useState<NavSection>('studio');
  const [studioSubMode, setStudioSubMode] = useState<'studio' | 'multiview'>('studio');

  const [settings, setSettings] = useState<StudioSettings>(() => {
    try {
      const saved = localStorage.getItem('wls_settings_v1');
      if (saved) return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    } catch {}
    return DEFAULT_SETTINGS;
  });

  const [serverHealth, setServerHealth] = useState<ServerHealthInfo>({
    ok: false,
    appUrl: window.location.origin,
    ffmpegAvailable: false,
    youtubeOAuthConfigured: false,
    facebookOAuthConfigured: false,
    turnConfigured: false,
  });

  const [signalingConnected, setSignalingConnected] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    tone: 'info' | 'error' | 'success';
  } | null>(null);

  const showToast = useCallback((text: string, tone: 'info' | 'error' | 'success' = 'info') => {
    setToastMessage({ text, tone });
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 4200);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const [sources, setSources] = useState<MediaSourceItem[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);

  const [scenes, setScenes] = useState<Scene[]>(() => {
    try {
      const saved = localStorage.getItem('wls_scenes_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as Scene[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_SCENES;
  });

  const [previewSceneId, setPreviewSceneId] = useState<string>('scene-main');
  const [programSceneId, setProgramSceneId] = useState<string>('scene-main');
  const [selectedSceneItemId, setSelectedSceneItemId] = useState<string | null>(null);
  const [transitionType, setTransitionType] = useState<TransitionType>('dissolve');
  const [transitionDurationMs, setTransitionDurationMs] = useState<number>(450);

  const [graphics, setGraphics] = useState<GraphicOverlay[]>(() => {
    try {
      const saved = localStorage.getItem('wls_graphics_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as GraphicOverlay[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_GRAPHICS;
  });

  const [audioChannels, setAudioChannels] = useState<AudioChannelState[]>([]);
  const [audioLevels, setAudioLevels] = useState<{ channels: Record<string, number>; master: number }>({
    channels: {},
    master: 0,
  });
  const [masterVolume, setMasterVolumeState] = useState<number>(1.0);
  const [masterMuted, setMasterMutedState] = useState<boolean>(false);

  const [multiviewMode, setMultiviewMode] = useState<MultiviewMode>('adaptive');
  const [multiviewPreset, setMultiviewPreset] = useState<MultiviewPreset>('4cam');
  const [multiviewTiles, setMultiviewTiles] = useState<MultiviewTileLayout[]>([]);
  const [savedMultiviewLayouts, setSavedMultiviewLayouts] = useState<SavedMultiviewLayout[]>(() => {
    try {
      const saved = localStorage.getItem('wls_mv_layouts_v1');
      if (saved) return JSON.parse(saved) as SavedMultiviewLayout[];
    } catch {}
    return [];
  });

  const [invites, setInvites] = useState<PairingInviteRecord[]>([]);
  const [remoteDevices, setRemoteDevices] = useState<RemoteDevice[]>([]);
  const [pendingRequests, setPendingRequests] = useState<PendingRemoteRequest[]>([]);
  const [intercomActiveTargets, setIntercomActiveTargets] = useState<Record<string, boolean>>({});
  const [intercomVolume, setIntercomVolume] = useState<Record<string, number>>({});

  const [platforms, setPlatforms] = useState<BroadcastPlatformConfig[]>(DEFAULT_PLATFORMS);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamStartedAt, setStreamStartedAt] = useState<number | null>(null);

  const [recordingState, setRecordingState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recordingStartedAt, setRecordingStartedAt] = useState<number | null>(null);
  const [recordingElapsedSec, setRecordingElapsedSec] = useState(0);
  const [recordings, setRecordings] = useState<LocalRecording[]>([]);
  const [history, setHistory] = useState<BroadcastHistoryEntry[]>([]);

  // Refs for real-time compositor, WebSockets, WebRTC, MediaRecorder
  const wsRef = useRef<WebSocket | null>(null);
  const streamWsRef = useRef<WebSocket | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>([{ urls: 'stun:stun.l.google.com:19302' }]);
  const mediaPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const intercomPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const intercomMicStreamRef = useRef<MediaStream | null>(null);

  // Offscreen master Program canvas (always running regardless of active sidebar page!)
  const masterProgramCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bufferCanvasARef = useRef<HTMLCanvasElement | null>(null);
  const bufferCanvasBRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasSlotRef = useRef<HTMLCanvasElement | null>(null);
  const programCanvasSlotRef = useRef<HTMLCanvasElement | null>(null);
  const popoutWindowRef = useRef<Window | null>(null);

  const transitionRef = useRef<TransitionState>({
    active: false,
    type: 'cut',
    startedAt: 0,
    durationMs: 400,
    fromScene: null,
    toScene: null,
  });

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const streamRecorderRef = useRef<MediaRecorder | null>(null);

  // Keep fresh state refs for the 60fps compositor loop
  const scenesRef = useRef(scenes);
  const sourcesRef = useRef(sources);
  const graphicsRef = useRef(graphics);
  const previewSceneIdRef = useRef(previewSceneId);
  const programSceneIdRef = useRef(programSceneId);
  const settingsRef = useRef(settings);
  const remoteDevicesRef = useRef(remoteDevices);

  useEffect(() => {
    remoteDevicesRef.current = remoteDevices;
  }, [remoteDevices]);

  useEffect(() => {
    scenesRef.current = scenes;
    try {
      localStorage.setItem('wls_scenes_v1', JSON.stringify(scenes));
    } catch {}
  }, [scenes]);

  useEffect(() => {
    sourcesRef.current = sources;
  }, [sources]);

  useEffect(() => {
    graphicsRef.current = graphics;
    try {
      localStorage.setItem('wls_graphics_v1', JSON.stringify(graphics));
    } catch {}
  }, [graphics]);

  useEffect(() => {
    previewSceneIdRef.current = previewSceneId;
  }, [previewSceneId]);

  useEffect(() => {
    programSceneIdRef.current = programSceneId;
  }, [programSceneId]);

  useEffect(() => {
    settingsRef.current = settings;
    try {
      localStorage.setItem('wls_settings_v1', JSON.stringify(settings));
    } catch {}
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem('wls_mv_layouts_v1', JSON.stringify(savedMultiviewLayouts));
    } catch {}
  }, [savedMultiviewLayouts]);

  // Sync multiview tiles list whenever sources change
  useEffect(() => {
    setMultiviewTiles((prev) => {
      const existingMap = new Map(prev.map((t) => [t.sourceId, t]));
      const next: MultiviewTileLayout[] = [];
      let order = 0;
      for (const src of sources) {
        if (src.isAudioOnly) continue;
        const found = existingMap.get(src.id);
        if (found) {
          next.push(found);
        } else {
          next.push({
            sourceId: src.id,
            colSpan: 1,
            rowSpan: 1,
            order: prev.length + order++,
            pinned: false,
            hidden: false,
            aspectRatio: '16:9',
          });
        }
      }
      return next;
    });
  }, [sources]);

  // Ensure offscreen master canvas exists
  useEffect(() => {
    const master = document.createElement('canvas');
    const dims = getResolutionDims(settings.outputResolution);
    master.width = dims.w;
    master.height = dims.h;
    masterProgramCanvasRef.current = master;

    bufferCanvasARef.current = document.createElement('canvas');
    bufferCanvasBRef.current = document.createElement('canvas');

    let rafId = 0;
    const renderFrame = (nowMs: number) => {
      const mCanvas = masterProgramCanvasRef.current;
      if (mCanvas) {
        const targetDims = getResolutionDims(settingsRef.current.outputResolution);
        if (mCanvas.width !== targetDims.w || mCanvas.height !== targetDims.h) {
          mCanvas.width = targetDims.w;
          mCanvas.height = targetDims.h;
        }
        const mCtx = mCanvas.getContext('2d');
        const mapById = new Map(sourcesRef.current.map((s) => [s.id, s]));
        const progScene = scenesRef.current.find((s) => s.id === programSceneIdRef.current);
        const prevScene = scenesRef.current.find((s) => s.id === previewSceneIdRef.current);

        if (mCtx && bufferCanvasARef.current && bufferCanvasBRef.current) {
          const stillTransitioning = renderProgramWithTransition(
            mCtx,
            bufferCanvasARef.current,
            bufferCanvasBRef.current,
            mCanvas.width,
            mCanvas.height,
            progScene,
            transitionRef.current,
            mapById,
            graphicsRef.current,
            nowMs,
          );
          if (!stillTransitioning && transitionRef.current.active) {
            transitionRef.current.active = false;
          }
        }

        // Blit master program canvas to visible Program monitor
        const progSlot = programCanvasSlotRef.current;
        if (progSlot) {
          const pCtx = progSlot.getContext('2d');
          if (pCtx) {
            pCtx.drawImage(mCanvas, 0, 0, progSlot.width, progSlot.height);
          }
        }

        // Render independent Preview monitor
        const prevSlot = previewCanvasSlotRef.current;
        if (prevSlot) {
          const pvCtx = prevSlot.getContext('2d');
          if (pvCtx) {
            renderSceneToCanvas(
              pvCtx,
              prevSlot.width,
              prevSlot.height,
              prevScene,
              mapById,
              graphicsRef.current,
              nowMs,
              true,
            );
          }
        }
      }
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Poll real audio levels at 20Hz
  useEffect(() => {
    const id = window.setInterval(() => {
      setAudioLevels(audioEngine.readLevels());
    }, 55);
    return () => window.clearInterval(id);
  }, []);

  // Track recording elapsed timer
  useEffect(() => {
    if (recordingState !== 'recording') return;
    const id = window.setInterval(() => {
      setRecordingElapsedSec((sec) => sec + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [recordingState]);

  const registerPreviewCanvas = useCallback((el: HTMLCanvasElement | null) => {
    previewCanvasSlotRef.current = el;
  }, []);

  const registerProgramCanvas = useCallback((el: HTMLCanvasElement | null) => {
    programCanvasSlotRef.current = el;
  }, []);

  // Fetch initial server metadata, ICE servers, invites, devices, OAuth status, history
  const refreshDevices = useCallback(async () => {
    try {
      const resp = await fetch('/api/devices');
      if (resp.ok) {
        const data = (await resp.json()) as { devices: RemoteDevice[] };
        setRemoteDevices(data.devices || []);
      }
    } catch {}
  }, []);

  const refreshInvites = useCallback(async () => {
    try {
      const resp = await fetch('/api/invites');
      if (resp.ok) {
        const data = (await resp.json()) as { invites: PairingInviteRecord[] };
        setInvites(data.invites || []);
      }
    } catch {}
  }, []);

  const refreshHistory = useCallback(async () => {
    try {
      const resp = await fetch('/api/history');
      if (resp.ok) {
        const data = (await resp.json()) as { history: BroadcastHistoryEntry[] };
        setHistory(data.history || []);
      }
    } catch {}
  }, []);

  const refreshOAuthStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/auth/status', { credentials: 'include' });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        youtube: { connected: boolean; accountName?: string; destinations: Array<{ id: string; name: string; type: string }> };
        facebook: { connected: boolean; accountName?: string; destinations: Array<{ id: string; name: string; type: string }> };
      };
      setPlatforms((prev) =>
        prev.map((p) => {
          const info = p.id === 'youtube' ? data.youtube : data.facebook;
          return {
            ...p,
            oauthConnected: Boolean(info?.connected),
            accountName: info?.accountName,
            destinations: info?.destinations || [],
            selectedDestinationId: p.selectedDestinationId || info?.destinations?.[0]?.id,
          };
        }),
      );
    } catch {}
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [healthRes, iceRes] = await Promise.all([
          fetch('/api/health'),
          fetch('/api/ice-servers'),
        ]);
        if (healthRes.ok) {
          setServerHealth((await healthRes.json()) as ServerHealthInfo);
        }
        if (iceRes.ok) {
          const iceData = (await iceRes.json()) as { iceServers: RTCIceServer[] };
          if (Array.isArray(iceData.iceServers)) {
            iceServersRef.current = iceData.iceServers;
          }
        }
      } catch {}
      await Promise.all([refreshDevices(), refreshInvites(), refreshHistory(), refreshOAuthStatus()]);
    })();
  }, [refreshDevices, refreshInvites, refreshHistory, refreshOAuthStatus]);

  // Attach or update a remote WebRTC stream as a live MediaSource + AudioChannel (Broadcast OFF by default!)
  const attachRemoteMediaStream = useCallback(
    (deviceId: string, stream: MediaStream, role: 'mobile' | 'guest', deviceName: string) => {
      const sourceId = `remote-${deviceId}`;
      mediaRegistry.attachMediaStream(sourceId, stream);

      const vTrack = stream.getVideoTracks()[0];
      const vSettings = vTrack?.getSettings();
      const resLabel =
        vSettings?.width && vSettings?.height ? `${vSettings.width}×${vSettings.height}` : undefined;

      setSources((prev) => {
        const exists = prev.find((s) => s.id === sourceId);
        if (exists) {
          return prev.map((s) =>
            s.id === sourceId
              ? {
                  ...s,
                  name: deviceName || s.name,
                  status: 'connected',
                  resolution: resLabel || s.resolution,
                  fps: vSettings?.frameRate ? Math.round(vSettings.frameRate) : s.fps,
                }
              : s,
          );
        }
        const newSrc: MediaSourceItem = {
          id: sourceId,
          name: deviceName || (role === 'guest' ? 'Remote Guest' : 'Android Camera'),
          kind: role === 'guest' ? 'remote_guest' : 'android_back',
          isAudioOnly: false,
          group: role === 'guest' ? 'Guest Cameras' : 'Mobile Cameras',
          favorite: true,
          enabled: true,
          locked: false,
          visible: true,
          status: 'connected',
          remoteDeviceId: deviceId,
          resolution: resLabel || '1280×720',
          fps: vSettings?.frameRate ? Math.round(vSettings.frameRate) : 30,
          aspectRatio: '16:9',
          createdAt: Date.now(),
        };
        return [...prev, newSrc];
      });

      // Remote device microphone: added to mixer with broadcastEnabled = FALSE by default!
      if (stream.getAudioTracks().length > 0) {
        const channelId = `audio-${sourceId}`;
        const defaultChannel: AudioChannelState = {
          id: channelId,
          sourceId,
          name: `${deviceName || 'Remote'} Mic`,
          isRemote: true,
          volume: 0.9,
          muted: false,
          broadcastEnabled: false, // Safety rule: operator must explicitly enable for public broadcast
          monitoring: false,
          noiseSuppression: true,
          noiseGateDb: -60,
          compressor: true,
          eqLow: 0,
          eqMid: 0,
          eqHigh: 0,
          delayMs: 0,
        };
        setAudioChannels((prev) => {
          const existing = prev.find((c) => c.id === channelId);
          const merged = existing ?? defaultChannel;
          audioEngine.attachStreamChannel(channelId, stream, merged);
          if (existing) return prev;
          return [...prev, merged];
        });
      }
    },
    [],
  );

  // Signaling WebSocket & WebRTC Peer management
  useEffect(() => {
    let closed = false;
    let reconnectTimer: number | null = null;

    const handleIncomingOffer = async (
      fromDeviceId: string,
      channel: 'media' | 'intercom',
      offer: RTCSessionDescriptionInit,
    ) => {
      const map = channel === 'intercom' ? intercomPeersRef.current : mediaPeersRef.current;
      const existing = map.get(fromDeviceId);
      if (existing) {
        existing.close();
        map.delete(fromDeviceId);
      }

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      map.set(fromDeviceId, pc);

      pc.onicecandidate = (ev) => {
        if (ev.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'rtc:ice',
              targetDeviceId: fromDeviceId,
              channel,
              payload: ev.candidate,
            }),
          );
        }
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        if (channel === 'media') {
          setRemoteDevices((prev) =>
            prev.map((d) => (d.id === fromDeviceId ? { ...d, rtcState: st } : d)),
          );
          if (st === 'disconnected' || st === 'failed' || st === 'closed') {
            setSources((prev) =>
              prev.map((s) =>
                s.remoteDeviceId === fromDeviceId ? { ...s, status: 'disconnected' } : s,
              ),
            );
          }
        }
      };

      pc.ontrack = (ev) => {
        const stream = ev.streams[0] || new MediaStream([ev.track]);
        if (channel === 'media') {
          const dev = remoteDevicesRef.current.find((d) => d.id === fromDeviceId);
          attachRemoteMediaStream(
            fromDeviceId,
            stream,
            dev?.role || 'mobile',
            dev?.name || 'Remote Camera',
          );
        }
      };

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'rtc:answer',
            targetDeviceId: fromDeviceId,
            channel,
            payload: answer,
          }),
        );
      }
    };

    let wsFailures = 0;

    const connectWs = () => {
      if (closed) return;
      let ws: WebSocket;
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${proto}//${window.location.host}/ws/signal`);
      } catch {
        setSignalingConnected(false);
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        wsFailures = 0;
        setSignalingConnected(true);
        ws.send(JSON.stringify({ type: 'studio:join' }));
      };

      ws.onmessage = async (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = String(msg.type || '');

        if (type === 'studio:init') {
          const reqs = Array.isArray(msg.pendingRequests)
            ? (msg.pendingRequests as PendingRemoteRequest[])
            : [];
          setPendingRequests(reqs);
          refreshDevices();
        } else if (type === 'device:request') {
          const req: PendingRemoteRequest = {
            deviceId: String(msg.deviceId),
            name: String(msg.name || 'Android Camera'),
            role: msg.role === 'guest' ? 'guest' : 'mobile',
            requestedAt: Number(msg.requestedAt) || Date.now(),
          };
          setPendingRequests((prev) =>
            prev.some((p) => p.deviceId === req.deviceId) ? prev : [req, ...prev],
          );
          showToast(`Connection request from ${req.name}`, 'info');
          refreshDevices();
        } else if (type === 'device:online' || type === 'device:updated') {
          refreshDevices();
        } else if (type === 'device:offline') {
          const devId = String(msg.deviceId || '');
          const pc = mediaPeersRef.current.get(devId);
          if (pc) {
            pc.close();
            mediaPeersRef.current.delete(devId);
          }
          setSources((prev) =>
            prev.map((s) => (s.remoteDeviceId === devId ? { ...s, status: 'disconnected' } : s)),
          );
          refreshDevices();
        } else if (type === 'device:telemetry') {
          const devId = String(msg.deviceId || '');
          const tel = msg.telemetry as RemoteDeviceTelemetry;
          setRemoteDevices((prev) =>
            prev.map((d) => (d.id === devId ? { ...d, telemetry: tel, online: true } : d)),
          );
          if (tel?.resolution || tel?.fps) {
            setSources((prev) =>
              prev.map((s) =>
                s.remoteDeviceId === devId
                  ? {
                      ...s,
                      resolution: tel.resolution || s.resolution,
                      fps: tel.fps || s.fps,
                      kind: tel.screenSharing
                        ? 'android_screen'
                        : tel.cameraFacing === 'user'
                          ? 'android_front'
                          : s.kind === 'remote_guest'
                            ? 'remote_guest'
                            : 'android_back',
                    }
                  : s,
              ),
            );
          }
        } else if (type === 'rtc:offer') {
          const fromId = String(msg.fromDeviceId || '');
          const channel = msg.channel === 'intercom' ? 'intercom' : 'media';
          await handleIncomingOffer(fromId, channel, msg.payload as RTCSessionDescriptionInit);
        } else if (type === 'rtc:answer') {
          const fromId = String(msg.fromDeviceId || '');
          const channel = msg.channel === 'intercom' ? 'intercom' : 'media';
          const map = channel === 'intercom' ? intercomPeersRef.current : mediaPeersRef.current;
          const pc = map.get(fromId);
          if (pc) {
            await pc.setRemoteDescription(
              new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit),
            );
          }
        } else if (type === 'rtc:ice') {
          const fromId = String(msg.fromDeviceId || '');
          const channel = msg.channel === 'intercom' ? 'intercom' : 'media';
          const map = channel === 'intercom' ? intercomPeersRef.current : mediaPeersRef.current;
          const pc = map.get(fromId);
          if (pc && msg.payload) {
            await pc.addIceCandidate(new RTCIceCandidate(msg.payload as RTCIceCandidateInit)).catch(() => {});
          }
        } else if (type === 'broadcast:status') {
          const dests = Array.isArray(msg.destinations)
            ? (msg.destinations as Array<{
                id: string;
                status: BroadcastPlatformConfig['status'];
                error?: string;
                bytesSent: number;
                startedAt?: number;
              }>)
            : [];
          setPlatforms((prev) =>
            prev.map((p) => {
              const found = dests.find((d) => d.id === p.id);
              if (!found) return p;
              return {
                ...p,
                status: found.status,
                error: found.error,
                bytesSent: found.bytesSent,
                startedAt: found.startedAt,
              };
            }),
          );
        }
      };

      ws.onclose = () => {
        setSignalingConnected(false);
        if (!closed) {
          wsFailures += 1;
          if (window.location.hostname === '127.0.0.1' && wsFailures >= 2) {
            return;
          }
          const delay = Math.min(15000, 2500 * wsFailures);
          reconnectTimer = window.setTimeout(connectWs, delay);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connectWs();

    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [attachRemoteMediaStream, refreshDevices, showToast]);

  // =========================================================================
  // Source Management Actions (REAL camera, screen, mic, file capture)
  // =========================================================================
  const addCameraSource = useCallback(
    async (kind: SourceKind, label?: string, deviceId?: string): Promise<MediaSourceItem | null> => {
      try {
        const videoConstraints: MediaTrackConstraints = {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: settingsRef.current.outputFps },
          ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        };
        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: true,
        });

        const vTrack = stream.getVideoTracks()[0];
        const vSettings = vTrack?.getSettings();
        const id = `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const name = label || vTrack?.label || 'Camera Source';

        mediaRegistry.attachMediaStream(id, stream);

        const newSource: MediaSourceItem = {
          id,
          name,
          kind,
          isAudioOnly: false,
          group: kind === 'webcam' || kind === 'usb_camera' || kind === 'capture_card' ? 'Studio Cameras' : 'Main Cameras',
          favorite: false,
          enabled: true,
          locked: false,
          visible: true,
          status: 'connected',
          deviceId: vSettings?.deviceId || deviceId,
          resolution: vSettings?.width && vSettings?.height ? `${vSettings.width}×${vSettings.height}` : '1280×720',
          fps: vSettings?.frameRate ? Math.round(vSettings.frameRate) : 30,
          aspectRatio: '16:9',
          createdAt: Date.now(),
        };

        vTrack.onended = () => {
          setSources((prev) =>
            prev.map((s) => (s.id === id ? { ...s, status: 'disconnected' } : s)),
          );
        };

        setSources((prev) => [...prev, newSource]);

        if (stream.getAudioTracks().length > 0) {
          const chId = `audio-${id}`;
          const channel: AudioChannelState = {
            id: chId,
            sourceId: id,
            name: `${name} Audio`,
            isRemote: false,
            volume: 1.0,
            muted: false,
            broadcastEnabled: true,
            monitoring: false,
            noiseSuppression: true,
            noiseGateDb: -60,
            compressor: false,
            eqLow: 0,
            eqMid: 0,
            eqHigh: 0,
            delayMs: 0,
          };
          audioEngine.attachStreamChannel(chId, stream, channel);
          setAudioChannels((prev) => [...prev, channel]);
        }

        // Auto-place in current preview scene if empty
        setScenes((prev) =>
          prev.map((sc) => {
            if (sc.id !== previewSceneIdRef.current) return sc;
            if (sc.items.length > 0) return sc;
            return {
              ...sc,
              items: [
                {
                  id: `item-${Date.now()}`,
                  sourceId: id,
                  name,
                  x: 0,
                  y: 0,
                  width: 100,
                  height: 100,
                  rotation: 0,
                  cropTop: 0,
                  cropRight: 0,
                  cropBottom: 0,
                  cropLeft: 0,
                  opacity: 1,
                  visible: true,
                  locked: false,
                  zIndex: 1,
                },
              ],
            };
          }),
        );

        setSelectedSourceId(id);
        showToast(`Connected camera: ${name}`, 'success');
        return newSource;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Camera permission denied or device unavailable';
        showToast(msg, 'error');
        return null;
      }
    },
    [showToast],
  );

  const addScreenCaptureSource = useCallback(
    async (kind: 'display_capture' | 'window_capture' = 'display_capture'): Promise<MediaSourceItem | null> => {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: settingsRef.current.outputFps } },
          audio: true,
        });
        const vTrack = stream.getVideoTracks()[0];
        const vSettings = vTrack?.getSettings();
        const id = `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const name = kind === 'window_capture' ? 'Window Capture' : 'Display Capture';

        mediaRegistry.attachMediaStream(id, stream);

        const newSource: MediaSourceItem = {
          id,
          name,
          kind,
          isAudioOnly: false,
          group: 'Screen Capture',
          favorite: false,
          enabled: true,
          locked: false,
          visible: true,
          status: 'connected',
          resolution: vSettings?.width && vSettings?.height ? `${vSettings.width}×${vSettings.height}` : '1920×1080',
          fps: vSettings?.frameRate ? Math.round(vSettings.frameRate) : 30,
          aspectRatio: '16:9',
          createdAt: Date.now(),
        };

        vTrack.onended = () => {
          setSources((prev) =>
            prev.map((s) => (s.id === id ? { ...s, status: 'disconnected' } : s)),
          );
        };

        setSources((prev) => [...prev, newSource]);

        if (stream.getAudioTracks().length > 0) {
          const chId = `audio-${id}`;
          const channel: AudioChannelState = {
            id: chId,
            sourceId: id,
            name: 'System Audio',
            isRemote: false,
            volume: 0.9,
            muted: false,
            broadcastEnabled: true,
            monitoring: false,
            noiseSuppression: false,
            noiseGateDb: -80,
            compressor: false,
            eqLow: 0,
            eqMid: 0,
            eqHigh: 0,
            delayMs: 0,
          };
          audioEngine.attachStreamChannel(chId, stream, channel);
          setAudioChannels((prev) => [...prev, channel]);
        }

        setSelectedSourceId(id);
        showToast(`${name} active`, 'success');
        return newSource;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Screen capture cancelled', 'error');
        return null;
      }
    },
    [showToast],
  );

  const addFileSource = useCallback(
    async (
      file: File,
      kind: 'video_file' | 'image_file' | 'audio_file',
    ): Promise<MediaSourceItem | null> => {
      const id = `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const objectUrl = URL.createObjectURL(file);

      try {
        if (kind === 'video_file') {
          const entry = mediaRegistry.attachVideoFile(id, objectUrl, true);
          if (entry.videoEl) {
            const chId = `audio-${id}`;
            const channel: AudioChannelState = {
              id: chId,
              sourceId: id,
              name: `${file.name} Audio`,
              isRemote: false,
              volume: 0.85,
              muted: false,
              broadcastEnabled: true,
              monitoring: false,
              noiseSuppression: false,
              noiseGateDb: -80,
              compressor: false,
              eqLow: 0,
              eqMid: 0,
              eqHigh: 0,
              delayMs: 0,
            };
            audioEngine.attachMediaElementChannel(chId, entry.videoEl, channel);
            setAudioChannels((prev) => [...prev, channel]);
          }
        } else if (kind === 'image_file') {
          await mediaRegistry.attachImage(id, objectUrl);
        } else {
          const entry = mediaRegistry.attachAudioFile(id, objectUrl, true);
          if (entry.audioEl) {
            const chId = `audio-${id}`;
            const channel: AudioChannelState = {
              id: chId,
              sourceId: id,
              name: file.name,
              isRemote: false,
              volume: 0.85,
              muted: false,
              broadcastEnabled: true,
              monitoring: false,
              noiseSuppression: false,
              noiseGateDb: -80,
              compressor: false,
              eqLow: 0,
              eqMid: 0,
              eqHigh: 0,
              delayMs: 0,
            };
            audioEngine.attachMediaElementChannel(chId, entry.audioEl, channel);
            setAudioChannels((prev) => [...prev, channel]);
          }
        }

        const newSource: MediaSourceItem = {
          id,
          name: file.name,
          kind,
          isAudioOnly: kind === 'audio_file',
          group: 'Media Files',
          favorite: false,
          enabled: true,
          locked: false,
          visible: true,
          status: 'connected',
          url: objectUrl,
          loop: true,
          aspectRatio: '16:9',
          createdAt: Date.now(),
        };

        setSources((prev) => [...prev, newSource]);
        setSelectedSourceId(id);
        showToast(`Loaded media: ${file.name}`, 'success');
        return newSource;
      } catch {
        URL.revokeObjectURL(objectUrl);
        showToast(`Failed to load ${file.name}`, 'error');
        return null;
      }
    },
    [showToast],
  );

  const addNetworkOrBrowserSource = useCallback(
    (params: {
      name: string;
      kind: 'browser_source' | 'rtmp_source' | 'srt_source' | 'webrtc_source';
      url: string;
    }): MediaSourceItem => {
      const id = `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const isDirectVideo = /\.(mp4|webm|m3u8)(\?.*)?$/i.test(params.url);
      if (isDirectVideo) {
        mediaRegistry.attachVideoFile(id, params.url, true);
      }
      const newSource: MediaSourceItem = {
        id,
        name: params.name.trim() || 'Network Source',
        kind: params.kind,
        isAudioOnly: false,
        group: 'Network Sources',
        favorite: false,
        enabled: true,
        locked: false,
        visible: true,
        status: isDirectVideo ? 'connected' : 'disconnected',
        url: params.url.trim(),
        aspectRatio: '16:9',
        createdAt: Date.now(),
      };
      setSources((prev) => [...prev, newSource]);
      setSelectedSourceId(id);
      return newSource;
    },
    [],
  );

  const addAudioDeviceSource = useCallback(
    async (kind: SourceKind, label?: string, deviceId?: string): Promise<MediaSourceItem | null> => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: false,
            ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
          },
          video: false,
        });
        const aTrack = stream.getAudioTracks()[0];
        const id = `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const name = label || aTrack?.label || 'Microphone';

        mediaRegistry.attachMediaStream(id, stream);

        const newSource: MediaSourceItem = {
          id,
          name,
          kind,
          isAudioOnly: true,
          group: 'Audio Sources',
          favorite: false,
          enabled: true,
          locked: false,
          visible: true,
          status: 'connected',
          deviceId: aTrack?.getSettings()?.deviceId || deviceId,
          createdAt: Date.now(),
        };

        const chId = `audio-${id}`;
        const channel: AudioChannelState = {
          id: chId,
          sourceId: id,
          name,
          isRemote: false,
          volume: 1.0,
          muted: false,
          broadcastEnabled: true,
          monitoring: false,
          noiseSuppression: true,
          noiseGateDb: -55,
          compressor: true,
          eqLow: 0,
          eqMid: 0,
          eqHigh: 0,
          delayMs: 0,
        };
        audioEngine.attachStreamChannel(chId, stream, channel);
        setSources((prev) => [...prev, newSource]);
        setAudioChannels((prev) => [...prev, channel]);
        showToast(`Connected audio input: ${name}`, 'success');
        return newSource;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Microphone permission denied', 'error');
        return null;
      }
    },
    [showToast],
  );

  const updateSource = useCallback((id: string, patch: Partial<MediaSourceItem>) => {
    setSources((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  const duplicateSource = useCallback((id: string) => {
    setSources((prev) => {
      const target = prev.find((s) => s.id === id);
      if (!target) return prev;
      const copy: MediaSourceItem = {
        ...target,
        id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${target.name} (Copy)`,
        createdAt: Date.now(),
      };
      const existingMedia = mediaRegistry.get(id);
      if (existingMedia?.stream) {
        mediaRegistry.attachMediaStream(copy.id, existingMedia.stream);
      } else if (existingMedia?.imageEl && target.url) {
        mediaRegistry.attachImage(copy.id, target.url).catch(() => {});
      }
      return [...prev, copy];
    });
  }, []);

  const removeSource = useCallback((id: string) => {
    mediaRegistry.release(id, true);
    audioEngine.detachChannel(`audio-${id}`);
    setSources((prev) => prev.filter((s) => s.id !== id));
    setAudioChannels((prev) => prev.filter((c) => c.sourceId !== id));
    setScenes((prev) =>
      prev.map((sc) => ({
        ...sc,
        items: sc.items.filter((i) => i.sourceId !== id),
      })),
    );
    setSelectedSourceId((curr) => (curr === id ? null : curr));
  }, []);

  const reconnectSource = useCallback(
    async (id: string) => {
      const src = sourcesRef.current.find((s) => s.id === id);
      if (!src) return;
      if (src.remoteDeviceId) {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'control:command',
              targetDeviceId: src.remoteDeviceId,
              command: 'reconnect',
            }),
          );
          showToast(`Sent reconnect request to ${src.name}`, 'info');
        }
        return;
      }
      if (src.kind === 'webcam' || src.kind === 'usb_camera' || src.kind === 'capture_card') {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: src.deviceId ? { deviceId: { exact: src.deviceId } } : true,
            audio: true,
          });
          mediaRegistry.attachMediaStream(src.id, stream);
          updateSource(src.id, { status: 'connected' });
          showToast(`Reconnected ${src.name}`, 'success');
        } catch {
          updateSource(src.id, { status: 'error' });
          showToast(`Could not reconnect ${src.name}`, 'error');
        }
      }
    },
    [showToast, updateSource],
  );

  // =========================================================================
  // Scenes, Transitions & Preview / Program Engine
  // =========================================================================
  const triggerTake = useCallback(
    (overrideType?: TransitionType, targetSceneId?: string) => {
      const nextId = targetSceneId || previewSceneIdRef.current;
      const fromScene = scenesRef.current.find((s) => s.id === programSceneIdRef.current) || null;
      const toScene = scenesRef.current.find((s) => s.id === nextId) || null;
      if (!toScene) return;

      const type = overrideType || transitionType;
      transitionRef.current = {
        active: type !== 'cut',
        type,
        startedAt: performance.now(),
        durationMs: transitionDurationMs,
        fromScene,
        toScene,
      };
      setProgramSceneId(nextId);
    },
    [transitionType, transitionDurationMs],
  );

  const sendSourceToPreview = useCallback((sourceId: string) => {
    const src = sourcesRef.current.find((s) => s.id === sourceId);
    if (!src) return;
    setScenes((prev) =>
      prev.map((sc) => {
        if (sc.id !== previewSceneIdRef.current) return sc;
        const already = sc.items.find((i) => i.sourceId === sourceId);
        if (already) return sc;
        const nextItem: SceneItemTransform = {
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          sourceId,
          name: src.name,
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          rotation: 0,
          cropTop: 0,
          cropRight: 0,
          cropBottom: 0,
          cropLeft: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: sc.items.length + 1,
        };
        return { ...sc, items: [nextItem] };
      }),
    );
    setSelectedSourceId(sourceId);
  }, []);

  const quickTakeSource = useCallback(
    (sourceId: string) => {
      sendSourceToPreview(sourceId);
      // Wait a tick for scene update then take to Program
      window.setTimeout(() => {
        triggerTake(transitionType, previewSceneIdRef.current);
      }, 25);
    },
    [sendSourceToPreview, triggerTake, transitionType],
  );

  const createScene = useCallback((name: string): Scene => {
    const sc: Scene = {
      id: `scene-${Date.now()}`,
      name: name.trim() || 'Custom Scene',
      backgroundColor: '#070A10',
      transitionType: 'dissolve',
      transitionDurationMs: 450,
      items: [],
    };
    setScenes((prev) => [...prev, sc]);
    setPreviewSceneId(sc.id);
    return sc;
  }, []);

  const renameScene = useCallback((id: string, name: string) => {
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, name } : s)));
  }, []);

  const duplicateScene = useCallback((id: string) => {
    setScenes((prev) => {
      const target = prev.find((s) => s.id === id);
      if (!target) return prev;
      const copy: Scene = {
        ...target,
        id: `scene-${Date.now()}`,
        name: `${target.name} (Copy)`,
        items: target.items.map((item) => ({
          ...item,
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        })),
      };
      return [...prev, copy];
    });
  }, []);

  const deleteScene = useCallback((id: string) => {
    setScenes((prev) => {
      if (prev.length <= 1) return prev;
      const filtered = prev.filter((s) => s.id !== id);
      if (previewSceneIdRef.current === id) setPreviewSceneId(filtered[0].id);
      if (programSceneIdRef.current === id) setProgramSceneId(filtered[0].id);
      return filtered;
    });
  }, []);

  const updateScene = useCallback((id: string, patch: Partial<Scene>) => {
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  const addSourceToScene = useCallback((sceneId: string, sourceId: string) => {
    const src = sourcesRef.current.find((s) => s.id === sourceId);
    if (!src) return;
    setScenes((prev) =>
      prev.map((sc) => {
        if (sc.id !== sceneId) return sc;
        const offset = Math.min(sc.items.length * 4, 24);
        const isFirst = sc.items.length === 0;
        const item: SceneItemTransform = {
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          sourceId,
          name: src.name,
          x: isFirst ? 0 : offset,
          y: isFirst ? 0 : offset,
          width: isFirst ? 100 : 48,
          height: isFirst ? 100 : 48,
          rotation: 0,
          cropTop: 0,
          cropRight: 0,
          cropBottom: 0,
          cropLeft: 0,
          opacity: 1,
          visible: true,
          locked: false,
          zIndex: sc.items.length + 1,
        };
        setSelectedSceneItemId(item.id);
        return { ...sc, items: [...sc.items, item] };
      }),
    );
  }, []);

  const addGraphicToScene = useCallback((sceneId: string, graphicId: string) => {
    const gfx = graphicsRef.current.find((g) => g.id === graphicId);
    if (!gfx) return;
    setScenes((prev) =>
      prev.map((sc) => {
        if (sc.id !== sceneId) return sc;
        const item: SceneItemTransform = {
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          graphicId,
          name: gfx.name,
          x: gfx.x,
          y: gfx.y,
          width: gfx.width,
          height: gfx.height,
          rotation: 0,
          cropTop: 0,
          cropRight: 0,
          cropBottom: 0,
          cropLeft: 0,
          opacity: gfx.opacity,
          visible: true,
          locked: false,
          zIndex: sc.items.length + 10,
        };
        return { ...sc, items: [...sc.items, item] };
      }),
    );
  }, []);

  const updateSceneItem = useCallback(
    (sceneId: string, itemId: string, patch: Partial<SceneItemTransform>) => {
      setScenes((prev) =>
        prev.map((sc) =>
          sc.id !== sceneId
            ? sc
            : {
                ...sc,
                items: sc.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
              },
        ),
      );
    },
    [],
  );

  const removeSceneItem = useCallback((sceneId: string, itemId: string) => {
    setScenes((prev) =>
      prev.map((sc) =>
        sc.id !== sceneId ? sc : { ...sc, items: sc.items.filter((it) => it.id !== itemId) },
      ),
    );
    setSelectedSceneItemId((curr) => (curr === itemId ? null : curr));
  }, []);

  const reorderSceneItem = useCallback(
    (sceneId: string, itemId: string, direction: 'up' | 'down') => {
      setScenes((prev) =>
        prev.map((sc) => {
          if (sc.id !== sceneId) return sc;
          const sorted = [...sc.items].sort((a, b) => a.zIndex - b.zIndex);
          const idx = sorted.findIndex((i) => i.id === itemId);
          if (idx === -1) return sc;
          const swapIdx = direction === 'up' ? idx + 1 : idx - 1;
          if (swapIdx < 0 || swapIdx >= sorted.length) return sc;
          const tmp = sorted[idx];
          sorted[idx] = sorted[swapIdx];
          sorted[swapIdx] = tmp;
          return {
            ...sc,
            items: sorted.map((it, i) => ({ ...it, zIndex: i + 1 })),
          };
        }),
      );
    },
    [],
  );

  const applySplitScreenLayout = useCallback((sceneId: string, sourceIds: string[]) => {
    const valid = sourceIds
      .map((id) => sourcesRef.current.find((s) => s.id === id))
      .filter((s): s is MediaSourceItem => Boolean(s));
    if (valid.length === 0) return;

    const count = valid.length;
    const cols = count <= 1 ? 1 : count <= 4 ? 2 : 3;
    const rows = Math.ceil(count / cols);
    const cellW = 100 / cols;
    const cellH = 100 / rows;

    const items: SceneItemTransform[] = valid.map((src, idx) => ({
      id: `item-${Date.now()}-${idx}`,
      sourceId: src.id,
      name: src.name,
      x: (idx % cols) * cellW + 0.5,
      y: Math.floor(idx / cols) * cellH + 0.5,
      width: cellW - 1,
      height: cellH - 1,
      rotation: 0,
      cropTop: 0,
      cropRight: 0,
      cropBottom: 0,
      cropLeft: 0,
      opacity: 1,
      visible: true,
      locked: false,
      zIndex: idx + 1,
    }));

    setScenes((prev) => prev.map((sc) => (sc.id === sceneId ? { ...sc, items } : sc)));
  }, []);

  // Multi-monitor pop-out Program Monitor (uses document Picture-in-Picture or clean canvas stream window)
  const openPopoutProgramMonitor = useCallback(() => {
    const master = masterProgramCanvasRef.current;
    if (!master) return;
    // Use standard Picture-in-Picture on a live stream video element (works seamlessly inside iframes too!)
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = master.captureStream(settingsRef.current.outputFps);
    video.play().then(() => {
      if ('requestPictureInPicture' in video) {
        (video as HTMLVideoElement & { requestPictureInPicture: () => Promise<unknown> })
          .requestPictureInPicture()
          .catch(() => {
            showToast('Picture-in-Picture monitor blocked by browser policy.', 'error');
          });
      } else {
        showToast('Picture-in-Picture is not supported in this browser.', 'error');
      }
    }).catch(() => {});
  }, [showToast]);

  // =========================================================================
  // Graphics
  // =========================================================================
  const addGraphic = useCallback((gfx: Omit<GraphicOverlay, 'id'>): GraphicOverlay => {
    const created: GraphicOverlay = { ...gfx, id: `gfx-${Date.now()}` };
    setGraphics((prev) => [...prev, created]);
    return created;
  }, []);

  const updateGraphic = useCallback((id: string, patch: Partial<GraphicOverlay>) => {
    setGraphics((prev) => prev.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  }, []);

  const deleteGraphic = useCallback((id: string) => {
    setGraphics((prev) => prev.filter((g) => g.id !== id));
  }, []);

  // =========================================================================
  // Audio Mixer
  // =========================================================================
  const setMasterVolume = useCallback((v: number) => {
    setMasterVolumeState(v);
    audioEngine.setMaster(v, masterMuted);
  }, [masterMuted]);

  const setMasterMuted = useCallback((m: boolean) => {
    setMasterMutedState(m);
    audioEngine.setMaster(masterVolume, m);
  }, [masterVolume]);

  const updateAudioChannel = useCallback((id: string, patch: Partial<AudioChannelState>) => {
    setAudioChannels((prev) =>
      prev.map((ch) => {
        if (ch.id !== id) return ch;
        const updated = { ...ch, ...patch };
        audioEngine.updateChannel(id, updated);
        return updated;
      }),
    );
  }, []);

  // =========================================================================
  // Multiview Layouts
  // =========================================================================
  const updateMultiviewTile = useCallback(
    (sourceId: string, patch: Partial<MultiviewTileLayout>) => {
      setMultiviewTiles((prev) =>
        prev.map((t) => (t.sourceId === sourceId ? { ...t, ...patch } : t)),
      );
    },
    [],
  );

  const reorderMultiviewTiles = useCallback((fromSourceId: string, toSourceId: string) => {
    if (fromSourceId === toSourceId) return;
    setMultiviewTiles((prev) => {
      const sorted = [...prev].sort((a, b) => a.order - b.order);
      const fromIdx = sorted.findIndex((t) => t.sourceId === fromSourceId);
      const toIdx = sorted.findIndex((t) => t.sourceId === toSourceId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const [moved] = sorted.splice(fromIdx, 1);
      sorted.splice(toIdx, 0, moved);
      return sorted.map((t, i) => ({ ...t, order: i }));
    });
  }, []);

  const saveCurrentMultiviewLayout = useCallback(
    (name: string) => {
      const layout: SavedMultiviewLayout = {
        id: `mvl-${Date.now()}`,
        name: name.trim() || `Layout ${savedMultiviewLayouts.length + 1}`,
        preset: multiviewPreset,
        tiles: multiviewTiles,
      };
      setSavedMultiviewLayouts((prev) => [layout, ...prev]);
      showToast(`Saved Multiview layout: ${layout.name}`, 'success');
    },
    [multiviewPreset, multiviewTiles, savedMultiviewLayouts.length, showToast],
  );

  const restoreMultiviewLayout = useCallback(
    (layoutId: string) => {
      const found = savedMultiviewLayouts.find((l) => l.id === layoutId);
      if (!found) return;
      setMultiviewMode('manual');
      setMultiviewPreset(found.preset);
      setMultiviewTiles(found.tiles);
      showToast(`Restored layout: ${found.name}`, 'info');
    },
    [savedMultiviewLayouts, showToast],
  );

  const deleteMultiviewLayout = useCallback((layoutId: string) => {
    setSavedMultiviewLayouts((prev) => prev.filter((l) => l.id !== layoutId));
  }, []);

  // =========================================================================
  // Remote Devices, Guests & Private Intercom
  // =========================================================================
  const generateInvite = useCallback(
    async (role: 'mobile' | 'guest', label: string, expiryMinutes: number) => {
      try {
        const res = await fetch('/api/invites', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role, label, expiryMinutes }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { invite: PairingInviteRecord; inviteUrl: string };
        await refreshInvites();
        return data;
      } catch {
        return null;
      }
    },
    [refreshInvites],
  );

  const deleteInvite = useCallback(
    async (id: string) => {
      await fetch(`/api/invites/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await refreshInvites();
    },
    [refreshInvites],
  );

  const approveDevice = useCallback(
    async (deviceId: string) => {
      await fetch(`/api/devices/${encodeURIComponent(deviceId)}/approve`, { method: 'POST' });
      setPendingRequests((prev) => prev.filter((p) => p.deviceId !== deviceId));
      await refreshDevices();
      showToast('Device authorized. Establishing WebRTC video stream...', 'success');
    },
    [refreshDevices, showToast],
  );

  const rejectDevice = useCallback(
    async (deviceId: string) => {
      await fetch(`/api/devices/${encodeURIComponent(deviceId)}/reject`, { method: 'POST' });
      setPendingRequests((prev) => prev.filter((p) => p.deviceId !== deviceId));
      await refreshDevices();
    },
    [refreshDevices],
  );

  const revokeDevice = useCallback(
    async (deviceId: string) => {
      await fetch(`/api/devices/${encodeURIComponent(deviceId)}/revoke`, { method: 'POST' });
      const pc = mediaPeersRef.current.get(deviceId);
      if (pc) {
        pc.close();
        mediaPeersRef.current.delete(deviceId);
      }
      await refreshDevices();
      showToast('Device access revoked.', 'info');
    },
    [refreshDevices, showToast],
  );

  const renameDevice = useCallback(
    async (deviceId: string, name: string) => {
      await fetch(`/api/devices/${encodeURIComponent(deviceId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      setSources((prev) =>
        prev.map((s) => (s.remoteDeviceId === deviceId ? { ...s, name } : s)),
      );
      await refreshDevices();
    },
    [refreshDevices],
  );

  const updateDevicePermissions = useCallback(
    async (deviceId: string, perms: Partial<RemoteDevice['permissions']>) => {
      await fetch(`/api/devices/${encodeURIComponent(deviceId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions: perms }),
      });
      await refreshDevices();
    },
    [refreshDevices],
  );

  const deleteDevice = useCallback(
    async (deviceId: string) => {
      await fetch(`/api/devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' });
      removeSource(`remote-${deviceId}`);
      await refreshDevices();
    },
    [refreshDevices, removeSource],
  );

  const sendRemoteCommand = useCallback((deviceId: string, command: string, value?: unknown) => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'control:command',
        targetDeviceId: deviceId,
        command,
        value,
      }),
    );
  }, []);

  // Private Intercom (Isolated WebRTC Audio PeerConnection — NEVER mixed into live broadcast bus!)
  const toggleIntercom = useCallback(
    async (deviceId: string) => {
      const currentlyActive = Boolean(intercomActiveTargets[deviceId]);
      if (currentlyActive) {
        const pc = intercomPeersRef.current.get(deviceId);
        if (pc) {
          pc.close();
          intercomPeersRef.current.delete(deviceId);
        }
        setIntercomActiveTargets((prev) => ({ ...prev, [deviceId]: false }));
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'intercom:status',
              targetDeviceId: deviceId,
              active: false,
            }),
          );
        }
        return;
      }

      try {
        if (!intercomMicStreamRef.current) {
          intercomMicStreamRef.current = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
            video: false,
          });
        }
        const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
        intercomPeersRef.current.set(deviceId, pc);

        for (const track of intercomMicStreamRef.current.getAudioTracks()) {
          pc.addTrack(track, intercomMicStreamRef.current);
        }

        pc.onicecandidate = (ev) => {
          if (ev.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(
              JSON.stringify({
                type: 'rtc:ice',
                targetDeviceId: deviceId,
                channel: 'intercom',
                payload: ev.candidate,
              }),
            );
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'rtc:offer',
              targetDeviceId: deviceId,
              channel: 'intercom',
              payload: offer,
            }),
          );
          wsRef.current.send(
            JSON.stringify({
              type: 'intercom:status',
              targetDeviceId: deviceId,
              active: true,
              talkback: true,
            }),
          );
        }
        setIntercomActiveTargets((prev) => ({ ...prev, [deviceId]: true }));
        showToast('Private intercom active (isolated from public broadcast)', 'info');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Microphone access required for private intercom',
          'error',
        );
      }
    },
    [intercomActiveTargets, showToast],
  );

  const setIntercomDeviceVolume = useCallback((deviceId: string, vol: number) => {
    setIntercomVolume((prev) => ({ ...prev, [deviceId]: vol }));
  }, []);

  // =========================================================================
  // Local Recording Engine (REAL MediaRecorder of Program Canvas + Broadcast Audio)
  // =========================================================================
  const buildProgramCombinedStream = useCallback((): MediaStream => {
    const master = masterProgramCanvasRef.current;
    const videoStream = master
      ? master.captureStream(settingsRef.current.outputFps)
      : new MediaStream();
    const audioStream = audioEngine.getBroadcastAudioStream();
    return new MediaStream([
      ...videoStream.getVideoTracks(),
      ...audioStream.getAudioTracks(),
    ]);
  }, []);

  const startRecording = useCallback(() => {
    if (recordingState !== 'idle') return;
    try {
      const combined = buildProgramCombinedStream();
      const preferredMime = settingsRef.current.recordingFormat;
      const mimeType = MediaRecorder.isTypeSupported(preferredMime)
        ? preferredMime
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
          ? 'video/webm;codecs=vp8,opus'
          : 'video/webm';

      const bitsPerSecond =
        settingsRef.current.recordingQuality === 'broadcast'
          ? 8_000_000
          : settingsRef.current.recordingQuality === 'high'
            ? 5_000_000
            : 2_500_000;

      const recorder = new MediaRecorder(combined, {
        mimeType,
        videoBitsPerSecond: bitsPerSecond,
        audioBitsPerSecond: settingsRef.current.audioBitrateKbps * 1000,
      });

      recordedChunksRef.current = [];
      const startedAt = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
        const stamp = new Date(startedAt).toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = `WLS_${stamp}.${ext}`;
        const blobUrl = URL.createObjectURL(blob);
        const endedAt = Date.now();
        const durationSec = Math.max(1, Math.round((endedAt - startedAt) / 1000));

        const rec: LocalRecording = {
          id: `rec-${Date.now()}`,
          filename,
          blobUrl,
          mimeType,
          sizeBytes: blob.size,
          durationSec,
          createdAt: startedAt,
          resolution: settingsRef.current.outputResolution,
          fps: settingsRef.current.outputFps,
        };
        setRecordings((prev) => [rec, ...prev]);

        // Log recording session into persistent history
        try {
          await fetch('/api/history', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: `${settingsRef.current.projectName} (Recording)`,
              platforms: ['Local Recording'],
              startedAt,
              endedAt,
              status: 'recording_only',
              recordingFile: filename,
              recordingSizeBytes: blob.size,
            }),
          });
          await refreshHistory();
        } catch {}
        showToast(`Recording saved: ${filename}`, 'success');
      };

      recorder.start(1000);
      mediaRecorderRef.current = recorder;
      setRecordingState('recording');
      setRecordingStartedAt(startedAt);
      setRecordingElapsedSec(0);
      showToast('Local recording started', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start local recording', 'error');
    }
  }, [buildProgramCombinedStream, recordingState, refreshHistory, showToast]);

  const pauseRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.pause();
      setRecordingState('paused');
    }
  }, []);

  const resumeRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
      mediaRecorderRef.current.resume();
      setRecordingState('recording');
    }
  }, []);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    mediaRecorderRef.current = null;
    setRecordingState('idle');
    setRecordingStartedAt(null);
  }, []);

  const deleteRecording = useCallback((id: string) => {
    setRecordings((prev) => {
      const target = prev.find((r) => r.id === id);
      if (target) URL.revokeObjectURL(target.blobUrl);
      return prev.filter((r) => r.id !== id);
    });
  }, []);

  // =========================================================================
  // Simultaneous Multi-Destination Streaming (YouTube + Facebook)
  // =========================================================================
  const updatePlatform = useCallback(
    (id: 'youtube' | 'facebook', patch: Partial<BroadcastPlatformConfig>) => {
      setPlatforms((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    },
    [],
  );

  const startStreaming = useCallback(async () => {
    const enabled = platforms.filter((p) => p.enabled);
    if (enabled.length === 0) {
      showToast('Enable YouTube or Facebook destination and enter stream key in Broadcast first.', 'error');
      return;
    }

    const payload = enabled.map((p) => ({
      id: p.id,
      platform: p.id,
      rtmpUrl: p.rtmpUrl,
      streamKey: p.streamKey,
      videoBitrateKbps: settingsRef.current.videoBitrateKbps,
      audioBitrateKbps: settingsRef.current.audioBitrateKbps,
      fps: settingsRef.current.outputFps,
    }));

    try {
      const res = await fetch('/api/broadcast/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ destinations: payload }),
      });
      const data = (await res.json()) as {
        destinations: Array<{
          id: string;
          status: BroadcastPlatformConfig['status'];
          error?: string;
          bytesSent: number;
          startedAt?: number;
        }>;
      };

      setPlatforms((prev) =>
        prev.map((p) => {
          const found = data.destinations?.find((d) => d.id === p.id);
          return found
            ? {
                ...p,
                status: found.status,
                error: found.error,
                bytesSent: found.bytesSent,
                startedAt: found.startedAt,
              }
            : p;
        }),
      );

      const anyActive = data.destinations?.some(
        (d) => d.status === 'connecting' || d.status === 'live',
      );
      if (!anyActive) {
        const firstErr = data.destinations?.find((d) => d.error)?.error;
        showToast(firstErr || 'Could not start RTMP relay.', 'error');
        return;
      }

      // Open binary WebSocket stream ingest to feed live Program canvas + audio to server RTMP relay
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const sws = new WebSocket(`${proto}//${window.location.host}/ws/stream`);
      streamWsRef.current = sws;

      sws.onopen = () => {
        const combined = buildProgramCombinedStream();
        const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
          ? 'video/webm;codecs=vp8,opus'
          : 'video/webm';
        const sr = new MediaRecorder(combined, {
          mimeType: mime,
          videoBitsPerSecond: settingsRef.current.videoBitrateKbps * 1000,
          audioBitsPerSecond: settingsRef.current.audioBitrateKbps * 1000,
        });
        sr.ondataavailable = (ev) => {
          if (ev.data.size > 0 && sws.readyState === WebSocket.OPEN) {
            sws.send(ev.data);
          }
        };
        sr.start(250);
        streamRecorderRef.current = sr;
      };

      setIsStreaming(true);
      setStreamStartedAt(Date.now());
      showToast('Broadcast relay started for enabled destinations.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to start broadcast', 'error');
    }
  }, [buildProgramCombinedStream, platforms, showToast]);

  const stopStreaming = useCallback(
    async (specificPlatformId?: 'youtube' | 'facebook') => {
      const started = streamStartedAt || Date.now();
      await fetch('/api/broadcast/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(specificPlatformId ? { id: specificPlatformId } : {}),
      });

      if (!specificPlatformId) {
        if (streamRecorderRef.current && streamRecorderRef.current.state !== 'inactive') {
          streamRecorderRef.current.stop();
        }
        streamRecorderRef.current = null;
        streamWsRef.current?.close();
        streamWsRef.current = null;

        const enabledNames = platforms.filter((p) => p.enabled).map((p) => p.id.toUpperCase());
        const hadError = platforms.some((p) => p.enabled && p.status === 'error');
        const hadLive = platforms.some((p) => p.enabled && p.status === 'live');
        try {
          await fetch('/api/history', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: platforms.find((p) => p.enabled)?.title || settingsRef.current.projectName,
              platforms: enabledNames,
              startedAt: started,
              endedAt: Date.now(),
              status: hadLive && hadError ? 'partial_failure' : hadError ? 'failed' : 'completed',
            }),
          });
          await refreshHistory();
        } catch {}

        setIsStreaming(false);
        setStreamStartedAt(null);
      }
    },
    [platforms, refreshHistory, streamStartedAt],
  );

  // =========================================================================
  // Project Management (Save, Export, Import, Auto-Recovery)
  // =========================================================================
  const updateSettings = useCallback((patch: Partial<StudioSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const saveProjectToServer = useCallback(async () => {
    const snapshot = {
      version: 1,
      settings: settingsRef.current,
      scenes: scenesRef.current,
      graphics: graphicsRef.current,
      savedMultiviewLayouts,
      savedAt: Date.now(),
    };
    const res = await fetch('/api/project', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
    });
    if (res.ok) {
      setLastSavedAt(Date.now());
      showToast('Project saved & recovery snapshot updated.', 'success');
    }
  }, [savedMultiviewLayouts, showToast]);

  const exportProjectJson = useCallback(() => {
    const snapshot = {
      version: 1,
      settings: settingsRef.current,
      scenes: scenesRef.current,
      graphics: graphicsRef.current,
      savedMultiviewLayouts,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${settingsRef.current.projectName.replace(/\s+/g, '_')}.wls.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [savedMultiviewLayouts]);

  const importProjectJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const data = JSON.parse(text) as {
          settings?: Partial<StudioSettings>;
          scenes?: Scene[];
          graphics?: GraphicOverlay[];
          savedMultiviewLayouts?: SavedMultiviewLayout[];
        };
        if (data.settings) setSettings((prev) => ({ ...prev, ...data.settings }));
        if (Array.isArray(data.scenes) && data.scenes.length > 0) {
          setScenes(data.scenes);
          setPreviewSceneId(data.scenes[0].id);
          setProgramSceneId(data.scenes[0].id);
        }
        if (Array.isArray(data.graphics)) setGraphics(data.graphics);
        if (Array.isArray(data.savedMultiviewLayouts)) {
          setSavedMultiviewLayouts(data.savedMultiviewLayouts);
        }
        showToast(`Imported project: ${file.name}`, 'success');
      } catch {
        showToast('Invalid project JSON file.', 'error');
      }
    },
    [showToast],
  );

  const resetNewProject = useCallback(() => {
    setScenes(DEFAULT_SCENES);
    setGraphics(DEFAULT_GRAPHICS);
    setPreviewSceneId(DEFAULT_SCENES[0].id);
    setProgramSceneId(DEFAULT_SCENES[0].id);
    setSettings((prev) => ({ ...prev, projectName: 'Untitled Production' }));
    showToast('Started new clean production project.', 'info');
  }, [showToast]);

  const deleteHistoryEntry = useCallback(
    async (id: string) => {
      await fetch(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await refreshHistory();
    },
    [refreshHistory],
  );

  // Global Studio Keyboard Shortcuts (ignored when typing inside inputs/textareas)
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const sc = settingsRef.current.shortcuts;
      if (ev.code === sc.take) {
        ev.preventDefault();
        triggerTake();
      } else if (ev.code === sc.cut && !ev.ctrlKey && !ev.metaKey) {
        ev.preventDefault();
        triggerTake('cut');
      } else if (ev.code === sc.toggleMultiview && !ev.ctrlKey && !ev.metaKey) {
        ev.preventDefault();
        setActiveNav('studio');
        setStudioSubMode((m) => (m === 'studio' ? 'multiview' : 'studio'));
      } else if (ev.code === sc.muteMaster && !ev.ctrlKey && !ev.metaKey) {
        ev.preventDefault();
        setMasterMuted(!masterMuted);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [masterMuted, setMasterMuted, triggerTake]);

  const t = useMemo(() => TRANSLATIONS[settings.language], [settings.language]);

  const value: StudioContextValue = {
    activeNav,
    setActiveNav,
    studioSubMode,
    setStudioSubMode,
    t,
    settings,
    updateSettings,
    serverHealth,
    signalingConnected,
    saveProjectToServer,
    exportProjectJson,
    importProjectJson,
    resetNewProject,
    lastSavedAt,
    toastMessage,
    showToast,
    sources,
    selectedSourceId,
    setSelectedSourceId,
    addCameraSource,
    addScreenCaptureSource,
    addFileSource,
    addNetworkOrBrowserSource,
    addAudioDeviceSource,
    updateSource,
    duplicateSource,
    removeSource,
    reconnectSource,
    scenes,
    previewSceneId,
    programSceneId,
    setPreviewSceneId,
    selectedSceneItemId,
    setSelectedSceneItemId,
    transitionType,
    setTransitionType,
    transitionDurationMs,
    setTransitionDurationMs,
    triggerTake,
    sendSourceToPreview,
    quickTakeSource,
    createScene,
    renameScene,
    duplicateScene,
    deleteScene,
    updateScene,
    addSourceToScene,
    addGraphicToScene,
    updateSceneItem,
    removeSceneItem,
    reorderSceneItem,
    applySplitScreenLayout,
    registerPreviewCanvas,
    registerProgramCanvas,
    openPopoutProgramMonitor,
    graphics,
    addGraphic,
    updateGraphic,
    deleteGraphic,
    audioChannels,
    audioLevels,
    masterVolume,
    masterMuted,
    setMasterVolume,
    setMasterMuted,
    updateAudioChannel,
    multiviewMode,
    setMultiviewMode,
    multiviewPreset,
    setMultiviewPreset,
    multiviewTiles,
    updateMultiviewTile,
    reorderMultiviewTiles,
    savedMultiviewLayouts,
    saveCurrentMultiviewLayout,
    restoreMultiviewLayout,
    deleteMultiviewLayout,
    invites,
    remoteDevices,
    pendingRequests,
    generateInvite,
    deleteInvite,
    approveDevice,
    rejectDevice,
    revokeDevice,
    renameDevice,
    updateDevicePermissions,
    deleteDevice,
    sendRemoteCommand,
    intercomActiveTargets,
    intercomVolume,
    toggleIntercom,
    setIntercomDeviceVolume,
    platforms,
    updatePlatform,
    refreshOAuthStatus,
    isStreaming,
    streamStartedAt,
    startStreaming,
    stopStreaming,
    recordingState,
    recordingStartedAt,
    recordingElapsedSec,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    recordings,
    deleteRecording,
    history,
    deleteHistoryEntry,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}
