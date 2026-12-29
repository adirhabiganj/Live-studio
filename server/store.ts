import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface PairingInvite {
  id: string;
  code: string; // 6-digit pairing code
  token: string; // URL invitation token
  role: 'mobile' | 'guest';
  label: string;
  createdAt: number;
  expiresAt: number;
  maxUses: number;
  uses: number;
}

export interface PairedDevice {
  id: string;
  name: string;
  role: 'mobile' | 'guest';
  tokenHash: string;
  approved: boolean;
  revoked: boolean;
  createdAt: number;
  lastSeenAt: number;
  permissions: {
    video: boolean;
    audio: boolean;
    screenShare: boolean;
    remoteControl: boolean;
    intercom: boolean;
  };
  userAgent?: string;
}

export interface HistoryRecord {
  id: string;
  title: string;
  platforms: string[];
  startedAt: number;
  endedAt: number;
  durationSec: number;
  status: 'completed' | 'partial_failure' | 'failed' | 'recording_only';
  recordingFile?: string;
  recordingSizeBytes?: number;
  notes?: string;
}

export interface CustomIceServer {
  urls: string;
  username?: string;
  credential?: string;
}

export interface StudioDatabase {
  invites: PairingInvite[];
  devices: PairedDevice[];
  history: HistoryRecord[];
  customIceServers: CustomIceServer[];
  projectSnapshot: Record<string, unknown> | null;
  updatedAt: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'studio-db.json');

