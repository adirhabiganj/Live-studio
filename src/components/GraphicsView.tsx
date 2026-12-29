import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Plus, Trash2, Upload } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { drawGraphicOverlay } from '../engine/videoCompositor';
import type { GraphicKind, GraphicOverlay } from '../types/studio';

const GRAPHIC_PRESETS: Array<{ kind: GraphicKind; label: string; defaults: Partial<GraphicOverlay> }> = [
  {
    kind: 'lower_third',
    label: 'Lower Third',
    defaults: { title: 'Reporter Name', subtitle: 'Live Correspondent · Dhaka', x: 4, y: 78, width: 45, height: 11, accentColor: '#3B82F6', bgColor: 'rgba(15,23,42,0.92)' },
  },
  {
    kind: 'breaking_news',
    label: 'Breaking News Banner',
    defaults: { title: 'BREAKING NEWS', subtitle: 'Major live update from field unit', x: 4, y: 74, width: 92, height: 14, accentColor: '#E11D48', bgColor: 'rgba(11,14,20,0.95)' },
  },
  {
    kind: 'news_ticker',
    label: 'Scrolling News Ticker',
    defaults: { title: 'LATEST', tickerText: 'Live broadcast news headlines scrolling across the bottom bar...', x: 0, y: 92, width: 100, height: 8, accentColor: '#E11D48', bgColor: 'rgba(11,14,20,0.95)' },
  },
  {
    kind: 'channel_logo',
    label: 'Channel Logo',
    defaults: { title: 'LIVE TV', x: 84, y: 4, width: 13, height: 7, accentColor: '#E11D48', bgColor: 'rgba(11,14,20,0.88)' },
  },
  {
    kind: 'watermark',
    label: 'Watermark',
    defaults: { title: 'WLS HD', x: 84, y: 82, width: 13, height: 6, opacity: 0.45, accentColor: '#94A3B8', bgColor: 'rgba(11,14,20,0.4)' },
  },
  {
    kind: 'presenter_name',
    label: 'Presenter Name',
    defaults: { title: 'News Anchor', subtitle: 'Studio A', x: 4, y: 80, width: 34, height: 10, accentColor: '#10B981', bgColor: 'rgba(15,23,42,0.92)' },
  },
  {
    kind: 'date_time',
    label: 'Date & Time',
    defaults: { title: 'Clock', x: 3, y: 4, width: 20, height: 6, accentColor: '#3B82F6', bgColor: 'rgba(11,14,20,0.85)' },
  },
  {
    kind: 'location',
    label: 'Location',
    defaults: { title: 'HABIGANJ · LIVE', subtitle: 'STUDIO DESK', x: 3, y: 12, width: 24, height: 6, accentColor: '#10B981', bgColor: 'rgba(15,23,42,0.88)' },
  },
  {
    kind: 'sponsor_banner',
    label: 'Sponsor Banner',
    defaults: { title: 'Sponsored by Broadcast Partners', subtitle: 'Official Partner', x: 64, y: 4, width: 32, height: 7, accentColor: '#F59E0B', bgColor: 'rgba(15,23,42,0.92)' },
  },
  {
    kind: 'custom_text',
    label: 'Custom Text',
    defaults: { title: 'Live Broadcast Title', subtitle: '', x: 30, y: 8, width: 40, height: 7, accentColor: '#3B82F6', bgColor: 'rgba(11,14,20,0.8)' },
  },
  {
    kind: 'image_overlay',
    label: 'Image / Transparent PNG Overlay',
    defaults: { title: 'PNG Graphic', x: 75, y: 6, width: 20, height: 18, accentColor: '#3B82F6', bgColor: 'rgba(11,14,20,0.4)' },
  },
];

