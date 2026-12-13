import React, { useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import { DEFAULT_CONFIG, PipelineConfig } from '../cv/types';

interface ParameterSidebarProps {
  config: PipelineConfig;
  onChange: (next: PipelineConfig) => void;
  onProcess: () => void;
  isProcessing: boolean;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (val: number) => void;
}

function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
}: SliderRowProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-600">{label}</span>
        <span className="font-mono-tabular font-medium text-slate-900">
          {Number.isInteger(step) ? value : value.toFixed(2)}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 bg-slate-200 rounded-sm appearance-none cursor-pointer accent-sky-600"
      />
    </div>
  );
}

export function ParameterSidebar({
  config,
  onChange,
  onProcess,
  isProcessing,
}: ParameterSidebarProps) {
  const [openSection, setOpenSection] = useState<string>('hsv');

  const update = <K extends keyof PipelineConfig>(key: K, val: PipelineConfig[K]) => {
    onChange({ ...config, [key]: val });
  };

  const toggle = (id: string) => {
    setOpenSection((prev) => (prev === id ? '' : id));
  };

  return (
    <aside className="w-full lg:w-80 shrink-0 bg-white border border-slate-200 rounded-md flex flex-col">
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">Pipeline Parameters</h2>
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_CONFIG })}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      <div className="divide-y divide-slate-200 flex-1 overflow-y-auto">
        {/* Section 1: HSV Color Thresholds */}
        <div>
          <button
            type="button"
            onClick={() => toggle('hsv')}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span className="text-xs font-semibold text-slate-800">
              HSV Color Segmentation
            </span>
            {openSection === 'hsv' ? (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-500" />
            )}
          </button>
          {openSection === 'hsv' && (
            <div className="px-4 pb-4 space-y-4">
              <div className="space-y-2.5">
                <div className="text-xs font-medium text-red-700">
                  Red Apple Dual-Range (OpenCV H 0–179)
                </div>
                <SliderRow
                  label="Low Hue Max"
                  value={config.redHueLowMax}
                  min={3}
                  max={16}
                  onChange={(v) => update('redHueLowMax', v)}
                />
                <SliderRow
                  label="High Hue Min"
                  value={config.redHueHighMin}
                  min={145}
                  max={176}
                  onChange={(v) => update('redHueHighMin', v)}
                />
                <SliderRow
                  label="Min Saturation"
                  value={config.redSatMin}
                  min={30}
                  max={160}
                  onChange={(v) => update('redSatMin', v)}
                />
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <div className="text-xs font-medium text-orange-700">
                  Orange Range (OpenCV H 0–179)
                </div>
                <SliderRow
                  label="Hue Min"
                  value={config.orangeHueMin}
                  min={5}
                  max={18}
                  onChange={(v) => update('orangeHueMin', v)}
                />
                <SliderRow
                  label="Hue Max"
                  value={config.orangeHueMax}
                  min={16}
                  max={32}
                  onChange={(v) => update('orangeHueMax', v)}
                />
                <SliderRow
                  label="Min Saturation"
                  value={config.orangeSatMin}
                  min={40}
                  max={180}
                  onChange={(v) => update('orangeSatMin', v)}
                />
              </div>
            </div>
          )}
        </div>

        {/* Section 2: Preprocessing & Morphology */}
        <div>
          <button
            type="button"
            onClick={() => toggle('morph')}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span className="text-xs font-semibold text-slate-800">
              Preprocessing & Morphology
            </span>
            {openSection === 'morph' ? (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-500" />
            )}
          </button>
          {openSection === 'morph' && (
            <div className="px-4 pb-4 space-y-3">
              <SliderRow
                label="Max Resize Width"
                value={config.maxDimension}
                min={400}
                max={1024}
                step={32}
                unit="px"
                onChange={(v) => update('maxDimension', v)}
              />
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Gaussian Kernel</span>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded">
                  {([3, 5, 7] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => update('blurKernelSize', k)}
                      className={`px-2 py-1 text-xs font-mono-tabular rounded transition-colors cursor-pointer ${
                        config.blurKernelSize === k
                          ? 'bg-white text-slate-900 shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {k}x{k}
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer pt-1">
                <span>Contrast Normalization</span>
                <input
                  type="checkbox"
                  checked={config.normalizeContrast}
                  onChange={(e) => update('normalizeContrast', e.target.checked)}
                  className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
              </label>
              <SliderRow
                label="Morph Open Radius"
                value={config.morphOpenRadius}
                min={1}
                max={8}
                unit="px"
                onChange={(v) => update('morphOpenRadius', v)}
              />
              <SliderRow
                label="Morph Close Radius"
                value={config.morphCloseRadius}
                min={2}
                max={14}
                unit="px"
                onChange={(v) => update('morphCloseRadius', v)}
              />
            </div>
          )}
        </div>

        {/* Section 3: Contour Geometry & Watershed */}
        <div>
          <button
            type="button"
            onClick={() => toggle('shape')}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span className="text-xs font-semibold text-slate-800">
              Contours & Watershed Split
            </span>
            {openSection === 'shape' ? (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-500" />
            )}
          </button>
          {openSection === 'shape' && (
            <div className="px-4 pb-4 space-y-3">
              <SliderRow
                label="Min Area Ratio"
                value={config.minAreaRatio * 100}
                min={0.1}
                max={3.0}
                step={0.05}
                unit="%"
                onChange={(v) => update('minAreaRatio', v / 100)}
              />
              <SliderRow
                label="Min Circularity"
                value={config.minCircularity}
                min={0.15}
                max={0.85}
                step={0.02}
                onChange={(v) => update('minCircularity', v)}
              />
              <SliderRow
                label="Min Solidity"
                value={config.minSolidity}
                min={0.4}
                max={0.92}
                step={0.02}
                onChange={(v) => update('minSolidity', v)}
              />
              <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer pt-1 border-t border-slate-100">
                <span>Watershed Separation</span>
                <input
                  type="checkbox"
                  checked={config.enableWatershed}
                  onChange={(e) => update('enableWatershed', e.target.checked)}
                  className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
              </label>
              {config.enableWatershed && (
                <>
                  <SliderRow
                    label="Peak Distance Ratio"
                    value={config.watershedPeakRatio}
                    min={0.3}
                    max={0.8}
                    step={0.02}
                    onChange={(v) => update('watershedPeakRatio', v)}
                  />
                  <SliderRow
                    label="Saddle Valley Ratio"
                    value={config.watershedSaddleRatio}
                    min={0.65}
                    max={0.96}
                    step={0.01}
                    onChange={(v) => update('watershedSaddleRatio', v)}
                  />
                </>
              )}
            </div>
          )}
        </div>

        {/* Section 4: Classifier & Duplicate Suppression */}
        <div>
          <button
            type="button"
            onClick={() => toggle('rules')}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span className="text-xs font-semibold text-slate-800">
              Rule Classifier & IoU NMS
            </span>
            {openSection === 'rules' ? (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-500" />
            )}
          </button>
          {openSection === 'rules' && (
            <div className="px-4 pb-4 space-y-3">
              <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                <span>Detect Unknown Objects</span>
                <input
                  type="checkbox"
                  checked={config.detectUnknowns}
                  onChange={(e) => update('detectUnknowns', e.target.checked)}
                  className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
              </label>
              {config.detectUnknowns && (
                <SliderRow
                  label="Unknown Min Saturation"
                  value={config.unknownSatMin}
                  min={25}
                  max={140}
                  onChange={(v) => update('unknownSatMin', v)}
                />
              )}
              <SliderRow
                label="Min Color Share"
                value={config.minColorPctForClass * 100}
                min={15}
                max={70}
                step={1}
                unit="%"
                onChange={(v) => update('minColorPctForClass', v / 100)}
              />
              <SliderRow
                label="Min Rule Match Score"
                value={config.minMatchScore}
                min={25}
                max={80}
                onChange={(v) => update('minMatchScore', v)}
              />
              <SliderRow
                label="Duplicate IoU Threshold"
                value={config.iouThreshold}
                min={0.1}
                max={0.75}
                step={0.02}
                onChange={(v) => update('iouThreshold', v)}
              />
            </div>
          )}
        </div>
      </div>

      <div className="p-4 border-t border-slate-200 bg-slate-50">
        <button
          type="button"
          onClick={onProcess}
          disabled={isProcessing}
          className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
        >
          {isProcessing ? 'Processing...' : 'Apply & Re-Process'}
        </button>
      </div>
    </aside>
  );
}