function defaultDb(): StudioDatabase {
  return {
    invites: [],
    devices: [],
    history: [],
    customIceServers: [],
    projectSnapshot: null,
    updatedAt: Date.now(),
  };
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export function timingSafeHashEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

class StudioStore {
  private db: StudioDatabase;

  constructor() {
    this.db = this.load();
  }

  private load(): StudioDatabase {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (!fs.existsSync(DB_FILE)) {
        const initial = defaultDb();
        fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
        return initial;
      }
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StudioDatabase>;
      return {
        invites: Array.isArray(parsed.invites) ? parsed.invites : [],
        devices: Array.isArray(parsed.devices) ? parsed.devices : [],
        history: Array.isArray(parsed.history) ? parsed.history : [],
        customIceServers: Array.isArray(parsed.customIceServers) ? parsed.customIceServers : [],
        projectSnapshot:
          parsed.projectSnapshot && typeof parsed.projectSnapshot === 'object'
            ? parsed.projectSnapshot
            : null,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    } catch {
      return defaultDb();
    }
  }

  private persist(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      this.db.updatedAt = Date.now();
      const tmp = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.db, null, 2), 'utf8');
      fs.renameSync(tmp, DB_FILE);
    } catch (err) {
      console.error('Failed to persist studio database:', err);
    }
  }

  pruneExpiredInvites(): void {
    const now = Date.now();
    const before = this.db.invites.length;
    this.db.invites = this.db.invites.filter((inv) => inv.expiresAt > now);
    if (this.db.invites.length !== before) {
      this.persist();
    }
  }

  createInvite(role: 'mobile' | 'guest', label: string, expiryMinutes: number): PairingInvite {
    this.pruneExpiredInvites();
    const clampedExpiry = Math.min(Math.max(Number(expiryMinutes) || 15, 1), 1440);
    // 6-digit numeric code (crypto random)
    const codeNum = crypto.randomInt(100000, 999999);
    const invite: PairingInvite = {
      id: crypto.randomUUID(),
      code: String(codeNum),
      token: crypto.randomBytes(18).toString('base64url'),
      role,
      label: label.trim().slice(0, 64) || (role === 'guest' ? 'Remote Guest' : 'Android Camera'),
      createdAt: Date.now(),
      expiresAt: Date.now() + clampedExpiry * 60 * 1000,
      maxUses: 10,
      uses: 0,
    };
    this.db.invites.unshift(invite);
    if (this.db.invites.length > 50) {
      this.db.invites = this.db.invites.slice(0, 50);
    }
    this.persist();
    return invite;
  }

  listInvites(): PairingInvite[] {
    this.pruneExpiredInvites();
    return this.db.invites;
  }

  deleteInvite(id: string): boolean {
    const idx = this.db.invites.findIndex((i) => i.id === id);
    if (idx === -1) return false;
    this.db.invites.splice(idx, 1);
    this.persist();
    return true;
  }

  validateInvite(codeOrToken: string, role?: 'mobile' | 'guest'): PairingInvite | null {
    this.pruneExpiredInvites();
    const clean = codeOrToken.trim();
    const found = this.db.invites.find(
      (i) =>
        (i.code === clean || i.token === clean) &&
        i.expiresAt > Date.now() &&
        i.uses < i.maxUses &&
        (!role || i.role === role),
    );
    return found ?? null;
  }

  consumeInviteUse(inviteId: string): void {
    const inv = this.db.invites.find((i) => i.id === inviteId);
    if (inv) {
      inv.uses += 1;
      this.persist();
    }
  }

  registerOrFindDevice(params: {
    deviceId?: string;
    name: string;
    role: 'mobile' | 'guest';
    userAgent?: string;
  }): { device: PairedDevice; plainToken: string } {
    const plainToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashToken(plainToken);
    const device: PairedDevice = {
      id: params.deviceId && params.deviceId.length >= 8 ? params.deviceId : crypto.randomUUID(),
      name: params.name.trim().slice(0, 64) || (params.role === 'guest' ? 'Remote Guest' : 'Android Device'),
      role: params.role,
      tokenHash,
      approved: false,
      revoked: false,
      createdAt: Date.now(),
      lastSeenAt: Date.now(),
      permissions: {
        video: true,
        audio: true,
        screenShare: true,
        remoteControl: params.role === 'mobile',
        intercom: true,
      },
      userAgent: params.userAgent?.slice(0, 160),
    };
    const existingIdx = this.db.devices.findIndex((d) => d.id === device.id);
    if (existingIdx >= 0) {
      this.db.devices[existingIdx] = device;
    } else {
      this.db.devices.unshift(device);
    }
    this.persist();
    return { device, plainToken };
  }

  authenticateDeviceToken(deviceId: string, plainToken: string): PairedDevice | null {
    const device = this.db.devices.find((d) => d.id === deviceId);
    if (!device || device.revoked || !device.approved) return null;
    if (!timingSafeHashEquals(device.tokenHash, hashToken(plainToken))) return null;
    device.lastSeenAt = Date.now();
    this.persist();
    return device;
  }

  listDevices(): Array<Omit<PairedDevice, 'tokenHash'>> {
    return this.db.devices.map(({ tokenHash: _omit, ...rest }) => rest);
  }

  getDevice(id: string): PairedDevice | undefined {
    return this.db.devices.find((d) => d.id === id);
  }

  approveDevice(id: string): PairedDevice | null {
    const d = this.db.devices.find((item) => item.id === id);
    if (!d) return null;
    d.approved = true;
    d.revoked = false;
    d.lastSeenAt = Date.now();
    this.persist();
    return d;
  }

  revokeDevice(id: string): PairedDevice | null {
    const d = this.db.devices.find((item) => item.id === id);
    if (!d) return null;
    d.approved = false;
    d.revoked = true;
    this.persist();
    return d;
  }

  deleteDevice(id: string): boolean {
    const idx = this.db.devices.findIndex((item) => item.id === id);
    if (idx === -1) return false;
    this.db.devices.splice(idx, 1);
    this.persist();
    return true;
  }

  updateDevice(
    id: string,
    patch: { name?: string; permissions?: Partial<PairedDevice['permissions']> },
  ): PairedDevice | null {
    const d = this.db.devices.find((item) => item.id === id);
    if (!d) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) {
      d.name = patch.name.trim().slice(0, 64);
    }
    if (patch.permissions) {
      d.permissions = { ...d.permissions, ...patch.permissions };
    }
    this.persist();
    return d;
  }

  getCustomIceServers(): CustomIceServer[] {
    return this.db.customIceServers;
  }

  setCustomIceServers(servers: CustomIceServer[]): void {
    this.db.customIceServers = servers
      .filter((s) => typeof s.urls === 'string' && /^(stuns?|turns?):/i.test(s.urls.trim()))
      .slice(0, 10)
      .map((s) => ({
        urls: s.urls.trim(),
        username: s.username?.trim() || undefined,
        credential: s.credential?.trim() || undefined,
      }));
    this.persist();
  }

  getProjectSnapshot(): Record<string, unknown> | null {
    return this.db.projectSnapshot;
  }

  saveProjectSnapshot(snapshot: Record<string, unknown>): void {
    this.db.projectSnapshot = snapshot;
    this.persist();
  }

  listHistory(): HistoryRecord[] {
    return this.db.history;
  }

  addHistory(record: Omit<HistoryRecord, 'id'>): HistoryRecord {
    const entry: HistoryRecord = {
      id: crypto.randomUUID(),
      ...record,
    };
    this.db.history.unshift(entry);
    if (this.db.history.length > 200) {
      this.db.history = this.db.history.slice(0, 200);
    }
    this.persist();
    return entry;
  }

  deleteHistory(id: string): boolean {
    const idx = this.db.history.findIndex((h) => h.id === id);
    if (idx === -1) return false;
    this.db.history.splice(idx, 1);
    this.persist();
    return true;
  }
}

export const studioStore = new StudioStore();
