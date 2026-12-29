import type { GraphicOverlay, MediaSourceItem, Scene, TransitionType } from '../types/studio';
import { mediaRegistry } from './mediaRegistry';

export interface TransitionState {
  active: boolean;
  type: TransitionType;
  startedAt: number;
  durationMs: number;
  fromScene: Scene | null;
  toScene: Scene | null;
}

const overlayImageCache = new Map<string, HTMLImageElement>();

function getOverlayImage(url: string): HTMLImageElement | null {
  if (!url) return null;
  const cached = overlayImageCache.get(url);
  if (cached) return cached.complete && cached.naturalWidth > 0 ? cached : null;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url;
  overlayImageCache.set(url, img);
  return null;
}

export function renderSceneToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: Scene | undefined,
  sourcesById: Map<string, MediaSourceItem>,
  graphics: GraphicOverlay[],
  nowMs: number,
  drawGlobalGraphics = true,
): void {
  ctx.save();
  ctx.fillStyle = scene?.backgroundColor || '#07090E';
  ctx.fillRect(0, 0, width, height);

  if (!scene) {
    drawStandbySlate(ctx, width, height, 'NO SCENE SELECTED');
    ctx.restore();
    return;
  }

  const orderedItems = [...scene.items].sort((a, b) => a.zIndex - b.zIndex);

  if (orderedItems.length === 0) {
    drawStandbySlate(ctx, width, height, scene.name);
  }

  for (const item of orderedItems) {
    if (!item.visible) continue;
    const dx = (item.x / 100) * width;
    const dy = (item.y / 100) * height;
    const dw = (item.width / 100) * width;
    const dh = (item.height / 100) * height;

    if (item.sourceId) {
      const source = sourcesById.get(item.sourceId);
      if (!source || !source.enabled || !source.visible) continue;
      drawSourceLayer(ctx, source, dx, dy, dw, dh, item.rotation, item.opacity, {
        top: item.cropTop,
        right: item.cropRight,
        bottom: item.cropBottom,
        left: item.cropLeft,
      });
    } else if (item.graphicId) {
      const gfx = graphics.find((g) => g.id === item.graphicId);
      if (gfx && gfx.visible) {
        drawGraphicOverlay(ctx, width, height, gfx, nowMs);
      }
    }
  }

  // Render active global broadcast graphics on top
  if (drawGlobalGraphics) {
    const sceneGraphicIds = new Set(orderedItems.map((i) => i.graphicId).filter(Boolean));
    for (const gfx of graphics) {
      if (gfx.visible && !sceneGraphicIds.has(gfx.id)) {
        drawGraphicOverlay(ctx, width, height, gfx, nowMs);
      }
    }
  }

  ctx.restore();
}

function drawStandbySlate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  label: string,
): void {
  // Subtle broadcast grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  const step = Math.max(40, Math.floor(width / 16));
  for (let x = step; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = step; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Safe title guides (90%)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.setLineDash([6, 6]);
  ctx.strokeRect(width * 0.05, height * 0.05, width * 0.9, height * 0.9);
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
  ctx.font = `600 ${Math.max(14, Math.round(height * 0.035))}px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, height / 2 - 12);

  ctx.fillStyle = 'rgba(100, 116, 139, 0.8)';
  ctx.font = `400 ${Math.max(11, Math.round(height * 0.022))}px "DM Sans", "Noto Sans Bengali", sans-serif`;
  ctx.fillText('Add a Camera, Screen Capture, Media File, or Remote Android Camera', width / 2, height / 2 + 18);
}

function drawSourceLayer(
  ctx: CanvasRenderingContext2D,
  source: MediaSourceItem,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  rotationDeg: number,
  opacity: number,
  crop: { top: number; right: number; bottom: number; left: number },
): void {
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, opacity));
  const cx = dx + dw / 2;
  const cy = dy + dh / 2;
  ctx.translate(cx, cy);
  if (rotationDeg) {
    ctx.rotate((rotationDeg * Math.PI) / 180);
  }

  const rx = -dw / 2;
  const ry = -dh / 2;

  const videoEl = mediaRegistry.getVideoElement(source.id);
  const imageEl = mediaRegistry.getImageElement(source.id);

  if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
    const sw = videoEl.videoWidth;
    const sh = videoEl.videoHeight;
    const sx = (crop.left / 100) * sw;
    const sy = (crop.top / 100) * sh;
    const cw = Math.max(1, sw * (1 - (crop.left + crop.right) / 100));
    const ch = Math.max(1, sh * (1 - (crop.top + crop.bottom) / 100));
    ctx.drawImage(videoEl, sx, sy, cw, ch, rx, ry, dw, dh);
  } else if (imageEl && imageEl.complete && imageEl.naturalWidth > 0) {
    const sw = imageEl.naturalWidth;
    const sh = imageEl.naturalHeight;
    const sx = (crop.left / 100) * sw;
    const sy = (crop.top / 100) * sh;
    const cw = Math.max(1, sw * (1 - (crop.left + crop.right) / 100));
    const ch = Math.max(1, sh * (1 - (crop.top + crop.bottom) / 100));
    ctx.drawImage(imageEl, sx, sy, cw, ch, rx, ry, dw, dh);
  } else {
    // Honest signal-loss / awaiting feed card (never fakes a live video stream)
    ctx.fillStyle = '#111622';
    ctx.fillRect(rx, ry, dw, dh);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(rx + 1, ry + 1, dw - 2, dh - 2);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = `600 ${Math.max(13, Math.round(dh * 0.055))}px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(source.name, 0, -10);

    ctx.fillStyle = source.status === 'error' ? '#F87171' : '#94A3B8';
    ctx.font = `500 ${Math.max(10, Math.round(dh * 0.036))}px "JetBrains Mono", monospace`;
    const statusLabel =
      source.status === 'connected'
        ? 'AWAITING VIDEO FRAMES'
        : source.status === 'connecting'
          ? 'CONNECTING...'
          : source.kind === 'browser_source'
            ? `BROWSER SOURCE: ${source.url || 'NO URL'}`
            : 'NO SIGNAL / DISCONNECTED';
    ctx.fillText(statusLabel, 0, 16);
  }

  ctx.restore();
}

