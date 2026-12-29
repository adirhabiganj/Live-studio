import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Battery,
  Camera,
  Flashlight,
  Headphones,
  Maximize2,
  Mic,
  MicOff,
  MonitorUp,
  Power,
  QrCode,
  RefreshCw,
  SwitchCamera,
  Wifi,
} from 'lucide-react';

interface MobileCameraAppProps {
  role: 'mobile' | 'guest';
}

interface StoredAuth {
  deviceId: string;
  deviceToken: string;
  deviceName: string;
  role: 'mobile' | 'guest';
}

const STORAGE_KEY = 'wls_remote_device_auth_v1';

export const MobileCameraApp: React.FC<MobileCameraAppProps> = ({ role }) => {
  const [deviceName, setDeviceName] = useState(
    role === 'guest' ? 'Remote Guest' : 'Android Field Cam',
  );
  const [pairingInput, setPairingInput] = useState('');
  const [status, setStatus] = useState<
    'disconnected' | 'connecting' | 'pending' | 'connected' | 'rejected' | 'error'
  >('disconnected');
  const [statusNote, setStatusNote] = useState('Enter pairing code, scan QR, or open invite link.');

  // Camera & Source controls
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    role === 'guest' ? 'user' : 'environment',
  );
  const [resolution, setResolution] = useState<'720p' | '1080p'>('720p');
  const [fps, setFps] = useState<24 | 30 | 60>(30);
  const [torchOn, setTorchOn] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [batteryLevel, setBatteryLevel] = useState<number | null>(null);
  const [intercomActive, setIntercomActive] = useState(false);
  const [scanningQr, setScanningQr] = useState(false);
  const [rtcState, setRtcState] = useState<RTCPeerConnectionState>('new');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const intercomAudioRef = useRef<HTMLAudioElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const mediaPcRef = useRef<RTCPeerConnection | null>(null);
  const intercomPcRef = useRef<RTCPeerConnection | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>([{ urls: 'stun:stun.l.google.com:19302' }]);
  const authRef = useRef<StoredAuth | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const manualDisconnectRef = useRef(false);

  // Load ICE servers & battery info & wake lock
  useEffect(() => {
    fetch('/api/ice-servers')
      .then((r) => r.json())
      .then((d: { iceServers?: RTCIceServer[] }) => {
        if (Array.isArray(d.iceServers)) iceServersRef.current = d.iceServers;
      })
      .catch(() => {});

    // Real Battery API where browser/Android supports it
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener: (ev: string, fn: () => void) => void }>;
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.getBattery) {
      nav
        .getBattery()
        .then((bat) => {
          setBatteryLevel(Math.round(bat.level * 100));
          bat.addEventListener('levelchange', () => setBatteryLevel(Math.round(bat.level * 100)));
        })
        .catch(() => {});
    }

    let lock: { release: () => Promise<void> } | null = null;
    if (nav.wakeLock) {
      nav.wakeLock
        .request('screen')
        .then((wl) => {
          lock = wl;
        })
        .catch(() => {});
    }

    return () => {
      lock?.release().catch(() => {});
    };
  }, []);

  const stopLocalTracks = useCallback(() => {
    if (localStreamRef.current) {
      for (const t of localStreamRef.current.getTracks()) t.stop();
      localStreamRef.current = null;
    }
  }, []);

  const startLocalMedia = useCallback(
    async (opts?: {
      facing?: 'environment' | 'user';
      res?: '720p' | '1080p';
      frameRate?: 24 | 30 | 60;
      useScreen?: boolean;
    }): Promise<MediaStream | null> => {
      const targetFacing = opts?.facing ?? facingMode;
      const targetRes = opts?.res ?? resolution;
      const targetFps = opts?.frameRate ?? fps;
      const useScreen = opts?.useScreen ?? screenSharing;

      try {
        let stream: MediaStream;
        if (useScreen && navigator.mediaDevices.getDisplayMedia) {
          stream = await navigator.mediaDevices.getDisplayMedia({
            video: { frameRate: { ideal: targetFps } },
            audio: true,
          });
          // Ensure microphone track if display share has no audio
          if (stream.getAudioTracks().length === 0) {
            try {
              const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
              mic.getAudioTracks().forEach((t) => stream.addTrack(t));
            } catch {}
          }
        } else {
          const width = targetRes === '1080p' ? 1920 : 1280;
          const height = targetRes === '1080p' ? 1080 : 720;
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: targetFacing },
              width: { ideal: width },
              height: { ideal: height },
              frameRate: { ideal: targetFps },
            },
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
            },
          });
        }

        // Preserve mute state
        for (const aTrack of stream.getAudioTracks()) {
          aTrack.enabled = !micMuted;
        }

        stopLocalTracks();
        localStreamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }

        // Hot-swap tracks on active WebRTC PeerConnection without dropping connection
        if (mediaPcRef.current) {
          const senders = mediaPcRef.current.getSenders();
          const newVideo = stream.getVideoTracks()[0];
          const newAudio = stream.getAudioTracks()[0];
          for (const sender of senders) {
            if (sender.track?.kind === 'video' && newVideo) {
              await sender.replaceTrack(newVideo).catch(() => {});
            } else if (sender.track?.kind === 'audio' && newAudio) {
              await sender.replaceTrack(newAudio).catch(() => {});
            }
          }
        }

        return stream;
      } catch (err) {
        setStatusNote(err instanceof Error ? err.message : 'Camera or screen permission denied');
        return null;
      }
    },
    [facingMode, fps, micMuted, resolution, screenSharing, stopLocalTracks],
  );

  // Start camera preview immediately on mount
  useEffect(() => {
    startLocalMedia();
    return () => {
      stopLocalTracks();
    };
  }, []);

  const applyTorch = useCallback(async (enabled: boolean) => {
    const vTrack = localStreamRef.current?.getVideoTracks()[0];
    if (!vTrack) return;
    try {
      await vTrack.applyConstraints({
        advanced: [{ torch: enabled } as MediaTrackConstraintSet],
      });
      setTorchOn(enabled);
    } catch {
      setStatusNote('Torch control is not supported by this browser/camera lens.');
    }
  }, []);

  const startWebRtcBroadcast = useCallback(async () => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    let stream = localStreamRef.current;
    if (!stream) {
      stream = await startLocalMedia();
    }
    if (!stream) return;

    if (mediaPcRef.current) {
      mediaPcRef.current.close();
      mediaPcRef.current = null;
    }

    const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
    mediaPcRef.current = pc;

    for (const track of stream.getTracks()) {
      pc.addTrack(track, stream);
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'rtc:ice',
            channel: 'media',
            payload: ev.candidate,
          }),
        );
      }
    };

    pc.onconnectionstatechange = () => {
      setRtcState(pc.connectionState);
      if (pc.connectionState === 'connected') {
        setStatus('connected');
        setStatusNote('Transmitting live video & audio to Windows Live Studio');
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        setStatusNote('WebRTC link interrupted — attempting reconnect...');
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    ws.send(
      JSON.stringify({
        type: 'rtc:offer',
        channel: 'media',
        payload: offer,
      }),
    );
  }, [startLocalMedia]);

  const sendTelemetry = useCallback(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || status !== 'connected') return;
    const vTrack = localStreamRef.current?.getVideoTracks()[0];
    const vSettings = vTrack?.getSettings();
    const conn = (navigator as Navigator & { connection?: { effectiveType?: string; type?: string } })
      .connection;

    ws.send(
      JSON.stringify({
        type: 'device:telemetry',
        telemetry: {
          cameraFacing: screenSharing ? 'screen' : facingMode,
          resolution:
            vSettings?.width && vSettings?.height
              ? `${vSettings.width}×${vSettings.height}`
              : resolution,
          fps: vSettings?.frameRate ? Math.round(vSettings.frameRate) : fps,
          batteryLevel: batteryLevel ?? undefined,
          torchOn,
          micMuted,
          screenSharing,
          connectionType: conn?.effectiveType || conn?.type || 'internet',
        },
      }),
    );
  }, [batteryLevel, facingMode, fps, micMuted, resolution, screenSharing, status, torchOn]);

  useEffect(() => {
    if (status !== 'connected') return;
    sendTelemetry();
    const id = window.setInterval(sendTelemetry, 4000);
    return () => window.clearInterval(id);
  }, [status, sendTelemetry]);

  const connectToStudio = useCallback(
    (inviteOverride?: string, savedAuthOverride?: StoredAuth | null) => {
      manualDisconnectRef.current = false;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      wsRef.current?.close();

      setStatus('connecting');
      setStatusNote('Connecting to Windows Live Studio signaling server...');

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/signal`);
      wsRef.current = ws;

      ws.onopen = () => {
        const stored = savedAuthOverride !== undefined ? savedAuthOverride : authRef.current;
        const inviteCode = (inviteOverride ?? pairingInput).trim();
        ws.send(
          JSON.stringify({
            type: 'device:connect',
            role,
            name: deviceName,
            deviceId: stored?.deviceId,
            deviceToken: stored?.deviceToken,
            invite: inviteCode || undefined,
          }),
        );
      };

      ws.onmessage = async (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = String(msg.type || '');

        if (type === 'auth:pending') {
          setStatus('pending');
          setStatusNote('Waiting for Windows Live Studio operator to approve this device...');
        } else if (type === 'auth:approved') {
          const auth: StoredAuth = {
            deviceId: String(msg.deviceId),
            deviceToken: String(msg.deviceToken),
            deviceName: String(msg.deviceName || deviceName),
            role,
          };
          authRef.current = auth;
          setDeviceName(auth.deviceName);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(auth));
          } catch {}
          setStatus('connected');
          setStatusNote('Authorized! Starting encrypted WebRTC camera stream...');
          await startWebRtcBroadcast();
        } else if (type === 'auth:rejected' || type === 'auth:revoked' || type === 'auth:expired') {
          localStorage.removeItem(STORAGE_KEY);
          authRef.current = null;
          setStatus('rejected');
          setStatusNote(String(msg.reason || 'Authorization denied or revoked.'));
          manualDisconnectRef.current = true;
          mediaPcRef.current?.close();
          ws.close();
        } else if (type === 'auth:error') {
          setStatus('error');
          setStatusNote(String(msg.reason || 'Invalid pairing code.'));
        } else if (type === 'rtc:answer' && msg.channel !== 'intercom') {
          if (mediaPcRef.current && msg.payload) {
            await mediaPcRef.current
              .setRemoteDescription(
                new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit),
              )
              .catch(() => {});
          }
        } else if (type === 'rtc:ice' && msg.channel !== 'intercom') {
          if (mediaPcRef.current && msg.payload) {
            await mediaPcRef.current
              .addIceCandidate(new RTCIceCandidate(msg.payload as RTCIceCandidateInit))
              .catch(() => {});
          }
        } else if (type === 'rtc:offer' && msg.channel === 'intercom') {
          // Incoming private Intercom audio from Studio Director
          if (intercomPcRef.current) intercomPcRef.current.close();
          const ipc = new RTCPeerConnection({ iceServers: iceServersRef.current });
          intercomPcRef.current = ipc;
          ipc.onicecandidate = (ev) => {
            if (ev.candidate && ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'rtc:ice',
                  channel: 'intercom',
                  payload: ev.candidate,
                }),
              );
            }
          };
          ipc.ontrack = (ev) => {
            const stream = ev.streams[0] || new MediaStream([ev.track]);
            if (intercomAudioRef.current) {
              intercomAudioRef.current.srcObject = stream;
              intercomAudioRef.current.play().catch(() => {});
            }
          };
          await ipc.setRemoteDescription(
            new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit),
          );
          const ans = await ipc.createAnswer();
          await ipc.setLocalDescription(ans);
          ws.send(
            JSON.stringify({
              type: 'rtc:answer',
              channel: 'intercom',
              payload: ans,
            }),
          );
        } else if (type === 'rtc:ice' && msg.channel === 'intercom') {
          if (intercomPcRef.current && msg.payload) {
            await intercomPcRef.current
              .addIceCandidate(new RTCIceCandidate(msg.payload as RTCIceCandidateInit))
              .catch(() => {});
          }
        } else if (type === 'intercom:status') {
          setIntercomActive(Boolean(msg.active));
        } else if (type === 'control:command') {
          // Execute remote camera control commands from authorized Studio session
          const cmd = String(msg.command || '');
          const val = msg.value;
          if (cmd === 'switch-camera' && (val === 'user' || val === 'environment')) {
            setScreenSharing(false);
            setFacingMode(val);
            await startLocalMedia({ facing: val, useScreen: false });
          } else if (cmd === 'set-resolution' && (val === '720p' || val === '1080p')) {
            setResolution(val);
            await startLocalMedia({ res: val });
          } else if (cmd === 'set-fps' && (val === 24 || val === 30 || val === 60)) {
            setFps(val);
            await startLocalMedia({ frameRate: val });
          } else if (cmd === 'toggle-torch') {
            await applyTorch(Boolean(val));
          } else if (cmd === 'toggle-mic') {
            const muted = Boolean(val);
            setMicMuted(muted);
            localStreamRef.current?.getAudioTracks().forEach((t) => {
              t.enabled = !muted;
            });
          } else if (cmd === 'toggle-screen') {
            const nextScreen = Boolean(val);
            setScreenSharing(nextScreen);
            await startLocalMedia({ useScreen: nextScreen });
          } else if (cmd === 'reconnect') {
            await startWebRtcBroadcast();
          } else if (cmd === 'trigger-focus') {
            setStatusNote('Remote auto-focus requested');
          }
        }
      };

      ws.onclose = () => {
        if (!manualDisconnectRef.current && authRef.current) {
          setStatus('connecting');
          setStatusNote('Connection dropped — automatically reconnecting in 3s...');
          reconnectTimerRef.current = window.setTimeout(() => {
            connectToStudio(undefined, authRef.current);
          }, 3000);
        } else if (status === 'connected') {
          setStatus('disconnected');
        }
      };
    },
    [applyTorch, deviceName, pairingInput, role, startLocalMedia, startWebRtcBroadcast, status],
  );

  // Auto-connect if URL has ?invite= token OR remembered device token exists
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inviteToken = params.get('invite');
    if (inviteToken) {
      setPairingInput(inviteToken);
      connectToStudio(inviteToken, null);
      return;
    }

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredAuth;
        if (parsed.deviceId && parsed.deviceToken && parsed.role === role) {
          authRef.current = parsed;
          setDeviceName(parsed.deviceName);
          connectToStudio(undefined, parsed);
        }
      }
    } catch {}
  }, [role]);

  // Real QR Code Scanner using live camera video + jsQR
  useEffect(() => {
    if (!scanningQr) return;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const timer = window.setInterval(() => {
      const v = videoRef.current;
      if (!v || !ctx || v.readyState < 2 || v.videoWidth === 0) return;
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height);
      if (decoded?.data) {
        setScanningQr(false);
        try {
          const parsed = JSON.parse(decoded.data) as { token?: string; code?: string };
          const token = parsed.token || parsed.code || decoded.data;
          setPairingInput(token);
          connectToStudio(token, null);
        } catch {
          setPairingInput(decoded.data);
          connectToStudio(decoded.data, null);
        }
      }
    }, 350);
    return () => window.clearInterval(timer);
  }, [connectToStudio, scanningQr]);

  const handleDisconnect = () => {
    manualDisconnectRef.current = true;
    mediaPcRef.current?.close();
    mediaPcRef.current = null;
    intercomPcRef.current?.close();
    intercomPcRef.current = null;
    wsRef.current?.close();
    setStatus('disconnected');
    setRtcState('closed');
    setStatusNote('Disconnected from Windows Live Studio.');
  };

  return (
    <div
      ref={previewContainerRef}
      className="min-h-screen bg-[#0B0E14] text-white flex flex-col select-none"
    >
      {/* Hidden Intercom Audio Output (Strictly Director -> Camera Operator) */}
      <audio ref={intercomAudioRef} autoPlay playsInline />

      {/* Compact Top Status Bar (<= 15% mobile viewport cap) */}
      <header className="sticky top-0 z-30 h-13 px-4 bg-[#0F131C]/95 backdrop-blur-md border-b border-white/[0.08] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold truncate">
            {role === 'guest' ? 'Remote Guest Interview' : 'Android Live Camera'}
          </div>
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <span
              className={
                status === 'connected'
                  ? 'text-emerald-400 font-semibold'
                  : status === 'pending' || status === 'connecting'
                    ? 'text-amber-400'
                    : 'text-rose-400'
              }
            >
              {status === 'connected'
                ? 'Connected'
                : status === 'pending'
                  ? 'Awaiting Approval'
                  : status === 'connecting'
                    ? 'Connecting'
                    : 'Disconnected'}
            </span>
            <span>·</span>
            <span className="font-mono tabular-nums">{rtcState}</span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono text-slate-300 shrink-0">
          {batteryLevel !== null && (
            <span className="flex items-center gap-1">
              <Battery className="w-4 h-4 text-emerald-400" />
              {batteryLevel}%
            </span>
          )}
          <Wifi className="w-4 h-4 text-sky-400" />
          <button
            type="button"
            onClick={() => previewContainerRef.current?.requestFullscreen?.().catch(() => {})}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded bg-[#1A2130]"
            title="Fullscreen preview"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Live Camera Viewfinder */}
      <main className="flex-1 flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="relative flex-1 bg-black min-h-[45vh] flex items-center justify-center overflow-hidden">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
          />

          {/* Director Intercom Alert */}
          {intercomActive && (
            <div className="absolute top-3 left-3 right-3 px-3 py-2 bg-sky-600/90 rounded flex items-center gap-2 text-xs font-semibold">
              <Headphones className="w-4 h-4 shrink-0" />
              Studio Director Private Intercom Active
            </div>
          )}

          {/* QR Scanner Guide */}
          {scanningQr && (
            <div className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center gap-3 p-6">
              <div className="w-56 h-56 border-2 border-sky-400 rounded-lg" />
              <div className="text-xs font-medium bg-black/80 px-3 py-1.5 rounded">
                Point camera at Windows Live Studio QR Code
              </div>
              <button
                type="button"
                onClick={() => setScanningQr(false)}
                className="px-4 py-2 bg-[#1F2937] text-xs rounded font-medium"
              >
                Cancel Scan
              </button>
            </div>
          )}

          {/* Bottom Scrim Info */}
          <div className="absolute inset-x-0 bottom-0 px-4 py-2.5 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex items-center justify-between text-xs">
            <span className="text-slate-200 truncate">{statusNote}</span>
            <span className="font-mono text-slate-300 shrink-0 ml-2">
              {resolution} · {fps} FPS
            </span>
          </div>
        </div>

        {/* Thumb-Zone Ergonomic Controls & Pairing Panel */}
        <section className="p-4 bg-[#10151F] border-t lg:border-t-0 lg:border-l border-white/[0.08] space-y-4">
          {/* Pairing Section (visible when not connected) */}
          {status !== 'connected' && (
            <div className="space-y-3 pb-4 border-b border-white/[0.08]">
              <div className="text-xs font-semibold text-white">Pair with Windows Live Studio</div>
              <input
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="Camera or Guest Name"
                className="w-full h-11 px-3 bg-[#0B0E14] border border-white/15 rounded-lg text-sm text-white outline-none focus:border-[#3B82F6]"
              />
              <div className="flex gap-2">
                <input
                  value={pairingInput}
                  onChange={(e) => setPairingInput(e.target.value)}
                  placeholder="6-Digit Pairing Code or Token"
                  className="flex-1 h-11 px-3 bg-[#0B0E14] border border-white/15 rounded-lg text-sm font-mono text-white outline-none focus:border-[#3B82F6]"
                />
                <button
                  type="button"
                  onClick={() => setScanningQr((s) => !s)}
                  className="min-w-[44px] h-11 px-3 bg-[#1B2333] hover:bg-[#26324A] rounded-lg flex items-center justify-center"
                  title="Scan QR Code"
                >
                  <QrCode className="w-5 h-5 text-sky-400" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => connectToStudio(pairingInput, null)}
                className="w-full h-12 bg-[#3B82F6] hover:bg-[#2563EB] text-white font-semibold rounded-lg text-sm"
              >
                Connect to Studio
              </button>
            </div>
          )}

          {/* Primary Camera & Source Controls (>= 44px touch targets) */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={async () => {
                const next = facingMode === 'environment' ? 'user' : 'environment';
                setScreenSharing(false);
                setFacingMode(next);
                await startLocalMedia({ facing: next, useScreen: false });
              }}
              className="min-h-[48px] flex items-center justify-center gap-2 px-3 bg-[#1B2333] hover:bg-[#26324A] rounded-xl text-xs font-semibold"
            >
              <SwitchCamera className="w-4 h-4 text-sky-400" />
              {facingMode === 'environment' ? 'Back Camera' : 'Front Camera'}
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !micMuted;
                setMicMuted(next);
                localStreamRef.current?.getAudioTracks().forEach((t) => {
                  t.enabled = !next;
                });
              }}
              className={`min-h-[48px] flex items-center justify-center gap-2 px-3 rounded-xl text-xs font-semibold ${
                micMuted
                  ? 'bg-rose-600/25 border border-rose-500/40 text-rose-300'
                  : 'bg-[#1B2333] hover:bg-[#26324A] text-white'
              }`}
            >
              {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-emerald-400" />}
              {micMuted ? 'Mic Muted' : 'Mic On'}
            </button>

            <button
              type="button"
              onClick={() => applyTorch(!torchOn)}
              className={`min-h-[48px] flex items-center justify-center gap-2 px-3 rounded-xl text-xs font-semibold ${
                torchOn
                  ? 'bg-amber-500/25 border border-amber-500/40 text-amber-300'
                  : 'bg-[#1B2333] hover:bg-[#26324A] text-white'
              }`}
            >
              <Flashlight className="w-4 h-4" />
              Torch {torchOn ? 'On' : 'Off'}
            </button>

            <button
              type="button"
              onClick={async () => {
                const next = !screenSharing;
                setScreenSharing(next);
                await startLocalMedia({ useScreen: next });
              }}
              className={`min-h-[48px] flex items-center justify-center gap-2 px-3 rounded-xl text-xs font-semibold ${
                screenSharing
                  ? 'bg-sky-500/25 border border-sky-500/40 text-sky-300'
                  : 'bg-[#1B2333] hover:bg-[#26324A] text-white'
              }`}
            >
              <MonitorUp className="w-4 h-4" />
              {screenSharing ? 'Stop Screen' : 'Screen Share'}
            </button>
          </div>

          {/* Minimal Quality Selectors */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <select
              value={resolution}
              onChange={async (e) => {
                const r = e.target.value as '720p' | '1080p';
                setResolution(r);
                await startLocalMedia({ res: r });
              }}
              className="h-11 px-3 bg-[#0B0E14] border border-white/10 rounded-lg text-slate-200"
            >
              <option value="720p">720p HD</option>
              <option value="1080p">1080p Full HD</option>
            </select>

            <select
              value={fps}
              onChange={async (e) => {
                const f = Number(e.target.value) as 24 | 30 | 60;
                setFps(f);
                await startLocalMedia({ frameRate: f });
              }}
              className="h-11 px-3 bg-[#0B0E14] border border-white/10 rounded-lg text-slate-200"
            >
              <option value={24}>24 FPS</option>
              <option value={30}>30 FPS</option>
              <option value={60}>60 FPS</option>
            </select>
          </div>

          {/* Reconnect & Disconnect */}
          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => connectToStudio(pairingInput || undefined, authRef.current)}
              className="min-h-[44px] flex items-center justify-center gap-1.5 bg-[#1B2333] hover:bg-[#26324A] rounded-lg text-xs font-semibold text-slate-200"
            >
              <RefreshCw className="w-4 h-4" />
              Reconnect
            </button>
            <button
              type="button"
              onClick={handleDisconnect}
              className="min-h-[44px] flex items-center justify-center gap-1.5 bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/30 rounded-lg text-xs font-semibold text-rose-300"
            >
              <Power className="w-4 h-4" />
              Disconnect
            </button>
          </div>

          <a
            href="/"
            className="block text-center text-[11px] text-slate-500 hover:text-slate-300 pt-1"
          >
            Return to Windows Live Studio Desktop
          </a>
        </section>
      </main>
    </div>
  );
};
