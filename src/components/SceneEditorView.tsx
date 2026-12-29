import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  LayoutGrid,
  Layers,
  Lock,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { renderSceneToCanvas } from '../engine/videoCompositor';
import type { SceneItemTransform, TransitionType } from '../types/studio';

export const SceneEditorView: React.FC = () => {
  const {
    scenes,
    previewSceneId,
    setPreviewSceneId,
    programSceneId,
    sources,
    graphics,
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
    triggerTake,
  } = useStudio();

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [newSceneName, setNewSceneName] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    itemId: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    orig: SceneItemTransform;
  } | null>(null);

  const activeScene = useMemo(
    () => scenes.find((s) => s.id === previewSceneId) || scenes[0],
    [scenes, previewSceneId],
  );

  const selectedItem = useMemo(
    () => activeScene?.items.find((i) => i.id === selectedItemId) ?? null,
    [activeScene, selectedItemId],
  );

  // Live render active scene inside visual editor canvas
  useEffect(() => {
    let raf = 0;
    const draw = (now: number) => {
      const c = canvasRef.current;
      if (c && activeScene) {
        const ctx = c.getContext('2d');
        if (ctx) {
          const map = new Map(sources.map((s) => [s.id, s]));
          renderSceneToCanvas(ctx, c.width, c.height, activeScene, map, graphics, now, false);
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [activeScene, sources, graphics]);

  // Drag & resize pointer handling
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      const stage = stageRef.current;
      if (!drag || !stage || !activeScene) return;
      const rect = stage.getBoundingClientRect();
      const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
      const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;

      if (drag.mode === 'move') {
        updateSceneItem(activeScene.id, drag.itemId, {
          x: Math.round(drag.orig.x + dxPct),
          y: Math.round(drag.orig.y + dyPct),
        });
      } else {
        updateSceneItem(activeScene.id, drag.itemId, {
          width: Math.max(8, Math.min(100, Math.round(drag.orig.width + dxPct))),
          height: Math.max(8, Math.min(100, Math.round(drag.orig.height + dyPct))),
        });
      }
    };

    const onUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [activeScene, updateSceneItem]);

  if (!activeScene) return null;

  const videoSources = sources.filter((s) => !s.isAudioOnly);

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#0B0E14]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-white/[0.08] bg-[#0F131C] shrink-0">
        <div>
          <h1 className="text-base font-semibold text-white">Scene Composition Editor</h1>
          <p className="text-xs text-slate-400">
            Drag, resize, rotate, crop, and layer video sources and news graphics inside scenes
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              applySplitScreenLayout(
                activeScene.id,
                videoSources.slice(0, 2).map((s) => s.id),
              )
            }
            disabled={videoSources.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#1B2333] hover:bg-[#253047] rounded border border-white/10 disabled:opacity-40"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            2-Person Split Screen
          </button>
          <button
            type="button"
            onClick={() =>
              applySplitScreenLayout(
                activeScene.id,
                videoSources.slice(0, 4).map((s) => s.id),
              )
            }
            disabled={videoSources.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#1B2333] hover:bg-[#253047] rounded border border-white/10 disabled:opacity-40"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            4-Camera Grid
          </button>
          <button
            type="button"
            onClick={() => triggerTake(activeScene.transitionType, activeScene.id)}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E11D48] hover:bg-[#BE123C] rounded"
          >
            Take Scene to Program
          </button>
        </div>
      </div>

      {/* Editor Body */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)_280px] overflow-hidden">
        {/* Scenes List */}
        <aside className="flex flex-col min-h-0 border-r border-white/[0.08] bg-[#10151F]">
          <div className="p-3 border-b border-white/[0.08] flex gap-1.5">
            <input
              value={newSceneName}
              onChange={(e) => setNewSceneName(e.target.value)}
              placeholder="New scene name..."
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[#0B0E14] border border-white/10 rounded text-white outline-none focus:border-[#3B82F6]"
            />
            <button
              type="button"
              onClick={() => {
                createScene(newSceneName || `Scene ${scenes.length + 1}`);
                setNewSceneName('');
              }}
              className="px-2.5 py-1.5 bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded"
              title="Create Scene"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
            {scenes.map((sc) => {
              const isSelected = sc.id === activeScene.id;
              const isProg = sc.id === programSceneId;
              return (
                <div
                  key={sc.id}
                  onClick={() => {
                    setPreviewSceneId(sc.id);
                    setSelectedItemId(null);
                  }}
                  className={`px-3 py-2.5 cursor-pointer flex items-center justify-between gap-2 ${
                    isSelected ? 'bg-[#1D2638]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white truncate">{sc.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {sc.items.length} layers
                      {isProg && <span className="text-rose-400"> · ON AIR</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        duplicateScene(sc.id);
                      }}
                      title="Duplicate scene"
                      className="p-1 text-slate-400 hover:text-white"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteScene(sc.id);
                      }}
                      disabled={scenes.length <= 1}
                      title="Delete scene"
                      className="p-1 text-slate-400 hover:text-rose-400 disabled:opacity-20"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Visual Drag-and-Drop Canvas */}
        <main className="flex flex-col min-h-0 p-4 gap-3 overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <input
                value={activeScene.name}
                onChange={(e) => renameScene(activeScene.id, e.target.value)}
                className="px-2.5 py-1 bg-[#121722] border border-white/10 rounded text-white font-medium outline-none focus:border-[#3B82F6]"
              />
              <label className="flex items-center gap-1.5 text-slate-400">
                BG
                <input
                  type="color"
                  value={activeScene.backgroundColor}
                  onChange={(e) => updateScene(activeScene.id, { backgroundColor: e.target.value })}
                  className="w-6 h-6 bg-transparent border-0 cursor-pointer"
                />
              </label>
              <select
                value={activeScene.transitionType}
                onChange={(e) =>
                  updateScene(activeScene.id, { transitionType: e.target.value as TransitionType })
                }
                className="px-2 py-1 bg-[#121722] border border-white/10 rounded text-slate-200"
              >
                <option value="cut">Cut</option>
                <option value="fade">Fade</option>
                <option value="dissolve">Dissolve</option>
                <option value="stinger">Stinger</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    addSourceToScene(activeScene.id, e.target.value);
                    e.target.value = '';
                  }
                }}
                className="px-2.5 py-1 bg-[#1B2333] border border-white/10 rounded text-slate-200"
              >
                <option value="">+ Add Video/Image Source...</option>
                {videoSources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    addGraphicToScene(activeScene.id, e.target.value);
                    e.target.value = '';
                  }
                }}
                className="px-2.5 py-1 bg-[#1B2333] border border-white/10 rounded text-slate-200"
              >
                <option value="">+ Add Graphic Layer...</option>
                {graphics.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 16:9 Interactive Composition Stage */}
          <div className="flex-1 flex items-center justify-center min-h-[300px]">
            <div
              ref={stageRef}
              className="relative w-full max-w-[920px] aspect-video bg-black border border-white/15 rounded overflow-hidden select-none"
            >
              <canvas
                ref={canvasRef}
                width={1280}
                height={720}
                className="w-full h-full block"
              />

              {/* Interactive Layer Selection & Drag Handles */}
              {[...activeScene.items]
                .sort((a, b) => a.zIndex - b.zIndex)
                .map((item) => {
                  if (!item.visible) return null;
                  const isSel = item.id === selectedItemId;
                  return (
                    <div
                      key={item.id}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedItemId(item.id);
                        if (item.locked) return;
                        dragRef.current = {
                          itemId: item.id,
                          mode: 'move',
                          startX: e.clientX,
                          startY: e.clientY,
                          orig: { ...item },
                        };
                      }}
                      style={{
                        left: `${item.x}%`,
                        top: `${item.y}%`,
                        width: `${item.width}%`,
                        height: `${item.height}%`,
                        transform: item.rotation ? `rotate(${item.rotation}deg)` : undefined,
                      }}
                      className={`absolute cursor-move border transition-colors ${
                        isSel
                          ? 'border-[#3B82F6] bg-[#3B82F6]/10'
                          : 'border-white/20 hover:border-white/50'
                      }`}
                    >
                      <div className="absolute left-1 top-1 px-1.5 py-0.5 text-[10px] font-medium bg-black/75 text-white rounded-sm pointer-events-none truncate max-w-[90%]">
                        {item.name}
                      </div>

                      {isSel && !item.locked && (
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            dragRef.current = {
                              itemId: item.id,
                              mode: 'resize',
                              startX: e.clientX,
                              startY: e.clientY,
                              orig: { ...item },
                            };
                          }}
                          title="Drag to resize"
                          className="absolute right-0 bottom-0 w-3.5 h-3.5 bg-[#3B82F6] border border-white cursor-nwse-resize"
                        />
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </main>

        {/* Layers & Transform Inspector */}
        <aside className="flex flex-col min-h-0 border-l border-white/[0.08] bg-[#10151F] overflow-y-auto">
          <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center gap-2 text-xs font-semibold text-white">
            <Layers className="w-3.5 h-3.5 text-sky-400" />
            Layers ({activeScene.items.length})
          </div>

          <div className="divide-y divide-white/[0.05] max-h-[45%] overflow-y-auto border-b border-white/[0.08]">
            {activeScene.items.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">
                No layers in this scene. Add a source or graphic above.
              </div>
            ) : (
              [...activeScene.items]
                .sort((a, b) => b.zIndex - a.zIndex)
                .map((item) => (
                  <div
                    key={item.id}
                    onClick={() => setSelectedItemId(item.id)}
                    className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer text-xs ${
                      item.id === selectedItemId ? 'bg-[#1D2638]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <span className="truncate text-slate-200">{item.name}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          reorderSceneItem(activeScene.id, item.id, 'up');
                        }}
                        title="Bring forward"
                        className="p-1 text-slate-400 hover:text-white"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          reorderSceneItem(activeScene.id, item.id, 'down');
                        }}
                        title="Send backward"
                        className="p-1 text-slate-400 hover:text-white"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateSceneItem(activeScene.id, item.id, { visible: !item.visible });
                        }}
                        className="p-1 text-slate-400 hover:text-white"
                      >
                        {item.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateSceneItem(activeScene.id, item.id, { locked: !item.locked });
                        }}
                        className="p-1 text-slate-400 hover:text-white"
                      >
                        {item.locked ? (
                          <Lock className="w-3 h-3 text-amber-400" />
                        ) : (
                          <Unlock className="w-3 h-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeSceneItem(activeScene.id, item.id);
                        }}
                        className="p-1 text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
            )}
          </div>

          {selectedItem && (
            <div className="p-3.5 space-y-3 text-xs">
              <div className="font-semibold text-white">Selected Layer Geometry</div>
              <div className="grid grid-cols-2 gap-2">
                {(['x', 'y', 'width', 'height'] as const).map((field) => (
                  <div key={field}>
                    <label className="text-[11px] text-slate-400 uppercase">{field} (%)</label>
                    <input
                      type="number"
                      value={Math.round(selectedItem[field])}
                      onChange={(e) =>
                        updateSceneItem(activeScene.id, selectedItem.id, {
                          [field]: Number(e.target.value),
                        })
                      }
                      className="w-full mt-0.5 px-2 py-1 bg-[#0B0E14] border border-white/10 rounded font-mono tabular-nums text-white"
                    />
                  </div>
                ))}
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>Rotation</span>
                  <span className="font-mono">{selectedItem.rotation}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={selectedItem.rotation}
                  onChange={(e) =>
                    updateSceneItem(activeScene.id, selectedItem.id, {
                      rotation: Number(e.target.value),
                    })
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['cropTop', 'cropBottom', 'cropLeft', 'cropRight'] as const).map((cropKey) => (
                  <div key={cropKey}>
                    <label className="text-[11px] text-slate-400">
                      Crop {cropKey.replace('crop', '')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={45}
                      value={selectedItem[cropKey]}
                      onChange={(e) =>
                        updateSceneItem(activeScene.id, selectedItem.id, {
                          [cropKey]: Math.min(45, Math.max(0, Number(e.target.value))),
                        })
                      }
                      className="w-full mt-0.5 px-2 py-1 bg-[#0B0E14] border border-white/10 rounded font-mono tabular-nums text-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
