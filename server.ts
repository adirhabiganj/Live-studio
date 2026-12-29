import http from 'node:http';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  disconnectProvider,
  getAppUrl,
  getRedirectUri,
  getSession,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveProviderTokens,
  type OAuthProvider,
} from './server/oauthHelpers.ts';
import { rtmpRelay, type RtmpDestinationConfig } from './server/rtmpRelay.ts';
import { studioStore } from './server/store.ts';

dotenv.config();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));
app.use(cookieParser());

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

// ============================================================================
// Health & ICE (STUN / TURN) Configuration
// ============================================================================
app.get('/api/health', async (_req, res) => {
  const ffmpegAvailable = await rtmpRelay.checkFfmpeg();
  res.json({
    ok: true,
    appUrl: getAppUrl(),
    ffmpegAvailable,
    youtubeOAuthConfigured: Boolean(
      process.env['YOUTUBE_CLIENT_ID'] && process.env['YOUTUBE_CLIENT_SECRET'],
    ),
    facebookOAuthConfigured: Boolean(
      process.env['FACEBOOK_CLIENT_ID'] && process.env['FACEBOOK_CLIENT_SECRET'],
    ),
    turnConfigured: Boolean(
      process.env['TURN_SERVER_URLS'] || studioStore.getCustomIceServers().length > 0,
    ),
  });
});

app.get('/api/ice-servers', (_req, res) => {
  const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ];

  const envTurn = process.env['TURN_SERVER_URLS'];
  if (envTurn) {
    const urls = envTurn
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      iceServers.push({
        urls,
        username: process.env['TURN_SERVER_USERNAME'] || undefined,
        credential: process.env['TURN_SERVER_CREDENTIAL'] || undefined,
      });
    }
  }

  for (const custom of studioStore.getCustomIceServers()) {
    iceServers.push(custom);
  }

  res.json({
    iceServers,
    customIceServers: studioStore.getCustomIceServers(),
    envTurnConfigured: Boolean(envTurn),
  });
});

app.post('/api/ice-servers', (req, res) => {
  const servers = Array.isArray(req.body?.servers) ? req.body.servers : [];
  studioStore.setCustomIceServers(servers);
  res.json({ ok: true, customIceServers: studioStore.getCustomIceServers() });
});

// ============================================================================
// Pairing Invites & Authorized Devices
// ============================================================================
app.get('/api/invites', (_req, res) => {
  res.json({ invites: studioStore.listInvites(), appUrl: getAppUrl() });
});

app.post('/api/invites', (req, res) => {
  const role = req.body?.role === 'guest' ? 'guest' : 'mobile';
  const label = typeof req.body?.label === 'string' ? req.body.label : '';
  const expiryMinutes = Number(req.body?.expiryMinutes) || 15;
  const invite = studioStore.createInvite(role, label, expiryMinutes);
  const pathSegment = role === 'guest' ? '/guest' : '/mobile';
  res.json({
    invite,
    inviteUrl: `${getAppUrl()}${pathSegment}?invite=${encodeURIComponent(invite.token)}`,
  });
});

app.delete('/api/invites/:id', (req, res) => {
  const deleted = studioStore.deleteInvite(req.params.id);
  res.json({ ok: deleted });
});

app.get('/api/devices', (_req, res) => {
  const devices = studioStore.listDevices().map((d) => ({
    ...d,
    online: liveDevices.has(d.id),
    telemetry: liveDeviceTelemetry.get(d.id) ?? null,
  }));
  res.json({ devices });
});

app.post('/api/devices/:id/approve', (req, res) => {
  const device = studioStore.approveDevice(req.params.id);
  if (!device) {
    res.status(404).json({ error: 'Device not found' });
    return;
  }
  const pending = pendingApprovals.get(device.id);
  if (pending) {
    pendingApprovals.delete(device.id);
    if (pending.ws.readyState === WebSocket.OPEN) {
      pending.ws.send(
        JSON.stringify({
          type: 'auth:approved',
          deviceId: device.id,
          deviceToken: pending.plainToken,
          deviceName: device.name,
          permissions: device.permissions,
        }),
      );
    }
    attachLiveDevice(device.id, pending.ws, device.role, device.name);
  }
  broadcastToStudios({ type: 'device:updated', deviceId: device.id });
  res.json({ ok: true });
});

