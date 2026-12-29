import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Copy,
  Eye,
  EyeOff,
  Film,
  Globe,
  Image as ImageIcon,
  Lock,
  Mic,
  MonitorUp,
  Music,
  Plus,
  Radio,
  RefreshCw,
  Smartphone,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';

export const SourcesView: React.FC = () => {
  const {
    sources,
    addCameraSource,
    addScreenCaptureSource,
    addFileSource,
    addNetworkOrBrowserSource,
    addAudioDeviceSource,
    updateSource,
    duplicateSource,
    removeSource,
    reconnectSource,
    previewSceneId,
    addSourceToScene,
    setActiveNav,
    showToast,
  } = useStudio();

  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState('');
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState('');
  const [netKind, setNetKind] = useState<'browser_source' | 'rtmp_source' | 'srt_source' | 'webrtc_source'>('browser_source');
  const [netName, setNetName] = useState('');
  const [netUrl, setNetUrl] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const fileModeRef = useRef<'video_file' | 'image_file' | 'audio_file'>('video_file');

  const scanHardware = async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const list = await navigator.mediaDevices.enumerateDevices();
      const vids = list.filter((d) => d.kind === 'videoinput');
      const auds = list.filter((d) => d.kind === 'audioinput');
      setVideoDevices(vids);
      setAudioDevices(auds);
      if (vids[0] && !selectedVideoDeviceId) setSelectedVideoDeviceId(vids[0].deviceId);
      if (auds[0] && !selectedAudioDeviceId) setSelectedAudioDeviceId(auds[0].deviceId);
    } catch {}
  };

  useEffect(() => {
    scanHardware();
  }, []);

  const triggerFilePicker = (kind: 'video_file' | 'image_file' | 'audio_file', accept: string) => {
    fileModeRef.current = kind;
    if (fileRef.current) {
      fileRef.current.accept = accept;
      fileRef.current.click();
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 overflow-y-auto bg-[#0B0E14] p-5 space-y-6">
      <input
        ref={fileRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) addFileSource(f, fileModeRef.current);
          e.target.value = '';
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <h1 className="text-lg font-semibold text-white">Video &amp; Audio Sources</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Capture real webcams, USB/HDMI capture cards, screens, media files, microphones,
            network feeds, and remote Android cameras. No artificial source count limit.
          </p>
        </div>
        <button
          type="button"
          onClick={scanHardware}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#1B2333] hover:bg-[#26324A] rounded border border-white/10"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Rescan Hardware Devices
        </button>
      </div>

      {/* Add Source Action Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 text-xs">
        {/* Local Camera / Capture Card */}
        <div className="bg-[#111622] border border-white/[0.08] rounded p-4 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-white">
            <Camera className="w-4 h-4 text-sky-400" />
            Cameras &amp; Capture Cards
          </div>
          <select
            value={selectedVideoDeviceId}
            onChange={(e) => setSelectedVideoDeviceId(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-slate-200"
          >
            <option value="">Default System Camera</option>
            {videoDevices.map((d, i) => (
              <option key={d.deviceId || i} value={d.deviceId}>
                {d.label || `Camera Input ${i + 1}`}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() =>
                addCameraSource('webcam', undefined, selectedVideoDeviceId || undefined)
              }
              className="py-1.5 bg-[#3B82F6] hover:bg-[#2563EB] text-white font-medium rounded"
            >
              Add Webcam
            </button>
            <button
              type="button"
              onClick={() =>
                addCameraSource('capture_card', 'HDMI / DSLR Capture', selectedVideoDeviceId || undefined)
              }
              className="py-1.5 bg-[#1B2333] hover:bg-[#26324A] text-slate-200 font-medium rounded"
            >
              HDMI / USB Cam
            </button>
          </div>
        </div>

        {/* Screen & Window Capture + Remote Android */}
        <div className="bg-[#111622] border border-white/[0.08] rounded p-4 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-white">
            <MonitorUp className="w-4 h-4 text-emerald-400" />
            Screen &amp; Remote Mobile
          </div>
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => addScreenCaptureSource('display_capture')}
              className="w-full py-1.5 bg-[#1B2333] hover:bg-[#26324A] text-slate-200 font-medium rounded"
            >
              Display / Window Capture + System Audio
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('remote-devices')}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/30 text-rose-200 font-medium rounded"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Pair Android Camera / Remote Guest
            </button>
          </div>
        </div>

        {/* Local Media Files & Audio Devices */}
        <div className="bg-[#111622] border border-white/[0.08] rounded p-4 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-white">
            <Film className="w-4 h-4 text-amber-400" />
            Media Files &amp; Audio Inputs
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => triggerFilePicker('video_file', 'video/*')}
              className="flex items-center justify-center gap-1 py-1.5 bg-[#1B2333] hover:bg-[#26324A] text-slate-200 rounded"
            >
              <Film className="w-3.5 h-3.5" />
              Video
            </button>
            <button
              type="button"
              onClick={() => triggerFilePicker('image_file', 'image/*')}
              className="flex items-center justify-center gap-1 py-1.5 bg-[#1B2333] hover:bg-[#26324A] text-slate-200 rounded"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Image
            </button>
            <button
              type="button"
              onClick={() => triggerFilePicker('audio_file', 'audio/*')}
              className="flex items-center justify-center gap-1 py-1.5 bg-[#1B2333] hover:bg-[#26324A] text-slate-200 rounded"
            >
              <Music className="w-3.5 h-3.5" />
              Audio
            </button>
          </div>
          <div className="flex gap-1.5">
            <select
              value={selectedAudioDeviceId}
              onChange={(e) => setSelectedAudioDeviceId(e.target.value)}
              className="flex-1 min-w-0 px-2 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-slate-200"
            >
              <option value="">System Mic</option>
              {audioDevices.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>
                  {d.label || `Mic ${i + 1}`}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                addAudioDeviceSource('usb_mic', undefined, selectedAudioDeviceId || undefined)
              }
              className="px-2.5 py-1.5 bg-[#1B2333] hover:bg-[#26324A] text-white rounded shrink-0"
              title="Add Microphone"
            >
              <Mic className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Network / Browser / External Media URLs */}
        <div className="bg-[#111622] border border-white/[0.08] rounded p-4 space-y-2.5">
          <div className="flex items-center gap-2 font-semibold text-white">
            <Globe className="w-4 h-4 text-indigo-400" />
            Browser / RTMP / SRT / Media URL
          </div>
          <div className="flex gap-1.5">
            <select
              value={netKind}
              onChange={(e) => setNetKind(e.target.value as typeof netKind)}
              className="px-2 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-slate-200"
            >
              <option value="browser_source">Browser / Direct MP4</option>
              <option value="rtmp_source">RTMP Source</option>
              <option value="srt_source">SRT Source</option>
              <option value="webrtc_source">WebRTC Feed</option>
            </select>
            <input
              value={netName}
              onChange={(e) => setNetName(e.target.value)}
              placeholder="Name"
              className="flex-1 min-w-0 px-2 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-white"
            />
          </div>
          <div className="flex gap-1.5">
            <input
              value={netUrl}
              onChange={(e) => setNetUrl(e.target.value)}
              placeholder="https://... or rtmp://..."
              className="flex-1 min-w-0 px-2 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-white font-mono text-[11px]"
            />
            <button
              type="button"
              onClick={() => {
                if (!netUrl.trim()) {
                  showToast('Enter a valid permitted media or stream URL.', 'error');
                  return;
                }
                addNetworkOrBrowserSource({
                  name: netName || 'Network Source',
                  kind: netKind,
                  url: netUrl,
                });
                setNetName('');
                setNetUrl('');
              }}
              className="px-2.5 py-1.5 bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded shrink-0"
            >
              Add
            </button>
          </div>
          <p className="text-[10px] text-slate-500">
            External URLs must respect CORS, platform terms, and copyright. Direct MP4/WebM streams
            render natively; RTMP/SRT ingest requires FFmpeg relay.
          </p>
        </div>
      </section>

      {/* Active Sources Table */}
      <section className="bg-[#111622] border border-white/[0.08] rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between text-xs">
          <span className="font-semibold text-white">Configured Sources ({sources.length})</span>
          <span className="text-slate-400">
            Active streams stay alive even when hidden in Multiview
          </span>
        </div>

        {sources.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No sources added yet. Use any of the capture modules above to add real cameras, screens,
            microphones, media files, or Android remote feeds.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0F141F] text-slate-400 border-b border-white/[0.06]">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Source Name</th>
                  <th className="py-2.5 px-3 font-medium">Type</th>
                  <th className="py-2.5 px-3 font-medium">Group</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium">Format</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {sources.map((src) => (
                  <tr key={src.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-4">
                      <input
                        value={src.name}
                        onChange={(e) => updateSource(src.id, { name: e.target.value })}
                        className="bg-transparent text-white font-medium outline-none focus:bg-[#0B0E14] px-1.5 py-0.5 rounded"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">{src.kind.replace(/_/g, ' ')}</td>
                    <td className="py-2.5 px-3">
                      <select
                        value={src.group}
                        onChange={(e) => updateSource(src.id, { group: e.target.value })}
                        className="bg-[#0B0E14] border border-white/10 rounded px-2 py-1 text-slate-200"
                      >
                        <option value="Main Cameras">Main Cameras</option>
                        <option value="Studio Cameras">Studio Cameras</option>
                        <option value="Mobile Cameras">Mobile Cameras</option>
                        <option value="Guest Cameras">Guest Cameras</option>
                        <option value="Screen Capture">Screen Capture</option>
                        <option value="Media Files">Media Files</option>
                        <option value="Network Sources">Network Sources</option>
                        <option value="Audio Sources">Audio Sources</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={
                          src.status === 'connected'
                            ? 'text-emerald-400 font-medium'
                            : src.status === 'error'
                              ? 'text-rose-400 font-medium'
                              : 'text-slate-400'
                        }
                      >
                        {src.status === 'connected'
                          ? 'Connected'
                          : src.status === 'connecting'
                            ? 'Connecting'
                            : 'Disconnected'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-400">
                      {src.resolution || (src.isAudioOnly ? 'Audio' : '—')}{' '}
                      {src.fps ? `· ${src.fps}fps` : ''}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        {!src.isAudioOnly && (
                          <button
                            type="button"
                            onClick={() => {
                              addSourceToScene(previewSceneId, src.id);
                              showToast(`Placed ${src.name} in Preview Scene`, 'success');
                            }}
                            title="Add to current Preview Scene"
                            className="p-1.5 bg-[#1B2333] hover:bg-[#26324A] text-emerald-300 rounded"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => reconnectSource(src.id)}
                          title="Test / Reconnect"
                          className="p-1.5 bg-[#1B2333] hover:bg-[#26324A] text-slate-300 rounded"
                        >
                          <Radio className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSource(src.id, { visible: !src.visible })}
                          title="Enable/Disable visibility"
                          className="p-1.5 bg-[#1B2333] hover:bg-[#26324A] text-slate-300 rounded"
                        >
                          {src.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSource(src.id, { locked: !src.locked })}
                          title="Lock/Unlock"
                          className="p-1.5 bg-[#1B2333] hover:bg-[#26324A] text-slate-300 rounded"
                        >
                          {src.locked ? (
                            <Lock className="w-3.5 h-3.5 text-amber-400" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateSource(src.id)}
                          title="Duplicate source"
                          className="p-1.5 bg-[#1B2333] hover:bg-[#26324A] text-slate-300 rounded"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSource(src.id)}
                          title="Remove source"
                          className="p-1.5 bg-[#1B2333] hover:bg-rose-600/30 text-rose-400 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
