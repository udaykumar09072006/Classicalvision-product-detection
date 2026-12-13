import { PipelineConfig } from './types';

function createDiskOffsets(radius: number): Array<[number, number]> {
  const offsets: Array<[number, number]> = [];
  const r2 = radius * radius + 0.25;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= r2) {
        offsets.push([dx, dy]);
      }
    }
  }
  return offsets;
}

export function erodeMask(
  mask: Uint8Array,
  width: number,
  height: number,
  radius: number
): Uint8Array {
  if (radius <= 0) return new Uint8Array(mask);
  const out = new Uint8Array(width * height);
  const offsets = createDiskOffsets(radius);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x] === 0) continue;
      let keep = true;
      for (let k = 0; k < offsets.length; k++) {
        const nx = x + offsets[k][0];
        const ny = y + offsets[k][1];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height || mask[ny * width + nx] === 0) {
          keep = false;
          break;
        }
      }
      if (keep) out[y * width + x] = 255;
    }
  }
  return out;
}

export function dilateMask(
  mask: Uint8Array,
  width: number,
  height: number,
  radius: number
): Uint8Array {
  if (radius <= 0) return new Uint8Array(mask);
  const out = new Uint8Array(width * height);
  const offsets = createDiskOffsets(radius);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x] === 0) continue;
      for (let k = 0; k < offsets.length; k++) {
        const nx = x + offsets[k][0];
        const ny = y + offsets[k][1];
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          out[ny * width + nx] = 255;
        }
      }
    }
  }
  return out;
}

export function morphOpen(
  mask: Uint8Array,
  width: number,
  height: number,
  radius: number
): Uint8Array {
  if (radius <= 0) return new Uint8Array(mask);
  return dilateMask(erodeMask(mask, width, height, radius), width, height, radius);
}

export function morphClose(
  mask: Uint8Array,
  width: number,
  height: number,
  radius: number
): Uint8Array {
  if (radius <= 0) return new Uint8Array(mask);
  return erodeMask(dilateMask(mask, width, height, radius), width, height, radius);
}

/**
 * Flood-fills background from image borders on the inverted mask so internal holes
 * (e.g. specular glare on glossy apple skin or stem dimples) are solidly filled.
 */
export function fillHoles(mask: Uint8Array, width: number, height: number): Uint8Array {
  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const tryPush = (idx: number) => {
    if (mask[idx] === 0 && visited[idx] === 0) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    tryPush(x);
    tryPush((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    tryPush(y * width);
    tryPush(y * width + (width - 1));
  }

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % width;
    const cy = (curr - cx) / width;

    if (cx > 0) tryPush(curr - 1);
    if (cx + 1 < width) tryPush(curr + 1);
    if (cy > 0) tryPush(curr - width);
    if (cy + 1 < height) tryPush(curr + width);
  }

  const filled = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    filled[i] = visited[i] === 0 ? 255 : 0;
  }
  return filled;
}

/**
 * Step 3: Resolution-scaled morphological cleaning for a binary mask.
 */
export function cleanMaskMorphology(
  mask: Uint8Array,
  width: number,
  height: number,
  config: PipelineConfig
): Uint8Array {
  const resScale = Math.max(0.65, Math.min(1.5, Math.max(width, height) / 720));
  const openR = Math.max(1, Math.round(config.morphOpenRadius * resScale));
  const closeR = Math.max(1, Math.round(config.morphCloseRadius * resScale));

  let cleaned = morphOpen(mask, width, height, openR);
  cleaned = morphClose(cleaned, width, height, closeR);
  cleaned = fillHoles(cleaned, width, height);

  if (config.extraDilatePasses > 0) {
    cleaned = dilateMask(cleaned, width, height, config.extraDilatePasses * 2);
  }
  if (config.extraErodePasses > 0) {
    cleaned = erodeMask(cleaned, width, height, config.extraErodePasses * 2);
  }

  return cleaned;
}
