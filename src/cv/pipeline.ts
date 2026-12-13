import {
  renderAnnotatedImage,
  renderBinaryMaskToDataUrl,
  renderCombinedMorphologyUrl,
  renderRgbaToDataUrl,
} from './annotations';
import { classifyCandidate } from './classification';
import { extractContoursAndSplit } from './contours';
import { suppressDuplicateDetections } from './duplicateRemoval';
import { extractRegionFeatures } from './features';
import { cleanMaskMorphology, dilateMask } from './morphology';
import { preprocessImage } from './preprocessing';
import { segmentColors } from './segmentation';
import {
  ContourCandidate,
  DetectedObject,
  PipelineConfig,
  PipelineResult,
} from './types';

/**
 * Runs the complete 7-step ClassicalVision pipeline on an HTMLCanvasElement.
 * Pure deterministic pixel & geometry operations—zero neural networks or external APIs.
 */
export function runDetectionPipeline(
  sourceCanvas: HTMLCanvasElement,
  config: PipelineConfig
): PipelineResult {
  const t0 = performance.now();

  // Step 1: Preprocessing (resize, optional contrast stretch, Gaussian blur, RGB -> HSV)
  const frame = preprocessImage(sourceCanvas, config);
  const { width, height, scaleFactor } = frame;

  // Step 2: Color-Based HSV Segmentation
  const { redMask, orangeMask, unknownMask } = segmentColors(frame, config);

  // Step 3: Morphological Processing (kept separate per class)
  const cleanRed = cleanMaskMorphology(redMask, width, height, config);
  const cleanOrange = cleanMaskMorphology(orangeMask, width, height, config);

  // Exclude dilated red/orange regions from unknownMask so fruit rims never create ghost unknowns
  let cleanUnknown: Uint8Array;
  if (config.detectUnknowns) {
    const targetUnion = new Uint8Array(unknownMask.length);
    for (let i = 0; i < targetUnion.length; i++) {
      if (cleanRed[i] > 0 || cleanOrange[i] > 0) targetUnion[i] = 255;
    }
    const excluded = dilateMask(targetUnion, width, height, 3);
    const suppressedUnknown = new Uint8Array(unknownMask.length);
    for (let i = 0; i < suppressedUnknown.length; i++) {
      suppressedUnknown[i] = excluded[i] === 0 ? unknownMask[i] : 0;
    }
    cleanUnknown = cleanMaskMorphology(suppressedUnknown, width, height, config);
  } else {
    cleanUnknown = new Uint8Array(unknownMask.length);
  }

  // Step 4 & Step 5: Contour Detection + Conditional Watershed Touching Separation
  const watershedPreviewData = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    watershedPreviewData[idx] = 15;
    watershedPreviewData[idx + 1] = 23;
    watershedPreviewData[idx + 2] = 42;
    watershedPreviewData[idx + 3] = 255;
  }

  const redExtraction = extractContoursAndSplit(
    cleanRed,
    width,
    height,
    'RED',
    config,
    watershedPreviewData
  );
  const orangeExtraction = extractContoursAndSplit(
    cleanOrange,
    width,
    height,
    'ORANGE',
    config,
    watershedPreviewData
  );
  const unknownExtraction = config.detectUnknowns
    ? extractContoursAndSplit(
        cleanUnknown,
        width,
        height,
        'UNKNOWN',
        config,
        watershedPreviewData
      )
    : {
        candidates: [] as ContourCandidate[],
        contoursConsidered: 0,
        watershedSplits: 0,
        watershedPreviewData,
      };

  const allCandidates: ContourCandidate[] = [
    ...redExtraction.candidates,
    ...orangeExtraction.candidates,
    ...unknownExtraction.candidates,
  ];

  // Step 6: Handcrafted Feature Extraction & Transparent Rule-Based Classification
  const invScale = 1 / scaleFactor;
  const invAreaScale = invScale * invScale;

  const classified = allCandidates
    .map((cand) => {
      const features = extractRegionFeatures(cand, frame, config);
      const cls = classifyCandidate(cand, features, config);

      const originalBbox = {
        x: Math.round(cand.bbox.x * invScale),
        y: Math.round(cand.bbox.y * invScale),
        width: Math.round(cand.bbox.width * invScale),
        height: Math.round(cand.bbox.height * invScale),
      };

      return {
        pixelIndices: cand.pixelIndices,
        tempObject: {
          category: cls.category,
          bbox: cand.bbox,
          originalBbox,
          area: cand.area,
          originalArea: Math.round(cand.area * invAreaScale),
          perimeter: cand.perimeter,
          circularity: cand.circularity,
          aspectRatio: cand.aspectRatio,
          solidity: cand.solidity,
          features,
          colorScore: cls.colorScore,
          shapeScore: cls.shapeScore,
          matchScore: cls.matchScore,
          decisionRule: cls.decisionRule,
          wasWatershedSplit: cand.wasWatershedSplit,
          sourceMask: cand.sourceMask,
        },
      };
    })
    // Reject faint low-saturation cast shadows or low-confidence artifacts
    .filter(
      (item) =>
        item.tempObject.category !== 'UNKNOWN' ||
        (item.tempObject.features.meanS >= 48 &&
          item.tempObject.matchScore >= Math.max(42, config.minMatchScore - 4))
    );

  // Step 7: IoU + Pixel-Overlap Duplicate Suppression
  const { kept, duplicatesRemoved } = suppressDuplicateDetections(
    classified,
    config.iouThreshold
  );

  const t1 = performance.now();

  // Visualization & Diagnostic Renders
  const annotatedUrl = renderAnnotatedImage(sourceCanvas, kept);
  const preprocessedUrl = renderRgbaToDataUrl(frame.blurredRgba, width, height);
  const redMaskUrl = renderBinaryMaskToDataUrl(cleanRed, width, height, [239, 68, 68]);
  const orangeMaskUrl = renderBinaryMaskToDataUrl(cleanOrange, width, height, [249, 115, 22]);
  const unknownMaskUrl = renderBinaryMaskToDataUrl(cleanUnknown, width, height, [234, 179, 8]);
  const morphologyUrl = renderCombinedMorphologyUrl(
    cleanRed,
    cleanOrange,
    cleanUnknown,
    width,
    height
  );
  const watershedUrl = renderRgbaToDataUrl(watershedPreviewData, width, height);

  const apples = kept.filter((d) => d.category === 'APPLE').length;
  const oranges = kept.filter((d) => d.category === 'ORANGE').length;
  const unknowns = kept.filter((d) => d.category === 'UNKNOWN').length;

  return {
    detections: kept,
    counts: {
      total: kept.length,
      apples,
      oranges,
      unknowns,
    },
    info: {
      originalWidth: frame.originalWidth,
      originalHeight: frame.originalHeight,
      processedWidth: width,
      processedHeight: height,
      scaleFactor,
      processingTimeMs: Math.round((t1 - t0) * 10) / 10,
      contoursConsidered:
        redExtraction.contoursConsidered +
        orangeExtraction.contoursConsidered +
        unknownExtraction.contoursConsidered,
      watershedSplits:
        redExtraction.watershedSplits +
        orangeExtraction.watershedSplits +
        unknownExtraction.watershedSplits,
      duplicatesRemoved,
      finalDetections: kept.length,
    },
    diagnostics: {
      preprocessedUrl,
      redMaskUrl,
      orangeMaskUrl,
      unknownMaskUrl,
      morphologyUrl,
      watershedUrl,
      annotatedUrl,
    },
    config: { ...config },
  };
}
