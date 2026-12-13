import { BoundingBox, DetectedObject } from './types';

export interface ScoredCandidate {
  tempObject: Omit<DetectedObject, 'id' | 'numericId'>;
}

export function computeBoxIoU(a: BoundingBox, b: BoundingBox): {
  iou: number;
  containment: number;
} {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);

  if (x2 <= x1 || y2 <= y1) {
    return { iou: 0, containment: 0 };
  }

  const inter = (x2 - x1) * (y2 - y1);
  const areaA = a.width * a.height;
  const areaB = b.width * b.height;
  const union = areaA + areaB - inter;

  const iou = union > 0 ? inter / union : 0;
  const minArea = Math.min(areaA, areaB);
  const containment = minArea > 0 ? inter / minArea : 0;

  return { iou, containment };
}

export interface DuplicateCheckCandidate {
  tempObject: Omit<DetectedObject, 'id' | 'numericId'>;
  pixelIndices: Int32Array;
}

export function computePixelOverlap(
  pixelsA: Int32Array,
  pixelsB: Int32Array
): number {
  const minLen = Math.min(pixelsA.length, pixelsB.length);
  if (minLen === 0) return 0;

  // Build hash set on smaller array for O(N) overlap count
  const [small, large] =
    pixelsA.length <= pixelsB.length ? [pixelsA, pixelsB] : [pixelsB, pixelsA];
  const set = new Set<number>();
  for (let i = 0; i < small.length; i++) {
    set.add(small[i]);
  }
  let shared = 0;
  for (let i = 0; i < large.length; i++) {
    if (set.has(large[i])) shared++;
  }
  return shared / minLen;
}

/**
 * Step 7: Duplicate Detection & Suppression
 * Ensures overlapping red/orange/unknown masks never double-count the same physical object,
 * while preserving disjoint objects separated by Watershed along diagonal boundaries.
 */
export function suppressDuplicateDetections(
  candidates: DuplicateCheckCandidate[],
  iouThreshold: number
): { kept: DetectedObject[]; duplicatesRemoved: number } {
  if (candidates.length === 0) {
    return { kept: [], duplicatesRemoved: 0 };
  }

  const maxArea = Math.max(...candidates.map((c) => c.tempObject.area), 1);

  const ranked = [...candidates].sort((a, b) => {
    const ao = a.tempObject;
    const bo = b.tempObject;
    const scoreA =
      (ao.category === 'UNKNOWN' ? 0 : 30) +
      ao.matchScore * 0.65 +
      (ao.area / maxArea) * 35;
    const scoreB =
      (bo.category === 'UNKNOWN' ? 0 : 30) +
      bo.matchScore * 0.65 +
      (bo.area / maxArea) * 35;
    return scoreB - scoreA;
  });

  const selected: DuplicateCheckCandidate[] = [];
  let duplicatesRemoved = 0;

  for (const cand of ranked) {
    let isDuplicate = false;
    for (const existing of selected) {
      const { iou, containment } = computeBoxIoU(
        cand.tempObject.bbox,
        existing.tempObject.bbox
      );
      if (iou === 0 && containment === 0) continue;

      const pixelOverlap = computePixelOverlap(
        cand.pixelIndices,
        existing.pixelIndices
      );

      // Disjoint watershed sub-regions share < 12% pixels and must remain separate
      if (pixelOverlap < 0.12) continue;

      if (
        iou >= iouThreshold ||
        containment >= 0.48 ||
        pixelOverlap >= 0.35
      ) {
        isDuplicate = true;
        break;
      }
    }
    if (isDuplicate) {
      duplicatesRemoved++;
    } else {
      selected.push(cand);
    }
  }

  // Assign deterministic top-to-bottom, left-to-right per-category IDs
  selected.sort((a, b) => {
    const rowDiff =
      Math.floor(a.tempObject.bbox.y / 40) - Math.floor(b.tempObject.bbox.y / 40);
    if (rowDiff !== 0) return rowDiff;
    return a.tempObject.bbox.x - b.tempObject.bbox.x;
  });

  const counters = { APPLE: 0, ORANGE: 0, UNKNOWN: 0 };
  const kept: DetectedObject[] = selected.map((item) => {
    counters[item.tempObject.category] += 1;
    const numericId = counters[item.tempObject.category];
    return {
      ...item.tempObject,
      numericId,
      id: `${item.tempObject.category} #${numericId}`,
    };
  });

  return { kept, duplicatesRemoved };
}
