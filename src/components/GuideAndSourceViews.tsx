import React, { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import appPy from '../../classicalvision/app.py?raw';
import mainPy from '../../classicalvision/main.py?raw';
import reqTxt from '../../classicalvision/requirements.txt?raw';
import readmeMd from '../../classicalvision/README.md?raw';
import configPy from '../../classicalvision/utils/config.py?raw';
import exportPy from '../../classicalvision/utils/export.py?raw';
import preprocPy from '../../classicalvision/processing/preprocessing.py?raw';
import featuresPy from '../../classicalvision/processing/features.py?raw';
import segPy from '../../classicalvision/detection/segmentation.py?raw';
import contoursPy from '../../classicalvision/detection/contours.py?raw';
import watershedPy from '../../classicalvision/detection/watershed.py?raw';
import classifyPy from '../../classicalvision/detection/classification.py?raw';
import dupPy from '../../classicalvision/detection/duplicate_removal.py?raw';
import vizPy from '../../classicalvision/visualization/annotations.py?raw';
import { triggerFileDownload } from '../cv/export';

const PYTHON_FILES: Array<{ path: string; content: string }> = [
  { path: 'classicalvision/app.py', content: appPy },
  { path: 'classicalvision/main.py', content: mainPy },
  { path: 'classicalvision/requirements.txt', content: reqTxt },
  { path: 'classicalvision/detection/segmentation.py', content: segPy },
  { path: 'classicalvision/detection/contours.py', content: contoursPy },
  { path: 'classicalvision/detection/watershed.py', content: watershedPy },
  { path: 'classicalvision/detection/classification.py', content: classifyPy },
  { path: 'classicalvision/detection/duplicate_removal.py', content: dupPy },
  { path: 'classicalvision/processing/preprocessing.py', content: preprocPy },
  { path: 'classicalvision/processing/features.py', content: featuresPy },
  { path: 'classicalvision/visualization/annotations.py', content: vizPy },
  { path: 'classicalvision/utils/config.py', content: configPy },
  { path: 'classicalvision/utils/export.py', content: exportPy },
  { path: 'classicalvision/README.md', content: readmeMd },
];

export function ThresholdGuideView() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div className="border-b border-slate-200 pb-5 space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Pipeline Architecture & New Product Calibration
        </h1>
        <p className="text-sm text-slate-600">
          Why classical computer vision was chosen for training-free factory deployment and how to
          re-tune HSV and shape descriptors for a new product tomorrow.
        </p>
      </div>

      <section className="bg-white border border-slate-200 rounded-md p-6 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          01. Why Classical CV Instead of Pretrained Deep Detectors
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 text-xs text-slate-600 leading-relaxed">
          <div className="space-y-1">
            <div className="font-semibold text-slate-900">Zero Dataset Requirement</div>
            <p>
              Pretrained detectors fail on novel factory SKUs without fine-tuning data. Handcrafted
              HSV and shape rules calibrate directly from one reference photo in under two minutes.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-slate-900">Edge CPU Execution</div>
            <p>
              No GPU, no neural runtime, no internet access. Deterministic array math executes in
              tens of milliseconds on standard industrial PCs or Raspberry Pi hardware.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-slate-900">Auditable Decisions</div>
            <p>
              Every bounding box reports exact pixel area, circularity, solidity, and HSV ratios,
              making false positives transparent and immediately fixable.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-md p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          02. Adapting Thresholds for a Different Product
        </h2>
        <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
          <p>
            To detect a completely different product tomorrow (for example, green limes and yellow
            lemons, or blue bottle caps and aluminum cans), adjust the parameters in{' '}
            <span className="font-mono text-slate-900">utils/config.py</span> or the Inspector
            sidebar:
          </p>
          <div className="overflow-x-auto border border-slate-200 rounded">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-medium">
                  <th className="py-2 px-3">Parameter</th>
                  <th className="py-2 px-3">Apples & Oranges</th>
                  <th className="py-2 px-3">Green Limes / Yellow Lemons</th>
                  <th className="py-2 px-3">Rectangular Cartons</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono-tabular">
                <tr>
                  <td className="py-2 px-3 font-sans font-medium text-slate-900">Hue Band (0–179)</td>
                  <td className="py-2 px-3">Red 0–9 & 162–179 / Orange 10–24</td>
                  <td className="py-2 px-3">Green 35–78 / Yellow 22–34</td>
                  <td className="py-2 px-3">Brand color or BG delta</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-sans font-medium text-slate-900">Min Circularity</td>
                  <td className="py-2 px-3">0.38</td>
                  <td className="py-2 px-3">0.42</td>
                  <td className="py-2 px-3">0.20 (lower for boxes)</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-sans font-medium text-slate-900">Max Aspect Ratio</td>
                  <td className="py-2 px-3">2.35</td>
                  <td className="py-2 px-3">2.10</td>
                  <td className="py-2 px-3">4.00</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-sans font-medium text-slate-900">Min Solidity</td>
                  <td className="py-2 px-3">0.68</td>
                  <td className="py-2 px-3">0.72</td>
                  <td className="py-2 px-3">0.80</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-md p-6 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          03. Demo Recording Script (60 Seconds)
        </h2>
        <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-600 leading-relaxed">
          <li>
            Open the Inspector tab with <strong className="text-slate-900">Separated Produce Line</strong>{' '}
            and highlight the real-time millisecond execution, bounding boxes, and table metrics.
          </li>
          <li>
            Switch to <strong className="text-slate-900">Touching Fruit Clusters</strong> and click{' '}
            <strong className="text-slate-900">Distance & Watershed</strong> to show Euclidean peak
            markers separating touching apples and touching oranges.
          </li>
          <li>
            Switch to <strong className="text-slate-900">Mixed Sizes & Non-Target Objects</strong> to
            demonstrate the yellow lemon and blue cup flagged cleanly as{' '}
            <span className="font-mono text-slate-900">UNKNOWN</span>.
          </li>
          <li>
            Download the annotated PNG, JSON, and CSV exports to demonstrate production reporting.
          </li>
        </ol>
      </section>
    </div>
  );
}

