import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PythonSourceView, ThresholdGuideView } from './components/GuideAndSourceViews';
import { InspectorView } from './components/InspectorView';
import { TestSuiteView } from './components/TestSuiteView';
import { WebcamModal } from './components/WebcamModal';
import { runDetectionPipeline } from './cv/pipeline';
import { SAMPLE_SCENARIOS } from './cv/samples';
import { DEFAULT_CONFIG, PipelineConfig, PipelineResult } from './cv/types';

type ActiveTab = 'inspector' | 'tests' | 'guide' | 'python';

function loadUrlToCanvas(url: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0);
      resolve(canvas);
    };
    img.onerror = () => reject(new Error(`Unable to load image: ${url}`));
    img.src = url;
  });
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('inspector');
  const [config, setConfig] = useState<PipelineConfig>({ ...DEFAULT_CONFIG });
  const [activeSampleId, setActiveSampleId] = useState<string | null>(SAMPLE_SCENARIOS[0].id);
  const [sourceUrl, setSourceUrl] = useState<string>(SAMPLE_SCENARIOS[0].imageUrl);
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [webcamOpen, setWebcamOpen] = useState(false);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const executeOnCanvas = useCallback(
    (canvas: HTMLCanvasElement, cfg: PipelineConfig) => {
      setIsProcessing(true);
      // Defer 1 frame so UI updates processing state cleanly
      requestAnimationFrame(() => {
        try {
          const out = runDetectionPipeline(canvas, cfg);
          setResult(out);
        } finally {
          setIsProcessing(false);
        }
      });
    },
    []
  );

  const loadSample = useCallback(
    async (sampleId: string, cfg: PipelineConfig) => {
      const found = SAMPLE_SCENARIOS.find((s) => s.id === sampleId);
      if (!found) return;
      setActiveSampleId(sampleId);
      setSourceUrl(found.imageUrl);
      try {
        const canvas = await loadUrlToCanvas(found.imageUrl);
        sourceCanvasRef.current = canvas;
        executeOnCanvas(canvas, cfg);
      } catch (err) {
        console.error(err);
      }
    },
    [executeOnCanvas]
  );

  useEffect(() => {
    loadSample(SAMPLE_SCENARIOS[0].id, DEFAULT_CONFIG);
  }, [loadSample]);

  const handleUploadFile = (file: File) => {
    const objectUrl = URL.createObjectURL(file);
    setActiveSampleId(null);
    setSourceUrl(objectUrl);
    loadUrlToCanvas(objectUrl)
      .then((canvas) => {
        sourceCanvasRef.current = canvas;
        executeOnCanvas(canvas, config);
      })
      .catch((err) => console.error(err));
  };

  const handleCaptureWebcam = (canvas: HTMLCanvasElement) => {
    const url = canvas.toDataURL('image/png');
    setActiveSampleId(null);
    setSourceUrl(url);
    sourceCanvasRef.current = canvas;
    executeOnCanvas(canvas, config);
  };

  const handleProcessCurrent = () => {
    if (sourceCanvasRef.current) {
      executeOnCanvas(sourceCanvasRef.current, config);
    }
  };

  const handleOpenScenarioInInspector = (sampleId: string) => {
    setActiveTab('inspector');
    loadSample(sampleId, config);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Three-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#inspector"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('inspector');
            }}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            ClassicalVision
          </a>

          <nav className="flex items-center gap-6 overflow-x-auto text-sm font-medium">
            {(
              [
                ['inspector', 'Inspector'],
                ['tests', 'Test Suite'],
                ['guide', 'Threshold Guide'],
                ['python', 'Python Source'],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`py-4 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === tab
                    ? 'border-sky-600 text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="hidden sm:flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('inspector');
                handleProcessCurrent();
              }}
              disabled={isProcessing}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Process Image
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'inspector' && (
          <InspectorView
            sourceUrl={sourceUrl}
            activeSampleId={activeSampleId}
            result={result}
            config={config}
            isProcessing={isProcessing}
            onConfigChange={setConfig}
            onSelectSample={(id) => loadSample(id, config)}
            onUploadFile={handleUploadFile}
            onOpenWebcam={() => setWebcamOpen(true)}
            onProcess={handleProcessCurrent}
          />
        )}

        {activeTab === 'tests' && (
          <TestSuiteView onInspectScenario={handleOpenScenarioInInspector} />
        )}

        {activeTab === 'guide' && <ThresholdGuideView />}

        {activeTab === 'python' && <PythonSourceView />}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>ClassicalVision · Training-Free Classical Computer Vision Prototype</span>
          <span>Zero Neural Networks · Deterministic HSV, Morphology, Contours & Watershed</span>
        </div>
      </footer>

      <WebcamModal
        open={webcamOpen}
        onClose={() => setWebcamOpen(false)}
        onCapture={handleCaptureWebcam}
      />
    </div>
  );
}
