import { DetectedObject, DetectionCategory } from './types';

export const CATEGORY_COLORS: Record<
  DetectionCategory,
  { stroke: string; fill: string; text: string }
> = {
  APPLE: { stroke: '#DC2626', fill: '#DC2626', text: '#FFFFFF' },
  ORANGE: { stroke: '#EA580C', fill: '#EA580C', text: '#FFFFFF' },
  UNKNOWN: { stroke: '#EAB308', fill: '#EAB308', text: '#0F172A' },
};

/**
 * Renders bounding boxes and category labels directly onto a full-resolution copy
 * of the source image.
 */
export function renderAnnotatedImage(
  sourceCanvas: HTMLCanvasElement,
  detections: DetectedObject[]
): string {
  const outCanvas = document.createElement('canvas');
  outCanvas.width = sourceCanvas.width;
  outCanvas.height = sourceCanvas.height;
  const ctx = outCanvas.getContext('2d')!;
  ctx.drawImage(sourceCanvas, 0, 0);

  const scale = Math.max(1, Math.min(sourceCanvas.width, sourceCanvas.height) / 540);
  const lineWidth = Math.max(2.5, Math.round(3 * scale));
  const fontSize = Math.max(13, Math.round(15 * scale));
  const padX = Math.round(7 * scale);
  const padY = Math.round(4 * scale);

  ctx.font = `700 ${fontSize}px "JetBrains Mono", "DM Sans", monospace`;
  ctx.textBaseline = 'top';

  for (const det of detections) {
    const { x, y, width, height } = det.originalBbox;
    const palette = CATEGORY_COLORS[det.category];

    // Bounding box
    ctx.strokeStyle = palette.stroke;
    ctx.lineWidth = lineWidth;
    ctx.strokeRect(x, y, width, height);

    // Subtle corner ticks for industrial inspection clarity
    const tick = Math.min(14 * scale, width * 0.2, height * 0.2);
    ctx.beginPath();
    ctx.lineWidth = lineWidth + 1.5;
    // Top-left
    ctx.moveTo(x, y + tick);
    ctx.lineTo(x, y);
    ctx.lineTo(x + tick, y);
    // Bottom-right
    ctx.moveTo(x + width - tick, y + height);
    ctx.lineTo(x + width, y + height);
    ctx.lineTo(x + width, y + height - tick);
    ctx.stroke();

    // Label tag directly above bounding box (clamped inside canvas top)
    const labelText = det.id;
    const metrics = ctx.measureText(labelText);
    const labelW = Math.ceil(metrics.width + padX * 2);
    const labelH = Math.ceil(fontSize + padY * 2);
    const labelX = Math.max(0, Math.min(sourceCanvas.width - labelW, x));
    const labelY = y - labelH - 2 >= 0 ? y - labelH - 2 : y + 2;

    ctx.fillStyle = palette.fill;
    ctx.fillRect(labelX, labelY, labelW, labelH);

    ctx.fillStyle = palette.text;
    ctx.fillText(labelText, labelX + padX, labelY + padY);
  }

  return outCanvas.toDataURL('image/png');
}

export function renderBinaryMaskToDataUrl(
  mask: Uint8Array,
  width: number,
  height: number,
  tintRgb: [number, number, number]
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;

  for (let i = 0; i < mask.length; i++) {
    const idx = i * 4;
    if (mask[i] > 0) {
      data[idx] = tintRgb[0];
      data[idx + 1] = tintRgb[1];
      data[idx + 2] = tintRgb[2];
      data[idx + 3] = 255;
    } else {
      data[idx] = 15;
      data[idx + 1] = 23;
      data[idx + 2] = 42;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

export function renderCombinedMorphologyUrl(
  redMask: Uint8Array,
  orangeMask: Uint8Array,
  unknownMask: Uint8Array,
  width: number,
  height: number
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;

  for (let i = 0; i < redMask.length; i++) {
    const idx = i * 4;
    if (redMask[i] > 0) {
      data[idx] = 220;
      data[idx + 1] = 38;
      data[idx + 2] = 38;
    } else if (orangeMask[i] > 0) {
      data[idx] = 234;
      data[idx + 1] = 88;
      data[idx + 2] = 12;
    } else if (unknownMask[i] > 0) {
      data[idx] = 234;
      data[idx + 1] = 179;
      data[idx + 2] = 8;
    } else {
      data[idx] = 15;
      data[idx + 1] = 23;
      data[idx + 2] = 42;
    }
    data[idx + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

export function renderRgbaToDataUrl(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const imgData = new ImageData(new Uint8ClampedArray(rgba), width, height);
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}