export const GraphicsView: React.FC = () => {
  const { graphics, addGraphic, updateGraphic, deleteGraphic, previewSceneId, addGraphicToScene, showToast } =
    useStudio();

  const [selectedId, setSelectedId] = useState<string>(graphics[0]?.id || '');
  const [newKind, setNewKind] = useState<GraphicKind>('lower_third');
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);

  const selected = graphics.find((g) => g.id === selectedId) || graphics[0] || null;

  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const c = previewCanvasRef.current;
      if (c) {
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#0D121D';
          ctx.fillRect(0, 0, c.width, c.height);
          // Checkerboard transparency indicator
          ctx.fillStyle = 'rgba(255,255,255,0.03)';
          for (let y = 0; y < c.height; y += 24) {
            for (let x = (y / 24) % 2 === 0 ? 0 : 24; x < c.width; x += 48) {
              ctx.fillRect(x, y, 24, 24);
            }
          }
          for (const g of graphics) {
            if (g.visible || g.id === selected?.id) {
              drawGraphicOverlay(ctx, c.width, c.height, g, now);
            }
          }
        }
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [graphics, selected?.id]);

  const handleCreate = () => {
    const preset = GRAPHIC_PRESETS.find((p) => p.kind === newKind) || GRAPHIC_PRESETS[0];
    const created = addGraphic({
      name: preset.label,
      kind: preset.kind,
      visible: true,
      title: preset.defaults.title || preset.label,
      subtitle: preset.defaults.subtitle || '',
      tickerText: preset.defaults.tickerText,
      accentColor: preset.defaults.accentColor || '#3B82F6',
      bgColor: preset.defaults.bgColor || 'rgba(15, 23, 42, 0.92)',
      textColor: '#F8FAFC',
      x: preset.defaults.x ?? 5,
      y: preset.defaults.y ?? 75,
      width: preset.defaults.width ?? 45,
      height: preset.defaults.height ?? 11,
      fontSize: 20,
      opacity: preset.defaults.opacity ?? 1,
      animation: 'slide',
      isTemplate: true,
    });
    setSelectedId(created.id);
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#0B0E14]">
      <input
        ref={imgInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg,image/svg+xml"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && selected) {
            const url = URL.createObjectURL(file);
            updateGraphic(selected.id, { imageUrl: url });
            showToast(`Loaded overlay image: ${file.name}`, 'success');
          }
          e.target.value = '';
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-white/[0.08] bg-[#0F131C] shrink-0">
        <div>
          <h1 className="text-base font-semibold text-white">Broadcast Graphics & News Overlays</h1>
          <p className="text-xs text-slate-400">
            Lower thirds, breaking news banners, scrolling tickers, logos, and live clocks rendered
            directly onto Program output
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={newKind}
            onChange={(e) => setNewKind(e.target.value as GraphicKind)}
            className="px-2.5 py-1.5 text-xs bg-[#0B0E14] border border-white/10 rounded text-slate-200"
          >
            {GRAPHIC_PRESETS.map((p) => (
              <option key={p.kind} value={p.kind}>
                {p.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleCreate}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#3B82F6] hover:bg-[#2563EB] rounded"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Graphic
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] overflow-hidden">
        {/* Graphics Overlay List */}
        <aside className="border-r border-white/[0.08] bg-[#10151F] overflow-y-auto divide-y divide-white/[0.05]">
          {graphics.map((g) => (
            <div
              key={g.id}
              onClick={() => setSelectedId(g.id)}
              className={`px-3.5 py-3 cursor-pointer flex items-center justify-between gap-2 ${
                selected?.id === g.id ? 'bg-[#1D2638]' : 'hover:bg-white/[0.03]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">{g.name}</div>
                <div className="text-[11px] text-slate-400 truncate mt-0.5">
                  {g.kind.replace(/_/g, ' ')} ·{' '}
                  <span className={g.visible ? 'text-rose-400 font-semibold' : 'text-slate-500'}>
                    {g.visible ? 'ON AIR' : 'Hidden'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateGraphic(g.id, { visible: !g.visible });
                  }}
                  className={`px-2 py-1 text-[11px] font-semibold rounded border ${
                    g.visible
                      ? 'bg-rose-600 border-rose-500 text-white'
                      : 'bg-[#1A2130] border-white/10 text-slate-300'
                  }`}
                >
                  {g.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteGraphic(g.id);
                  }}
                  className="p-1 text-slate-400 hover:text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </aside>

        {/* Live Preview + Inspector */}
        <main className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
          <div className="bg-[#111622] border border-white/[0.08] rounded overflow-hidden">
            <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/[0.06] text-xs">
              <span className="font-medium text-slate-200">Live Overlay Keying Preview (16:9)</span>
              {selected && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      addGraphicToScene(previewSceneId, selected.id);
                      showToast(`Added "${selected.name}" as layer in current Preview scene`, 'success');
                    }}
                    className="px-2.5 py-1 bg-[#1B2333] hover:bg-[#263147] text-slate-200 rounded border border-white/10"
                  >
                    Add to Current Scene
                  </button>
                  <button
                    type="button"
                    onClick={() => updateGraphic(selected.id, { visible: !selected.visible })}
                    className={`px-3 py-1 font-semibold rounded ${
                      selected.visible
                        ? 'bg-rose-600 text-white'
                        : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {selected.visible ? 'Take Off Air' : 'Push On Air'}
                  </button>
                </div>
              )}
            </div>
            <div className="p-3 bg-black flex justify-center">
              <canvas
                ref={previewCanvasRef}
                width={960}
                height={540}
                className="w-full max-w-[780px] aspect-video rounded border border-white/10"
              />
            </div>
          </div>

          {selected && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#111622] border border-white/[0.08] rounded p-4 text-xs">
              <div className="space-y-3">
                <div>
                  <label className="text-[11px] text-slate-400">Template Name</label>
                  <input
                    value={selected.name}
                    onChange={(e) => updateGraphic(selected.id, { name: e.target.value })}
                    className="w-full mt-1 px-2.5 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Primary Headline / Title (Supports English & বাংলা)</label>
                  <input
                    value={selected.title}
                    onChange={(e) => updateGraphic(selected.id, { title: e.target.value })}
                    className="w-full mt-1 px-2.5 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-white"
                  />
                </div>
                {selected.kind === 'news_ticker' ? (
                  <div>
                    <label className="text-[11px] text-slate-400">Scrolling Ticker Copy</label>
                    <textarea
                      rows={3}
                      value={selected.tickerText || ''}
                      onChange={(e) => updateGraphic(selected.id, { tickerText: e.target.value })}
                      className="w-full mt-1 px-2.5 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-white"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="text-[11px] text-slate-400">Subtitle / Secondary Line</label>
                    <input
                      value={selected.subtitle || ''}
                      onChange={(e) => updateGraphic(selected.id, { subtitle: e.target.value })}
                      className="w-full mt-1 px-2.5 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-white"
                    />
                  </div>
                )}

                {(selected.kind === 'channel_logo' ||
                  selected.kind === 'watermark' ||
                  selected.kind === 'image_overlay') && (
                  <div>
                    <button
                      type="button"
                      onClick={() => imgInputRef.current?.click()}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1B2333] hover:bg-[#263147] text-slate-200 rounded border border-white/10"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload Transparent PNG / Logo
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div className="grid grid-cols-4 gap-2">
                  {(['x', 'y', 'width', 'height'] as const).map((key) => (
                    <div key={key}>
                      <label className="text-[11px] text-slate-400 uppercase">{key}%</label>
                      <input
                        type="number"
                        value={selected[key]}
                        onChange={(e) =>
                          updateGraphic(selected.id, { [key]: Number(e.target.value) })
                        }
                        className="w-full mt-1 px-2 py-1.5 bg-[#0B0E14] border border-white/10 rounded font-mono tabular-nums text-white"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-400">Accent Color</label>
                    <input
                      type="color"
                      value={selected.accentColor}
                      onChange={(e) => updateGraphic(selected.id, { accentColor: e.target.value })}
                      className="w-full mt-1 h-8 bg-[#0B0E14] border border-white/10 rounded cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400">Text Color</label>
                    <input
                      type="color"
                      value={selected.textColor}
                      onChange={(e) => updateGraphic(selected.id, { textColor: e.target.value })}
                      className="w-full mt-1 h-8 bg-[#0B0E14] border border-white/10 rounded cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400">Font Size</label>
                    <input
                      type="number"
                      min={10}
                      max={64}
                      value={selected.fontSize}
                      onChange={(e) =>
                        updateGraphic(selected.id, { fontSize: Number(e.target.value) })
                      }
                      className="w-full mt-1 px-2 py-1.5 bg-[#0B0E14] border border-white/10 rounded font-mono tabular-nums text-white"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Opacity</span>
                    <span className="font-mono">{Math.round(selected.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={selected.opacity}
                    onChange={(e) =>
                      updateGraphic(selected.id, { opacity: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
