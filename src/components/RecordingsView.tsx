import React, { useState } from 'react';
import { Download, Film, Pause, Play, Square, Trash2 } from 'lucide-react';
import { useStudio } from '../context/StudioContext';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const RecordingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    recordingState,
    recordingElapsedSec,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    recordings,
    deleteRecording,
  } = useStudio();

  const [playingId, setPlayingId] = useState<string | null>(null);
  const activeClip = recordings.find((r) => r.id === playingId) || null;

  return (
    <div className="flex flex-col h-full min-h-0 overflow-y-auto bg-[#0B0E14] p-5 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div>
          <h1 className="text-lg font-semibold text-white">Local Recording</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Record Program output + mixed broadcast audio locally while streaming. Independent from
            RTMP streaming health.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {recordingState === 'idle' ? (
            <button
              type="button"
              onClick={startRecording}
              className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#E11D48] hover:bg-[#BE123C] text-white rounded"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-white" />
              Start Recording
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={recordingState === 'paused' ? resumeRecording : pauseRecording}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded"
              >
                {recordingState === 'paused' ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    Resume
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    Pause
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={stopRecording}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-mono font-semibold bg-rose-600 text-white rounded tabular-nums"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop ({formatDuration(recordingElapsedSec)})
              </button>
            </>
          )}
        </div>
      </div>

      {/* Recording Options */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[#111622] border border-white/[0.08] rounded p-4 text-xs">
        <div>
          <label className="text-slate-400 block mb-1">Recording Format / Codec</label>
          <select
            value={settings.recordingFormat}
            onChange={(e) =>
              updateSettings({
                recordingFormat: e.target.value as typeof settings.recordingFormat,
              })
            }
            className="w-full px-2.5 py-2 bg-[#0B0E14] border border-white/10 rounded text-slate-200"
          >
            <option value="video/webm;codecs=vp9,opus">WebM (VP9 + Opus · Recommended)</option>
            <option value="video/webm;codecs=vp8,opus">WebM (VP8 + Opus · High Compatibility)</option>
            <option value="video/mp4">MP4 (Where Browser Supported)</option>
          </select>
        </div>

        <div>
          <label className="text-slate-400 block mb-1">Recording Quality</label>
          <select
            value={settings.recordingQuality}
            onChange={(e) =>
              updateSettings({
                recordingQuality: e.target.value as typeof settings.recordingQuality,
              })
            }
            className="w-full px-2.5 py-2 bg-[#0B0E14] border border-white/10 rounded text-slate-200"
          >
            <option value="medium">Medium (2.5 Mbps)</option>
            <option value="high">High (5.0 Mbps)</option>
            <option value="broadcast">Broadcast Master (8.0 Mbps)</option>
          </select>
        </div>

        <div>
          <label className="text-slate-400 block mb-1">Destination Label &amp; Auto Naming</label>
          <input
            value={settings.recordingFolderLabel}
            onChange={(e) => updateSettings({ recordingFolderLabel: e.target.value })}
            className="w-full px-2.5 py-2 bg-[#0B0E14] border border-white/10 rounded text-white"
          />
        </div>
      </section>

      {/* Inline Playback Player */}
      {activeClip && (
        <section className="bg-[#111622] border border-white/[0.08] rounded overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.06] text-xs">
            <span className="font-semibold text-white">Playback: {activeClip.filename}</span>
            <button
              type="button"
              onClick={() => setPlayingId(null)}
              className="text-slate-400 hover:text-white"
            >
              Close Player
            </button>
          </div>
          <div className="p-4 bg-black flex justify-center">
            <video
              src={activeClip.blobUrl}
              controls
              autoPlay
              className="w-full max-w-[800px] aspect-video bg-black rounded"
            />
          </div>
        </section>
      )}

      {/* Recorded Clips Library */}
      <section className="bg-[#111622] border border-white/[0.08] rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.08] text-xs font-semibold text-white">
          Recorded Files ({recordings.length})
        </div>

        {recordings.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400 space-y-2">
            <Film className="w-6 h-6 mx-auto text-slate-600" />
            <p>
              No recordings yet. Click &ldquo;Start Recording&rdquo; to capture your live Program
              canvas and broadcast audio mix.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {recordings.map((rec) => (
              <div
                key={rec.id}
                className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-white/[0.02]"
              >
                <div>
                  <div className="font-semibold text-white font-mono">{rec.filename}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                    {new Date(rec.createdAt).toLocaleString()} · {formatDuration(rec.durationSec)} ·{' '}
                    {formatBytes(rec.sizeBytes)} · {rec.resolution.toUpperCase()} {rec.fps}fps
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPlayingId(rec.id)}
                    className="flex items-center gap-1 px-2.5 py-1.5 bg-[#1B2333] hover:bg-[#26324A] text-white rounded"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Play
                  </button>
                  <a
                    href={rec.blobUrl}
                    download={rec.filename}
                    className="flex items-center gap-1 px-2.5 py-1.5 bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Save to Disk
                  </a>
                  <button
                    type="button"
                    onClick={() => deleteRecording(rec.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-400"
                    title="Delete clip"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
