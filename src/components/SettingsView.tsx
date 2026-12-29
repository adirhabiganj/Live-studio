import React, { useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { useStudio } from '../context/StudioContext';

type SettingsTab =
  | 'accounts'
  | 'video'
  | 'audio'
  | 'devices'
  | 'network'
  | 'recording'
  | 'interface'
  | 'shortcuts'
  | 'security';

const SETTINGS_TABS: Array<{ id: SettingsTab; label: string }> = [
  { id: 'accounts', label: '1. Accounts' },
  { id: 'video', label: '2. Video' },
  { id: 'audio', label: '3. Audio' },
  { id: 'devices', label: '4. Devices' },
  { id: 'network', label: '5. Network (STUN/TURN)' },
  { id: 'recording', label: '6. Recording' },
  { id: 'interface', label: '7. Interface & Language' },
  { id: 'shortcuts', label: '8. Keyboard Shortcuts' },
  { id: 'security', label: '9. Security & Architecture' },
];

interface IceRow {
  urls: string;
  username: string;
  credential: string;
}

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    platforms,
    remoteDevices,
    revokeDevice,
    saveProjectToServer,
    exportProjectJson,
    serverHealth,
    showToast,
  } = useStudio();

  const [tab, setTab] = useState<SettingsTab>('video');
  const [iceRows, setIceRows] = useState<IceRow[]>([]);

  useEffect(() => {
    fetch('/api/ice-servers')
      .then((r) => r.json())
      .then((d: { customIceServers?: Array<{ urls: string; username?: string; credential?: string }> }) => {
        if (Array.isArray(d.customIceServers)) {
          setIceRows(
            d.customIceServers.map((s) => ({
              urls: s.urls,
              username: s.username || '',
              credential: s.credential || '',
            })),
          );
        }
      })
      .catch(() => {});
  }, []);

  const saveTurnServers = async () => {
    const res = await fetch('/api/ice-servers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ servers: iceRows }),
    });
    if (res.ok) {
      showToast('STUN/TURN server configuration saved.', 'success');
    } else {
      showToast('Failed to save STUN/TURN servers.', 'error');
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#0B0E14]">
      <div className="px-5 py-3 border-b border-white/[0.08] bg-[#0F131C] shrink-0">
        <h1 className="text-base font-semibold text-white">Studio Settings</h1>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[230px_minmax(0,1fr)] overflow-hidden">
        <aside className="border-r border-white/[0.08] bg-[#10151F] overflow-y-auto p-2 space-y-0.5">
          {SETTINGS_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`w-full text-left px-3 py-2 rounded text-xs font-medium transition-colors ${
                tab === item.id
                  ? 'bg-[#1D2638] text-white'
                  : 'text-slate-400 hover:text-white hover:bg-white/[0.03]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </aside>

        <main className="flex-1 overflow-y-auto p-6 max-w-3xl space-y-5 text-xs">
          {tab === 'accounts' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-white">Connected Broadcast Accounts</h2>
              {platforms.map((p) => (
                <div
                  key={p.id}
                  className="p-4 bg-[#111622] border border-white/[0.08] rounded space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white uppercase">{p.id}</span>
                    <span className={p.oauthConnected ? 'text-emerald-400' : 'text-slate-400'}>
                      {p.oauthConnected ? `Connected (${p.accountName})` : 'Not Connected'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 break-all">
                    OAuth Redirect URI:{' '}
                    <code className="text-slate-200">
                      {window.location.origin}/auth/callback/{p.id}
                    </code>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'video' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-white">Video Output &amp; Hardware Encoding</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-slate-400 block mb-1">Output Resolution</label>
                  <select
                    value={settings.outputResolution}
                    onChange={(e) =>
                      updateSettings({
                        outputResolution: e.target.value as typeof settings.outputResolution,
                      })
                    }
                    className="w-full px-3 py-2 bg-[#111622] border border-white/10 rounded text-white"
                  >
                    <option value="720p">720p (1280×720)</option>
                    <option value="1080p">1080p (1920×1080)</option>
                    <option value="1440p">1440p (2560×1440)</option>
                    <option value="4k">4K UHD (3840×2160 · High GPU load)</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">Frame Rate Preset</label>
                  <select
                    value={settings.outputFps}
                    onChange={(e) =>
                      updateSettings({
                        outputFps: Number(e.target.value) as typeof settings.outputFps,
                      })
                    }
                    className="w-full px-3 py-2 bg-[#111622] border border-white/10 rounded text-white"
                  >
                    <option value={24}>24 FPS</option>
                    <option value={25}>25 FPS (PAL)</option>
                    <option value={30}>30 FPS</option>
                    <option value={50}>50 FPS</option>
                    <option value={60}>60 FPS</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">Target Video Bitrate (kbps)</label>
                  <input
                    type="number"
                    min={800}
                    max={25000}
                    step={250}
                    value={settings.videoBitrateKbps}
                    onChange={(e) => updateSettings({ videoBitrateKbps: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-[#111622] border border-white/10 rounded font-mono text-white"
                  />
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">Hardware Encoder Target</label>
                  <select
                    value={settings.encoderPreference}
                    onChange={(e) =>
                      updateSettings({
                        encoderPreference: e.target.value as typeof settings.encoderPreference,
                      })
                    }
                    className="w-full px-3 py-2 bg-[#111622] border border-white/10 rounded text-white"
                  >
                    <option value="auto">Auto (Browser / Host Hardware Acceleration)</option>
                    <option value="nvenc">NVIDIA NVENC (Native Windows / FFmpeg host)</option>
                    <option value="qsv">Intel Quick Sync (QSV)</option>
                    <option value="amf">AMD AMF</option>
                    <option value="software">Software (x264 / VP9)</option>
                  </select>
                </div>
              </div>
              {settings.outputResolution === '4k' && (
                <p className="text-amber-300 text-[11px]">
                  Warning: 4K live canvas compositing with multiple simultaneous WebRTC cameras
                  requires strong GPU and upload bandwidth. Monitor dropped frames carefully.
                </p>
              )}
            </div>
          )}

          {tab === 'audio' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-white">Audio Configuration</h2>
              <div>
                <label className="text-slate-400 block mb-1">Broadcast Audio Bitrate (kbps)</label>
                <select
                  value={settings.audioBitrateKbps}
                  onChange={(e) => updateSettings({ audioBitrateKbps: Number(e.target.value) })}
                  className="w-full max-w-xs px-3 py-2 bg-[#111622] border border-white/10 rounded text-white"
                >
                  <option value={96}>96 kbps</option>
                  <option value={128}>128 kbps (Standard)</option>
                  <option value={192}>192 kbps (High Quality)</option>
                  <option value={320}>320 kbps (Studio)</option>
                </select>
              </div>
              <p className="text-slate-400 leading-relaxed">
                Remote Android camera and guest microphones default to Off-Air in the Audio Mixer so
                background audio from remote operators never leaks into the public broadcast unless
                explicitly enabled.
              </p>
            </div>
          )}

          {tab === 'devices' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-white">
                Paired Remote Devices ({remoteDevices.length})
              </h2>
              {remoteDevices.length === 0 ? (
                <p className="text-slate-400">No paired remote mobile devices yet.</p>
              ) : (
                <div className="divide-y divide-white/[0.06] bg-[#111622] border border-white/[0.08] rounded">
                  {remoteDevices.map((d) => (
                    <div key={d.id} className="p-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-medium text-white">{d.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {d.role} · {d.revoked ? 'Revoked' : d.online ? 'Connected' : 'Offline'}
                        </div>
                      </div>
                      {!d.revoked && (
                        <button
                          type="button"
                          onClick={() => revokeDevice(d.id)}
                          className="px-2.5 py-1 text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'network' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Remote WebRTC STUN &amp; TURN Relay Servers
                  </h2>
                  <p className="text-slate-400 mt-0.5">
                    Required for reliable remote Android camera connections across symmetric mobile
                    data NATs (e.g., Dhaka 4G/5G ↔ Habiganj broadband).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setIceRows((prev) => [
                      ...prev,
                      { urls: 'turn:your-turn-server.com:3478', username: '', credential: '' },
                    ])
                  }
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-[#1B2333] hover:bg-[#26324A] text-white rounded"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add TURN/STUN
                </button>
              </div>

              <div className="space-y-2.5">
                {iceRows.length === 0 ? (
                  <div className="p-4 bg-[#111622] border border-white/[0.08] rounded text-slate-400">
                    Using built-in public STUN servers. Add a Coturn / Metered / Twilio TURN server
                    below (or via <code>TURN_SERVER_URLS</code> env var) for strict cellular relay
                    fallback.
                  </div>
                ) : (
                  iceRows.map((row, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-[1.6fr_1fr_1fr_auto] gap-2 p-3 bg-[#111622] border border-white/[0.08] rounded"
                    >
                      <input
                        value={row.urls}
                        onChange={(e) =>
                          setIceRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, urls: e.target.value } : r)),
                          )
                        }
                        placeholder="turn:host:3478"
                        className="px-2.5 py-1.5 bg-[#0B0E14] border border-white/10 rounded font-mono text-white"
                      />
                      <input
                        value={row.username}
                        onChange={(e) =>
                          setIceRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, username: e.target.value } : r,
                            ),
                          )
                        }
                        placeholder="Username"
                        className="px-2.5 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-white"
                      />
                      <input
                        type="password"
                        value={row.credential}
                        onChange={(e) =>
                          setIceRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, credential: e.target.value } : r,
                            ),
                          )
                        }
                        placeholder="Credential"
                        className="px-2.5 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setIceRows((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <button
                type="button"
                onClick={saveTurnServers}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#3B82F6] hover:bg-[#2563EB] text-white font-semibold rounded"
              >
                <Save className="w-3.5 h-3.5" />
                Save ICE Server Configuration
              </button>
            </div>
          )}

          {tab === 'recording' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-white">Local Recording Preferences</h2>
              <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.separateAudioTracks}
                  onChange={(e) => updateSettings({ separateAudioTracks: e.target.checked })}
                />
                Flag multi-track audio metadata in project config
              </label>
              <div>
                <label className="text-slate-400 block mb-1">Recording Folder Label</label>
                <input
                  value={settings.recordingFolderLabel}
                  onChange={(e) => updateSettings({ recordingFolderLabel: e.target.value })}
                  className="w-full max-w-md px-3 py-2 bg-[#111622] border border-white/10 rounded text-white"
                />
              </div>
            </div>
          )}

          {tab === 'interface' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-white">Interface &amp; Language</h2>
              <div>
                <label className="text-slate-400 block mb-1.5">Display Language</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => updateSettings({ language: 'en' })}
                    className={`px-4 py-2 rounded font-medium border ${
                      settings.language === 'en'
                        ? 'bg-[#3B82F6] border-[#3B82F6] text-white'
                        : 'bg-[#111622] border-white/10 text-slate-300'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ language: 'bn' })}
                    className={`px-4 py-2 rounded font-medium border ${
                      settings.language === 'bn'
                        ? 'bg-[#3B82F6] border-[#3B82F6] text-white'
                        : 'bg-[#111622] border-white/10 text-slate-300'
                    }`}
                  >
                    বাংলা (Bengali)
                  </button>
                </div>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Production Project Name</label>
                <input
                  value={settings.projectName}
                  onChange={(e) => updateSettings({ projectName: e.target.value })}
                  className="w-full max-w-md px-3 py-2 bg-[#111622] border border-white/10 rounded text-white"
                />
              </div>
            </div>
          )}

          {tab === 'shortcuts' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-white">Keyboard Shortcuts</h2>
              <div className="divide-y divide-white/[0.06] bg-[#111622] border border-white/[0.08] rounded">
                {(
                  [
                    ['take', 'Trigger Transition (Take)'],
                    ['cut', 'Instant Cut to Program'],
                    ['toggleMultiview', 'Toggle Multiview / Studio'],
                    ['muteMaster', 'Mute / Unmute Master Audio'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="p-3 flex items-center justify-between gap-3">
                    <span className="text-slate-200">{label}</span>
                    <input
                      value={settings.shortcuts[key]}
                      onChange={(e) =>
                        updateSettings({
                          shortcuts: { ...settings.shortcuts, [key]: e.target.value },
                        })
                      }
                      className="w-32 px-2.5 py-1 bg-[#0B0E14] border border-white/10 rounded font-mono text-center text-sky-300"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'security' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-white">
                Security, Recovery &amp; Technical Documentation
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={saveProjectToServer}
                  className="px-3.5 py-2 bg-[#3B82F6] hover:bg-[#2563EB] text-white font-medium rounded"
                >
                  Save Recovery Snapshot Now
                </button>
                <button
                  type="button"
                  onClick={exportProjectJson}
                  className="px-3.5 py-2 bg-[#1B2333] hover:bg-[#26324A] text-white font-medium rounded border border-white/10"
                >
                  Export Project Backup (.json)
                </button>
              </div>

              <div className="p-4 bg-[#111622] border border-white/[0.08] rounded space-y-2.5 text-slate-300 leading-relaxed">
                <div className="font-semibold text-white">
                  Deployment Notes &amp; Web-vs-Native Boundaries
                </div>
                <p>
                  <strong>1. Standalone Web Production Studio &amp; Mobile Companion PWA:</strong>{' '}
                  This workspace runs on Node.js + Express + WebSockets + WebRTC + Canvas2D + Web
                  Audio API. Any Windows 10/11 PC runs the Studio directly in Chrome/Edge (with
                  Picture-in-Picture multi-monitor output), and any Android phone connects live via{' '}
                  <code>/mobile</code> (installable PWA) or <code>/guest</code> without requiring
                  same Wi-Fi.
                </p>
                <p>
                  <strong>2. Native Windows (.exe C++/Qt6) &amp; Android (.apk Kotlin):</strong>{' '}
                  Compiling native C++/Qt6 Windows installers or Kotlin CameraX/MediaProjection APKs
                  requires native desktop/Android SDK toolchains outside this cloud web runtime.
                  The signaling protocol (<code>/ws/signal</code>), device token hashing, ICE/TURN
                  config (<code>/api/ice-servers</code>), and RTMP relay (<code>/ws/stream</code>)
                  built here are standard WebRTC/WebSocket APIs ready for native desktop/Android
                  clients to connect to directly.
                </p>
                <p>
                  <strong>3. External Services Needed for Full Production:</strong> (a) A hosted
                  TURN relay server (e.g., Coturn) for strict symmetric mobile carrier NATs; (b)
                  <code>ffmpeg</code> installed on the Node.js host for simultaneous RTMP/RTMPS push
                  to YouTube &amp; Facebook; (c) Approved Google Cloud &amp; Meta Developer OAuth
                  credentials configured in environment secrets (FFmpeg detected:{' '}
                  <code>{String(serverHealth.ffmpegAvailable)}</code>).
                </p>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
