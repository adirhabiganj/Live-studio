import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Maximize2,
  Pin,
  PinOff,
  Save,
  SlidersHorizontal,
  Star,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { mediaRegistry } from '../engine/mediaRegistry';
import type { MediaSourceItem, MultiviewPreset } from '../types/studio';

type FilterKind =
  | 'all'
  | 'cameras'
  | 'mobile'
  | 'studio_cameras'
  | 'screen_capture'
  | 'video_files'
  | 'network_sources'
  | 'connected'
  | 'disconnected'
  | 'favorites'
  | 'program';

const PRESET_OPTIONS: Array<{ id: MultiviewPreset; label: string; cols?: number }> = [
  { id: '2cam', label: '2 Camera', cols: 2 },
  { id: '4cam', label: '4 Camera', cols: 2 },
  { id: '6cam', label: '6 Camera', cols: 3 },
  { id: '8cam', label: '8 Camera', cols: 4 },
  { id: '12cam', label: '12 Camera', cols: 4 },
  { id: '16cam', label: '16 Camera', cols: 4 },
  { id: 'presenter_focus', label: 'Presenter Focus', cols: 3 },
  { id: 'news_production', label: 'News Production', cols: 3 },
  { id: 'interview', label: 'Interview', cols: 2 },
  { id: 'custom', label: 'Custom Layout', cols: 4 },
];

const TileVideoSurface: React.FC<{ source: MediaSourceItem }> = ({ source }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const sync = () => {
      const entry = mediaRegistry.get(source.id);
      const el = videoRef.current;
      if (!el) return;
      if (entry?.stream) {
        if (el.srcObject !== entry.stream) {
          el.srcObject = entry.stream;
          el.play().catch(() => {});
        }
      } else if (entry?.videoEl?.src) {
        if (el.src !== entry.videoEl.src) {
          el.srcObject = null;
          el.src = entry.videoEl.src;
          el.loop = true;
          el.play().catch(() => {});
        }
      }
    };
    sync();
    return mediaRegistry.subscribe(sync);
  }, [source.id]);

  const entry = mediaRegistry.get(source.id);

  if (entry?.imageEl && source.url) {
    return (
      <img
        src={source.url}
        alt={source.name}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover"
      />
    );
  }

  if (entry?.stream || entry?.videoEl) {
    return (
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="w-full h-full object-cover bg-black"
      />
    );
  }

  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-[#0D1119] text-slate-500 p-3 text-center">
      <div className="text-xs font-medium text-slate-300">{source.name}</div>
      <div className="text-[11px] font-mono mt-1">
        {source.status === 'disconnected' ? 'DISCONNECTED' : 'AWAITING SIGNAL'}
      </div>
    </div>
  );
};