app.post('/api/devices/:id/reject', (req, res) => {
  const id = req.params.id;
  const pending = pendingApprovals.get(id);
  if (pending) {
    pendingApprovals.delete(id);
    if (pending.ws.readyState === WebSocket.OPEN) {
      pending.ws.send(JSON.stringify({ type: 'auth:rejected', reason: 'Rejected by studio operator' }));
      pending.ws.close(4003, 'Rejected');
    }
  }
  studioStore.revokeDevice(id);
  broadcastToStudios({ type: 'device:updated', deviceId: id });
  res.json({ ok: true });
});

app.post('/api/devices/:id/revoke', (req, res) => {
  const id = req.params.id;
  const device = studioStore.revokeDevice(id);
  if (!device) {
    res.status(404).json({ error: 'Device not found' });
    return;
  }
  const live = liveDevices.get(id);
  if (live && live.ws.readyState === WebSocket.OPEN) {
    live.ws.send(JSON.stringify({ type: 'auth:revoked', reason: 'Access revoked by studio operator' }));
    live.ws.close(4001, 'Revoked');
  }
  liveDevices.delete(id);
  liveDeviceTelemetry.delete(id);
  broadcastToStudios({ type: 'device:offline', deviceId: id });
  broadcastToStudios({ type: 'device:updated', deviceId: id });
  res.json({ ok: true });
});

app.patch('/api/devices/:id', (req, res) => {
  const updated = studioStore.updateDevice(req.params.id, {
    name: typeof req.body?.name === 'string' ? req.body.name : undefined,
    permissions: req.body?.permissions,
  });
  if (!updated) {
    res.status(404).json({ error: 'Device not found' });
    return;
  }
  const live = liveDevices.get(updated.id);
  if (live) {
    live.name = updated.name;
    if (live.ws.readyState === WebSocket.OPEN) {
      live.ws.send(
        JSON.stringify({
          type: 'device:permissions',
          permissions: updated.permissions,
          deviceName: updated.name,
        }),
      );
    }
  }
  broadcastToStudios({ type: 'device:updated', deviceId: updated.id });
  res.json({ ok: true });
});

app.delete('/api/devices/:id', (req, res) => {
  const id = req.params.id;
  const live = liveDevices.get(id);
  if (live && live.ws.readyState === WebSocket.OPEN) {
    live.ws.close(4001, 'Deleted');
  }
  liveDevices.delete(id);
  liveDeviceTelemetry.delete(id);
  studioStore.deleteDevice(id);
  broadcastToStudios({ type: 'device:updated', deviceId: id });
  res.json({ ok: true });
});

// ============================================================================
// Project Recovery & Broadcast History
// ============================================================================
app.get('/api/project', (_req, res) => {
  res.json({ project: studioStore.getProjectSnapshot() });
});

app.put('/api/project', (req, res) => {
  if (!req.body || typeof req.body !== 'object') {
    res.status(400).json({ error: 'Invalid project payload' });
    return;
  }
  studioStore.saveProjectSnapshot(req.body);
  res.json({ ok: true, savedAt: Date.now() });
});

app.get('/api/history', (_req, res) => {
  res.json({ history: studioStore.listHistory() });
});

app.post('/api/history', (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.slice(0, 120) : 'Untitled Broadcast';
  const platforms = Array.isArray(req.body?.platforms)
    ? req.body.platforms.filter((p: unknown): p is string => typeof p === 'string')
    : [];
  const startedAt = Number(req.body?.startedAt) || Date.now();
  const endedAt = Number(req.body?.endedAt) || Date.now();
  const durationSec = Math.max(0, Math.round((endedAt - startedAt) / 1000));
  const status =
    req.body?.status === 'completed' ||
    req.body?.status === 'partial_failure' ||
    req.body?.status === 'failed' ||
    req.body?.status === 'recording_only'
      ? req.body.status
      : 'completed';

  const record = studioStore.addHistory({
    title,
    platforms,
    startedAt,
    endedAt,
    durationSec,
    status,
    recordingFile: typeof req.body?.recordingFile === 'string' ? req.body.recordingFile : undefined,
    recordingSizeBytes:
      typeof req.body?.recordingSizeBytes === 'number' ? req.body.recordingSizeBytes : undefined,
    notes: typeof req.body?.notes === 'string' ? req.body.notes.slice(0, 240) : undefined,
  });
  res.json({ record });
});

