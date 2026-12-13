import React, { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { runDetectionPipeline } from '../cv/pipeline';
import { SAMPLE_SCENARIOS, SampleScenario } from '../cv/samples';
import { DEFAULT_CONFIG, PipelineResult } from '../cv/types';

interface TestRunEntry {
  scenario: SampleScenario;
  result: PipelineResult | null;
  error?: string;
}

function loadImageToCanvas(url: string): Promise<HTMLCanvasElement> {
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
    img.onerror = () => reject(new Error(`Failed to load ${url}`));
    img.src = url;
  });
}

export function TestSuiteView({
  onInspectScenario,
}: {
  onInspectScenario: (sampleId: string) => void;
}) {
  const [runs, setRuns] = useState<TestRunEntry[]>([]);
  const [running, setRunning] = useState(false);

  const executeAllTests = async () => {
    setRunning(true);
    const results: TestRunEntry[] = [];
    for (const scenario of SAMPLE_SCENARIOS) {
      try {
        const canvas = await loadImageToCanvas(scenario.imageUrl);
        const result = runDetectionPipeline(canvas, DEFAULT_CONFIG);
        results.push({ scenario, result });
      } catch (err) {
        results.push({
          scenario,
          result: null,
          error: err instanceof Error ? err.message : 'Test failed',
        });
      }
    }
    setRuns(results);
    setRunning(false);
  };

  useEffect(() => {
    executeAllTests();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Validation Suite & Accuracy Audit
          </h1>
          <p className="text-sm text-slate-600">
            Live execution of the classical pipeline across separated, touching, mixed-unknown, and
            shadowed scenes. Expected vs detected counts are measured in real time.
          </p>
        </div>

        <button
          type="button"
          onClick={executeAllTests}
          disabled={running}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-md cursor-pointer whitespace-nowrap shrink-0"
        >
          <Play className="w-3.5 h-3.5" />
          {running ? 'Running Suite...' : 'Re-Run All Scenarios'}
        </button>
      </div>

      {runs.length === 0 && running ? (
        <div className="bg-white border border-slate-200 rounded-md p-8 text-center text-sm text-slate-500">
          Running classical CV pipeline on all 4 test scenarios...
        </div>
      ) : (
        <div className="space-y-6">
          {runs.map(({ scenario, result, error }) => {
            const expTotal =
              scenario.expected.apples +
              scenario.expected.oranges +
              scenario.expected.unknowns;
            const appleDelta = result ? result.counts.apples - scenario.expected.apples : 0;
            const orangeDelta = result ? result.counts.oranges - scenario.expected.oranges : 0;
            const unknownDelta = result ? result.counts.unknowns - scenario.expected.unknowns : 0;
            const exactMatch =
              result !== null &&
              appleDelta === 0 &&
              orangeDelta === 0 &&
              unknownDelta === 0;

            return (
              <article
                key={scenario.id}
                className="bg-white border border-slate-200 rounded-md overflow-hidden"
              >
                <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">{scenario.title}</h2>
                    <p className="text-xs text-slate-500">{scenario.scenario}</p>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    {result && (
                      <span
                        className={`font-mono-tabular font-semibold ${
                          exactMatch ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {exactMatch
                          ? '● Exact Count Match'
                          : `▲ Delta (${appleDelta >= 0 ? `+${appleDelta}` : appleDelta} A, ${
                              orangeDelta >= 0 ? `+${orangeDelta}` : orangeDelta
                            } O, ${unknownDelta >= 0 ? `+${unknownDelta}` : unknownDelta} U)`}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onInspectScenario(scenario.id)}
                      className="px-3 py-1.5 text-xs font-medium text-sky-700 bg-sky-50 hover:bg-sky-100 rounded transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Open in Inspector
                    </button>
                  </div>
                </div>

                {error ? (
                  <div className="p-5 text-sm text-red-700">{error}</div>
                ) : (
                  result && (
                    <div className="p-5 space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <div className="text-xs font-medium text-slate-600">Original Image</div>
                          <div className="bg-slate-900 border border-slate-200 rounded overflow-hidden aspect-4/3">
                            <img
                              src={scenario.imageUrl}
                              alt={`Original ${scenario.title}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain"
                            />
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs text-slate-600">
                            <span className="font-medium">Detected Output</span>
                            <span className="font-mono-tabular">
                              {result.info.processingTimeMs.toFixed(1)} ms ·{' '}
                              {result.info.watershedSplits} watershed splits
                            </span>
                          </div>
                          <div className="bg-slate-900 border border-slate-200 rounded overflow-hidden aspect-4/3">
                            <img
                              src={result.diagnostics.annotatedUrl}
                              alt={`Detected ${scenario.title}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs">
                        <div>
                          <span className="text-slate-500">Apples (Det / Exp)</span>
                          <div className="mt-0.5 font-mono-tabular font-semibold text-slate-900">
                            {result.counts.apples} / {scenario.expected.apples}
                          </div>
                        </div>
                        <div>
                          <span className="text-slate-500">Oranges (Det / Exp)</span>
                          <div className="mt-0.5 font-mono-tabular font-semibold text-slate-900">
                            {result.counts.oranges} / {scenario.expected.oranges}
                          </div>
                        </div>
                        <div>
                          <span className="text-slate-500">Unknowns (Det / Exp)</span>
                          <div className="mt-0.5 font-mono-tabular font-semibold text-slate-900">
                            {result.counts.unknowns} / {scenario.expected.unknowns}
                          </div>
                        </div>
                        <div>
                          <span className="text-slate-500">Total (Det / Exp)</span>
                          <div className="mt-0.5 font-mono-tabular font-semibold text-slate-900">
                            {result.counts.total} / {expTotal}
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed">{scenario.notes}</p>
                    </div>
                  )
                )}
              </article>
            );
          })}

          <div className="bg-white border border-slate-200 rounded-md p-5 space-y-2 text-xs text-slate-600 leading-relaxed">
            <h3 className="text-sm font-semibold text-slate-900">
              Honest Limitations of Classical Feature Detection
            </h3>
            <p>
              Classical HSV + Watershed detection excels when new products arrive with zero training
              data, runs in tens of milliseconds on CPU-only edge hardware, and remains completely
              interpretable. However, it has real physical limits: heavy occlusion (&gt;50% overlap)
              can merge distance-transform peaks; warm amber lighting shifts red hues into the
              orange band unless white-balanced; and background surfaces sharing red/orange hues
              (wooden crates, terracotta) require foreground background-subtraction or camera framing.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
