import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';

export interface RtmpDestinationConfig {
  id: string; // 'youtube' | 'facebook' | custom
  platform: 'youtube' | 'facebook' | 'custom';
  rtmpUrl: string;
  streamKey: string;
  videoBitrateKbps?: number;
  audioBitrateKbps?: number;
  fps?: number;
}

export interface RtmpDestinationStatus {
  id: string;
  platform: 'youtube' | 'facebook' | 'custom';
  status: 'idle' | 'connecting' | 'live' | 'reconnecting' | 'error' | 'stopped';
  error?: string;
  startedAt?: number;
  bytesSent: number;
}

export function isValidRtmpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'rtmp:' && parsed.protocol !== 'rtmps:') return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    // Block loopback and RFC1918 / IPv6 private / metadata addresses to prevent SSRF
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '::' ||
      host === '0.0.0.0' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80:') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function detectFfmpeg(): Promise<boolean> {
  return new Promise((resolve) => {
    execFile('ffmpeg', ['-version'], { timeout: 3000 }, (err) => {
      resolve(!err);
    });
  });
}

class RtmpRelayManager {
  private workers = new Map<
    string,
    {
      config: RtmpDestinationConfig;
      proc: ChildProcessWithoutNullStreams | null;
      status: RtmpDestinationStatus;
    }
  >();
  private ffmpegChecked = false;
  private ffmpegAvailable = false;
  private listeners = new Set<(statuses: RtmpDestinationStatus[]) => void>();

  async checkFfmpeg(): Promise<boolean> {
    if (!this.ffmpegChecked) {
      this.ffmpegAvailable = await detectFfmpeg();
      this.ffmpegChecked = true;
    }
    return this.ffmpegAvailable;
  }

  onStatusChange(fn: (statuses: RtmpDestinationStatus[]) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emitStatus(): void {
    const snapshot = this.getStatuses();
    for (const fn of this.listeners) {
      fn(snapshot);
    }
  }

  getStatuses(): RtmpDestinationStatus[] {
    return Array.from(this.workers.values()).map((w) => ({ ...w.status }));
  }

  async startDestination(config: RtmpDestinationConfig): Promise<RtmpDestinationStatus> {
    const available = await this.checkFfmpeg();
    if (!isValidRtmpUrl(config.rtmpUrl)) {
      const errStatus: RtmpDestinationStatus = {
        id: config.id,
        platform: config.platform,
        status: 'error',
        error: 'Invalid or restricted RTMP/RTMPS ingest URL.',
        bytesSent: 0,
      };
      this.workers.set(config.id, { config, proc: null, status: errStatus });
      this.emitStatus();
      return errStatus;
    }

    if (!config.streamKey || config.streamKey.trim().length < 4) {
      const errStatus: RtmpDestinationStatus = {
        id: config.id,
        platform: config.platform,
        status: 'error',
        error: 'A valid stream key is required.',
        bytesSent: 0,
      };
      this.workers.set(config.id, { config, proc: null, status: errStatus });
      this.emitStatus();
      return errStatus;
    }

    if (!available) {
      const errStatus: RtmpDestinationStatus = {
        id: config.id,
        platform: config.platform,
        status: 'error',
        error:
          'FFmpeg binary is not installed in this container host. Deploy the server with FFmpeg installed to relay WebRTC/WebM program output to RTMP/RTMPS.',
        bytesSent: 0,
      };
      this.workers.set(config.id, { config, proc: null, status: errStatus });
      this.emitStatus();
      return errStatus;
    }

    // Stop any previous worker for this destination ID independently
    this.stopDestination(config.id);

    const base = config.rtmpUrl.replace(/\/+$/, '');
    const fullTarget = `${base}/${config.streamKey.trim()}`;
    const vBitrate = `${Math.min(Math.max(config.videoBitrateKbps || 4500, 800), 15000)}k`;
    const aBitrate = `${Math.min(Math.max(config.audioBitrateKbps || 128, 64), 320)}k`;
    const gop = String((config.fps || 30) * 2);

    const args = [
      '-fflags',
      '+genpts',
      '-i',
      'pipe:0',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-tune',
      'zerolatency',
      '-b:v',
      vBitrate,
      '-maxrate',
      vBitrate,
      '-bufsize',
      vBitrate,
      '-pix_fmt',
      'yuv420p',
      '-g',
      gop,
      '-c:a',
      'aac',
      '-b:a',
      aBitrate,
      '-ar',
      '44100',
      '-f',
      'flv',
      fullTarget,
    ];

    const status: RtmpDestinationStatus = {
      id: config.id,
      platform: config.platform,
      status: 'connecting',
      startedAt: Date.now(),
      bytesSent: 0,
    };

    try {
      const proc = spawn('ffmpeg', args, { shell: false });
      const worker: {
        config: RtmpDestinationConfig;
        proc: ChildProcessWithoutNullStreams | null;
        status: RtmpDestinationStatus;
      } = { config, proc, status };
      this.workers.set(config.id, worker);
      this.emitStatus();

      proc.stderr.on('data', (chunk: Buffer) => {
        const line = chunk.toString('utf8');
        if (line.includes('frame=') && worker.status.status === 'connecting') {
          worker.status.status = 'live';
          this.emitStatus();
        }
        // Sanitize stream key before storing any error text
        if (/error|failed|refused|reset|invalid/i.test(line)) {
          const safeLine = line.split(config.streamKey.trim()).join('[REDACTED]').slice(0, 180);
          worker.status.error = safeLine;
        }
      });

      proc.on('error', (err) => {
        worker.status.status = 'error';
        worker.status.error = `Encoder process error: ${err.message}`;
        worker.proc = null;
        this.emitStatus();
      });

      proc.on('close', (code) => {
        worker.proc = null;
        if (worker.status.status !== 'stopped') {
          worker.status.status = code === 0 ? 'stopped' : 'error';
          if (code !== 0 && !worker.status.error) {
            worker.status.error = `RTMP stream ended unexpectedly (exit code ${code}).`;
          }
          this.emitStatus();
        }
      });

      return { ...status };
    } catch (err) {
      status.status = 'error';
      status.error = err instanceof Error ? err.message : 'Failed to launch RTMP encoder';
      this.workers.set(config.id, { config, proc: null, status });
      this.emitStatus();
      return status;
    }
  }

  writeChunk(chunk: Buffer): void {
    // Independent fan-out: one failing pipe never interrupts other live destinations
    for (const worker of this.workers.values()) {
      if (worker.proc && worker.proc.stdin.writable && !worker.proc.killed) {
        try {
          worker.proc.stdin.write(chunk);
          worker.status.bytesSent += chunk.length;
        } catch {
          worker.status.status = 'error';
          worker.status.error = 'Write pipe closed by remote RTMP server.';
          this.emitStatus();
        }
      }
    }
  }

  stopDestination(id: string): void {
    const worker = this.workers.get(id);
    if (!worker) return;
    worker.status.status = 'stopped';
    if (worker.proc) {
      try {
        worker.proc.stdin.end();
        worker.proc.kill('SIGTERM');
      } catch {
        // Ignore process termination races
      }
      worker.proc = null;
    }
    this.emitStatus();
  }

  stopAll(): void {
    for (const id of this.workers.keys()) {
      this.stopDestination(id);
    }
  }
}

export const rtmpRelay = new RtmpRelayManager();
