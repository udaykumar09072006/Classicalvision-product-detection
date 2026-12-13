import { BoundingBox, ContourCandidate, PipelineConfig } from './types';
import { ComponentRegion, maybeSeparateTouchingComponent } from './watershed';

export interface ContourExtractionResult {
  candidates: ContourCandidate[];
  contoursConsidered: number;
  watershedSplits: number;
  watershedPreviewData: Uint8ClampedArray;
}

/**
 * Step 4 + Step 5: Connected-component extraction, geometry metrics (area, perimeter,
 * circularity, aspect ratio, convex hull, solidity), and conditional watershed separation.
 */
export function extractContoursAndSplit(
  mask: Uint8Array,
  width: number,
  height: number,
  sourceMask: 'RED' | 'ORANGE' | 'UNKNOWN',
  config: PipelineConfig,
  watershedPreviewData: Uint8ClampedArray
): ContourExtractionResult {
  const imageArea = width * height;
  const minArea = Math.max(40, Math.round(imageArea * config.minAreaRatio));
  const maxArea = Math.round(imageArea * config.maxAreaRatio);

  const rawComponents = findConnectedComponents(mask, width, height, minArea * 0.6);
  const contoursConsidered = rawComponents.length;

  // Estimate typical single-object area from compact components (solidity >= 0.86)
  const singleAreas = rawComponents
    .filter((c) => c.area >= minArea && c.solidity >= 0.85 && c.aspectRatio <= 1.38)
    .map((c) => c.area)
    .sort((a, b) => a - b);
  const medianSingleArea =
    singleAreas.length > 0 ? singleAreas[Math.floor(singleAreas.length / 2)] : 0;

  const candidates: ContourCandidate[] = [];
  let watershedSplits = 0;

  for (const comp of rawComponents) {
    if (comp.area < minArea) continue;

    const ws = maybeSeparateTouchingComponent(comp, width, medianSingleArea, config);
    if (ws.wasSplit) {
      watershedSplits++;
    }

    // Paint distance transform / watershed diagnostic preview
    paintWatershedOverlay(ws, watershedPreviewData, width);

    for (const subPixels of ws.subRegions) {
      const candidate = analyzePixelRegion(
        subPixels,
        width,
        height,
        sourceMask,
        ws.wasSplit
      );
      if (!candidate) continue;

      if (
        candidate.area >= minArea &&
        candidate.area <= maxArea &&
        candidate.circularity >= config.minCircularity &&
        candidate.solidity >= config.minSolidity &&
        candidate.aspectRatio <= config.maxAspectRatio
      ) {
        candidates.push(candidate);
      }
    }
  }

  return {
    candidates,
    contoursConsidered,
    watershedSplits,
    watershedPreviewData,
  };
}

function findConnectedComponents(
  mask: Uint8Array,
  width: number,
  height: number,
  minPixelThreshold: number
): ComponentRegion[] {
  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  const components: ComponentRegion[] = [];

  for (let start = 0; start < total; start++) {
    if (mask[start] === 0 || visited[start] === 1) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;

    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % width;
      const y = (idx - x) / width;

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const nIdx = ny * width + nx;
          if (mask[nIdx] > 0 && visited[nIdx] === 0) {
            visited[nIdx] = 1;
            queue[tail++] = nIdx;
          }
        }
      }
    }

    if (tail < minPixelThreshold) continue;

    const pixelIndices = queue.slice(0, tail);
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const aspectRatio = Math.max(bw, bh) / Math.max(1, Math.min(bw, bh));

    // Compute quick boundary points for convex hull solidity
    const boundaryPts = collectBoundaryPoints(pixelIndices, mask, width, height);
    const hull = computeConvexHull(boundaryPts);
    const hullArea = Math.max(tail, computePolygonArea(hull));
    const solidity = Math.min(1, tail / hullArea);

    components.push({
      pixelIndices,
      bbox: { x: minX, y: minY, width: bw, height: bh },
      area: tail,
      solidity,
      aspectRatio,
    });
  }

  return components;
}

function collectBoundaryPoints(
  pixelIndices: Int32Array,
  mask: Uint8Array,
  width: number,
  height: number
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < pixelIndices.length; i++) {
    const idx = pixelIndices[i];
    const x = idx % width;
    const y = (idx - x) / width;
    if (
      x === 0 ||
      x === width - 1 ||
      y === 0 ||
      y === height - 1 ||
      mask[idx - 1] === 0 ||
      mask[idx + 1] === 0 ||
      mask[idx - width] === 0 ||
      mask[idx + width] === 0
    ) {
      pts.push({ x, y });
    }
  }
  return pts;
}

