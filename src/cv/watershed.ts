import { PipelineConfig } from './types';

export interface ComponentRegion {
  pixelIndices: Int32Array;
  bbox: { x: number; y: number; width: number; height: number };
  area: number;
  solidity: number;
  aspectRatio: number;
}

export interface WatershedOutput {
  subRegions: Int32Array[]; // array of global pixel index arrays
  wasSplit: boolean;
  distMapLocal: Float32Array; // for diagnostic visualization
  localWidth: number;
  localHeight: number;
  bbox: { x: number; y: number; width: number; height: number };
  peaks: Array<{ x: number; y: number; dist: number }>;
}

/**
 * Exact O(W * H) Felzenszwalb & Huttenlocher Euclidean Distance Transform
 * on a padded local binary mask (1 = foreground, 0 = background).
 */
export function computeExactEDT(
  bin: Uint8Array,
  w: number,
  h: number
): Float32Array {
  const INF = 1e9;
  const f = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    f[i] = bin[i] > 0 ? INF : 0;
  }

  // 1D squared distance transform helper
  const maxDim = Math.max(w, h);
  const v = new Int32Array(maxDim);
  const z = new Float32Array(maxDim + 1);
  const d = new Float32Array(maxDim);

  const edt1D = (src: Float32Array, stride: number, offset: number, n: number) => {
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;

    for (let q = 1; q < n; q++) {
      const fq = src[offset + q * stride];
      let s = 0;
      while (true) {
        const r = v[k];
        const fr = src[offset + r * stride];
        s = (fq + q * q - (fr + r * r)) / (2 * q - 2 * r);
        if (s <= z[k]) {
          k--;
          if (k < 0) {
            k = 0;
            break;
          }
        } else {
          break;
        }
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }

    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      const r = v[k];
      const dx = q - r;
      d[q] = dx * dx + src[offset + r * stride];
    }
    for (let q = 0; q < n; q++) {
      src[offset + q * stride] = d[q];
    }
  };

  // Transform columns
  for (let x = 0; x < w; x++) {
    edt1D(f, w, x, h);
  }
  // Transform rows
  for (let y = 0; y < h; y++) {
    edt1D(f, 1, y * w, w);
  }

  for (let i = 0; i < w * h; i++) {
    f[i] = Math.sqrt(f[i]);
  }
  return f;
}

/**
 * Step 5: Classical Watershed-based separation for touching objects.
 * Only splits when geometry or distance-transform peaks + saddle analysis indicate
 * multiple distinct touching objects.
 */
export function maybeSeparateTouchingComponent(
  region: ComponentRegion,
  globalWidth: number,
  medianSingleArea: number,
  config: PipelineConfig
): WatershedOutput {
  const pad = 2;
  const bx = region.bbox.x;
  const by = region.bbox.y;
  const lw = region.bbox.width + pad * 2;
  const lh = region.bbox.height + pad * 2;

  const localMask = new Uint8Array(lw * lh);
  for (let i = 0; i < region.pixelIndices.length; i++) {
    const gIdx = region.pixelIndices[i];
    const gx = gIdx % globalWidth;
    const gy = (gIdx - gx) / globalWidth;
    const lx = gx - bx + pad;
    const ly = gy - by + pad;
    localMask[ly * lw + lx] = 1;
  }

  const distRaw = computeExactEDT(localMask, lw, lh);
  // Mild 3x3 smoothing on distance map to suppress single-pixel plateau artifacts
  const dist = smoothFloatMap(distRaw, lw, lh);

  let maxDist = 0;
  for (let i = 0; i < dist.length; i++) {
    if (dist[i] > maxDist) maxDist = dist[i];
  }

  if (!config.enableWatershed || maxDist < 8) {
    return {
      subRegions: [region.pixelIndices],
      wasSplit: false,
      distMapLocal: dist,
      localWidth: lw,
      localHeight: lh,
      bbox: region.bbox,
      peaks: [],
    };
  }

  // Find candidate local maxima inside foreground
  const candidates: Array<{ x: number; y: number; dist: number }> = [];
  const minPeakVal = Math.max(7, maxDist * config.watershedPeakRatio);

  for (let y = 2; y < lh - 2; y++) {
    for (let x = 2; x < lw - 2; x++) {
      const val = dist[y * lw + x];
      if (val < minPeakVal) continue;

      let isMax = true;
      for (let dy = -2; dy <= 2 && isMax; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (dist[(y + dy) * lw + (x + dx)] > val) {
            isMax = false;
            break;
          }
        }
      }
      if (isMax) {
        candidates.push({ x, y, dist: val });
      }
    }
  }

  // Sort strongest peaks first and apply distance-based Non-Maximum Suppression + Saddle Check
  candidates.sort((a, b) => b.dist - a.dist);
  const selectedPeaks: Array<{ x: number; y: number; dist: number }> = [];

  for (const cand of candidates) {
    let keep = true;
    for (const existing of selectedPeaks) {
      const dx = cand.x - existing.x;
      const dy = cand.y - existing.y;
      const centerDist = Math.sqrt(dx * dx + dy * dy);
      const minRadius = Math.min(cand.dist, existing.dist);

      // Must be physically separated relative to object radii
      if (centerDist < minRadius * (1 + config.watershedMinPeakDistRatio * 0.5)) {
        keep = false;
        break;
      }

      // Saddle dip check along the straight line between peaks
      const steps = Math.max(8, Math.ceil(centerDist));
      let minLineDist = Infinity;
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const sx = Math.round(existing.x + dx * t);
        const sy = Math.round(existing.y + dy * t);
        const ld = dist[sy * lw + sx];
        if (ld < minLineDist) minLineDist = ld;
      }

      // If there is no clear pinch/valley between peaks, they belong to one oval fruit
      if (minLineDist > minRadius * config.watershedSaddleRatio) {
        keep = false;
        break;
      }
    }
    if (keep) {
      selectedPeaks.push(cand);
    }
  }

  // Decide whether connected component truly suggests touching objects
  const isOversized = medianSingleArea > 0 && region.area > medianSingleArea * 1.48;
  const hasConcaveWaist = region.solidity < 0.89;
  const isElongated = region.aspectRatio > 1.32;
  const suggestsTouching =
    selectedPeaks.length >= 2 && (isOversized || hasConcaveWaist || isElongated);

  if (!suggestsTouching || selectedPeaks.length < 2) {
    return {
      subRegions: [region.pixelIndices],
      wasSplit: false,
      distMapLocal: dist,
      localWidth: lw,
      localHeight: lh,
      bbox: region.bbox,
      peaks: selectedPeaks,
    };
  }

  // Run Priority-Bucket Watershed on quantized inverted distance (-dist)
  const labels = runBucketWatershed(localMask, dist, lw, lh, selectedPeaks, maxDist);

  // Extract pixel index arrays per watershed basin
  const buckets = new Map<number, number[]>();
  for (let k = 1; k <= selectedPeaks.length; k++) {
    buckets.set(k, []);
  }

  for (let ly = pad; ly < lh - pad; ly++) {
    for (let lx = pad; lx < lw - pad; lx++) {
      const lIdx = ly * lw + lx;
      if (localMask[lIdx] === 0) continue;
      const lbl = labels[lIdx];
      if (lbl >= 1) {
        const gx = bx + (lx - pad);
        const gy = by + (ly - pad);
        buckets.get(lbl)?.push(gy * globalWidth + gx);
      }
    }
  }

  const subRegions: Int32Array[] = [];
  for (const arr of buckets.values()) {
    if (arr.length > 0) {
      subRegions.push(new Int32Array(arr));
    }
  }

  if (subRegions.length <= 1) {
    return {
      subRegions: [region.pixelIndices],
      wasSplit: false,
      distMapLocal: dist,
      localWidth: lw,
      localHeight: lh,
      bbox: region.bbox,
      peaks: selectedPeaks,
    };
  }

  return {
    subRegions,
    wasSplit: true,
    distMapLocal: dist,
    localWidth: lw,
    localHeight: lh,
    bbox: region.bbox,
    peaks: selectedPeaks,
  };
}

