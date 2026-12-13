export type DetectionCategory = 'APPLE' | 'ORANGE' | 'UNKNOWN';

export interface PipelineConfig {
  // Step 1: Preprocessing
  maxDimension: number;
  blurKernelSize: 3 | 5 | 7;
  normalizeContrast: boolean;

  // Step 2: HSV Color Segmentation (OpenCV scale: H 0-179, S 0-255, V 0-255)
  redHueLowMax: number;
  redHueHighMin: number;
  redSatMin: number;
  redValMin: number;

  orangeHueMin: number;
  orangeHueMax: number;
  orangeSatMin: number;
  orangeValMin: number;

  // Non-target foreground detection for UNKNOWN objects
  detectUnknowns: boolean;
  unknownSatMin: number;
  unknownBgDiffMin: number;

  // Step 3: Morphological Processing
  morphOpenRadius: number;
  morphCloseRadius: number;
  extraDilatePasses: number;
  extraErodePasses: number;

  // Step 4: Contour Filtering
  minAreaRatio: number; // fraction of total image area (e.g. 0.004)
  maxAreaRatio: number; // fraction of total image area (e.g. 0.35)
  minCircularity: number;
  minSolidity: number;
  maxAspectRatio: number;

  // Step 5: Watershed Touching Object Separation
  enableWatershed: boolean;
  watershedPeakRatio: number; // fraction of component max distance (e.g. 0.52)
  watershedMinPeakDistRatio: number; // fraction of min(W,H) or estimated radius
  watershedSaddleRatio: number; // valley depth ratio to confirm distinct touching objects

  // Step 6: Rule-Based Classification
  minColorPctForClass: number; // e.g. 0.32 (32% of mask pixels)
  minMatchScore: number; // e.g. 48 out of 100

  // Step 7: Duplicate Suppression
  iouThreshold: number;
}

export const DEFAULT_CONFIG: PipelineConfig = {
  maxDimension: 720,
  blurKernelSize: 5,
  normalizeContrast: true,

  redHueLowMax: 9,
  redHueHighMin: 162,
  redSatMin: 82,
  redValMin: 45,

  orangeHueMin: 11,
  orangeHueMax: 22,
  orangeSatMin: 120,
  orangeValMin: 100,

  detectUnknowns: true,
  unknownSatMin: 100,
  unknownBgDiffMin: 46,

  morphOpenRadius: 3,
  morphCloseRadius: 6,
  extraDilatePasses: 0,
  extraErodePasses: 0,

  minAreaRatio: 0.0055,
  maxAreaRatio: 0.35,
  minCircularity: 0.38,
  minSolidity: 0.68,
  maxAspectRatio: 2.25,

  enableWatershed: true,
  watershedPeakRatio: 0.48,
  watershedMinPeakDistRatio: 0.72,
  watershedSaddleRatio: 0.87,

  minColorPctForClass: 0.3,
  minMatchScore: 48,

  iouThreshold: 0.32,
};

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ContourCandidate {
  sourceMask: 'RED' | 'ORANGE' | 'UNKNOWN';
  bbox: BoundingBox;
  area: number;
  perimeter: number;
  circularity: number;
  aspectRatio: number;
  solidity: number;
  hullArea: number;
  pixelIndices: Int32Array;
  contourPoints: Array<{ x: number; y: number }>;
  wasWatershedSplit: boolean;
}

export interface RegionFeatures {
  meanH: number;
  meanS: number;
  meanV: number;
  redPixelPct: number;
  orangePixelPct: number;
  textureStdDev: number;
  specularPct: number;
}

export interface DetectedObject {
  id: string;
  numericId: number;
  category: DetectionCategory;
  bbox: BoundingBox;
  originalBbox: BoundingBox;
  area: number;
  originalArea: number;
  perimeter: number;
  circularity: number;
  aspectRatio: number;
  solidity: number;
  features: RegionFeatures;
  colorScore: number;
  shapeScore: number;
  matchScore: number;
  decisionRule: string;
  wasWatershedSplit: boolean;
  sourceMask: 'RED' | 'ORANGE' | 'UNKNOWN';
}

export interface ProcessingInfo {
  originalWidth: number;
  originalHeight: number;
  processedWidth: number;
  processedHeight: number;
  scaleFactor: number;
  processingTimeMs: number;
  contoursConsidered: number;
  watershedSplits: number;
  duplicatesRemoved: number;
  finalDetections: number;
}

export interface PipelineDiagnostics {
  preprocessedUrl: string;
  redMaskUrl: string;
  orangeMaskUrl: string;
  unknownMaskUrl: string;
  morphologyUrl: string;
  watershedUrl: string;
  annotatedUrl: string;
}

export interface PipelineResult {
  detections: DetectedObject[];
  counts: {
    total: number;
    apples: number;
    oranges: number;
    unknowns: number;
  };
  info: ProcessingInfo;
  diagnostics: PipelineDiagnostics;
  config: PipelineConfig;
}
