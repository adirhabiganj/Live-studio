import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Image as ImageIcon,
  LogOut,
  Radio,
  Square,
  Youtube,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';

export const BroadcastView: React.FC = () => {
  const {
    platforms,
    updatePlatform,
    refreshOAuthStatus,
    serverHealth,
    isStreaming,
    startStreaming,
    stopStreaming,
    showToast,
  } = useStudio();

  const [connectingProvider, setConnectingProvider] = useState<'youtube' | 'facebook' | null>(null);
  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnectingProvider(null);
        refreshOAuthStatus();
        showToast(`${String(event.data.provider || '').toUpperCase()} account connected.`, 'success');
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnectingProvider(null);
        showToast(event.data.error || 'OAuth authentication failed.', 'error');
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      stopPolling();
    };
  }, [refreshOAuthStatus, showToast]);

  const handleConnectOAuth = async (provider: 'youtube' | 'facebook') => {
    setConnectingProvider(provider);
    try {
      const resp = await fetch(`/api/auth/${provider}/url`, { credentials: 'include' });
      const data = (await resp.json()) as { url?: string; error?: string };
      if (!resp.ok || !data.url) {
        setConnectingProvider(null);
        showToast(data.error || `Configure ${provider.toUpperCase()} OAuth credentials first.`, 'error');
        return;
      }

      const popup = window.open(data.url, `wls_oauth_${provider}`, 'width=600,height=700');
      if (!popup) {
        setConnectingProvider(null);
        showToast('Popups were blocked. Please allow popups to connect your account.', 'error');
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnectingProvider(null);
        await refreshOAuthStatus();
      }, 500);
    } catch {
      setConnectingProvider(null);
      showToast('Failed to initiate OAuth flow.', 'error');
    }
  };

  const handleDisconnectOAuth = async (provider: 'youtube' | 'facebook') => {
    await fetch(`/api/auth/${provider}/logout`, {
      method: 'POST',
      credentials: 'include',
    });
    await refreshOAuthStatus();
    showToast(`Disconnected ${provider} account.`, 'info');
  };

  return (
    <div className="flex flex-col h-full min-h-0 overflow-y-auto bg-[#0B0E14] p-5 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div>
          <h1 className="text-lg font-semibold text-white">
            Simultaneous Multistreaming (YouTube &amp; Facebook)
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Each destination runs an isolated relay worker. A failure on one platform never stops
            the other platform or your local recording.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (isStreaming ? stopStreaming() : startStreaming())}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded text-white ${
            isStreaming ? 'bg-[#E11D48] hover:bg-[#BE123C]' : 'bg-[#3B82F6] hover:bg-[#2563EB]'
          }`}
        >
          {isStreaming ? <Square className="w-3.5 h-3.5 fill-current" /> : <Radio className="w-3.5 h-3.5" />}
          {isStreaming ? 'Stop All Live Streams' : 'Start Simultaneous Broadcast'}
        </button>
      </div>

      {/* Honest Server RTMP Capability Notice */}
      {!serverHealth.ffmpegAvailable && (
        <div className="flex items-start gap-3 p-4 bg-amber-500/10 border border-amber-500/30 rounded text-xs text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <div className="space-y-1">
            <div className="font-semibold text-amber-100">
              Server FFmpeg RTMP Encoder Not Detected in Current Container
            </div>
            <p className="text-amber-200/85 leading-relaxed">
              Browsers cannot open raw TCP RTMP/RTMPS sockets directly. This server includes the
              complete independent multi-destination FFmpeg relay pipeline (<code>/ws/stream</code>{' '}
              → isolated FFmpeg workers), which becomes live automatically when hosted on a Node.js
              machine with <code>ffmpeg</code> installed. Local Recording works directly in the
              browser right now without FFmpeg.
            </p>
          </div>
        </div>
      )}

      {/* Platform Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {platforms.map((platform) => {
          const isYt = platform.id === 'youtube';
          const oauthReady = isYt
            ? serverHealth.youtubeOAuthConfigured
            : serverHealth.facebookOAuthConfigured;
          const callbackUrl = `${window.location.origin}/auth/callback/${platform.id}`;

          return (
            <div
              key={platform.id}
              className="bg-[#111622] border border-white/[0.08] rounded p-5 space-y-4 text-xs"
            >
              {/* Platform Header */}
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/[0.06]">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Youtube
                      className={`w-4 h-4 ${isYt ? 'text-rose-500' : 'text-sky-500'}`}
                    />
                    <h2 className="text-sm font-semibold text-white">
                      {isYt ? 'YouTube Live' : 'Facebook Live'}
                    </h2>
                    <span className="text-slate-600">·</span>
                    <span
                      className={
                        platform.status === 'live'
                          ? 'text-emerald-400 font-semibold'
                          : platform.status === 'error'
                            ? 'text-rose-400 font-semibold'
                            : platform.status === 'connecting'
                              ? 'text-amber-300'
                              : 'text-slate-400'
                      }
                    >
                      {platform.status.toUpperCase()}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    OAuth Account:{' '}
                    {platform.oauthConnected ? (
                      <span className="text-emerald-400 font-medium">{platform.accountName}</span>
                    ) : (
                      <span className="text-slate-500">Not Connected</span>
                    )}
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={platform.enabled}
                    onChange={(e) => updatePlatform(platform.id, { enabled: e.target.checked })}
                    className="rounded"
                  />
                  <span className="font-medium text-slate-200">Enable Destination</span>
                </label>
              </div>

              {/* Official OAuth 2.0 Connection */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[#0B0E14] border border-white/[0.06] rounded">
                {platform.oauthConnected ? (
                  <>
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="text-slate-300 font-medium">
                        {isYt ? 'YouTube Channel' : 'Eligible Page / Destination'}
                      </div>
                      {platform.destinations.length > 0 ? (
                        <select
                          value={platform.selectedDestinationId || ''}
                          onChange={(e) =>
                            updatePlatform(platform.id, { selectedDestinationId: e.target.value })
                          }
                          className="w-full px-2 py-1 bg-[#131926] border border-white/10 rounded text-white"
                        >
                          {platform.destinations.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="text-slate-500">Authenticated default account</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDisconnectOAuth(platform.id)}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-[#1B2333] hover:bg-rose-600/20 text-rose-300 rounded"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Disconnect
                    </button>
                  </>
                ) : (
                  <div className="w-full space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-300">
                        {isYt
                          ? 'Connect Google Account via OAuth 2.0'
                          : 'Connect Facebook Account via OAuth 2.0'}
                      </span>
                      <button
                        type="button"
                        disabled={connectingProvider === platform.id}
                        onClick={() => handleConnectOAuth(platform.id)}
                        className="flex items-center gap-1 px-3 py-1.5 bg-[#3B82F6] hover:bg-[#2563EB] text-white font-medium rounded disabled:opacity-50"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {connectingProvider === platform.id ? 'Connecting...' : 'Connect Account'}
                      </button>
                    </div>
                    {!oauthReady && (
                      <div className="text-[11px] text-slate-500 break-all">
                        Requires <code>{platform.id.toUpperCase()}_CLIENT_ID</code> &amp;{' '}
                        <code>{platform.id.toUpperCase()}_CLIENT_SECRET</code> in Settings &gt;
                        Secrets. Callback URI: <code className="text-slate-300">{callbackUrl}</code>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Broadcast Metadata */}
              <div className="space-y-3">
                <div>
                  <label className="text-slate-400 block mb-1">Broadcast Title</label>
                  <input
                    value={platform.title}
                    onChange={(e) => updatePlatform(platform.id, { title: e.target.value })}
                    className="w-full px-3 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={platform.description}
                    onChange={(e) => updatePlatform(platform.id, { description: e.target.value })}
                    className="w-full px-3 py-1.5 bg-[#0B0E14] border border-white/10 rounded text-white"
                  />
                </div>

                {/* RTMP / RTMPS Endpoint & Stream Key */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-400 block mb-1">Ingest Server (RTMP/RTMPS)</label>
                    <input
                      value={platform.rtmpUrl}
                      onChange={(e) => updatePlatform(platform.id, { rtmpUrl: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-[#0B0E14] border border-white/10 rounded font-mono text-[11px] text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Stream Key (Protected)</label>
                    <input
                      type="password"
                      value={platform.streamKey}
                      onChange={(e) => updatePlatform(platform.id, { streamKey: e.target.value })}
                      placeholder="Paste stream key..."
                      className="w-full px-2.5 py-1.5 bg-[#0B0E14] border border-white/10 rounded font-mono text-[11px] text-white"
                    />
                  </div>
                </div>

                {/* Optional Thumbnail Upload */}
                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#1B2333] hover:bg-[#26324A] text-slate-200 rounded cursor-pointer">
                    <ImageIcon className="w-3.5 h-3.5" />
                    {platform.thumbnailDataUrl ? 'Change Thumbnail' : 'Set Stream Thumbnail'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const reader = new FileReader();
                        reader.onload = () =>
                          updatePlatform(platform.id, { thumbnailDataUrl: String(reader.result) });
                        reader.readAsDataURL(f);
                      }}
                    />
                  </label>

                  {platform.status === 'live' || platform.status === 'connecting' ? (
                    <button
                      type="button"
                      onClick={() => stopStreaming(platform.id)}
                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded"
                    >
                      Stop {isYt ? 'YouTube' : 'Facebook'} Only
                    </button>
                  ) : null}
                </div>

                {platform.error && (
                  <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded text-rose-300 text-[11px]">
                    {platform.error}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