function smoothFloatMap(src: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (src[y * w + x] === 0) {
        out[y * w + x] = 0;
        continue;
      }
      let sum = 0;
      let wt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          const weight = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1;
          sum += src[ny * w + nx] * weight;
          wt += weight;
        }
      }
      out[y * w + x] = sum / wt;
    }
  }
  return out;
}

/**
 * Bucketed priority-queue watershed (O(N) flooding from highest distance peaks down to 0).
 */
function runBucketWatershed(
  localMask: Uint8Array,
  dist: Float32Array,
  lw: number,
  lh: number,
  peaks: Array<{ x: number; y: number; dist: number }>,
  maxDist: number
): Int32Array {
  const total = lw * lh;
  const labels = new Int32Array(total); // 0 = unlabeled, -1 = queued, >=1 = basin ID
  const LEVELS = 256;
  const queues: number[][] = Array.from({ length: LEVELS + 1 }, () => []);

  // Seed foreground markers around each peak (small disk radius 2)
  peaks.forEach((p, idx) => {
    const labelId = idx + 1;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (dx * dx + dy * dy > 5) continue;
        const px = p.x + dx;
        const py = p.y + dy;
        if (px < 0 || px >= lw || py < 0 || py >= lh) continue;
        const lIdx = py * lw + px;
        if (localMask[lIdx] === 1 && labels[lIdx] === 0) {
          labels[lIdx] = labelId;
          const level = Math.max(
            0,
            Math.min(LEVELS, Math.round((1 - dist[lIdx] / maxDist) * LEVELS))
          );
          queues[level].push(lIdx);
        }
      }
    }
  });

  const dirs = [-1, 1, -lw, lw, -lw - 1, -lw + 1, lw - 1, lw + 1];

  for (let lvl = 0; lvl <= LEVELS; lvl++) {
    const q = queues[lvl];
    let head = 0;
    while (head < q.length) {
      const curr = q[head++];
      const currLabel = labels[curr];
      const cx = curr % lw;
      const cy = (curr - cx) / lw;

      for (let d = 0; d < dirs.length; d++) {
        const nIdx = curr + dirs[d];
        const nx = nIdx % lw;
        const ny = (nIdx - nx) / lw;
        if (
          nx < 0 ||
          nx >= lw ||
          ny < 0 ||
          ny >= lh ||
          Math.abs(nx - cx) > 1 ||
          Math.abs(ny - cy) > 1
        ) {
          continue;
        }
        if (localMask[nIdx] === 0 || labels[nIdx] !== 0) continue;

        labels[nIdx] = currLabel;
        const nLvl = Math.max(
          lvl,
          Math.min(LEVELS, Math.round((1 - dist[nIdx] / maxDist) * LEVELS))
        );
        queues[nLvl].push(nIdx);
      }
    }
  }

  return labels;
}