export function PythonSourceView() {
  const [selectedPath, setSelectedPath] = useState(PYTHON_FILES[0].path);
  const [copied, setCopied] = useState(false);

  const activeFile = PYTHON_FILES.find((f) => f.path === selectedPath) || PYTHON_FILES[0];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownloadFile = () => {
    const filename = activeFile.path.split('/').pop() || 'script.py';
    triggerFileDownload(activeFile.content, filename, 'text/plain');
  };

  return (
    <div className="space-y-5">
      <div className="border-b border-slate-200 pb-5 space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Python, OpenCV & Streamlit Project Source
        </h1>
        <p className="text-sm text-slate-600">
          Complete modular codebase in <span className="font-mono text-slate-900">classicalvision/</span>{' '}
          ready to run locally via <span className="font-mono text-slate-900">streamlit run app.py</span>.
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-5 items-start">
        <div className="w-full lg:w-72 shrink-0 bg-white border border-slate-200 rounded-md divide-y divide-slate-200 overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-50 text-xs font-semibold text-slate-700">
            Repository Files ({PYTHON_FILES.length})
          </div>
          <div className="max-h-[560px] overflow-y-auto divide-y divide-slate-100">
            {PYTHON_FILES.map((file) => (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`w-full text-left px-3.5 py-2 text-xs font-mono transition-colors cursor-pointer truncate ${
                  file.path === activeFile.path
                    ? 'bg-sky-50 text-sky-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {file.path}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 min-w-0 w-full bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
            <span className="text-xs font-mono font-semibold text-slate-900 truncate">
              {activeFile.path}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownloadFile}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>
          <pre className="p-4 text-xs font-mono text-slate-800 bg-white overflow-x-auto max-h-[560px] leading-relaxed">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