export function drawGraphicOverlay(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  gfx: GraphicOverlay,
  nowMs: number,
): void {
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, gfx.opacity));

  const gx = (gfx.x / 100) * canvasW;
  const gy = (gfx.y / 100) * canvasH;
  const gw = (gfx.width / 100) * canvasW;
  const gh = (gfx.height / 100) * canvasH;
  const scale = canvasH / 720;

  if (gfx.kind === 'news_ticker') {
    ctx.fillStyle = gfx.bgColor;
    ctx.fillRect(gx, gy, gw, gh);

    // Label block on left
    const tagW = Math.min(200 * scale, gw * 0.24);
    ctx.fillStyle = gfx.accentColor;
    ctx.fillRect(gx, gy, tagW, gh);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(gfx.fontSize * scale)}px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(gfx.title || 'LATEST', gx + tagW / 2, gy + gh / 2);

    // Clip scrolling region
    ctx.save();
    ctx.beginPath();
    ctx.rect(gx + tagW, gy, gw - tagW, gh);
    ctx.clip();

    const text = gfx.tickerText || gfx.subtitle || 'Live Broadcast Updates';
    ctx.font = `500 ${Math.round(gfx.fontSize * scale)}px "DM Sans", "Noto Sans Bengali", sans-serif`;
    ctx.fillStyle = gfx.textColor;
    ctx.textAlign = 'left';
    const textW = ctx.measureText(text).width + 120 * scale;
    const speedPxPerSec = 95 * scale;
    const offset = ((nowMs / 1000) * speedPxPerSec) % (textW + gw);
    const startX = gx + gw - offset;
    ctx.fillText(text, startX, gy + gh / 2);
    if (startX + textW < gx + gw) {
      ctx.fillText(text, startX + textW, gy + gh / 2);
    }
    ctx.restore();
  } else if (gfx.kind === 'breaking_news') {
    ctx.fillStyle = gfx.accentColor;
    ctx.fillRect(gx, gy, gw, gh * 0.42);
    ctx.fillStyle = gfx.bgColor;
    ctx.fillRect(gx, gy + gh * 0.42, gw, gh * 0.58);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(gfx.fontSize * 0.72 * scale)}px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(gfx.title || 'BREAKING NEWS', gx + 16 * scale, gy + gh * 0.21);

    ctx.fillStyle = gfx.textColor;
    ctx.font = `600 ${Math.round(gfx.fontSize * scale)}px "DM Sans", "Noto Sans Bengali", sans-serif`;
    ctx.fillText(gfx.subtitle || '', gx + 16 * scale, gy + gh * 0.71);
  } else if (gfx.kind === 'lower_third' || gfx.kind === 'presenter_name') {
    ctx.fillStyle = gfx.bgColor;
    ctx.fillRect(gx, gy, gw, gh);
    ctx.fillStyle = gfx.accentColor;
    ctx.fillRect(gx, gy, 6 * scale, gh);

    ctx.fillStyle = gfx.textColor;
    ctx.font = `700 ${Math.round(gfx.fontSize * scale)}px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(gfx.title, gx + 18 * scale, gy + gh * 0.36);

    if (gfx.subtitle) {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.font = `500 ${Math.round(gfx.fontSize * 0.68 * scale)}px "DM Sans", "Noto Sans Bengali", sans-serif`;
      ctx.fillText(gfx.subtitle, gx + 18 * scale, gy + gh * 0.72);
    }
  } else if (gfx.kind === 'date_time') {
    ctx.fillStyle = gfx.bgColor;
    ctx.fillRect(gx, gy, gw, gh);
    const now = new Date();
    const formatted = now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const dateStr = now.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
    ctx.fillStyle = gfx.textColor;
    ctx.font = `600 ${Math.round(gfx.fontSize * scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${dateStr}  ${formatted}`, gx + gw / 2, gy + gh / 2);
  } else if (gfx.kind === 'channel_logo' || gfx.kind === 'watermark' || gfx.kind === 'image_overlay') {
    const img = gfx.imageUrl ? getOverlayImage(gfx.imageUrl) : null;
    if (img) {
      ctx.drawImage(img, gx, gy, gw, gh);
    } else {
      ctx.fillStyle = gfx.bgColor;
      ctx.fillRect(gx, gy, gw, gh);
      ctx.fillStyle = gfx.accentColor;
      ctx.fillRect(gx, gy, gw, 3 * scale);
      ctx.fillStyle = gfx.textColor;
      ctx.font = `700 ${Math.round(gfx.fontSize * scale)}px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(gfx.title || 'LIVE TV', gx + gw / 2, gy + gh / 2);
    }
  } else {
    // Location, Sponsor Banner, Custom Text
    ctx.fillStyle = gfx.bgColor;
    ctx.fillRect(gx, gy, gw, gh);
    ctx.fillStyle = gfx.textColor;
    ctx.font = `600 ${Math.round(gfx.fontSize * scale)}px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(gfx.title, gx + 14 * scale, gy + gh / 2);
    if (gfx.subtitle) {
      ctx.fillStyle = 'rgba(226,232,240,0.8)';
      ctx.font = `400 ${Math.round(gfx.fontSize * 0.72 * scale)}px "DM Sans", "Noto Sans Bengali", sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(gfx.subtitle, gx + gw - 14 * scale, gy + gh / 2);
    }
  }

  ctx.restore();
}

