import crypto from 'node:crypto';

export type OAuthProvider = 'youtube' | 'facebook';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 500;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 2000;

interface PendingStateEntry {
  provider: OAuthProvider;
  nonceHash: string;
  expiresAt: number;
}

export interface ProviderTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  accountName?: string;
  destinations?: Array<{ id: string; name: string; type: string; accessToken?: string }>;
}

interface SessionRecord {
  youtube?: ProviderTokens;
  facebook?: ProviderTokens;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __wlsOAuthPendingStates?: Map<string, PendingStateEntry>;
  __wlsOAuthSessions?: Map<string, SessionRecord>;
};

const pendingStates = (globalStore.__wlsOAuthPendingStates ??= new Map());
const sessions = (globalStore.__wlsOAuthSessions ??= new Map());

export const STATE_COOKIE_NAME = 'wls_oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'wls_oauth_session';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  if (originHeader === getExpectedOrigin()) return true;
  // Allow localhost in local dev only when APP_URL is also localhost
  if (getAppUrl().startsWith('http://localhost') && originHeader.startsWith('http://localhost')) {
    return true;
  }
  return false;
}

export function getRedirectUri(provider: OAuthProvider): string {
  return `${getAppUrl()}/auth/callback/${provider}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(provider: OAuthProvider): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    provider,
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  provider: OAuthProvider,
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState);
  if (entry.provider !== provider || entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

export function saveProviderTokens(
  existingSessionId: string | undefined,
  provider: OAuthProvider,
  tokens: ProviderTokens,
): string {
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  const sessionId =
    existingSessionId && sessions.has(existingSessionId)
      ? existingSessionId
      : crypto.randomBytes(32).toString('hex');

  const current = sessions.get(sessionId) ?? { expiresAt: now + SESSION_TTL_MS };
  current[provider] = tokens;
  current.expiresAt = now + SESSION_TTL_MS;
  sessions.set(sessionId, current);
  return sessionId;
}

export function getSession(sessionId: string | undefined): SessionRecord | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return entry;
}

export function disconnectProvider(sessionId: string | undefined, provider: OAuthProvider): void {
  if (!sessionId) return;
  const entry = sessions.get(sessionId);
  if (!entry) return;
  delete entry[provider];
  if (!entry.youtube && !entry.facebook) {
    sessions.delete(sessionId);
  }
}

export function renderOAuthCallbackHtml(
  provider: OAuthProvider,
  success: boolean,
  errorMessage?: string,
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider }
    : { type: 'OAUTH_AUTH_ERROR', provider, error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Authentication successful. Returning to Windows Live Studio...'
    : 'Authentication failed. You can close this window and retry.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Windows Live Studio OAuth</title></head>
  <body style="background:#0B0E14;color:#F1F5F9;font-family:sans-serif;padding:24px;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