app.delete('/api/history/:id', (req, res) => {
  res.json({ ok: studioStore.deleteHistory(req.params.id) });
});

// ============================================================================
// YouTube & Facebook Official OAuth 2.0 Flows (Iframe-Safe)
// ============================================================================
function parseProvider(raw: string): OAuthProvider | null {
  if (raw === 'youtube' || raw === 'facebook') return raw;
  return null;
}

app.get('/api/auth/:provider/url', (req, res) => {
  const provider = parseProvider(req.params.provider);
  if (!provider) {
    res.status(400).json({ error: 'Unsupported OAuth provider' });
    return;
  }

  const clientId =
    provider === 'youtube' ? process.env['YOUTUBE_CLIENT_ID'] : process.env['FACEBOOK_CLIENT_ID'];
  const clientSecret =
    provider === 'youtube'
      ? process.env['YOUTUBE_CLIENT_SECRET']
      : process.env['FACEBOOK_CLIENT_SECRET'];

  if (!clientId || !clientSecret) {
    const prefix = provider.toUpperCase();
    res.status(400).json({
      error: `${prefix}_CLIENT_ID and ${prefix}_CLIENT_SECRET are not configured in Settings > Secrets.`,
    });
    return;
  }

  const { state, nonce } = createOAuthState(provider);
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  if (provider === 'youtube') {
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getRedirectUri('youtube'),
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/youtube https://www.googleapis.com/auth/youtube.readonly',
      access_type: 'offline',
      prompt: 'consent',
      state,
    });
    res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
  } else {
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getRedirectUri('facebook'),
      response_type: 'code',
      scope: 'publish_video,pages_show_list,pages_read_engagement',
      state,
    });
    res.json({ url: `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}` });
  }
});

app.get(['/auth/callback/:provider', '/auth/callback/:provider/'], async (req, res) => {
  const provider = parseProvider(req.params.provider);
  if (!provider) {
    res.status(400).type('html').send(renderOAuthCallbackHtml('youtube', false, 'Invalid provider'));
    return;
  }

  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  if (error || !code || !consumeOAuthState(provider, state, stateNonce)) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(provider, false, error || 'Invalid or expired OAuth state'));
    return;
  }

  try {
    const existingSid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;

    if (provider === 'youtube') {
      const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: process.env['YOUTUBE_CLIENT_ID'] || '',
          client_secret: process.env['YOUTUBE_CLIENT_SECRET'] || '',
          code,
          redirect_uri: getRedirectUri('youtube'),
        }),
      });
      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        error?: string;
      };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error || 'YouTube token exchange failed');
      }

      // Fetch connected YouTube channels
      let destinations: Array<{ id: string; name: string; type: string }> = [];
      let accountName = 'YouTube Account';
      try {
        const chResp = await fetch(
          'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
          { headers: { Authorization: `Bearer ${tokenData.access_token}` } },
        );
        if (chResp.ok) {
          const chData = (await chResp.json()) as {
            items?: Array<{ id: string; snippet?: { title?: string } }>;
          };
          destinations = (chData.items || []).map((item) => ({
            id: item.id,
            name: item.snippet?.title || 'YouTube Channel',
            type: 'youtube_channel',
          }));
          if (destinations[0]) accountName = destinations[0].name;
        }
      } catch {
        // Channel list lookup is non-fatal
      }

      const sid = saveProviderTokens(existingSid, 'youtube', {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresAt: Date.now() + (tokenData.expires_in || 3600) * 1000,
        accountName,
        destinations,
      });
      res.cookie(SESSION_COOKIE_NAME, sid, {
        ...BASE_COOKIE_OPTIONS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml('youtube', true));
    } else {
      const tokenParams = new URLSearchParams({
        client_id: process.env['FACEBOOK_CLIENT_ID'] || '',
        client_secret: process.env['FACEBOOK_CLIENT_SECRET'] || '',
        redirect_uri: getRedirectUri('facebook'),
        code,
      });
      const tokenResp = await fetch(
        `https://graph.facebook.com/v21.0/oauth/access_token?${tokenParams.toString()}`,
      );
      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        expires_in?: number;
        error?: { message?: string };
      };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error?.message || 'Facebook token exchange failed');
      }

      let destinations: Array<{ id: string; name: string; type: string; accessToken?: string }> = [];
      let accountName = 'Facebook Account';
      try {
        const meResp = await fetch(
          `https://graph.facebook.com/v21.0/me?fields=id,name&access_token=${encodeURIComponent(tokenData.access_token)}`,
        );
        if (meResp.ok) {
          const me = (await meResp.json()) as { id: string; name?: string };
          if (me.name) accountName = me.name;
          destinations.push({ id: me.id, name: `${me.name || 'Profile'} (Timeline)`, type: 'facebook_profile' });
        }
        const pagesResp = await fetch(
          `https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token&access_token=${encodeURIComponent(tokenData.access_token)}`,
        );
        if (pagesResp.ok) {
          const pages = (await pagesResp.json()) as {
            data?: Array<{ id: string; name: string; access_token?: string }>;
          };
          for (const page of pages.data || []) {
            destinations.push({
              id: page.id,
              name: `${page.name} (Page)`,
              type: 'facebook_page',
              accessToken: page.access_token,
            });
          }
        }
      } catch {
        // Non-fatal
      }

      const sid = saveProviderTokens(existingSid, 'facebook', {
        accessToken: tokenData.access_token,
        expiresAt: Date.now() + (tokenData.expires_in || 3600) * 1000,
        accountName,
        destinations,
      });
      res.cookie(SESSION_COOKIE_NAME, sid, {
        ...BASE_COOKIE_OPTIONS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml('facebook', true));
    }
  } catch (err) {
    console.error('OAuth callback error:', err);
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(provider, false, 'Token exchange failed'));
  }
});

