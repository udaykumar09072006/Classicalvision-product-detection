import { PreprocessedFrame } from './preprocessing';
import { PipelineConfig } from './types';

export interface SegmentationMasks {
  redMask: Uint8Array;
  orangeMask: Uint8Array;
  unknownMask: Uint8Array;
}

/**
 * Step 2: HSV Color-Based Segmentation
 * - Dual-range Red mask (hue wrap-around near 0 and 179)
 * - Dedicated Orange mask
 * - Optional non-target foreground mask for UNKNOWN products on a plain contrasting surface
 */
export function segmentColors(
  frame: PreprocessedFrame,
  config: PipelineConfig
): SegmentationMasks {
  const { width, height, h, s, v, blurredRgba } = frame;
  const total = width * height;

  const redMask = new Uint8Array(total);
  const orangeMask = new Uint8Array(total);
  const unknownMask = new Uint8Array(total);

  // Estimate plain background RGB from the 4 border strips (median RGB of low-saturation border pixels)
  const bg = estimateBorderBackground(blurredRgba, s, width, height);

  for (let i = 0; i < total; i++) {
    const hue = h[i];
    const sat = s[i];
    const val = v[i];

    // Red Apple dual-range HSV mask
    const isRedHue = hue <= config.redHueLowMax || hue >= config.redHueHighMin;
    if (isRedHue && sat >= config.redSatMin && val >= config.redValMin) {
      redMask[i] = 255;
      continue;
    }

    // Orange HSV mask
    const isOrangeHue = hue >= config.orangeHueMin && hue <= config.orangeHueMax;
    if (isOrangeHue && sat >= config.orangeSatMin && val >= config.orangeValMin) {
      orangeMask[i] = 255;
      continue;
    }

    // Non-target foreground object mask (for Unknown objects like lemons, cups, etc.)
    // Requires either distinct color saturation or strong color-corrected contrast vs background
    // while suppressing low-saturation cast shadows on neutral tables.
    if (config.detectUnknowns) {
      const idx = i * 4;
      const dr = blurredRgba[idx] - bg.r;
      const dg = blurredRgba[idx + 1] - bg.g;
      const db = blurredRgba[idx + 2] - bg.b;

      // Chromatic distance (insensitive to pure neutral dimming / soft cast shadows)
      const meanDelta = (dr + dg + db) / 3;
      const chromaDiff = Math.sqrt(
        (dr - meanDelta) * (dr - meanDelta) +
          (dg - meanDelta) * (dg - meanDelta) +
          (db - meanDelta) * (db - meanDelta)
      );
      const totalDiff = Math.sqrt(dr * dr + dg * dg + db * db);

      // Accept saturated non-red/non-orange objects, chromatic contrast objects,
      // or dark high-contrast objects (excludes soft table shadows where val > 110)
      const isChromaticUnknown = sat >= config.unknownSatMin && val >= 35;
      const isHighChromaObject = chromaDiff >= config.unknownBgDiffMin * 0.72 && sat >= 36;
      const isDarkForeground = totalDiff >= 125 && val <= 105;

      if (isChromaticUnknown || isHighChromaObject || isDarkForeground) {
        unknownMask[i] = 255;
      }
    }
  }

  return { redMask, orangeMask, unknownMask };
}

function estimateBorderBackground(
  rgba: Uint8ClampedArray,
  s: Uint8Array,
  width: number,
  height: number
): { r: number; g: number; b: number } {
  const rSamples: number[] = [];
  const gSamples: number[] = [];
  const bSamples: number[] = [];

  const border = Math.max(4, Math.round(Math.min(width, height) * 0.03));
  const step = 2;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const onBorder =
        x < border || x >= width - border || y < border || y >= height - border;
      if (!onBorder) continue;
      const i = y * width + x;
      // Prefer low-saturation border pixels so fruits touching the edge don't skew bg
      if (s[i] > 55) continue;
      const idx = i * 4;
      rSamples.push(rgba[idx]);
      gSamples.push(rgba[idx + 1]);
      bSamples.push(rgba[idx + 2]);
    }
  }

  if (rSamples.length < 20) {
    return { r: 220, g: 220, b: 215 };
  }

  rSamples.sort((a, b) => a - b);
  gSamples.sort((a, b) => a - b);
  bSamples.sort((a, b) => a - b);
  const mid = Math.floor(rSamples.length / 2);

  return {
    r: rSamples[mid],
    g: gSamples[mid],
    b: bSamples[mid],
  };
}
