import {
  ContourCandidate,
  DetectionCategory,
  PipelineConfig,
  RegionFeatures,
} from './types';

export interface ClassificationOutput {
  category: DetectionCategory;
  colorScore: number;
  shapeScore: number;
  matchScore: number; // Rule-based match score (0..100), not an ML probability
  decisionRule: string;
}

/**
 * Step 6b: Transparent Rule-Based Classification System
 * Evaluates color distribution + geometric plausibility (circularity, solidity, aspect ratio).
 * Never forces uncertain objects into Apple or Orange; labels them UNKNOWN.
 */
export function classifyCandidate(
  candidate: ContourCandidate,
  features: RegionFeatures,
  config: PipelineConfig
): ClassificationOutput {
  // 1. Geometric / Shape Plausibility Score (0..100)
  // Apples & oranges are roughly compact round/ovoid objects:
  // circularity ~ 0.65..0.95, solidity ~ 0.85..0.99, aspectRatio ~ 1.0..1.35
  const circNorm = clamp01((candidate.circularity - 0.35) / 0.55);
  const solNorm = clamp01((candidate.solidity - 0.65) / 0.32);
  const aspectNorm = clamp01(1 - Math.max(0, candidate.aspectRatio - 1.1) / 1.1);
  const shapeScore = Math.round((circNorm * 0.4 + solNorm * 0.4 + aspectNorm * 0.2) * 100);

  const shapePlausible =
    candidate.circularity >= config.minCircularity &&
    candidate.solidity >= config.minSolidity &&
    candidate.aspectRatio <= config.maxAspectRatio;

  // 2. Red Apple Rule Score
  const redHueDist = circularHueDistance(features.meanH, 0, 180);
  const redHueAffinity = clamp01(1 - Math.max(0, redHueDist - 6) / 18);
  const redSatFactor = clamp01((features.meanS - 50) / 130);
  const redDominance = clamp01(features.redPixelPct / 0.72);
  const redColorScore = Math.round(
    (redDominance * 0.58 + redHueAffinity * 0.27 + redSatFactor * 0.15) * 100
  );

  // 3. Orange Rule Score
  const orangeHueCenter = (config.orangeHueMin + config.orangeHueMax) * 0.5;
  const orangeHueDist = Math.abs(features.meanH - orangeHueCenter);
  const orangeHueAffinity = clamp01(1 - Math.max(0, orangeHueDist - 4) / 12);
  const orangeSatFactor = clamp01((features.meanS - 65) / 135);
  const orangeDominance = clamp01(features.orangePixelPct / 0.78);
  const orangeColorScore = Math.round(
    (orangeDominance * 0.58 + orangeHueAffinity * 0.27 + orangeSatFactor * 0.15) * 100
  );

  // 4. Transparent IF / ELSE IF / ELSE Decision Logic
  const minPct = config.minColorPctForClass;

  const appleEligible =
    shapePlausible &&
    features.redPixelPct >= minPct &&
    features.redPixelPct > features.orangePixelPct * 1.15 &&
    redColorScore >= 42;

  const orangeEligible =
    shapePlausible &&
    features.orangePixelPct >= minPct &&
    features.orangePixelPct > features.redPixelPct * 1.15 &&
    orangeColorScore >= 42;

  if (appleEligible && (!orangeEligible || redColorScore >= orangeColorScore)) {
    const matchScore = Math.round(redColorScore * 0.68 + shapeScore * 0.32);
    if (matchScore >= config.minMatchScore) {
      return {
        category: 'APPLE',
        colorScore: redColorScore,
        shapeScore,
        matchScore,
        decisionRule: `Red pixels ${(features.redPixelPct * 100).toFixed(0)}% >= ${(minPct * 100).toFixed(0)}%, circularity ${candidate.circularity.toFixed(2)}, solidity ${candidate.solidity.toFixed(2)}`,
      };
    }
  }

  if (orangeEligible) {
    const matchScore = Math.round(orangeColorScore * 0.68 + shapeScore * 0.32);
    if (matchScore >= config.minMatchScore) {
      return {
        category: 'ORANGE',
        colorScore: orangeColorScore,
        shapeScore,
        matchScore,
        decisionRule: `Orange pixels ${(features.orangePixelPct * 100).toFixed(0)}% >= ${(minPct * 100).toFixed(0)}%, circularity ${candidate.circularity.toFixed(2)}, solidity ${candidate.solidity.toFixed(2)}`,
      };
    }
  }

  // Otherwise classify as UNKNOWN (non-target product or ambiguous object)
  const dominantColorScore = Math.max(redColorScore, orangeColorScore);
  const unknownConfidence = Math.round(
    shapeScore * 0.55 + clamp01(features.meanS / 160) * 45
  );

  return {
    category: 'UNKNOWN',
    colorScore: dominantColorScore,
    shapeScore,
    matchScore: unknownConfidence,
    decisionRule: `Non-target color profile (Red ${(features.redPixelPct * 100).toFixed(0)}%, Orange ${(features.orangePixelPct * 100).toFixed(0)}%, Mean H ${features.meanH.toFixed(0)})`,
  };
}

function circularHueDistance(h1: number, h2: number, period: number): number {
  const d = Math.abs(h1 - h2);
  return Math.min(d, period - d);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