app.get('/api/auth/status', (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getSession(sid);
  res.json({
    youtube: session?.youtube
      ? {
          connected: true,
          accountName: session.youtube.accountName,
          destinations: (session.youtube.destinations || []).map(({ id, name, type }) => ({
            id,
            name,
            type,
          })),
        }
      : { connected: false, destinations: [] },
    facebook: session?.facebook
      ? {
          connected: true,
          accountName: session.facebook.accountName,
          destinations: (session.facebook.destinations || []).map(({ id, name, type }) => ({
            id,
            name,
            type,
          })),
        }
      : { connected: false, destinations: [] },
  });
});

app.post('/api/auth/:provider/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const provider = parseProvider(req.params.provider);
  if (!provider) {
    res.status(400).json({ error: 'Invalid provider' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  disconnectProvider(sid, provider);
  res.json({ ok: true });
});

// ============================================================================
// Independent Multi-Destination RTMP Broadcast Relay Endpoints
// ============================================================================
app.get('/api/broadcast/status', async (_req, res) => {
  res.json({
    ffmpegAvailable: await rtmpRelay.checkFfmpeg(),
    destinations: rtmpRelay.getStatuses(),
  });
});

app.post('/api/broadcast/start', async (req, res) => {
  const destinations = Array.isArray(req.body?.destinations)
    ? (req.body.destinations as RtmpDestinationConfig[])
    : [];
  const results = await Promise.all(destinations.map((dest) => rtmpRelay.startDestination(dest)));
  res.json({ destinations: results });
});

app.post('/api/broadcast/stop', (req, res) => {
  const id = typeof req.body?.id === 'string' ? req.body.id : undefined;
  if (id) {
    rtmpRelay.stopDestination(id);
  } else {
    rtmpRelay.stopAll();
  }
  res.json({ destinations: rtmpRelay.getStatuses() });
});

// ============================================================================
// WebSocket Real-Time Signaling Server & RTMP Stream Ingest
// ============================================================================
const server = http.createServer(app);
const signalWss = new WebSocketServer({ noServer: true });
const streamWss = new WebSocketServer({ noServer: true });

const studioClients = new Set<WebSocket>();
const liveDevices = new Map<
  string,
  { ws: WebSocket; role: 'mobile' | 'guest'; name: string; connectedAt: number }
>();
const liveDeviceTelemetry = new Map<string, Record<string, unknown>>();
const pendingApprovals = new Map<
  string,
  { ws: WebSocket; plainToken: string; deviceId: string; name: string; role: 'mobile' | 'guest' }
>();

function broadcastToStudios(payload: Record<string, unknown>): void {
  const text = JSON.stringify(payload);
  for (const ws of studioClients) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(text);
    }
  }
}