export const MultiviewPanel: React.FC = () => {
  const {
    sources,
    scenes,
    previewSceneId,
    programSceneId,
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
    sendSourceToPreview,
    quickTakeSource,
    setSelectedSourceId,
    setStudioSubMode,
    updateSource,
    audioChannels,
    audioLevels,
    updateAudioChannel,
    setActiveNav,
  } = useStudio();

  const [filter, setFilter] = useState<FilterKind>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [showHidden, setShowHidden] = useState(false);
  const [page, setPage] = useState(0);
  const [layoutName, setLayoutName] = useState('');
  const [dragSourceId, setDragSourceId] = useState<string | null>(null);
  const [fullscreenSourceId, setFullscreenSourceId] = useState<string | null>(null);

  const previewScene = scenes.find((s) => s.id === previewSceneId);
  const programScene = scenes.find((s) => s.id === programSceneId);
  const programSourceIds = useMemo(
    () => new Set(programScene?.items.map((i) => i.sourceId).filter(Boolean) || []),
    [programScene],
  );
  const previewSourceIds = useMemo(
    () => new Set(previewScene?.items.map((i) => i.sourceId).filter(Boolean) || []),
    [previewScene],
  );

  const availableGroups = useMemo(() => {
    const set = new Set(sources.map((s) => s.group).filter(Boolean));
    return ['all', ...Array.from(set)];
  }, [sources]);

  const filteredTiles = useMemo(() => {
    const srcMap = new Map(sources.map((s) => [s.id, s]));
    return [...multiviewTiles]
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return a.order - b.order;
      })
      .filter((tile) => {
        if (!showHidden && tile.hidden) return false;
        const src = srcMap.get(tile.sourceId);
        if (!src || src.isAudioOnly) return false;
        if (groupFilter !== 'all' && src.group !== groupFilter) return false;

        switch (filter) {
          case 'cameras':
            return [
              'webcam',
              'usb_camera',
              'capture_card',
              'android_front',
              'android_back',
              'remote_guest',
            ].includes(src.kind);
          case 'mobile':
            return ['android_front', 'android_back', 'android_screen'].includes(src.kind);
          case 'studio_cameras':
            return ['webcam', 'usb_camera', 'capture_card'].includes(src.kind);
          case 'screen_capture':
            return ['display_capture', 'window_capture', 'android_screen'].includes(src.kind);
          case 'video_files':
            return ['video_file', 'image_file'].includes(src.kind);
          case 'network_sources':
            return ['browser_source', 'rtmp_source', 'srt_source', 'webrtc_source', 'remote_guest'].includes(src.kind);
          case 'connected':
            return src.status === 'connected';
          case 'disconnected':
            return src.status !== 'connected';
          case 'favorites':
            return src.favorite;
          case 'program':
            return programSourceIds.has(src.id);
          default:
            return true;
        }
      });
  }, [multiviewTiles, sources, showHidden, groupFilter, filter, programSourceIds]);

  // Pagination for >16 sources so rendering never slows down
  const pageSize = 16;
  const totalPages = Math.max(1, Math.ceil(filteredTiles.length / pageSize));
  const clampedPage = Math.min(page, totalPages - 1);
  const pageTiles = filteredTiles.slice(clampedPage * pageSize, (clampedPage + 1) * pageSize);

  // Adaptive grid columns per spec table (1 -> 1, 2 -> 2, 3-4 -> 2x2, 5-6 -> 3x2, 7-8 -> 4x2, 9-12 -> 4x3, 13-16 -> 4x4)
  const gridCols = useMemo(() => {
    if (multiviewMode === 'manual') {
      const presetInfo = PRESET_OPTIONS.find((p) => p.id === multiviewPreset);
      return presetInfo?.cols ?? 4;
    }
    const n = pageTiles.length;
    if (n <= 1) return 1;
    if (n <= 4) return 2;
    if (n <= 6) return 3;
    return 4;
  }, [multiviewMode, multiviewPreset, pageTiles.length]);

  const srcMap = useMemo(() => new Map(sources.map((s) => [s.id, s])), [sources]);

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#0B0E14]">
      {/* Multiview Control Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-white/[0.08] bg-[#10151F] shrink-0 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Adaptive vs Manual Mode */}
          <div className="flex items-center gap-0.5 p-0.5 bg-[#0B0E14] rounded border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setMultiviewMode('adaptive')}
              className={`px-2.5 py-1 rounded font-medium ${
                multiviewMode === 'adaptive' ? 'bg-[#3B82F6] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Adaptive Mode
            </button>
            <button
              type="button"
              onClick={() => setMultiviewMode('manual')}
              className={`px-2.5 py-1 rounded font-medium ${
                multiviewMode === 'manual' ? 'bg-[#3B82F6] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Manual Mode
            </button>
          </div>

          {/* Preset Layout Selector */}
          <select
            value={multiviewPreset}
            onChange={(e) => {
              setMultiviewMode('manual');
              setMultiviewPreset(e.target.value as MultiviewPreset);
            }}
            className="px-2.5 py-1 bg-[#0B0E14] border border-white/10 rounded text-slate-200"
          >
            {PRESET_OPTIONS.map((p) => (
              <option key={p.id} value={p.id}>
                Preset: {p.label}
              </option>
            ))}
          </select>

          {/* Source Filter */}
          <select
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value as FilterKind);
              setPage(0);
            }}
            className="px-2.5 py-1 bg-[#0B0E14] border border-white/10 rounded text-slate-200"
          >
            <option value="all">All Sources</option>
            <option value="cameras">Cameras</option>
            <option value="mobile">Mobile Cameras</option>
            <option value="studio_cameras">Studio Cameras</option>
            <option value="screen_capture">Screen Capture</option>
            <option value="video_files">Video Files</option>
            <option value="network_sources">Network Sources</option>
            <option value="connected">Connected</option>
            <option value="disconnected">Disconnected</option>
            <option value="favorites">Favorites</option>
            <option value="program">Program</option>
          </select>

          {/* Group Filter */}
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="px-2.5 py-1 bg-[#0B0E14] border border-white/10 rounded text-slate-200"
          >
            {availableGroups.map((g) => (
              <option key={g} value={g}>
                {g === 'all' ? 'All Groups' : g}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowHidden((v) => !v)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded border ${
              showHidden
                ? 'bg-[#1D2638] border-sky-500/40 text-sky-300'
                : 'bg-[#0B0E14] border-white/10 text-slate-400'
            }`}
          >
            {showHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            Hidden Tiles
          </button>
        </div>

        {/* Save / Restore Custom Layouts */}
        <div className="flex items-center gap-1.5">
          <input
            value={layoutName}
            onChange={(e) => setLayoutName(e.target.value)}
            placeholder="Layout name..."
            className="w-32 px-2 py-1 bg-[#0B0E14] border border-white/10 rounded text-xs text-white outline-none focus:border-[#3B82F6]"
          />
          <button
            type="button"
            onClick={() => {
              saveCurrentMultiviewLayout(layoutName);
              setLayoutName('');
            }}
            className="flex items-center gap-1 px-2.5 py-1 bg-[#1B2333] hover:bg-[#26324A] border border-white/10 rounded text-slate-200"
          >
            <Save className="w-3.5 h-3.5" />
            Save Layout
          </button>
          {savedMultiviewLayouts.length > 0 && (
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) restoreMultiviewLayout(e.target.value);
              }}
              className="px-2 py-1 bg-[#0B0E14] border border-white/10 rounded text-slate-200"
            >
              <option value="">Restore Saved...</option>
              {savedMultiviewLayouts.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Multiview Tile Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3">
        {pageTiles.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-3 border border-dashed border-white/10 rounded p-8">
            <div className="text-sm font-medium text-slate-200">No Video Sources in Multiview</div>
            <p className="text-xs text-slate-400 max-w-md">
              Connect a webcam, display capture, video file, or pair remote Android mobile cameras
              to monitor all live feeds simultaneously. Hiding a tile never disconnects its stream.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveNav('sources')}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#3B82F6] hover:bg-[#2563EB] rounded"
              >
                Add Local Sources
              </button>
              <button
                type="button"
                onClick={() => setActiveNav('remote-devices')}
                className="px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#1B2333] hover:bg-[#253047] rounded border border-white/10"
              >
                Pair Android Camera
              </button>
            </div>
          </div>
        ) : (
          <div
            className="grid gap-3 auto-rows-[minmax(190px,1fr)]"
            style={{ gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))` }}
          >
            {pageTiles.map((tile, idx) => {
              const src = srcMap.get(tile.sourceId);
              if (!src) return null;
              const isProg = programSourceIds.has(src.id);
              const isPrev = previewSourceIds.has(src.id);
              const audioCh = audioChannels.find((c) => c.sourceId === src.id);
              const audioLevel = audioCh ? audioLevels.channels[audioCh.id] ?? 0 : 0;

              const isFocusLead =
                multiviewMode === 'manual' &&
                (multiviewPreset === 'presenter_focus' || multiviewPreset === 'news_production') &&
                idx === 0;

              const colSpan = isFocusLead ? 2 : multiviewMode === 'manual' ? tile.colSpan : 1;
              const rowSpan = isFocusLead ? 2 : multiviewMode === 'manual' ? tile.rowSpan : 1;

              return (
                <div
                  key={tile.sourceId}
                  draggable={multiviewMode === 'manual'}
                  onDragStart={() => setDragSourceId(tile.sourceId)}
                  onDragOver={(e) => {
                    if (multiviewMode === 'manual') e.preventDefault();
                  }}
                  onDrop={() => {
                    if (dragSourceId && multiviewMode === 'manual') {
                      reorderMultiviewTiles(dragSourceId, tile.sourceId);
                    }
                    setDragSourceId(null);
                  }}
                  onDoubleClick={() =>
                    setFullscreenSourceId((cur) => (cur === src.id ? null : src.id))
                  }
                  style={{
                    gridColumn: `span ${Math.min(colSpan, gridCols)} / span ${Math.min(colSpan, gridCols)}`,
                    gridRow: `span ${rowSpan} / span ${rowSpan}`,
                  }}
                  className={`relative flex flex-col bg-[#111622] rounded overflow-hidden border transition-colors ${
                    isProg
                      ? 'border-rose-500'
                      : isPrev
                        ? 'border-emerald-500'
                        : 'border-white/[0.1]'
                  } ${tile.hidden ? 'opacity-50' : ''}`}
                >
                  {/* Video Surface */}
                  <div className="relative flex-1 min-h-[130px] bg-black overflow-hidden">
                    <TileVideoSurface source={src} />

                    {/* Top Overlay Strip (scrim for WCAG legibility) */}
                    <div className="absolute inset-x-0 top-0 flex items-center justify-between px-2.5 py-1.5 bg-gradient-to-b from-black/80 via-black/40 to-transparent text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-white truncate">{src.name}</span>
                        <span className="text-slate-400">·</span>
                        <span
                          className={
                            src.status === 'connected' ? 'text-emerald-400' : 'text-rose-400'
                          }
                        >
                          {src.status === 'connected' ? 'Live' : 'Offline'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 font-mono font-semibold">
                        {isProg && <span className="text-rose-400">PGM</span>}
                        {isPrev && <span className="text-emerald-400">PVW</span>}
                      </div>
                    </div>

                    {/* Live Audio Activity Meter */}
                    {audioCh && (
                      <div className="absolute left-0 right-0 bottom-0 h-1 bg-black/70">
                        <div
                          className="h-full transition-all duration-75"
                          style={{
                            width: `${Math.round(audioLevel * 100)}%`,
                            background:
                              audioLevel > 0.85
                                ? '#E11D48'
                                : audioLevel > 0.65
                                  ? '#F59E0B'
                                  : '#10B981',
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Tile Bottom Controls */}
                  <div className="flex items-center justify-between gap-1 px-2 py-1.5 bg-[#131926] border-t border-white/[0.06] text-[11px]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => sendSourceToPreview(src.id)}
                        className="px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-medium"
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => quickTakeSource(src.id)}
                        className="flex items-center gap-0.5 px-2 py-1 rounded bg-rose-600/80 hover:bg-rose-600 text-white font-medium"
                      >
                        <Zap className="w-3 h-3" />
                        Take
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      {audioCh && (
                        <button
                          type="button"
                          onClick={() =>
                            updateAudioChannel(audioCh.id, { muted: !audioCh.muted })
                          }
                          title="Mute/Unmute"
                          className="p-1 text-slate-400 hover:text-white"
                        >
                          {audioCh.muted ? (
                            <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => updateSource(src.id, { favorite: !src.favorite })}
                        title="Favorite"
                        className="p-1 text-slate-400 hover:text-amber-400"
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${src.favorite ? 'fill-amber-400 text-amber-400' : ''}`}
                        />
                      </button>
                      {multiviewMode === 'manual' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              updateMultiviewTile(src.id, {
                                colSpan: tile.colSpan === 1 ? 2 : 1,
                              })
                            }
                            title="Resize tile width"
                            className="px-1.5 py-0.5 text-[10px] font-mono text-slate-300 bg-[#1D2638] rounded"
                          >
                            {tile.colSpan}×{tile.rowSpan}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateMultiviewTile(src.id, { pinned: !tile.pinned })}
                            title="Pin tile"
                            className="p-1 text-slate-400 hover:text-white"
                          >
                            {tile.pinned ? (
                              <Pin className="w-3.5 h-3.5 text-sky-400" />
                            ) : (
                              <PinOff className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateMultiviewTile(src.id, { hidden: !tile.hidden })}
                            title="Hide tile (keeps camera connected)"
                            className="p-1 text-slate-400 hover:text-white"
                          >
                            {tile.hidden ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSourceId(src.id);
                          setStudioSubMode('studio');
                        }}
                        title="Source Properties"
                        className="p-1 text-slate-400 hover:text-white"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setFullscreenSourceId(src.id)}
                        title="Full-screen tile"
                        className="p-1 text-slate-400 hover:text-white"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pagination for >16 sources */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 py-2 border-t border-white/[0.08] bg-[#10151F] text-xs">
          <button
            type="button"
            disabled={clampedPage === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#1A2130] text-slate-200 disabled:opacity-40"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>
          <span className="font-mono tabular-nums text-slate-400">
            Page {clampedPage + 1} / {totalPages}
          </span>
          <button
            type="button"
            disabled={clampedPage >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#1A2130] text-slate-200 disabled:opacity-40"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Fullscreen Single Tile Modal (Double-click to exit) */}
      {fullscreenSourceId && srcMap.get(fullscreenSourceId) && (
        <div
          onDoubleClick={() => setFullscreenSourceId(null)}
          className="fixed inset-0 z-50 bg-black flex flex-col"
        >
          <div className="flex items-center justify-between px-4 py-2 bg-[#0F131C]/90 border-b border-white/10 text-xs">
            <span className="font-semibold text-white">
              {srcMap.get(fullscreenSourceId)?.name} · Fullscreen Multiview Monitor
            </span>
            <button
              type="button"
              onClick={() => setFullscreenSourceId(null)}
              className="px-3 py-1 rounded bg-[#1F2937] text-white hover:bg-[#374151]"
            >
              Exit Fullscreen
            </button>
          </div>
          <div className="flex-1 min-h-0">
            <TileVideoSurface source={srcMap.get(fullscreenSourceId)!} />
          </div>
        </div>
      )}
    </div>
  );
};
