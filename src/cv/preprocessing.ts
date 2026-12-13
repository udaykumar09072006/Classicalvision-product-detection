import { PipelineConfig } from './types';

export interface PreprocessedFrame {
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  scaleFactor: number;
  rgba: Uint8ClampedArray;
  blurredRgba: Uint8ClampedArray;
  h: Uint8Array; // 0..179 (OpenCV scale)
  s: Uint8Array; // 0..255
  v: Uint8Array; // 0..255
  gray: Uint8Array; // 0..255
}

/**
 * Step 1: Resize preserving aspect ratio, optional contrast stretch,
 * separable Gaussian blur, and RGB -> OpenCV-scale HSV conversion.
 */
export function preprocessImage(
  sourceCanvas: HTMLCanvasElement,
  config: PipelineConfig
): PreprocessedFrame {
  const originalWidth = sourceCanvas.width;
  const originalHeight = sourceCanvas.height;
  const maxDim = Math.max(originalWidth, originalHeight);
  const scaleFactor = maxDim > config.maxDimension ? config.maxDimension / maxDim : 1;

  const width = Math.max(16, Math.round(originalWidth * scaleFactor));
  const height = Math.max(16, Math.round(originalHeight * scaleFactor));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = width;
  workCanvas.height = height;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, 0, 0, width, height);

  const imgData = ctx.getImageData(0, 0, width, height);
  const rgba = new Uint8ClampedArray(imgData.data);

  // Optional mild brightness/contrast normalization (2nd..98th percentile luminance stretch)
  const workingRgba = new Uint8ClampedArray(rgba);
  if (config.normalizeContrast) {
    applyPercentileContrastNormalization(workingRgba, width, height);
  }

  // Separable Gaussian blur
  const blurredRgba = applyGaussianBlur(workingRgba, width, height, config.blurKernelSize);

  const totalPixels = width * height;
  const h = new Uint8Array(totalPixels);
  const s = new Uint8Array(totalPixels);
  const v = new Uint8Array(totalPixels);
  const gray = new Uint8Array(totalPixels);

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const r = blurredRgba[idx];
    const g = blurredRgba[idx + 1];
    const b = blurredRgba[idx + 2];

    gray[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);

    const max = r > g ? (r > b ? r : b) : g > b ? g : b;
    const min = r < g ? (r < b ? r : b) : g < b ? g : b;
    const diff = max - min;

    v[i] = max;
    s[i] = max === 0 ? 0 : Math.round((diff / max) * 255);

    if (diff === 0) {
      h[i] = 0;
    } else {
      let hueDeg = 0;
      if (max === r) {
        hueDeg = 60 * (((g - b) / diff) % 6);
      } else if (max === g) {
        hueDeg = 60 * ((b - r) / diff + 2);
      } else {
        hueDeg = 60 * ((r - g) / diff + 4);
      }
      if (hueDeg < 0) hueDeg += 360;
      // OpenCV stores Hue in [0, 179]
      h[i] = Math.min(179, Math.round(hueDeg / 2));
    }
  }

  return {
    width,
    height,
    originalWidth,
    originalHeight,
    scaleFactor,
    rgba,
    blurredRgba,
    h,
    s,
    v,
    gray,
  };
}

function applyPercentileContrastNormalization(
  data: Uint8ClampedArray,
  width: number,
  height: number
): void {
  const total = width * height;
  const hist = new Uint32Array(256);
  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const lum = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
    hist[lum]++;
  }

  const lowTarget = Math.floor(total * 0.015);
  const highTarget = Math.floor(total * 0.985);
  let cumulative = 0;
  let pLow = 0;
  let pHigh = 255;

  for (let b = 0; b < 256; b++) {
    cumulative += hist[b];
    if (cumulative >= lowTarget) {
      pLow = b;
      break;
    }
  }
  cumulative = 0;
  for (let b = 0; b < 256; b++) {
    cumulative += hist[b];
    if (cumulative >= highTarget) {
      pHigh = b;
      break;
    }
  }

  // Only normalize if contrast range is noticeably compressed (< 165)
  const span = pHigh - pLow;
  if (span < 30 || span > 165) return;

  const scale = 235 / span;
  const offset = 10;
  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    for (let c = 0; c < 3; c++) {
      const stretched = (data[idx + c] - pLow) * scale + offset;
      data[idx + c] = stretched < 0 ? 0 : stretched > 255 ? 255 : Math.round(stretched);
    }
  }
}

function getGaussianKernel(size: 3 | 5 | 7): Float32Array {
  if (size === 3) {
    return new Float32Array([0.25, 0.5, 0.25]);
  }
  if (size === 7) {
    return new Float32Array([
      0.03125, 0.109375, 0.21875, 0.28125, 0.21875, 0.109375, 0.03125,
    ]);
  }
  return new Float32Array([0.0625, 0.25, 0.375, 0.25, 0.0625]);
}

export function applyGaussianBlur(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  kernelSize: 3 | 5 | 7
): Uint8ClampedArray {
  const kernel = getGaussianKernel(kernelSize);
  const radius = (kernelSize - 1) >> 1;
  const temp = new Float32Array(width * height * 3);
  const out = new Uint8ClampedArray(width * height * 4);

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = -radius; k <= radius; k++) {
        const sx = x + k < 0 ? 0 : x + k >= width ? width - 1 : x + k;
        const idx = (rowOffset + sx) * 4;
        const w = kernel[k + radius];
        r += rgba[idx] * w;
        g += rgba[idx + 1] * w;
        b += rgba[idx + 2] * w;
      }
      const tIdx = (rowOffset + x) * 3;
      temp[tIdx] = r;
      temp[tIdx + 1] = g;
      temp[tIdx + 2] = b;
    }
  }

  // Vertical pass
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = -radius; k <= radius; k++) {
        const sy = y + k < 0 ? 0 : y + k >= height ? height - 1 : y + k;
        const tIdx = (sy * width + x) * 3;
        const w = kernel[k + radius];
        r += temp[tIdx] * w;
        g += temp[tIdx + 1] * w;
        b += temp[tIdx + 2] * w;
      }
      const oIdx = (y * width + x) * 4;
      out[oIdx] = Math.round(r);
      out[oIdx + 1] = Math.round(g);
      out[oIdx + 2] = Math.round(b);
      out[oIdx + 3] = 255;
    }
  }

  return out;
}