function attachLiveDevice(
  deviceId: string,
  ws: WebSocket,
  role: 'mobile' | 'guest',
  name: string,
): void {
  liveDevices.set(deviceId, { ws, role, name, connectedAt: Date.now() });
  broadcastToStudios({
    type: 'device:online',
    deviceId,
    role,
    name,
    connectedAt: Date.now(),
  });
}

rtmpRelay.onStatusChange((statuses) => {
  broadcastToStudios({ type: 'broadcast:status', destinations: statuses });
});

server.on('upgrade', (request, socket, head) => {
  const pathname = new URL(request.url || '/', 'http://localhost').pathname;
  if (pathname === '/ws/signal') {
    signalWss.handleUpgrade(request, socket, head, (ws) => {
      signalWss.emit('connection', ws, request);
    });
  } else if (pathname === '/ws/stream') {
    streamWss.handleUpgrade(request, socket, head, (ws) => {
      streamWss.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

// Binary MediaRecorder chunk ingest for server-side RTMP relay
streamWss.on('connection', (ws) => {
  ws.on('message', (data, isBinary) => {
    if (isBinary && Buffer.isBuffer(data)) {
      rtmpRelay.writeChunk(data);
    } else if (isBinary && Array.isArray(data)) {
      rtmpRelay.writeChunk(Buffer.concat(data));
    }
  });
});

// Signaling server for Studio <-> Android Cameras & Remote Guests
signalWss.on('connection', (ws, req) => {
  let clientRole: 'studio' | 'mobile' | 'guest' | null = null;
  let boundDeviceId: string | null = null;

  ws.on('message', (raw) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = typeof msg.type === 'string' ? msg.type : '';

    // 1. Studio registers as central controller
    if (type === 'studio:join') {
      clientRole = 'studio';
      studioClients.add(ws);
      ws.send(
        JSON.stringify({
          type: 'studio:init',
          onlineDeviceIds: Array.from(liveDevices.keys()),
          pendingRequests: Array.from(pendingApprovals.values()).map((p) => ({
            deviceId: p.deviceId,
            name: p.name,
            role: p.role,
          })),
          telemetry: Object.fromEntries(liveDeviceTelemetry.entries()),
        }),
      );
      return;
    }

    // 2. Remote Android Camera or Guest authenticates via remembered token OR invite code/link
    if (type === 'device:connect') {
      const role = msg.role === 'guest' ? 'guest' : 'mobile';
      const requestedName = typeof msg.name === 'string' ? msg.name : '';
      const deviceId = typeof msg.deviceId === 'string' ? msg.deviceId : undefined;
      const deviceToken = typeof msg.deviceToken === 'string' ? msg.deviceToken : undefined;
      const inviteCodeOrToken = typeof msg.invite === 'string' ? msg.invite : undefined;

      // Case A: Remembered device reconnecting automatically without re-pairing
      if (deviceId && deviceToken) {
        const authed = studioStore.authenticateDeviceToken(deviceId, deviceToken);
        if (authed) {
          clientRole = authed.role;
          boundDeviceId = authed.id;
          ws.send(
            JSON.stringify({
              type: 'auth:approved',
              deviceId: authed.id,
              deviceToken,
              deviceName: authed.name,
              permissions: authed.permissions,
              reconnected: true,
            }),
          );
          attachLiveDevice(authed.id, ws, authed.role, authed.name);
          return;
        }
        ws.send(
          JSON.stringify({
            type: 'auth:expired',
            reason: 'Saved authorization was revoked or expired. Please pair again.',
          }),
        );
        return;
      }

      // Case B: New pairing via QR Code / Invitation Link / 6-digit Pairing Code
      if (!inviteCodeOrToken) {
        ws.send(JSON.stringify({ type: 'auth:error', reason: 'Pairing code or invitation link required.' }));
        return;
      }

      const validInvite = studioStore.validateInvite(inviteCodeOrToken, role);
      if (!validInvite) {
        ws.send(
          JSON.stringify({
            type: 'auth:error',
            reason: 'Pairing code or invitation link is invalid or expired.',
          }),
        );
        return;
      }

      studioStore.consumeInviteUse(validInvite.id);
      const { device, plainToken } = studioStore.registerOrFindDevice({
        deviceId,
        name: requestedName || validInvite.label,
        role,
        userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
      });

      clientRole = role;
      boundDeviceId = device.id;
      pendingApprovals.set(device.id, {
        ws,
        plainToken,
        deviceId: device.id,
        name: device.name,
        role,
      });

      ws.send(
        JSON.stringify({
          type: 'auth:pending',
          deviceId: device.id,
          deviceName: device.name,
        }),
      );

      broadcastToStudios({
        type: 'device:request',
        deviceId: device.id,
        name: device.name,
        role,
        requestedAt: Date.now(),
      });
      return;
    }

    // 3. Telemetry heartbeat from authorized mobile/guest device
    if (type === 'device:telemetry' && boundDeviceId && liveDevices.has(boundDeviceId)) {
      const telemetry =
        msg.telemetry && typeof msg.telemetry === 'object'
          ? (msg.telemetry as Record<string, unknown>)
          : {};
      liveDeviceTelemetry.set(boundDeviceId, { ...telemetry, updatedAt: Date.now() });
      broadcastToStudios({
        type: 'device:telemetry',
        deviceId: boundDeviceId,
        telemetry: liveDeviceTelemetry.get(boundDeviceId),
      });
      return;
    }

    // 4. WebRTC Signaling (Offer, Answer, ICE Candidate) between Studio & Authorized Device
    if (type === 'rtc:offer' || type === 'rtc:answer' || type === 'rtc:ice') {
      if (clientRole === 'studio') {
        const targetId = typeof msg.targetDeviceId === 'string' ? msg.targetDeviceId : '';
        const target = liveDevices.get(targetId);
        if (target && target.ws.readyState === WebSocket.OPEN) {
          target.ws.send(
            JSON.stringify({
              type,
              channel: msg.channel === 'intercom' ? 'intercom' : 'media',
              payload: msg.payload,
            }),
          );
        }
      } else if (boundDeviceId && liveDevices.has(boundDeviceId)) {
        broadcastToStudios({
          type,
          fromDeviceId: boundDeviceId,
          channel: msg.channel === 'intercom' ? 'intercom' : 'media',
          payload: msg.payload,
        });
      }
      return;
    }

    // 5. Remote Camera Control Commands (Strictly from Studio -> Authorized Device)
    if (type === 'control:command' && clientRole === 'studio') {
      const targetId = typeof msg.targetDeviceId === 'string' ? msg.targetDeviceId : '';
      const device = studioStore.getDevice(targetId);
      const target = liveDevices.get(targetId);
      if (!device || !device.approved || device.revoked || !target) return;
      if (target.ws.readyState === WebSocket.OPEN) {
        target.ws.send(
          JSON.stringify({
            type: 'control:command',
            command: msg.command,
            value: msg.value,
          }),
        );
      }
      return;
    }

    // 6. Private Intercom state / signaling notice
    if (type === 'intercom:status' && clientRole === 'studio') {
      const targetId = typeof msg.targetDeviceId === 'string' ? msg.targetDeviceId : '';
      const target = liveDevices.get(targetId);
      if (target && target.ws.readyState === WebSocket.OPEN) {
        target.ws.send(
          JSON.stringify({
            type: 'intercom:status',
            active: Boolean(msg.active),
            talkback: Boolean(msg.talkback),
          }),
        );
      }
    }
  });

  ws.on('close', () => {
    if (clientRole === 'studio') {
      studioClients.delete(ws);
    }
    if (boundDeviceId) {
      pendingApprovals.delete(boundDeviceId);
      const live = liveDevices.get(boundDeviceId);
      if (live && live.ws === ws) {
        liveDevices.delete(boundDeviceId);
        liveDeviceTelemetry.delete(boundDeviceId);
        broadcastToStudios({
          type: 'device:offline',
          deviceId: boundDeviceId,
        });
      }
    }
  });
});

// ============================================================================
// Mount Vite Middleware (Dev) or Static Dist (Production)
// ============================================================================
async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(port, '0.0.0.0', () => {
    console.log(`Windows Live Studio server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