export function renderProgramWithTransition(
  ctx: CanvasRenderingContext2D,
  bufferCanvasA: HTMLCanvasElement,
  bufferCanvasB: HTMLCanvasElement,
  width: number,
  height: number,
  programScene: Scene | undefined,
  transition: TransitionState,
  sourcesById: Map<string, MediaSourceItem>,
  graphics: GraphicOverlay[],
  nowMs: number,
): boolean {
  if (!transition.active || !transition.fromScene || !transition.toScene) {
    renderSceneToCanvas(ctx, width, height, programScene, sourcesById, graphics, nowMs, true);
    return false;
  }

  const elapsed = nowMs - transition.startedAt;
  const progress = Math.min(1, Math.max(0, elapsed / Math.max(100, transition.durationMs)));

  if (transition.type === 'cut' || progress >= 1) {
    renderSceneToCanvas(ctx, width, height, transition.toScene, sourcesById, graphics, nowMs, true);
    return progress < 1;
  }

  if (bufferCanvasA.width !== width || bufferCanvasA.height !== height) {
    bufferCanvasA.width = width;
    bufferCanvasA.height = height;
    bufferCanvasB.width = width;
    bufferCanvasB.height = height;
  }

  const ctxA = bufferCanvasA.getContext('2d');
  const ctxB = bufferCanvasB.getContext('2d');
  if (!ctxA || !ctxB) {
    renderSceneToCanvas(ctx, width, height, transition.toScene, sourcesById, graphics, nowMs, true);
    return false;
  }

  renderSceneToCanvas(ctxA, width, height, transition.fromScene, sourcesById, graphics, nowMs, false);
  renderSceneToCanvas(ctxB, width, height, transition.toScene, sourcesById, graphics, nowMs, false);

  ctx.save();
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  if (transition.type === 'dissolve') {
    ctx.globalAlpha = 1;
    ctx.drawImage(bufferCanvasA, 0, 0);
    ctx.globalAlpha = progress;
    ctx.drawImage(bufferCanvasB, 0, 0);
  } else if (transition.type === 'fade') {
    if (progress < 0.5) {
      ctx.globalAlpha = 1 - progress * 2;
      ctx.drawImage(bufferCanvasA, 0, 0);
    } else {
      ctx.globalAlpha = (progress - 0.5) * 2;
      ctx.drawImage(bufferCanvasB, 0, 0);
    }
  } else if (transition.type === 'stinger') {
    // Clean broadcast diagonal stinger wipe
    ctx.drawImage(progress < 0.5 ? bufferCanvasA : bufferCanvasB, 0, 0);
    const sweepX = -width * 0.4 + progress * (width * 1.8);
    ctx.fillStyle = '#E11D48';
    ctx.beginPath();
    ctx.moveTo(sweepX, 0);
    ctx.lineTo(sweepX + width * 0.22, 0);
    ctx.lineTo(sweepX + width * 0.08, height);
    ctx.lineTo(sweepX - width * 0.14, height);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0B0E14';
    ctx.beginPath();
    ctx.moveTo(sweepX + width * 0.22, 0);
    ctx.lineTo(sweepX + width * 0.34, 0);
    ctx.lineTo(sweepX + width * 0.2, height);
    ctx.lineTo(sweepX + width * 0.08, height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Keep global broadcast graphics crisp over transition
  for (const gfx of graphics) {
    if (gfx.visible) {
      drawGraphicOverlay(ctx, width, height, gfx, nowMs);
    }
  }

  return true;
}
