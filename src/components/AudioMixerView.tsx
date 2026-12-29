import React from 'react';
import { Headphones, Mic, MicOff, Plus, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { useStudio } from '../context/StudioContext';

export const AudioMixerView: React.FC = () => {
  const {
    audioChannels,
    audioLevels,
    masterVolume,
    masterMuted,
    setMasterVolume,
    setMasterMuted,
    updateAudioChannel,
    addAudioDeviceSource,
    remoteDevices,
    intercomActiveTargets,
    toggleIntercom,
  } = useStudio();

  const onlineRemoteDevices = remoteDevices.filter((d) => d.online && !d.revoked);

  return (
    <div className="flex flex-col h-full min-h-0 overflow-y-auto bg-[#0B0E14] p-5 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <h1 className="text-lg font-semibold text-white">Broadcast Audio Mixer &amp; DSP</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Real Web Audio API routing with 3-Band EQ, Dynamics Compressor, Noise Gate, Lip-Sync
            Delay, Monitoring, and strict isolation for remote device microphones and Private
            Intercom.
          </p>
        </div>
        <button
          type="button"
          onClick={() => addAudioDeviceSource('computer_mic', 'Studio Microphone')}
          className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#3B82F6] hover:bg-[#2563EB] rounded"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Microphone Input
        </button>
      </div>

      {/* Master Bus & Intercom Isolation Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#111622] border border-white/[0.08] rounded p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-white">Master Broadcast Output Bus</span>
            <span className="text-xs font-mono tabular-nums text-slate-300">
              {Math.round(masterVolume * 100)}%
            </span>
          </div>
          <div className="h-3 w-full bg-[#070A10] rounded overflow-hidden">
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
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMasterMuted(!masterMuted)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border ${
                masterMuted
                  ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                  : 'bg-[#1B2333] border-white/10 text-white'
              }`}
            >
              {masterMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              {masterMuted ? 'Master Muted' : 'Master Live'}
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

        {/* Private Intercom Control Panel */}
        <div className="bg-[#111622] border border-white/[0.08] rounded p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Headphones className="w-4 h-4 text-sky-400" />
              Private Director Intercom
            </div>
            <span className="flex items-center gap-1 text-[11px] text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              Isolated from Broadcast
            </span>
          </div>
          {onlineRemoteDevices.length === 0 ? (
            <p className="text-xs text-slate-400">
              Connect an Android camera operator or remote guest to open private talkback channels.
              Intercom audio is never mixed into the public live stream.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {onlineRemoteDevices.map((dev) => {
                const active = Boolean(intercomActiveTargets[dev.id]);
                return (
                  <button
                    key={dev.id}
                    type="button"
                    onClick={() => toggleIntercom(dev.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border ${
                      active
                        ? 'bg-sky-600 border-sky-400 text-white'
                        : 'bg-[#1B2333] border-white/10 text-slate-200 hover:bg-[#26324A]'
                    }`}
                  >
                    <Headphones className="w-3.5 h-3.5" />
                    {dev.name} {active ? '(Talking)' : ''}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Individual Channel Strips with Full DSP */}
      {audioChannels.length === 0 ? (
        <div className="bg-[#111622] border border-dashed border-white/10 rounded p-10 text-center text-xs text-slate-400">
          No audio channels active yet. Add a Microphone Input above, or connect a Webcam, Screen
          Capture, Video File, or Android Remote Camera.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {audioChannels.map((ch) => {
            const level = audioLevels.channels[ch.id] ?? 0;
            return (
              <div
                key={ch.id}
                className="bg-[#111622] border border-white/[0.08] rounded p-4 space-y-4 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">{ch.name}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {ch.isRemote ? 'Remote Device Audio (Safe Off-Air Default)' : 'Local Studio Audio'}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-slate-300">
                    {Math.round(ch.volume * 100)}%
                  </span>
                </div>

                {/* Live Peak/RMS Meter */}
                <div className="h-2.5 w-full bg-[#070A10] rounded overflow-hidden">
                  <div
                    className="h-full transition-all duration-75"
                    style={{
                      width: `${Math.round(level * 100)}%`,
                      background:
                        level > 0.85 ? '#E11D48' : level > 0.65 ? '#F59E0B' : '#10B981',
                    }}
                  />
                </div>

                {/* Gain Slider & Routing Buttons */}
                <div className="space-y-2.5">
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.02}
                    value={ch.volume}
                    onChange={(e) => updateAudioChannel(ch.id, { volume: Number(e.target.value) })}
                    className="w-full studio-slider"
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateAudioChannel(ch.id, { muted: !ch.muted })}
                      className={`flex items-center justify-center gap-1 py-1.5 rounded border font-medium ${
                        ch.muted
                          ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                          : 'bg-[#1A2130] border-white/10 text-slate-200'
                      }`}
                    >
                      {ch.muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                      {ch.muted ? 'Muted' : 'Active'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateAudioChannel(ch.id, { broadcastEnabled: !ch.broadcastEnabled })
                      }
                      className={`py-1.5 rounded border font-semibold ${
                        ch.broadcastEnabled
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'bg-[#1A2130] border-white/10 text-slate-400'
                      }`}
                    >
                      {ch.broadcastEnabled ? 'To Broadcast' : 'Off Broadcast'}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateAudioChannel(ch.id, { monitoring: !ch.monitoring })}
                      className={`flex items-center justify-center gap-1 py-1.5 rounded border ${
                        ch.monitoring
                          ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                          : 'bg-[#1A2130] border-white/10 text-slate-400'
                      }`}
                    >
                      <Headphones className="w-3.5 h-3.5" />
                      Monitor
                    </button>
                  </div>
                </div>

                {/* DSP Filters: Compressor, Noise Gate, Lip-Sync Delay, 3-Band EQ */}
                <div className="pt-3 border-t border-white/[0.06] space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ch.compressor}
                        onChange={(e) =>
                          updateAudioChannel(ch.id, { compressor: e.target.checked })
                        }
                      />
                      Dynamics Compressor
                    </label>
                    <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ch.noiseSuppression}
                        onChange={(e) =>
                          updateAudioChannel(ch.id, { noiseSuppression: e.target.checked })
                        }
                      />
                      Noise Suppress
                    </label>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Noise Gate Threshold</span>
                      <span className="font-mono tabular-nums">{ch.noiseGateDb} dB</span>
                    </div>
                    <input
                      type="range"
                      min={-80}
                      max={-15}
                      value={ch.noiseGateDb}
                      onChange={(e) =>
                        updateAudioChannel(ch.id, { noiseGateDb: Number(e.target.value) })
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Audio Delay / Lip-Sync Correction</span>
                      <span className="font-mono tabular-nums">{ch.delayMs} ms</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={500}
                      step={10}
                      value={ch.delayMs}
                      onChange={(e) =>
                        updateAudioChannel(ch.id, { delayMs: Number(e.target.value) })
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {(['eqLow', 'eqMid', 'eqHigh'] as const).map((band) => (
                      <div key={band}>
                        <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                          <span>{band.replace('eq', 'EQ ')}</span>
                          <span className="font-mono">{ch[band]}dB</span>
                        </div>
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          value={ch[band]}
                          onChange={(e) =>
                            updateAudioChannel(ch.id, { [band]: Number(e.target.value) })
                          }
                          className="w-full studio-slider"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
