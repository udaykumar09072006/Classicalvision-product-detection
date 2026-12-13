import { PreprocessedFrame } from './preprocessing';
import { ContourCandidate, PipelineConfig, RegionFeatures } from './types';

/**
 * Step 6a: Handcrafted Feature Extraction for a Candidate Region
 * Computes circular mean Hue, mean S/V, % red pixels, % orange pixels,
 * specular highlight ratio, and local intensity variation (texture std-dev).
 */
export function extractRegionFeatures(
  candidate: ContourCandidate,
  frame: PreprocessedFrame,
  config: PipelineConfig
): RegionFeatures {
  const { h, s, v, gray, width, height } = frame;
  const pixels = candidate.pixelIndices;
  const count = pixels.length;

  let sinSum = 0;
  let cosSum = 0;
  let sumS = 0;
  let sumV = 0;
  let redCount = 0;
  let orangeCount = 0;
  let specularCount = 0;

  let gradSum = 0;
  let gradSqSum = 0;
  let gradSamples = 0;

  for (let i = 0; i < count; i++) {
    const idx = pixels[i];
    const hue = h[idx];
    const sat = s[idx];
    const val = v[idx];

    // Circular mean for Hue in OpenCV [0..179] mapped to radians [0..2pi]
    const angle = (hue / 180) * Math.PI * 2;
    sinSum += Math.sin(angle);
    cosSum += Math.cos(angle);

    sumS += sat;
    sumV += val;

    const isRed =
      (hue <= config.redHueLowMax || hue >= config.redHueHighMin) &&
      sat >= config.redSatMin * 0.85 &&
      val >= config.redValMin;
    if (isRed) redCount++;

    const isOrange =
      hue >= config.orangeHueMin &&
      hue <= config.orangeHueMax &&
      sat >= config.orangeSatMin * 0.85 &&
      val >= config.orangeValMin;
    if (isOrange) orangeCount++;

    if (val > 215 && sat < 65) {
      specularCount++;
    }

    // Local intensity variation (Laplacian / neighbor contrast) on interior pixels
    const x = idx % width;
    const y = (idx - x) / width;
    if (x > 1 && x < width - 2 && y > 1 && y < height - 2) {
      const center = gray[idx];
      const lap = Math.abs(
        4 * center - gray[idx - 1] - gray[idx + 1] - gray[idx - width] - gray[idx + width]
      );
      gradSum += lap;
      gradSqSum += lap * lap;
      gradSamples++;
    }
  }

  let meanAngle = Math.atan2(sinSum / count, cosSum / count);
  if (meanAngle < 0) meanAngle += Math.PI * 2;
  const meanH = (meanAngle / (Math.PI * 2)) * 180;

  const meanGrad = gradSamples > 0 ? gradSum / gradSamples : 0;
  const variance = gradSamples > 0 ? Math.max(0, gradSqSum / gradSamples - meanGrad * meanGrad) : 0;
  const textureStdDev = Math.sqrt(variance);

  return {
    meanH,
    meanS: sumS / count,
    meanV: sumV / count,
    redPixelPct: redCount / count,
    orangePixelPct: orangeCount / count,
    textureStdDev,
    specularPct: specularCount / count,
  };
}
