import { CloudRain, Download, RefreshCw } from 'lucide-react';
import type { ForecastBundle } from '../engine/rainfallModel';
import { exportRainfallPredictionCsv } from '../utils/exportReports';
import type { BuildingConfig } from '../types/aquamind';
import { RainfallConfidenceChart } from './RainfallConfidenceChart';

interface RainfallViewProps {
  building: BuildingConfig;
  forecast: ForecastBundle;
  isFetching: boolean;
  fetchError: string | null;
  onFetchLive: () => void;
  onUseIllustrative: () => void;
}

export function RainfallView({
  building,
  forecast,
  isFetching,
  fetchError,
  onFetchLive,
  onUseIllustrative,
}: RainfallViewProps) {

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Rainfall Forecast &amp; ML Prediction
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {forecast.sourceLabel} · {building.locationName}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onUseIllustrative}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Use Sample Profile
          </button>
          <button
            type="button"
            onClick={onFetchLive}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            {isFetching ? 'Fetching…' : 'Fetch Live Forecast'}
          </button>
          <button
            type="button"
            onClick={() => exportRainfallPredictionCsv(building, forecast.days)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Clear data-source transparency banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-slate-700">
          <CloudRain className="h-4 w-4 shrink-0 text-sky-700" />
          <span>{forecast.locationNote}</span>
        </div>
        <span className="font-mono text-[11px] font-semibold text-slate-500">
          {forecast.source === 'open-meteo' ? 'Source: Open-Meteo Live' : 'Source: Local Illustrative'}
        </span>
      </div>

      {fetchError && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          {fetchError} Showing local illustrative rainfall series instead.
        </div>
      )}

      {/* Forecast vs ML Prediction Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              10-Day Rainfall: External Forecast vs ML-Adjusted Prediction
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Shaded envelope indicates lower and upper uncertainty bounds accounting for humidity, wind, and 3-day rolling rain.
            </p>
          </div>
        </div>

        <div className="mt-4">
          <RainfallConfidenceChart
            predictions={forecast.days}
            building={building}
            showForecastBars
            heightClass="h-72"
          />
        </div>
      </div>

      {/* Model Comparison Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Chronological Model Evaluation (MAE, RMSE, R²)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Computed chronologically without random shuffling. Full scikit-learn and XGBoost training scripts are bundled in{' '}
            <code className="font-mono text-slate-700">python_backend/train_model.py</code> inside the VS Code ZIP.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-5 py-3">Model</th>
                <th className="px-5 py-3">Family</th>
                <th className="px-5 py-3 text-right">MAE (mm)</th>
                <th className="px-5 py-3 text-right">RMSE (mm)</th>
                <th className="px-5 py-3 text-right">R² Score</th>
                <th className="px-5 py-3">Status / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {forecast.metrics.map((m) => (
                <tr key={m.model} className={m.isSelected ? 'bg-sky-50/50' : ''}>
                  <td className="px-5 py-3 font-semibold text-slate-900">{m.model}</td>
                  <td className="px-5 py-3 text-slate-600">{m.family}</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-900">
                    {m.maeMm.toFixed(2)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-900">
                    {m.rmseMm.toFixed(2)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-900">
                    {m.r2Score.toFixed(2)}
                  </td>
                  <td className="px-5 py-3 text-slate-600">
                    {m.isSelected ? (
                      <span className="font-semibold text-sky-700">Active · </span>
                    ) : null}
                    {m.notes}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Feature Matrix */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Daily Input Features &amp; Prediction Bounds
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Forecast</th>
                <th className="px-4 py-3 text-right">ML Estimate</th>
                <th className="px-4 py-3 text-right">Range</th>
                <th className="px-4 py-3 text-right">Prev Rain</th>
                <th className="px-4 py-3 text-right">3-Day Avg</th>
                <th className="px-4 py-3 text-right">Temp</th>
                <th className="px-4 py-3 text-right">Humidity</th>
                <th className="px-4 py-3 text-right">Wind</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {forecast.days.map((d) => (
                <tr key={d.date} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                    {d.dayLabel}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {d.forecastMm.toFixed(1)} mm
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-sky-700">
                    {d.predictedMm.toFixed(1)} mm
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                    {d.lowerBoundMm.toFixed(1)}–{d.upperBoundMm.toFixed(1)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {d.prevDayRainMm.toFixed(1)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {d.rolling3DayMm.toFixed(1)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {d.tempMeanC.toFixed(1)}°C
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {d.humidityPct}%
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {d.windSpeedKmh.toFixed(1)} km/h
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
