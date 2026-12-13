import React, { useRef, useState } from 'react';
import {
  Camera,
  Download,
  FileJson,
  FileSpreadsheet,
  Image as ImageIcon,
  Play,
  Upload,
} from 'lucide-react';
import {
  buildDetectionCsv,
  buildDetectionJson,
  triggerDataUrlDownload,
  triggerFileDownload,
} from '../cv/export';
import { SAMPLE_SCENARIOS } from '../cv/samples';
import { DetectedObject, PipelineConfig, PipelineResult } from '../cv/types';
import { ParameterSidebar } from './ParameterSidebar';

interface InspectorViewProps {
  sourceUrl: string;
  activeSampleId: string | null;
  result: PipelineResult | null;
  config: PipelineConfig;
  isProcessing: boolean;
  onConfigChange: (next: PipelineConfig) => void;
  onSelectSample: (sampleId: string) => void;
  onUploadFile: (file: File) => void;
  onOpenWebcam: () => void;
  onProcess: () => void;
}

type StageView =
  | 'compare'
  | 'annotated'
  | 'redMask'
  | 'orangeMask'
  | 'morphology'
  | 'watershed';

export function InspectorView({
  sourceUrl,
  activeSampleId,
  result,
  config,
  isProcessing,
  onConfigChange,
  onSelectSample,
  onUploadFile,
  onOpenWebcam,
  onProcess,
}: InspectorViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [stageView, setStageView] = useState<StageView>('compare');
  const [selectedDetId, setSelectedDetId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const selectedDet: DetectedObject | undefined = result?.detections.find(
    (d) => d.id === selectedDetId
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && /^image\/(jpeg|jpg|png)$/i.test(file.type)) {
      onUploadFile(file);
    }
  };

  const handleDownloadPng = () => {
    if (!result) return;
    triggerDataUrlDownload(
      result.diagnostics.annotatedUrl,
      'classicalvision_annotated.png'
    );
  };

  const handleDownloadJson = () => {
    if (!result) return;
    triggerFileDownload(
      buildDetectionJson(result),
      'classicalvision_detections.json',
      'application/json'
    );
  };

  const handleDownloadCsv = () => {
    if (!result) return;
    triggerFileDownload(
      buildDetectionCsv(result),
      'classicalvision_summary.csv',
      'text/csv'
    );
  };

  const stageImageMap: Record<Exclude<StageView, 'compare'>, string> = {
    annotated: result?.diagnostics.annotatedUrl || '',
    redMask: result?.diagnostics.redMaskUrl || '',
    orangeMask: result?.diagnostics.orangeMaskUrl || '',
    morphology: result?.diagnostics.morphologyUrl || '',
    watershed: result?.diagnostics.watershedUrl || '',
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Subtitle */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            ClassicalVision – Training-Free Product Detection
          </h1>
          <p className="text-sm sm:text-base text-slate-600">
            Lightweight product identification using traditional computer vision.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload JPG / PNG
          </button>
          <button
            type="button"
            onClick={onOpenWebcam}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Camera className="w-3.5 h-3.5" />
            Webcam Capture
          </button>
          <button
            type="button"
            onClick={onProcess}
            disabled={!sourceUrl || isProcessing}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:bg-slate-300 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            {isProcessing ? 'Processing...' : 'Process Image'}
          </button>
        </div>
      </div>

      {/* Input Dropzone & Sample Presets Strip */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`bg-white border rounded-md px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-colors ${
          isDragging ? 'border-sky-500 bg-sky-50/40' : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="font-medium text-slate-900">Factory Test Samples:</span>
          {SAMPLE_SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectSample(s.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeSampleId === s.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {s.title}
            </button>
          ))}
        </div>
        <div className="text-xs text-slate-500">
          Drop a JPG/PNG image here or choose a sample scene above
        </div>
      </div>

      {/* Statistics Cards Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="text-xs font-medium text-slate-500">Total Detected Objects</div>
          <div className="mt-1.5 text-3xl font-mono-tabular font-bold text-slate-900">
            {result ? result.counts.total : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Unique physical instances
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <span className="w-2.5 h-2.5 bg-red-600 rounded-xs inline-block" aria-hidden="true" />
            <span>Total Apples</span>
          </div>
          <div className="mt-1.5 text-3xl font-mono-tabular font-bold text-red-700">
            {result ? result.counts.apples : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Red bounding box · APPLE #N
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <span className="w-2.5 h-2.5 bg-orange-600 rounded-xs inline-block" aria-hidden="true" />
            <span>Total Oranges</span>
          </div>
          <div className="mt-1.5 text-3xl font-mono-tabular font-bold text-orange-700">
            {result ? result.counts.oranges : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Orange bounding box · ORANGE #N
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <span className="w-2.5 h-2.5 bg-yellow-500 rounded-xs inline-block" aria-hidden="true" />
            <span>Unknown Objects</span>
          </div>
          <div className="mt-1.5 text-3xl font-mono-tabular font-bold text-amber-700">
            {result ? result.counts.unknowns : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Yellow bounding box · UNKNOWN #N
          </div>
        </div>
      </div>

      {/* Main Split Console: Left Parameter Column + Right Inspection Stage */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        <ParameterSidebar
          config={config}
          onChange={onConfigChange}
          onProcess={onProcess}
          isProcessing={isProcessing}
        />

        <div className="flex-1 min-w-0 w-full space-y-6">
          {/* Viewport Stage */}
          <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-md">
                {(
                  [
                    ['compare', 'Side-by-Side'],
                    ['annotated', 'Annotated Output'],
                    ['redMask', 'Red Mask'],
                    ['orangeMask', 'Orange Mask'],
                    ['morphology', 'Morphology'],
                    ['watershed', 'Distance & Watershed'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStageView(key)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      stageView === key
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  disabled={!result}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  PNG
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  disabled={!result}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  JSON
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  disabled={!result}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  CSV
                </button>
              </div>
            </div>

            <div className="p-4 bg-slate-50">
              {!sourceUrl ? (
                <div className="h-80 flex flex-col items-center justify-center text-slate-500 text-sm">
                  <Download className="w-6 h-6 mb-2 text-slate-400" />
                  Select a sample scene or upload a JPG/PNG image to inspect.
                </div>
              ) : stageView === 'compare' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span className="font-medium text-slate-900">Original Input</span>
                      {result && (
                        <span className="font-mono-tabular">
                          {result.info.originalWidth} × {result.info.originalHeight} px
                        </span>
                      )}
                    </div>
                    <div className="bg-slate-900 border border-slate-200 rounded overflow-hidden aspect-4/3 flex items-center justify-center">
                      <img
                        src={sourceUrl}
                        alt="Original input produce frame"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span className="font-medium text-slate-900">
                        Detected & Annotated Output
                      </span>
                      {result && (
                        <span className="font-mono-tabular text-sky-700 font-medium">
                          {result.info.processingTimeMs.toFixed(1)} ms
                        </span>
                      )}
                    </div>
                    <div className="bg-slate-900 border border-slate-200 rounded overflow-hidden aspect-4/3 flex items-center justify-center">
                      {result ? (
                        <img
                          src={result.diagnostics.annotatedUrl}
                          alt="Annotated classical computer vision detections"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-xs text-slate-300 font-mono">
                          Click Process Image to run detector
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="font-medium text-slate-900">
                      {stageView === 'annotated' && 'Annotated Detections (Full Resolution)'}
                      {stageView === 'redMask' && 'Step 2/3: Cleaned Dual-Range Red HSV Mask'}
                      {stageView === 'orangeMask' && 'Step 2/3: Cleaned Orange HSV Mask'}
                      {stageView === 'morphology' && 'Step 3: Combined Morphological Foreground'}
                      {stageView === 'watershed' &&
                        'Step 5: Euclidean Distance Transform & Peak Markers'}
                    </span>
                    {result && (
                      <span className="font-mono-tabular">
                        Working resolution {result.info.processedWidth} ×{' '}
                        {result.info.processedHeight} px
                      </span>
                    )}
                  </div>
                  <div className="bg-slate-950 border border-slate-200 rounded overflow-hidden max-h-[540px] flex items-center justify-center">
                    {result ? (
                      <img
                        src={stageImageMap[stageView]}
                        alt={`Pipeline stage ${stageView}`}
                        referrerPolicy="no-referrer"
                        className="max-h-[540px] w-auto object-contain"
                      />
                    ) : (
                      <div className="h-80 flex items-center text-xs text-slate-400">
                        Run detection to view intermediate stage masks.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Processing Information Strip */}
            {result && (
              <div className="px-4 py-3 border-t border-slate-200 bg-white grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 text-xs">
                <div>
                  <div className="text-slate-500">Image Dimensions</div>
                  <div className="mt-0.5 font-mono-tabular font-semibold text-slate-900">
                    {result.info.originalWidth} × {result.info.originalHeight} px
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Processing Time</div>
                  <div className="mt-0.5 font-mono-tabular font-semibold text-slate-900">
                    {result.info.processingTimeMs.toFixed(1)} ms
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Contours Considered</div>
                  <div className="mt-0.5 font-mono-tabular font-semibold text-slate-900">
                    {result.info.contoursConsidered}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Watershed Splits</div>
                  <div className="mt-0.5 font-mono-tabular font-semibold text-slate-900">
                    {result.info.watershedSplits}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Final Detections</div>
                  <div className="mt-0.5 font-mono-tabular font-semibold text-slate-900">
                    {result.info.finalDetections} ({result.info.duplicatesRemoved} dupes removed)
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Detection Details Table */}
          <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Detection Details Table</h2>
              <span className="text-xs text-slate-500">
                Match Score is a transparent rule-based heuristic (0–100), not an ML probability
              </span>
            </div>

            {!result || result.detections.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                {result
                  ? 'No objects matched the current HSV and shape thresholds. Try adjusting the sliders on the left.'
                  : 'Run detection to inspect object measurements.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                      <th className="py-2.5 px-4">ID</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4 text-right">Area (px)</th>
                      <th className="py-2.5 px-4 text-right">Circularity</th>
                      <th className="py-2.5 px-4 text-right">Solidity</th>
                      <th className="py-2.5 px-4 text-right">Color Score</th>
                      <th className="py-2.5 px-4 text-right">Match Score</th>
                      <th className="py-2.5 px-4 text-right">BBox (x, y, w, h)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {result.detections.map((det) => {
                      const isSelected = selectedDetId === det.id;
                      const dotColor =
                        det.category === 'APPLE'
                          ? 'bg-red-600'
                          : det.category === 'ORANGE'
                          ? 'bg-orange-600'
                          : 'bg-yellow-500';
                      return (
                        <tr
                          key={det.id}
                          onClick={() => setSelectedDetId(isSelected ? null : det.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-2.5 px-4 font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                            {det.id}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-2 text-slate-800 font-medium">
                              <span className={`w-2 h-2 rounded-xs ${dotColor}`} aria-hidden="true" />
                              {det.category}
                              {det.wasWatershedSplit && (
                                <span className="text-slate-400 font-normal">· split</span>
                              )}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-700">
                            {det.originalArea.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-700">
                            {det.circularity.toFixed(3)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-700">
                            {det.solidity.toFixed(3)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-700">
                            {det.colorScore}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-slate-900">
                            {det.matchScore} / 100
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-500 whitespace-nowrap">
                            {det.originalBbox.x}, {det.originalBbox.y}, {det.originalBbox.width},{' '}
                            {det.originalBbox.height}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {selectedDet && (
              <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 text-xs flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-900">
                    {selectedDet.id} Feature Breakdown
                  </div>
                  <div className="text-slate-600">{selectedDet.decisionRule}</div>
                </div>
                <div className="flex flex-wrap items-center gap-4 font-mono-tabular text-slate-700">
                  <span>
                    Mean HSV: ({selectedDet.features.meanH.toFixed(0)},{' '}
                    {selectedDet.features.meanS.toFixed(0)},{' '}
                    {selectedDet.features.meanV.toFixed(0)})
                  </span>
                  <span>Red: {(selectedDet.features.redPixelPct * 100).toFixed(1)}%</span>
                  <span>Orange: {(selectedDet.features.orangePixelPct * 100).toFixed(1)}%</span>
                  <span>Texture σ: {selectedDet.features.textureStdDev.toFixed(1)}</span>
                  <span>Aspect: {selectedDet.aspectRatio.toFixed(2)}</span>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
