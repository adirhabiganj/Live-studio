/**
 * MediaRegistry keeps active MediaStreams, HTMLVideoElements, HTMLAudioElements,
 * and HTMLImageElements strictly decoupled from UI visibility or Multiview tiling.
 * Hiding a Multiview tile or switching scenes never tears down capture or WebRTC streams.
 */

export interface MediaAssetEntry {
  sourceId: string;
  stream?: MediaStream;
  videoEl?: HTMLVideoElement;
  audioEl?: HTMLAudioElement;
  imageEl?: HTMLImageElement;
  objectUrl?: string;
}

class MediaRegistry {
  private entries = new Map<string, MediaAssetEntry>();
  private listeners = new Set<() => void>();

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  get(sourceId: string): MediaAssetEntry | undefined {
    return this.entries.get(sourceId);
  }

  getVideoElement(sourceId: string): HTMLVideoElement | null {
    return this.entries.get(sourceId)?.videoEl ?? null;
  }

  getImageElement(sourceId: string): HTMLImageElement | null {
    return this.entries.get(sourceId)?.imageEl ?? null;
  }

  getStream(sourceId: string): MediaStream | null {
    return this.entries.get(sourceId)?.stream ?? null;
  }

  attachMediaStream(sourceId: string, stream: MediaStream): MediaAssetEntry {
    const existing = this.entries.get(sourceId);
    const hasVideo = stream.getVideoTracks().length > 0;
    let videoEl = existing?.videoEl;

    if (hasVideo) {
      if (!videoEl) {
        videoEl = document.createElement('video');
        videoEl.autoplay = true;
        videoEl.playsInline = true;
        videoEl.muted = true; // Audio is routed exclusively through Web Audio Broadcast Mixer
      }
      videoEl.srcObject = stream;
      videoEl.play().catch(() => {
        // Autoplay policy will resume upon user interaction
      });
    }

    const entry: MediaAssetEntry = {
      sourceId,
      stream,
      videoEl,
    };
    this.entries.set(sourceId, entry);
    this.notify();
    return entry;
  }

  attachVideoFile(sourceId: string, objectUrl: string, loop = true): MediaAssetEntry {
    this.release(sourceId, false);
    const videoEl = document.createElement('video');
    videoEl.src = objectUrl;
    videoEl.loop = loop;
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.crossOrigin = 'anonymous';
    videoEl.play().catch(() => {});

    const entry: MediaAssetEntry = {
      sourceId,
      videoEl,
      objectUrl,
    };
    this.entries.set(sourceId, entry);
    this.notify();
    return entry;
  }

  attachAudioFile(sourceId: string, objectUrl: string, loop = true): MediaAssetEntry {
    this.release(sourceId, false);
    const audioEl = document.createElement('audio');
    audioEl.src = objectUrl;
    audioEl.loop = loop;
    audioEl.crossOrigin = 'anonymous';
    audioEl.play().catch(() => {});

    const entry: MediaAssetEntry = {
      sourceId,
      audioEl,
      objectUrl,
    };
    this.entries.set(sourceId, entry);
    this.notify();
    return entry;
  }

  attachImage(sourceId: string, imageUrl: string): Promise<MediaAssetEntry> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const entry: MediaAssetEntry = {
          sourceId,
          imageEl: img,
          objectUrl: imageUrl.startsWith('blob:') ? imageUrl : undefined,
        };
        this.entries.set(sourceId, entry);
        this.notify();
        resolve(entry);
      };
      img.onerror = (err) => reject(err);
      img.src = imageUrl;
    });
  }

  release(sourceId: string, stopTracks = true): void {
    const entry = this.entries.get(sourceId);
    if (!entry) return;
    if (stopTracks && entry.stream) {
      for (const track of entry.stream.getTracks()) {
        track.stop();
      }
    }
    if (entry.videoEl) {
      entry.videoEl.pause();
      entry.videoEl.srcObject = null;
      entry.videoEl.removeAttribute('src');
    }
    if (entry.audioEl) {
      entry.audioEl.pause();
      entry.audioEl.removeAttribute('src');
    }
    if (entry.objectUrl && entry.objectUrl.startsWith('blob:')) {
      URL.revokeObjectURL(entry.objectUrl);
    }
    this.entries.delete(sourceId);
    this.notify();
  }
}

export const mediaRegistry = new MediaRegistry();
