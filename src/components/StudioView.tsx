import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Copy,
  Eye,
  EyeOff,
  Film,
  Flashlight,
  Grid2x2,
  Headphones,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Monitor,
  MonitorUp,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Scissors,
  Smartphone,
  Square,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import type { TransitionType } from '../types/studio';
import { MultiviewPanel } from './MultiviewPanel';

function formatTimecode(totalSec: number): string {
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export const StudioView: React.FC = () => {
  const {
    t,
    studioSubMode,
    setStudioSubMode,
    scenes,
    previewSceneId,
    programSceneId,
    setPreviewSceneId,
    sources,
    selectedSourceId,
    setSelectedSourceId,
    selectedSceneItemId,
    setSelectedSceneItemId,
    transitionType,
    setTransitionType,
    transitionDurationMs,
    setTransitionDurationMs,
    triggerTake,
    createScene,
    renameScene,
    deleteScene,
    addCameraSource,
    addScreenCaptureSource,
    addFileSource,
    addSourceToScene,
    updateSource,
    removeSource,
    updateSceneItem,
    registerPreviewCanvas,
    registerProgramCanvas,
    openPopoutProgramMonitor,
    audioChannels,
    audioLevels,
    masterVolume,
    masterMuted,
    setMasterVolume,
    setMasterMuted,
    updateAudioChannel,
    platforms,
    isStreaming,
    streamStartedAt,
    startStreaming,
    stopStreaming,
    recordingState,
    recordingElapsedSec,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    settings,
    updateSettings,
    remoteDevices,
    sendRemoteCommand,
    setActiveNav,
  } = useStudio();

  const [leftTab, setLeftTab] = useState<'scenes' | 'sources'>('scenes');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [streamElapsedSec, setStreamElapsedSec] = useState(0);
  const [showQuickAddMenu, setShowQuickAddMenu] = useState(false);

  const previewMonitorRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fileKindRef = useRef<'video_file' | 'image_file'>('video_file');

  useEffect(() => {
    if (!isStreaming || !streamStartedAt) {
      setStreamElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => {
      setStreamElapsedSec(Math.floor((Date.now() - streamStartedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isStreaming, streamStartedAt]);

  const previewScene = useMemo(
    () => scenes.find((s) => s.id === previewSceneId),
    [scenes, previewSceneId],
  );
  const programScene = useMemo(
    () => scenes.find((s) => s.id === programSceneId),
    [scenes, programSceneId],
  );

  const selectedSource = useMemo(
    () => sources.find((s) => s.id === selectedSourceId) ?? null,
    [sources, selectedSourceId],
  );

  const selectedLayer = useMemo(() => {
    if (!previewScene) return null;
    if (selectedSceneItemId) {
      const byId = previewScene.items.find((i) => i.id === selectedSceneItemId);
      if (byId) return byId;
    }
    if (selectedSourceId) {
      return previewScene.items.find((i) => i.sourceId === selectedSourceId) ?? null;
    }
    return null;
  }, [previewScene, selectedSceneItemId, selectedSourceId]);

  const matchedRemoteDevice = useMemo(() => {
    if (!selectedSource?.remoteDeviceId) return null;
    return remoteDevices.find((d) => d.id === selectedSource.remoteDeviceId) ?? null;
  }, [remoteDevices, selectedSource]);

  const youtube = platforms.find((p) => p.id === 'youtube');
  const facebook = platforms.find((p) => p.id === 'facebook');

  const handleFullscreenPreview = () => {
    if (previewMonitorRef.current?.requestFullscreen) {
      previewMonitorRef.current.requestFullscreen().catch(() => {});
    }
  };

  if (studioSubMode === 'multiview') {
    return (
      <div className="flex flex-col h-full min-h-0">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.08] bg-[#0F131C] shrink-0">
          <div className="flex items-center gap-3">
            <h1 className="text-sm font-semibold text-white">{t.studio.multiview}</h1>
            <span className="text-xs text-slate-500">·</span>
            <span className="text-xs text-slate-400 tabular-nums">
              {sources.filter((s) => !s.isAudioOnly).length} Video Sources
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openPopoutProgramMonitor}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 bg-[#1A2130] hover:bg-[#232D42] rounded border border-white/[0.08] whitespace-nowrap"
            >
              <PictureInPicture2 className="w-3.5 h-3.5" />
              {t.studio.popoutProgram}
            </button>
            <button
              type="button"
              onClick={() => setStudioSubMode('studio')}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#3B82F6] hover:bg-[#2563EB] rounded whitespace-nowrap"
            >
              <Monitor className="w-3.5 h-3.5" />
              {t.studio.studioView}
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-hidden">
          <MultiviewPanel />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#0B0E14]">
      {/* Hidden File Input for quick video/image loading */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            addFileSource(file, fileKindRef.current);
          }
          e.target.value = '';
        }}
      />

      {/* Top Studio Production Bar */}
      <div className="flex items-center justify-between gap-4 px-4 py-2 border-b border-white/[0.08] bg-[#0F131C] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1 p-0.5 bg-[#151B27] rounded border border-white/[0.06]">
            <button
              type="button"
              onClick={() => setStudioSubMode('studio')}
              className="px-2.5 py-1 text-xs font-medium rounded bg-[#232D42] text-white whitespace-nowrap"
            >
              {t.studio.studioView}
            </button>
            <button
              type="button"
              onClick={() => setStudioSubMode('multiview')}
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded text-slate-400 hover:text-white whitespace-nowrap"
            >
              <Grid2x2 className="w-3.5 h-3.5" />
              {t.studio.multiview}
            </button>
          </div>

          <span className="text-xs text-slate-500 hidden sm:inline">·</span>
          <span className="text-xs font-mono tabular-nums text-slate-400 hidden sm:inline">
            {settings.outputResolution.toUpperCase()} / {settings.outputFps} FPS /{' '}
            {settings.videoBitrateKbps} kbps
          </span>
        </div>

        {/* Platform Status & Broadcast Controls */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden xl:flex items-center gap-3 text-xs text-slate-400">
            <button
              type="button"
              onClick={() => setActiveNav('broadcast')}
              className="hover:text-white transition-colors whitespace-nowrap"
            >
              YouTube:{' '}
              <span
                className={
                  youtube?.status === 'live'
                    ? 'text-emerald-400 font-medium'
                    : youtube?.status === 'error'
                      ? 'text-rose-400 font-medium'
                      : youtube?.oauthConnected
                        ? 'text-sky-400'
                        : 'text-slate-500'
                }
              >
                {youtube?.status === 'live'
                  ? 'Live'
                  : youtube?.status === 'error'
                    ? 'Error'
                    : youtube?.oauthConnected
                      ? 'Ready'
                      : 'Disconnected'}
              </span>
            </button>
            <span className="text-slate-600">·</span>
            <button
              type="button"
              onClick={() => setActiveNav('broadcast')}
              className="hover:text-white transition-colors whitespace-nowrap"
            >
              Facebook:{' '}
              <span
                className={
                  facebook?.status === 'live'
                    ? 'text-emerald-400 font-medium'
                    : facebook?.status === 'error'
                      ? 'text-rose-400 font-medium'
                      : facebook?.oauthConnected
                        ? 'text-sky-400'
                        : 'text-slate-500'
                }
              >
                {facebook?.status === 'live'
                  ? 'Live'
                  : facebook?.status === 'error'
                    ? 'Error'
                    : facebook?.oauthConnected
                      ? 'Ready'
                      : 'Disconnected'}
              </span>
            </button>
          </div>

          <div className="h-4 w-px bg-white/10 hidden xl:block" />

          {/* Recording Controls */}
          <div className="flex items-center gap-1.5">
            {recordingState === 'idle' ? (
              <button
                type="button"
                onClick={startRecording}
                title="Start local recording"
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-100 bg-[#1B2333] hover:bg-[#253047] border border-white/10 rounded whitespace-nowrap"
              >
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                {t.studio.startRecording}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={recordingState === 'paused' ? resumeRecording : pauseRecording}
                  className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded whitespace-nowrap"
                >
                  {recordingState === 'paused' ? (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      {t.studio.resumeRecording}
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      {t.studio.pauseRecording}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={stopRecording}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono font-medium text-white bg-rose-600 hover:bg-rose-700 rounded whitespace-nowrap tabular-nums"
                >
                  <Square className="w-3 h-3 fill-current" />
                  REC {formatTimecode(recordingElapsedSec)}
                </button>
              </>
            )}
          </div>

          {/* Streaming Control */}
          <button
            type="button"
            onClick={() => (isStreaming ? stopStreaming() : startStreaming())}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap tabular-nums ${
              isStreaming
                ? 'bg-[#E11D48] hover:bg-[#BE123C] text-white'
                : 'bg-[#3B82F6] hover:bg-[#2563EB] text-white'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            {isStreaming
              ? `${t.studio.stopStreaming} ${formatTimecode(streamElapsedSec)}`
              : t.studio.startStreaming}
          </button>
        </div>
      </div>

      {/* Main 3-Column Studio Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_270px] overflow-hidden">
        {/* LEFT PANEL: Scenes & Sources */}
        <section className="flex flex-col min-h-0 border-r border-white/[0.08] bg-[#10151F]">
          <div className="grid grid-cols-2 border-b border-white/[0.08] shrink-0">
            <button
              type="button"
              onClick={() => setLeftTab('scenes')}
              className={`py-2.5 text-xs font-semibold transition-colors ${
                leftTab === 'scenes'
                  ? 'text-white bg-[#171E2C] border-b-2 border-[#3B82F6]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.studio.scenes} ({scenes.length})
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('sources')}
              className={`py-2.5 text-xs font-semibold transition-colors ${
                leftTab === 'sources'
                  ? 'text-white bg-[#171E2C] border-b-2 border-[#3B82F6]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.studio.sources} ({sources.length})
            </button>
          </div>

          {leftTab === 'scenes' ? (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="p-2 border-b border-white/[0.06] flex items-center justify-between">
                <span className="text-xs text-slate-400 px-1">Production Scenes</span>
                <button
                  type="button"
                  onClick={() => createScene(`Scene ${scenes.length + 1}`)}
                  className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-200 bg-[#1B2333] hover:bg-[#263147] rounded"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.studio.addScene}
                </button>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04]">
                {scenes.map((scene) => {
                  const isPrev = scene.id === previewSceneId;
                  const isProg = scene.id === programSceneId;
                  return (
                    <div
                      key={scene.id}
                      onClick={() => {
                        setPreviewSceneId(scene.id);
                        if (settings.quickTakeEnabled) {
                          triggerTake(transitionType, scene.id);
                        }
                      }}
                      className={`group flex items-center justify-between gap-2 px-3 py-2.5 cursor-pointer transition-colors ${
                        isProg
                          ? 'bg-rose-500/10'
                          : isPrev
                            ? 'bg-emerald-500/10'
                            : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        {renamingId === scene.id ? (
                          <input
                            autoFocus
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onBlur={() => {
                              if (renameDraft.trim()) renameScene(scene.id, renameDraft.trim());
                              setRenamingId(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                if (renameDraft.trim()) renameScene(scene.id, renameDraft.trim());
                                setRenamingId(null);
                              }
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full px-1.5 py-0.5 text-xs bg-[#0B0E14] text-white border border-[#3B82F6] rounded outline-none"
                          />
                        ) : (
                          <div
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              setRenamingId(scene.id);
                              setRenameDraft(scene.name);
                            }}
                            className="text-xs font-medium text-slate-100 truncate"
                          >
                            {scene.name}
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-400">
                          <span>{scene.items.length} layers</span>
                          {isProg && (
                            <>
                              <span>·</span>
                              <span className="text-rose-400 font-semibold">PROGRAM</span>
                            </>
                          )}
                          {isPrev && (
                            <>
                              <span>·</span>
                              <span className="text-emerald-400 font-semibold">PREVIEW</span>
                            </>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteScene(scene.id);
                        }}
                        disabled={scenes.length <= 1}
                        title="Delete scene"
                        className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-400 disabled:opacity-20"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="p-2 border-b border-white/[0.06] relative">
                <button
                  type="button"
                  onClick={() => setShowQuickAddMenu((v) => !v)}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium text-white bg-[#3B82F6] hover:bg-[#2563EB] rounded"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.studio.addSource}
                </button>
                {showQuickAddMenu && (
                  <div className="absolute left-2 right-2 top-11 z-30 bg-[#171E2C] border border-white/10 rounded shadow-xl py-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setShowQuickAddMenu(false);
                        addCameraSource('webcam', 'Studio Webcam');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left text-slate-200 hover:bg-white/[0.06]"
                    >
                      <Camera className="w-3.5 h-3.5 text-sky-400" />
                      Webcam / USB / Capture Card
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowQuickAddMenu(false);
                        addScreenCaptureSource('display_capture');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left text-slate-200 hover:bg-white/[0.06]"
                    >
                      <MonitorUp className="w-3.5 h-3.5 text-emerald-400" />
                      Display / Window Capture
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowQuickAddMenu(false);
                        fileKindRef.current = 'video_file';
                        if (fileInputRef.current) {
                          fileInputRef.current.accept = 'video/*';
                          fileInputRef.current.click();
                        }
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left text-slate-200 hover:bg-white/[0.06]"
                    >
                      <Film className="w-3.5 h-3.5 text-amber-400" />
                      Video File
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowQuickAddMenu(false);
                        fileKindRef.current = 'image_file';
                        if (fileInputRef.current) {
                          fileInputRef.current.accept = 'image/*';
                          fileInputRef.current.click();
                        }
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left text-slate-200 hover:bg-white/[0.06]"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-indigo-400" />
                      Image File
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowQuickAddMenu(false);
                        setActiveNav('remote-devices');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left text-slate-200 hover:bg-white/[0.06]"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-rose-400" />
                      Pair Android Remote Camera
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04]">
                {sources.length === 0 ? (
                  <div className="p-4 text-xs text-slate-400 space-y-2">
                    <p>No active sources yet.</p>
                    <p className="text-slate-500">
                      Add a real Webcam, Screen Capture, Media File, or pair an Android phone from
                      Remote Devices.
                    </p>
                  </div>
                ) : (
                  sources.map((src) => {
                    const selected = src.id === selectedSourceId;
                    return (
                      <div
                        key={src.id}
                        onClick={() => setSelectedSourceId(src.id)}
                        className={`px-3 py-2 cursor-pointer transition-colors ${
                          selected ? 'bg-[#1D2638]' : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-100 truncate">
                            {src.name}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                addSourceToScene(previewSceneId, src.id);
                              }}
                              title="Add to Preview Scene"
                              className="p-1 text-slate-400 hover:text-emerald-400"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateSource(src.id, { visible: !src.visible });
                              }}
                              title="Toggle visibility"
                              className="p-1 text-slate-400 hover:text-white"
                            >
                              {src.visible ? (
                                <Eye className="w-3.5 h-3.5" />
                              ) : (
                                <EyeOff className="w-3.5 h-3.5 text-slate-600" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateSource(src.id, { locked: !src.locked });
                              }}
                              title="Lock/unlock source"
                              className="p-1 text-slate-400 hover:text-white"
                            >
                              {src.locked ? (
                                <Lock className="w-3.5 h-3.5 text-amber-400" />
                              ) : (
                                <Unlock className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeSource(src.id);
                              }}
                              title="Delete source"
                              className="p-1 text-slate-400 hover:text-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-400">
                          <span
                            className={
                              src.status === 'connected'
                                ? 'text-emerald-400'
                                : src.status === 'error'
                                  ? 'text-rose-400'
                                  : 'text-slate-500'
                            }
                          >
                            {src.status === 'connected'
                              ? t.common.connected
                              : src.status === 'connecting'
                                ? t.common.connecting
                                : t.common.disconnected}
                          </span>
                          <span>·</span>
                          <span className="truncate">{src.group}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </section>

        {/* CENTER PANEL: Independent Preview & Program Monitors + Transition Deck */}
        <section className="flex flex-col min-h-0 p-3 gap-3 overflow-y-auto bg-[#0B0E14]">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 flex-1 min-h-[240px]">
            {/* PREVIEW MONITOR */}
            <div
              ref={previewMonitorRef}
              className="flex flex-col bg-[#111622] border border-emerald-500/40 rounded overflow-hidden"
            >
              <div className="flex items-center justify-between px-3 py-1.5 bg-[#151C2B] border-b border-white/[0.08]">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-emerald-400 tracking-wide">
                    {t.studio.preview}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-300 truncate">{previewScene?.name}</span>
                </div>
                <button
                  type="button"
                  onClick={handleFullscreenPreview}
                  title={t.studio.fullscreen}
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 flex items-center justify-center bg-black p-1 min-h-[180px]">
                <canvas
                  ref={registerPreviewCanvas}
                  width={960}
                  height={540}
                  className="w-full h-full max-h-full object-contain bg-black"
                />
              </div>
            </div>

            {/* PROGRAM MONITOR (LIVE OUTPUT) */}
            <div className="flex flex-col bg-[#111622] border border-rose-500/60 rounded overflow-hidden">
              <div className="flex items-center justify-between px-3 py-1.5 bg-[#1C1219] border-b border-rose-500/20">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-rose-400 tracking-wide">
                    {t.studio.program}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-200 truncate">{programScene?.name}</span>
                  <span className="text-slate-600">·</span>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      isStreaming ? 'text-rose-400' : 'text-slate-400'
                    }`}
                  >
                    {isStreaming ? t.studio.live : t.studio.standby}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={openPopoutProgramMonitor}
                  title={t.studio.popoutProgram}
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <PictureInPicture2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 flex items-center justify-center bg-black p-1 min-h-[180px]">
                <canvas
                  ref={registerProgramCanvas}
                  width={960}
                  height={540}
                  className="w-full h-full max-h-full object-contain bg-black"
                />
              </div>
            </div>
          </div>

          {/* TRANSITION CONTROL DECK */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#121722] border border-white/[0.08] rounded shrink-0">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1 p-0.5 bg-[#0B0E14] rounded border border-white/[0.08]">
                {(['cut', 'fade', 'dissolve', 'stinger'] as TransitionType[]).map((tr) => (
                  <button
                    key={tr}
                    type="button"
                    onClick={() => setTransitionType(tr)}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      transitionType === tr
                        ? 'bg-[#253147] text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t.studio[tr]}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 pl-2">
                <label className="text-xs text-slate-400 whitespace-nowrap">
                  {t.studio.duration}
                </label>
                <input
                  type="range"
                  min={100}
                  max={2000}
                  step={50}
                  value={transitionDurationMs}
                  onChange={(e) => setTransitionDurationMs(Number(e.target.value))}
                  className="w-24 studio-slider"
                />
                <span className="text-xs font-mono tabular-nums text-slate-300 w-14">
                  {transitionDurationMs}ms
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={settings.quickTakeEnabled}
                  onChange={(e) => updateSettings({ quickTakeEnabled: e.target.checked })}
                  className="rounded border-slate-600 bg-[#0B0E14] text-[#3B82F6]"
                />
                {t.studio.quickTake}
              </label>

              <button
                type="button"
                onClick={() => triggerTake('cut')}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-100 bg-[#1F2937] hover:bg-[#2B374A] border border-white/10 rounded whitespace-nowrap"
              >
                <Scissors className="w-3.5 h-3.5" />
                {t.studio.cut}
              </button>

              <button
                type="button"
                onClick={() => triggerTake()}
                className="flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-[#E11D48] hover:bg-[#BE123C] rounded transition-colors whitespace-nowrap"
              >
                <Zap className="w-3.5 h-3.5" />
                {t.studio.take}
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT PANEL: Source & Layer Properties */}
        <section className="flex flex-col min-h-0 border-l border-white/[0.08] bg-[#10151F] overflow-y-auto">
          <div className="px-3.5 py-2.5 border-b border-white/[0.08] shrink-0">
            <h2 className="text-xs font-semibold text-white">{t.studio.properties}</h2>
          </div>

          {!selectedSource && !selectedLayer ? (
            <div className="p-4 text-xs text-slate-400 leading-relaxed">
              {t.studio.noSourceSelected}
            </div>
          ) : (
            <div className="p-3.5 space-y-4 text-xs">
              {selectedSource && (
                <div className="space-y-2.5 pb-3 border-b border-white/[0.08]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white truncate">{selectedSource.name}</span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {selectedSource.resolution || '—'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Type: {selectedSource.kind.replace(/_/g, ' ')} ·{' '}
                    {selectedSource.fps ? `${selectedSource.fps} FPS` : 'Live'}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] text-slate-400 block">Source Name</label>
                    <input
                      value={selectedSource.name}
                      onChange={(e) => updateSource(selectedSource.id, { name: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-xs text-white outline-none focus:border-[#3B82F6]"
                    />
                  </div>

                  {selectedSource.kind === 'browser_source' && (
                    <div className="space-y-1.5">
                      <label className="text-[11px] text-slate-400 block">Browser / Media URL</label>
                      <input
                        value={selectedSource.url || ''}
                        onChange={(e) => updateSource(selectedSource.id, { url: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-xs text-white outline-none focus:border-[#3B82F6]"
                      />
                    </div>
                  )}

                  {/* Remote Android Camera Live Controls right inside Properties */}
                  {matchedRemoteDevice && matchedRemoteDevice.online && (
                    <div className="pt-2 space-y-2 border-t border-white/[0.06]">
                      <div className="font-medium text-sky-400">Remote Mobile Camera Control</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            sendRemoteCommand(matchedRemoteDevice.id, 'switch-camera', 'environment')
                          }
                          className="px-2 py-1.5 bg-[#1B2333] hover:bg-[#253047] rounded text-slate-200"
                        >
                          Back Cam
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            sendRemoteCommand(matchedRemoteDevice.id, 'switch-camera', 'user')
                          }
                          className="px-2 py-1.5 bg-[#1B2333] hover:bg-[#253047] rounded text-slate-200"
                        >
                          Front Cam
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            sendRemoteCommand(
                              matchedRemoteDevice.id,
                              'toggle-torch',
                              !matchedRemoteDevice.telemetry?.torchOn,
                            )
                          }
                          className="flex items-center justify-center gap-1 px-2 py-1.5 bg-[#1B2333] hover:bg-[#253047] rounded text-slate-200"
                        >
                          <Flashlight className="w-3.5 h-3.5" />
                          Torch
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            sendRemoteCommand(
                              matchedRemoteDevice.id,
                              'toggle-mic',
                              !matchedRemoteDevice.telemetry?.micMuted,
                            )
                          }
                          className="flex items-center justify-center gap-1 px-2 py-1.5 bg-[#1B2333] hover:bg-[#253047] rounded text-slate-200"
                        >
                          {matchedRemoteDevice.telemetry?.micMuted ? (
                            <MicOff className="w-3.5 h-3.5 text-rose-400" />
                          ) : (
                            <Mic className="w-3.5 h-3.5 text-emerald-400" />
                          )}
                          Mic
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          defaultValue="1080p"
                          onChange={(e) =>
                            sendRemoteCommand(matchedRemoteDevice.id, 'set-resolution', e.target.value)
                          }
                          className="px-2 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-xs text-slate-200"
                        >
                          <option value="720p">720p HD</option>
                          <option value="1080p">1080p Full HD</option>
                        </select>
                        <select
                          defaultValue="30"
                          onChange={(e) =>
                            sendRemoteCommand(matchedRemoteDevice.id, 'set-fps', Number(e.target.value))
                          }
                          className="px-2 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-xs text-slate-200"
                        >
                          <option value="24">24 FPS</option>
                          <option value="30">30 FPS</option>
                          <option value="60">60 FPS</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => sendRemoteCommand(matchedRemoteDevice.id, 'reconnect')}
                        className="w-full flex items-center justify-center gap-1.5 py-1.5 bg-[#1B2333] hover:bg-[#253047] rounded text-slate-300"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Request Reconnect
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Layer Transform: Position, Scale, Rotation, Crop */}
              {selectedLayer && previewScene ? (
                <div className="space-y-3">
                  <div className="font-semibold text-slate-200">
                    Layer Transform ({previewScene.name})
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-400">X (%)</label>
                      <input
                        type="number"
                        value={Math.round(selectedLayer.x)}
                        onChange={(e) =>
                          updateSceneItem(previewScene.id, selectedLayer.id, {
                            x: Number(e.target.value),
                          })
                        }
                        className="w-full mt-0.5 px-2 py-1 bg-[#0B0E14] border border-white/10 rounded font-mono tabular-nums text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400">Y (%)</label>
                      <input
                        type="number"
                        value={Math.round(selectedLayer.y)}
                        onChange={(e) =>
                          updateSceneItem(previewScene.id, selectedLayer.id, {
                            y: Number(e.target.value),
                          })
                        }
                        className="w-full mt-0.5 px-2 py-1 bg-[#0B0E14] border border-white/10 rounded font-mono tabular-nums text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400">Width (%)</label>
                      <input
                        type="number"
                        min={5}
                        max={100}
                        value={Math.round(selectedLayer.width)}
                        onChange={(e) =>
                          updateSceneItem(previewScene.id, selectedLayer.id, {
                            width: Number(e.target.value),
                          })
                        }
                        className="w-full mt-0.5 px-2 py-1 bg-[#0B0E14] border border-white/10 rounded font-mono tabular-nums text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400">Height (%)</label>
                      <input
                        type="number"
                        min={5}
                        max={100}
                        value={Math.round(selectedLayer.height)}
                        onChange={(e) =>
                          updateSceneItem(previewScene.id, selectedLayer.id, {
                            height: Number(e.target.value),
                          })
                        }
                        className="w-full mt-0.5 px-2 py-1 bg-[#0B0E14] border border-white/10 rounded font-mono tabular-nums text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Rotation</span>
                      <span className="font-mono tabular-nums">{selectedLayer.rotation}°</span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={selectedLayer.rotation}
                      onChange={(e) =>
                        updateSceneItem(previewScene.id, selectedLayer.id, {
                          rotation: Number(e.target.value),
                        })
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Opacity</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(selectedLayer.opacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={selectedLayer.opacity}
                      onChange={(e) =>
                        updateSceneItem(previewScene.id, selectedLayer.id, {
                          opacity: Number(e.target.value),
                        })
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="space-y-1.5 pt-1 border-t border-white/[0.06]">
                    <div className="text-[11px] font-medium text-slate-300">Crop (%)</div>
                    <div className="grid grid-cols-2 gap-2">
                      {(['cropTop', 'cropBottom', 'cropLeft', 'cropRight'] as const).map((key) => (
                        <div key={key}>
                          <label className="text-[10px] text-slate-500">
                            {key.replace('crop', '')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={45}
                            value={selectedLayer[key]}
                            onChange={(e) =>
                              updateSceneItem(previewScene.id, selectedLayer.id, {
                                [key]: Math.min(45, Math.max(0, Number(e.target.value))),
                              })
                            }
                            className="w-full mt-0.5 px-2 py-1 bg-[#0B0E14] border border-white/10 rounded font-mono tabular-nums text-white"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updateSceneItem(previewScene.id, selectedLayer.id, {
                        x: 0,
                        y: 0,
                        width: 100,
                        height: 100,
                        rotation: 0,
                        cropTop: 0,
                        cropRight: 0,
                        cropBottom: 0,
                        cropLeft: 0,
                      })
                    }
                    className="w-full py-1.5 text-xs text-slate-300 bg-[#1B2333] hover:bg-[#253047] rounded"
                  >
                    Fit Full Screen (100%)
                  </button>
                </div>
              ) : (
                selectedSource && (
                  <button
                    type="button"
                    onClick={() => addSourceToScene(previewSceneId, selectedSource.id)}
                    className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-white bg-[#1F2937] hover:bg-[#2A374C] rounded"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Place in Preview Scene
                  </button>
                )
              )}
            </div>
          )}
        </section>
      </div>

      {/* BOTTOM PANEL: Real-Time Audio Mixer Strip */}
      <section className="h-[178px] border-t border-white/[0.08] bg-[#0F131C] flex flex-col shrink-0">
        <div className="flex items-center justify-between px-4 py-1.5 border-b border-white/[0.06]">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-white">{t.studio.audioMixer}</span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-400 tabular-nums">{audioChannels.length} active inputs</span>
          </div>
          <button
            type="button"
            onClick={() => setActiveNav('audio')}
            className="text-xs text-sky-400 hover:text-sky-300"
          >
            Open Full DSP & Routing
          </button>
        </div>

        <div className="flex-1 flex items-stretch overflow-x-auto divide-x divide-white/[0.06]">
          {/* Master Bus Channel */}
          <div className="w-56 shrink-0 p-3 bg-[#141A26] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">{t.studio.master}</span>
              <span className="text-[11px] font-mono tabular-nums text-slate-300">
                {Math.round(masterVolume * 100)}%
              </span>
            </div>

            {/* Real Master VU Meter */}
            <div className="h-2.5 w-full bg-[#090C12] rounded-sm overflow-hidden">
              <div
                className="h-full transition-all duration-75"
                style={{
                  width: `${Math.round(audioLevels.master * 100)}%`,
                  background:
                    audioLevels.master > 0.85
                      ? '#E11D48'
                      : audioLevels.master > 0.65
                        ? '#F59E0B'
                        : '#10B981',
                }}
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMasterMuted(!masterMuted)}
                className={`p-1.5 rounded border ${
                  masterMuted
                    ? 'bg-rose-500/20 border-rose-500/40 text-rose-400'
                    : 'bg-[#1C2436] border-white/10 text-slate-200'
                }`}
                title="Mute Master"
              >
                {masterMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.02}
                value={masterVolume}
                onChange={(e) => setMasterVolume(Number(e.target.value))}
                className="flex-1 studio-slider"
              />
            </div>
          </div>

          {/* Individual Audio Channels */}
          {audioChannels.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500 px-6">
              Add a camera with microphone, screen capture with system audio, or remote Android
              phone to monitor live audio channels.
            </div>
          ) : (
            audioChannels.map((ch) => {
              const level = audioLevels.channels[ch.id] ?? 0;
              return (
                <div key={ch.id} className="w-56 shrink-0 p-3 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-200 truncate">{ch.name}</span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400">
                      {Math.round(ch.volume * 100)}%
                    </span>
                  </div>

                  {/* Live RMS Audio Level Bar */}
                  <div className="h-2 w-full bg-[#090C12] rounded-sm overflow-hidden">
                    <div
                      className="h-full transition-all duration-75"
                      style={{
                        width: `${Math.round(level * 100)}%`,
                        background:
                          level > 0.85 ? '#E11D48' : level > 0.65 ? '#F59E0B' : '#10B981',
                      }}
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateAudioChannel(ch.id, { muted: !ch.muted })}
                      title="Mute channel"
                      className={`p-1 rounded border ${
                        ch.muted
                          ? 'bg-rose-500/20 border-rose-500/40 text-rose-400'
                          : 'bg-[#1A2130] border-white/10 text-slate-300'
                      }`}
                    >
                      {ch.muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateAudioChannel(ch.id, { broadcastEnabled: !ch.broadcastEnabled })
                      }
                      title="Route channel to live public broadcast"
                      className={`px-1.5 py-1 text-[10px] font-semibold rounded border whitespace-nowrap ${
                        ch.broadcastEnabled
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'bg-[#1A2130] border-white/10 text-slate-400'
                      }`}
                    >
                      {ch.broadcastEnabled ? t.studio.onAir : t.studio.offAir}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateAudioChannel(ch.id, { monitoring: !ch.monitoring })}
                      title={t.studio.monitor}
                      className={`p-1 rounded border ${
                        ch.monitoring
                          ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                          : 'bg-[#1A2130] border-white/10 text-slate-400'
                      }`}
                    >
                      <Headphones className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.02}
                      value={ch.volume}
                      onChange={(e) =>
                        updateAudioChannel(ch.id, { volume: Number(e.target.value) })
                      }
                      className="flex-1 min-w-[48px] studio-slider"
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
