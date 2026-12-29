import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Battery,
  Camera,
  Check,
  Copy,
  ExternalLink,
  Flashlight,
  Headphones,
  Link2,
  Mic,
  MicOff,
  MonitorUp,
  Plus,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { mediaRegistry } from '../engine/mediaRegistry';
import type { RemoteDevice } from '../types/studio';

const RemoteDevicePreview: React.FC<{ deviceId: string }> = ({ deviceId }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sourceId = `remote-${deviceId}`;

  useEffect(() => {
    const sync = () => {
      const entry = mediaRegistry.get(sourceId);
      const el = videoRef.current;
      if (!el) return;
      if (entry?.stream && el.srcObject !== entry.stream) {
        el.srcObject = entry.stream;
        el.play().catch(() => {});
      }
    };
    sync();
    return mediaRegistry.subscribe(sync);
  }, [sourceId]);

  const hasStream = Boolean(mediaRegistry.getStream(sourceId));

  return (
    <div className="relative aspect-video bg-black rounded overflow-hidden border border-white/10">
      {hasStream ? (
        <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-[11px] font-mono text-slate-500">
          NO VIDEO STREAM
        </div>
      )}
    </div>
  );
};

export const RemoteDevicesView: React.FC = () => {
  const {
    t,
    serverHealth,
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
    previewSceneId,
    addSourceToScene,
    applySplitScreenLayout,
    showToast,
  } = useStudio();

  const [inviteRole, setInviteRole] = useState<'mobile' | 'guest'>('mobile');
  const [inviteLabel, setInviteLabel] = useState('Dhaka Field Camera 1');
  const [expiryMinutes, setExpiryMinutes] = useState(30);
  const [activeInvite, setActiveInvite] = useState<{
    code: string;
    url: string;
    qrDataUrl: string;
    expiresAt: number;
    role: 'mobile' | 'guest';
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');

  const handleGenerate = async () => {
    const res = await generateInvite(inviteRole, inviteLabel, expiryMinutes);
    if (!res) {
      showToast('Failed to generate pairing invite.', 'error');
      return;
    }
    const baseUrl = window.location.origin;
    const pathSegment = res.invite.role === 'guest' ? '/guest' : '/mobile';
    const fullUrl = `${baseUrl}${pathSegment}?invite=${encodeURIComponent(res.invite.token)}`;
    const qrPayload = JSON.stringify({
      url: fullUrl,
      code: res.invite.code,
      token: res.invite.token,
      role: res.invite.role,
    });
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      width: 240,
      margin: 2,
      color: { dark: '#0B0E14', light: '#FFFFFF' },
    });
    setActiveInvite({
      code: res.invite.code,
      url: fullUrl,
      qrDataUrl,
      expiresAt: res.invite.expiresAt,
      role: res.invite.role,
    });
  };

  const copyText = (text: string, key: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedField(key);
      window.setTimeout(() => setCopiedField(null), 1800);
    });
  };

  const renderDeviceCard = (dev: RemoteDevice) => {
    const intercomOn = Boolean(intercomActiveTargets[dev.id]);
    const intercomVol = intercomVolume[dev.id] ?? 1;
    const tel = dev.telemetry;

    return (
      <div
        key={dev.id}
        className="bg-[#111622] border border-white/[0.08] rounded p-4 flex flex-col gap-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {editingNameId === dev.id ? (
              <div className="flex items-center gap-1.5">
                <input
                  autoFocus
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && nameDraft.trim()) {
                      renameDevice(dev.id, nameDraft.trim());
                      setEditingNameId(null);
                    }
                  }}
                  className="px-2 py-1 text-xs bg-[#0B0E14] border border-[#3B82F6] rounded text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (nameDraft.trim()) renameDevice(dev.id, nameDraft.trim());
                    setEditingNameId(null);
                  }}
                  className="px-2 py-1 text-xs bg-[#3B82F6] text-white rounded"
                >
                  Save
                </button>
              </div>
            ) : (
              <div
                onClick={() => {
                  setEditingNameId(dev.id);
                  setNameDraft(dev.name);
                }}
                title="Click to rename device"
                className="text-sm font-semibold text-white truncate cursor-pointer hover:text-sky-300"
              >
                {dev.name}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-xs text-slate-400">
              <span>{dev.role === 'guest' ? 'Remote Guest' : 'Android Mobile Camera'}</span>
              <span>·</span>
              <span
                className={
                  dev.revoked
                    ? 'text-rose-400 font-medium'
                    : dev.online
                      ? 'text-emerald-400 font-medium'
                      : 'text-slate-500'
                }
              >
                {dev.revoked ? 'Revoked' : dev.online ? 'Connected' : 'Disconnected'}
              </span>
              {tel?.resolution && (
                <>
                  <span>·</span>
                  <span className="font-mono tabular-nums">
                    {tel.resolution} {tel.fps ? `${tel.fps}fps` : ''}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-mono text-slate-300 shrink-0">
            {typeof tel?.batteryLevel === 'number' && (
              <span className="flex items-center gap-1" title="Device Battery">
                <Battery className="w-3.5 h-3.5 text-emerald-400" />
                {Math.round(tel.batteryLevel)}%
              </span>
            )}
            {tel?.connectionType && (
              <span className="flex items-center gap-1 text-slate-400" title="Network">
                <Wifi className="w-3.5 h-3.5 text-sky-400" />
                {tel.connectionType}
              </span>
            )}
          </div>
        </div>

        <RemoteDevicePreview deviceId={dev.id} />

        {/* Remote Camera Control Controls (Active only when device is genuinely online) */}
        {dev.online && !dev.revoked && (
          <div className="space-y-2.5 pt-2 border-t border-white/[0.06] text-xs">
            <div className="text-[11px] font-medium text-slate-400">{t.remote.remoteControl}</div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => sendRemoteCommand(dev.id, 'switch-camera', 'environment')}
                className="flex items-center justify-center gap-1 py-1.5 px-2 bg-[#1A2130] hover:bg-[#242F44] rounded text-slate-200"
              >
                <Camera className="w-3.5 h-3.5" />
                Back
              </button>
              <button
                type="button"
                onClick={() => sendRemoteCommand(dev.id, 'switch-camera', 'user')}
                className="flex items-center justify-center gap-1 py-1.5 px-2 bg-[#1A2130] hover:bg-[#242F44] rounded text-slate-200"
              >
                <Camera className="w-3.5 h-3.5" />
                Front
              </button>
              <button
                type="button"
                onClick={() => sendRemoteCommand(dev.id, 'toggle-screen', !tel?.screenSharing)}
                className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded ${
                  tel?.screenSharing
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                    : 'bg-[#1A2130] hover:bg-[#242F44] text-slate-200'
                }`}
              >
                <MonitorUp className="w-3.5 h-3.5" />
                Screen
              </button>
              <button
                type="button"
                onClick={() => sendRemoteCommand(dev.id, 'toggle-torch', !tel?.torchOn)}
                className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded ${
                  tel?.torchOn
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-[#1A2130] hover:bg-[#242F44] text-slate-200'
                }`}
              >
                <Flashlight className="w-3.5 h-3.5" />
                Torch
              </button>
              <button
                type="button"
                onClick={() => sendRemoteCommand(dev.id, 'toggle-mic', !tel?.micMuted)}
                className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded ${
                  tel?.micMuted
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    : 'bg-[#1A2130] hover:bg-[#242F44] text-slate-200'
                }`}
              >
                {tel?.micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                Mic
              </button>
              <button
                type="button"
                onClick={() => sendRemoteCommand(dev.id, 'trigger-focus')}
                className="py-1.5 px-2 bg-[#1A2130] hover:bg-[#242F44] rounded text-slate-200"
              >
                Auto Focus
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <select
                defaultValue="1080p"
                onChange={(e) => sendRemoteCommand(dev.id, 'set-resolution', e.target.value)}
                className="px-2 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-slate-200"
              >
                <option value="720p">720p (1280×720)</option>
                <option value="1080p">1080p (1920×1080)</option>
              </select>
              <select
                defaultValue="30"
                onChange={(e) => sendRemoteCommand(dev.id, 'set-fps', Number(e.target.value))}
                className="px-2 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-slate-200"
              >
                <option value="24">24 FPS</option>
                <option value="30">30 FPS</option>
                <option value="60">60 FPS</option>
              </select>
            </div>

            {/* Private Intercom Strip (strictly isolated from broadcast audio) */}
            <div className="flex items-center gap-2 pt-2 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => toggleIntercom(dev.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded font-medium whitespace-nowrap ${
                  intercomOn
                    ? 'bg-sky-600 text-white'
                    : 'bg-[#1A2130] hover:bg-[#242F44] text-slate-200'
                }`}
              >
                <Headphones className="w-3.5 h-3.5" />
                {intercomOn ? 'Intercom Talking' : 'Private Intercom'}
              </button>
              <input
                type="range"
                min={0}
                max={1.2}
                step={0.05}
                value={intercomVol}
                onChange={(e) => setIntercomDeviceVolume(dev.id, Number(e.target.value))}
                className="flex-1 studio-slider"
                title="Intercom volume"
              />
            </div>
          </div>
        )}

        {/* Permissions & Scene Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-xs">
          <div className="flex items-center gap-1.5">
            {dev.online && (
              <button
                type="button"
                onClick={() => {
                  addSourceToScene(previewSceneId, `remote-${dev.id}`);
                  showToast(`Added ${dev.name} to current Preview scene`, 'success');
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                Add to Scene
              </button>
            )}
            <button
              type="button"
              onClick={() => sendRemoteCommand(dev.id, 'reconnect')}
              disabled={!dev.online}
              className="p-1.5 bg-[#1A2130] hover:bg-[#242F44] text-slate-300 rounded disabled:opacity-30"
              title="Request reconnect"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <label className="flex items-center gap-1 text-[11px] text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={dev.permissions.remoteControl}
                onChange={(e) =>
                  updateDevicePermissions(dev.id, { remoteControl: e.target.checked })
                }
              />
              Control
            </label>
            {!dev.revoked ? (
              <button
                type="button"
                onClick={() => revokeDevice(dev.id)}
                className="px-2 py-1 text-[11px] text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 rounded"
              >
                {t.remote.revoke}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => approveDevice(dev.id)}
                className="px-2 py-1 text-[11px] text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded"
              >
                Re-Authorize
              </button>
            )}
            <button
              type="button"
              onClick={() => deleteDevice(dev.id)}
              className="p-1 text-slate-500 hover:text-rose-400"
              title="Remove device"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  const onlineMobileAndGuestIds = remoteDevices
    .filter((d) => d.online && !d.revoked)
    .map((d) => `remote-${d.id}`);

  return (
    <div className="flex flex-col h-full min-h-0 overflow-y-auto bg-[#0B0E14] p-5 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div>
          <h1 className="text-lg font-semibold text-white">{t.remote.title}</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Connect Android smartphones and remote interview guests over local Wi-Fi or across
            different internet networks (e.g. Dhaka ↔ Habiganj) via encrypted WebRTC + STUN/TURN.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <a
            href="/mobile"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1B2333] hover:bg-[#26324A] text-slate-200 rounded border border-white/10"
          >
            <Smartphone className="w-3.5 h-3.5 text-sky-400" />
            {t.remote.openMobileCam}
            <ExternalLink className="w-3 h-3 text-slate-400" />
          </a>
          <a
            href="/guest"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1B2333] hover:bg-[#26324A] text-slate-200 rounded border border-white/10"
          >
            <Users className="w-3.5 h-3.5 text-emerald-400" />
            {t.remote.openGuestPortal}
            <ExternalLink className="w-3 h-3 text-slate-400" />
          </a>
        </div>
      </div>

      {/* Pending Authorization Requests (Approve / Reject) */}
      {pendingRequests.length > 0 && (
        <section className="bg-amber-500/10 border border-amber-500/30 rounded p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
            <ShieldAlert className="w-4 h-4" />
            {t.remote.pendingRequests} ({pendingRequests.length})
          </div>
          <div className="divide-y divide-amber-500/20">
            {pendingRequests.map((req) => (
              <div
                key={req.deviceId}
                className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <span className="font-semibold text-white">{req.name}</span>
                  <span className="text-slate-400 mx-2">·</span>
                  <span className="text-amber-200">
                    {req.role === 'guest' ? 'Remote Guest Interview' : 'Android Mobile Camera'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => approveDevice(req.deviceId)}
                    className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {t.remote.approve}
                  </button>
                  <button
                    type="button"
                    onClick={() => rejectDevice(req.deviceId)}
                    className="flex items-center gap-1 px-3 py-1.5 bg-rose-600/80 hover:bg-rose-600 text-white font-semibold rounded"
                  >
                    <X className="w-3.5 h-3.5" />
                    {t.remote.reject}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pairing Generator (QR Code + Invitation Link + Manual 6-Digit Pairing Code) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 bg-[#111622] border border-white/[0.08] rounded p-5">
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-white">{t.remote.generateConnection}</h2>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0B0E14] rounded border border-white/[0.08] text-xs">
            <button
              type="button"
              onClick={() => {
                setInviteRole('mobile');
                setInviteLabel('Android Camera 1');
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded font-medium ${
                inviteRole === 'mobile' ? 'bg-[#3B82F6] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              Android Camera
            </button>
            <button
              type="button"
              onClick={() => {
                setInviteRole('guest');
                setInviteLabel('Remote Guest');
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded font-medium ${
                inviteRole === 'guest' ? 'bg-[#3B82F6] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Guest Interview
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="text-slate-400 block mb-1">Device / Guest Label</label>
              <input
                value={inviteLabel}
                onChange={(e) => setInviteLabel(e.target.value)}
                placeholder="e.g., Dhaka Field Camera"
                className="w-full px-3 py-2 bg-[#0B0E14] border border-white/10 rounded text-white outline-none focus:border-[#3B82F6]"
              />
            </div>

            <div>
              <label className="text-slate-400 block mb-1">{t.remote.expiry}</label>
              <select
                value={expiryMinutes}
                onChange={(e) => setExpiryMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 bg-[#0B0E14] border border-white/10 rounded text-slate-200"
              >
                <option value={5}>5 Minutes</option>
                <option value={15}>15 Minutes</option>
                <option value={30}>30 Minutes</option>
                <option value={60}>1 Hour</option>
                <option value={720}>12 Hours</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              className="w-full py-2.5 bg-[#3B82F6] hover:bg-[#2563EB] text-white font-semibold rounded transition-colors"
            >
              Generate QR Code, Link & Pairing Code
            </button>

            <div className="text-[11px] text-slate-400 leading-relaxed pt-1">
              TURN Relay Status:{' '}
              <span className={serverHealth.turnConfigured ? 'text-emerald-400' : 'text-amber-300'}>
                {serverHealth.turnConfigured
                  ? 'Configured (Strict NAT / Mobile Data Relay Ready)'
                  : 'STUN Only (Add TURN server in Settings > Network for symmetric cellular NAT fallback)'}
              </span>
            </div>
          </div>
        </div>

        {/* Active Pairing Output (All 3 Methods side-by-side) */}
        <div className="lg:col-span-7 border-t lg:border-t-0 lg:border-l border-white/[0.08] pt-4 lg:pt-0 lg:pl-5 flex flex-col justify-center">
          {!activeInvite ? (
            <div className="text-center py-8 space-y-2">
              <div className="text-sm font-medium text-slate-300">
                Ready to Pair an Android Phone or Remote Guest
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Click &ldquo;Generate QR Code, Link &amp; Pairing Code&rdquo; to mint a secure,
                expiring pairing token. Open the link on an Android phone or another browser tab to
                stream live video &amp; audio immediately.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-[190px_minmax(0,1fr)] gap-5 items-center">
              <div className="bg-white p-2.5 rounded mx-auto">
                <img
                  src={activeInvite.qrDataUrl}
                  alt="Pairing QR Code"
                  className="w-40 h-40 block"
                />
              </div>

              <div className="space-y-3.5 text-xs">
                <div>
                  <div className="text-slate-400 mb-1">1. {t.remote.pairingCode} (6-Digit)</div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-2xl font-bold tracking-[0.22em] text-white tabular-nums">
                      {activeInvite.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(activeInvite.code, 'code')}
                      className="flex items-center gap-1 px-2.5 py-1 bg-[#1B2333] hover:bg-[#26324A] text-slate-200 rounded"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedField === 'code' ? t.common.copied : t.common.copy}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-slate-400 mb-1">2. {t.remote.inviteLink}</div>
                  <div className="flex items-center gap-1.5">
                    <input
                      readOnly
                      value={activeInvite.url}
                      className="flex-1 min-w-0 px-2.5 py-1.5 bg-[#0B0E14] border border-white/10 rounded font-mono text-[11px] text-sky-300"
                    />
                    <button
                      type="button"
                      onClick={() => copyText(activeInvite.url, 'link')}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-[#1B2333] hover:bg-[#26324A] text-slate-200 rounded shrink-0"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      {copiedField === 'link' ? t.common.copied : t.common.copy}
                    </button>
                    <a
                      href={activeInvite.url}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded shrink-0"
                      title="Test live in new tab"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                <div className="text-[11px] text-slate-400">
                  3. Scan QR directly inside the Android Companion Camera app · Expires at{' '}
                  <span className="font-mono text-slate-300">
                    {new Date(activeInvite.expiresAt).toLocaleTimeString()}
                  </span>
                </div>
              </div>
            </div>
          )}

          {invites.length > 0 && (
            <div className="mt-4 pt-3 border-t border-white/[0.06] space-y-1.5">
              <div className="text-[11px] font-medium text-slate-400">Active Invitations</div>
              <div className="flex flex-wrap gap-2">
                {invites.slice(0, 6).map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center gap-2 px-2.5 py-1 bg-[#0B0E14] border border-white/[0.08] rounded text-[11px]"
                  >
                    <span className="text-slate-200">{inv.label}</span>
                    <span className="font-mono text-sky-400">{inv.code}</span>
                    <button
                      type="button"
                      onClick={() => deleteInvite(inv.id)}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Connected & Paired Devices Grid */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">
              {t.remote.connectedDevices} ({remoteDevices.length})
            </h2>
          </div>
          {onlineMobileAndGuestIds.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                applySplitScreenLayout(previewSceneId, onlineMobileAndGuestIds.slice(0, 2));
                showToast('Created Split-Screen Interview in current Preview scene', 'success');
              }}
              className="px-3 py-1.5 text-xs font-medium bg-[#1B2333] hover:bg-[#26324A] text-white rounded border border-white/10"
            >
              Build Split-Screen Interview from Online Devices
            </button>
          )}
        </div>

        {remoteDevices.length === 0 ? (
          <div className="bg-[#111622] border border-dashed border-white/10 rounded p-8 text-center text-xs text-slate-400">
            No paired Android cameras or remote guests yet. Generate a QR code, link, or 6-digit
            pairing code above to connect a real device.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {remoteDevices.map(renderDeviceCard)}
          </div>
        )}
      </section>
    </div>
  );
};
