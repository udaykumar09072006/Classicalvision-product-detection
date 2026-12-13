import { PipelineResult } from './types';

export function buildDetectionJson(result: PipelineResult): string {
  const payload = {
    summary: {
      total_detected: result.counts.total,
      apples: result.counts.apples,
      oranges: result.counts.oranges,
      unknowns: result.counts.unknowns,
    },
    processing_info: {
      original_dimensions: `${result.info.originalWidth}x${result.info.originalHeight}`,
      processed_dimensions: `${result.info.processedWidth}x${result.info.processedHeight}`,
      processing_time_ms: result.info.processingTimeMs,
      contours_considered: result.info.contoursConsidered,
      watershed_splits: result.info.watershedSplits,
      duplicates_removed: result.info.duplicatesRemoved,
      final_detections: result.info.finalDetections,
    },
    detections: result.detections.map((d) => ({
      id: d.id,
      category: d.category,
      bbox: d.originalBbox,
      area_px: d.originalArea,
      circularity: Number(d.circularity.toFixed(4)),
      solidity: Number(d.solidity.toFixed(4)),
      aspect_ratio: Number(d.aspectRatio.toFixed(4)),
      color_score: d.colorScore,
      shape_score: d.shapeScore,
      rule_based_match_score: d.matchScore,
      features: {
        mean_hsv_opencv: [
          Number(d.features.meanH.toFixed(1)),
          Number(d.features.meanS.toFixed(1)),
          Number(d.features.meanV.toFixed(1)),
        ],
        red_pixel_pct: Number((d.features.redPixelPct * 100).toFixed(1)),
        orange_pixel_pct: Number((d.features.orangePixelPct * 100).toFixed(1)),
        texture_std_dev: Number(d.features.textureStdDev.toFixed(2)),
      },
      watershed_split: d.wasWatershedSplit,
      decision_rule: d.decisionRule,
    })),
  };

  return JSON.stringify(payload, null, 2);
}

export function buildDetectionCsv(result: PipelineResult): string {
  const header = [
    'ID',
    'Category',
    'X',
    'Y',
    'Width',
    'Height',
    'Area_px',
    'Circularity',
    'Solidity',
    'Aspect_Ratio',
    'Color_Score',
    'Rule_Based_Match_Score',
    'Red_Pct',
    'Orange_Pct',
    'Watershed_Split',
  ].join(',');

  const rows = result.detections.map((d) =>
    [
      `"${d.id}"`,
      d.category,
      d.originalBbox.x,
      d.originalBbox.y,
      d.originalBbox.width,
      d.originalBbox.height,
      d.originalArea,
      d.circularity.toFixed(3),
      d.solidity.toFixed(3),
      d.aspectRatio.toFixed(3),
      d.colorScore,
      d.matchScore,
      (d.features.redPixelPct * 100).toFixed(1),
      (d.features.orangePixelPct * 100).toFixed(1),
      d.wasWatershedSplit ? 'true' : 'false',
    ].join(',')
  );

  return [header, ...rows].join('\n');
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