function analyzePixelRegion(
  pixelIndices: Int32Array,
  globalWidth: number,
  globalHeight: number,
  sourceMask: 'RED' | 'ORANGE' | 'UNKNOWN',
  wasWatershedSplit: boolean
): ContourCandidate | null {
  const area = pixelIndices.length;
  if (area < 16) return null;

  let minX = globalWidth;
  let minY = globalHeight;
  let maxX = 0;
  let maxY = 0;

  for (let i = 0; i < area; i++) {
    const idx = pixelIndices[i];
    const x = idx % globalWidth;
    const y = (idx - x) / globalWidth;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const pad = 1;
  const lw = bw + pad * 2;
  const lh = bh + pad * 2;
  const localMask = new Uint8Array(lw * lh);

  for (let i = 0; i < area; i++) {
    const idx = pixelIndices[i];
    const gx = idx % globalWidth;
    const gy = (idx - gx) / globalWidth;
    localMask[(gy - minY + pad) * lw + (gx - minX + pad)] = 1;
  }

  // Trace ordered outer contour using Moore-Neighbor Tracing
  const orderedContour = traceOuterContour(localMask, lw, lh, minX - pad, minY - pad);

  let perimeter = 0;
  if (orderedContour.length >= 3) {
    for (let i = 0; i < orderedContour.length; i++) {
      const a = orderedContour[i];
      const b = orderedContour[(i + 1) % orderedContour.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      perimeter += Math.sqrt(dx * dx + dy * dy);
    }
  } else {
    perimeter = 2 * (bw + bh);
  }

  // Fallback boundary points if Moore trace hit a thin edge
  const hullInput =
    orderedContour.length >= 3
      ? orderedContour
      : [{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }];

  const hull = computeConvexHull(hullInput);
  const hullArea = Math.max(area, computePolygonArea(hull));
  const solidity = Math.min(1, area / hullArea);

  // Circularity = (4 * pi * Area) / (Perimeter^2)
  const circularity =
    perimeter > 0 ? Math.min(1, (4 * Math.PI * area) / (perimeter * perimeter)) : 0;

  const aspectRatio = Math.max(bw, bh) / Math.max(1, Math.min(bw, bh));

  const bbox: BoundingBox = { x: minX, y: minY, width: bw, height: bh };

  return {
    sourceMask,
    bbox,
    area,
    perimeter,
    circularity,
    aspectRatio,
    solidity,
    hullArea,
    pixelIndices,
    contourPoints: orderedContour,
    wasWatershedSplit,
  };
}

/**
 * Moore-Neighbor Contour Tracing for accurate polygonal perimeter.
 */
function traceOuterContour(
  bin: Uint8Array,
  w: number,
  h: number,
  offsetX: number,
  offsetY: number
): Array<{ x: number; y: number }> {
  let startX = -1;
  let startY = -1;
  for (let y = 1; y < h - 1 && startX === -1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (bin[y * w + x] === 1) {
        startX = x;
        startY = y;
        break;
      }
    }
  }
  if (startX === -1) return [];

  // 8-neighborhood clockwise starting from West
  const dirs = [
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
  ];

  const contour: Array<{ x: number; y: number }> = [{ x: startX + offsetX, y: startY + offsetY }];
  let cx = startX;
  let cy = startY;
  let backtrackDir = 0; // entered from West
  const maxSteps = w * h * 2;

  for (let step = 0; step < maxSteps; step++) {
    let found = false;
    for (let k = 0; k < 8; k++) {
      const dir = (backtrackDir + k) % 8;
      const nx = cx + dirs[dir][0];
      const ny = cy + dirs[dir][1];
      if (nx >= 0 && nx < w && ny >= 0 && ny < h && bin[ny * w + nx] === 1) {
        if (nx === startX && ny === startY && contour.length > 2) {
          return contour;
        }
        contour.push({ x: nx + offsetX, y: ny + offsetY });
        cx = nx;
        cy = ny;
        // New backtrack direction is opposite of entry + 1
        backtrackDir = (dir + 5) % 8;
        found = true;
        break;
      }
    }
    if (!found) break;
  }

  return contour;
}

/**
 * Andrew's Monotone Chain O(N log N) Convex Hull.
 */
function computeConvexHull(
  points: Array<{ x: number; y: number }>
): Array<{ x: number; y: number }> {
  if (points.length <= 3) return points;

  const sorted = [...points].sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
  const cross = (
    o: { x: number; y: number },
    a: { x: number; y: number },
    b: { x: number; y: number }
  ) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Array<{ x: number; y: number }> = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: Array<{ x: number; y: number }> = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function computePolygonArea(poly: Array<{ x: number; y: number }>): number {
  if (poly.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) * 0.5;
}

function paintWatershedOverlay(
  ws: ReturnType<typeof maybeSeparateTouchingComponent>,
  preview: Uint8ClampedArray,
  globalWidth: number
): void {
  let maxD = 1;
  for (let i = 0; i < ws.distMapLocal.length; i++) {
    if (ws.distMapLocal[i] > maxD) maxD = ws.distMapLocal[i];
  }

  const pad = 2;
  for (let ly = pad; ly < ws.localHeight - pad; ly++) {
    for (let lx = pad; lx < ws.localWidth - pad; lx++) {
      const d = ws.distMapLocal[ly * ws.localWidth + lx];
      if (d <= 0) continue;
      const gx = ws.bbox.x + (lx - pad);
      const gy = ws.bbox.y + (ly - pad);
      if (gx < 0 || gx >= globalWidth) continue;
      const pIdx = (gy * globalWidth + gx) * 4;
      if (pIdx < 0 || pIdx + 3 >= preview.length) continue;

      const norm = Math.min(1, d / maxD);
      // Cyan-amber heatmap intensity for distance transform
      preview[pIdx] = Math.round(norm * 245);
      preview[pIdx + 1] = Math.round(80 + norm * 165);
      preview[pIdx + 2] = Math.round((1 - norm) * 210 + 40);
      preview[pIdx + 3] = 255;
    }
  }

  // Draw white markers at detected peaks
  for (const peak of ws.peaks) {
    const gx = ws.bbox.x + (peak.x - pad);
    const gy = ws.bbox.y + (peak.y - pad);
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (dx * dx + dy * dy > 10) continue;
        const px = gx + dx;
        const py = gy + dy;
        const idx = (py * globalWidth + px) * 4;
        if (idx >= 0 && idx + 3 < preview.length) {
          preview[idx] = 255;
          preview[idx + 1] = 255;
          preview[idx + 2] = 255;
          preview[idx + 3] = 255;
        }
      }
    }
  }
}
