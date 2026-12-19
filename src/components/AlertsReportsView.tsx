import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  FolderArchive,
  Info,
  ShieldAlert,
} from 'lucide-react';
import {
  exportDailyWaterReportCsv,
  exportRainfallPredictionCsv,
  exportScenarioComparisonCsv,
  exportWaterSavingsJson,
} from '../utils/exportReports';
import type {
  AlertSeverity,
  BuildingConfig,
  RainfallPredictionDay,
  ScenarioCell,
  SimulationSummary,
  SystemAlert,
} from '../types/aquamind';

interface AlertsReportsViewProps {
  building: BuildingConfig;
  alerts: SystemAlert[];
  simulation: SimulationSummary;
  predictions: RainfallPredictionDay[];
  matrix: ScenarioCell[];
  onDownloadZip: () => void;
}

export function AlertsReportsView({
  building,
  alerts,
  simulation,
  predictions,
  matrix,
  onDownloadZip,
}: AlertsReportsViewProps) {
  const [filter, setFilter] = useState<'all' | AlertSeverity>('all');

  const filtered =
    filter === 'all' ? alerts : alerts.filter((a) => a.severity === filter);

  const reports = [
    {
      title: 'Daily Water Balance Report',
      format: 'CSV',
      description: 'Inflow, pre-release, overflow, demand supplied, shortage, and ending storage per day.',
      icon: FileSpreadsheet,
      onExport: () => exportDailyWaterReportCsv(building, simulation),
    },
    {
      title: 'Rainfall Prediction Report',
      format: 'CSV',
      description: 'Raw forecast vs ML-adjusted rainfall, uncertainty bounds, temperature, humidity, and wind.',
      icon: FileSpreadsheet,
      onExport: () => exportRainfallPredictionCsv(building, predictions),
    },
    {
      title: '9-Scenario Comparison Matrix',
      format: 'CSV',
      description: 'All Dry/Normal/Heavy × Low/Normal/High outcomes with recommended policy and risk level.',
      icon: FileSpreadsheet,
      onExport: () => exportScenarioComparisonCsv(building, matrix),
    },
    {
      title: 'Complete Water Savings Bundle',
      format: 'JSON',
      description: 'Structured JSON combining building config, simulation ledger, forecast, and scenario matrix.',
      icon: FileJson,
      onExport: () => exportWaterSavingsJson(building, simulation, matrix, predictions),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Alerts &amp; Exportable Reports
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Actionable overflow, shortage, reserve, and heavy-rainfall alerts plus CSV/JSON exports.
          </p>
        </div>

        <button
          type="button"
          onClick={onDownloadZip}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800"
        >
          <FolderArchive className="h-3.5 w-3.5" />
          Download VS Code ZIP
        </button>
      </div>

      {/* Reports Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {reports.map((rep) => {
          const Icon = rep.icon;
          return (
            <div
              key={rep.title}
              className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="flex items-start gap-3">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-sky-700" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {rep.title} · <span className="font-mono text-xs text-slate-500">{rep.format}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {rep.description}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={rep.onExport}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
            </div>
          );
        })}
      </div>

      {/* Filterable Alerts List */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Forecast Alert Log ({filtered.length})
          </h2>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {(['all', 'critical', 'warning', 'info'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setFilter(lvl)}
                className={`rounded-md px-3 py-1 font-semibold capitalize transition ${
                  filter === lvl
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="flex items-center gap-2 p-6 text-xs text-slate-600">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            No alerts match the selected severity filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((alert) => {
              const Icon =
                alert.severity === 'critical'
                  ? ShieldAlert
                  : alert.severity === 'warning'
                    ? AlertTriangle
                    : Info;
              const tone =
                alert.severity === 'critical'
                  ? 'text-red-700'
                  : alert.severity === 'warning'
                    ? 'text-amber-700'
                    : 'text-sky-700';

              return (
                <div key={alert.id} className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
                  <div className="flex items-start gap-3 max-w-3xl">
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {alert.title}
                        </span>
                        <span className={`font-mono text-[11px] font-semibold uppercase ${tone}`}>
                          {alert.severity}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {alert.date}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {alert.message}
                      </p>
                      <p className="mt-1.5 text-xs font-medium text-slate-800">
                        Recommended action: <span className="font-normal text-slate-600">{alert.recommendedAction}</span>
                      </p>
                    </div>
                  </div>
                  <div className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${tone}`}>
                    {alert.valueLabel}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
