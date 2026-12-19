import { Fragment, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, ShieldAlert } from 'lucide-react';
import { POLICY_LABELS, formatL } from '../engine/waterBalance';
import { exportScenarioComparisonCsv } from '../utils/exportReports';
import type {
  BuildingConfig,
  ConsumptionScenario,
  RainfallScenario,
  ScenarioCell,
} from '../types/aquamind';

interface ScenariosViewProps {
  building: BuildingConfig;
  matrix: ScenarioCell[];
}

const RAIN_LABELS: Record<RainfallScenario, string> = {
  dry: 'Dry (0.45×)',
  normal: 'Normal (1.00×)',
  heavy: 'Heavy (1.75×)',
};

const DEMAND_LABELS: Record<ConsumptionScenario, string> = {
  low: 'Low Demand (0.75×)',
  normal: 'Normal Demand (1.00×)',
  high: 'High Demand (1.35×)',
};

export function ScenariosView({ building, matrix }: ScenariosViewProps) {
  const [selectedKey, setSelectedKey] = useState<string>('normal-normal');

  const selectedCell =
    matrix.find((c) => `${c.rainfallScenario}-${c.consumptionScenario}` === selectedKey) ??
    matrix[4];

  const rainOrder: RainfallScenario[] = ['dry', 'normal', 'heavy'];
  const demandOrder: ConsumptionScenario[] = ['low', 'normal', 'high'];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            9-Scenario Comparison Matrix
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Stress-test {building.name} across Dry, Normal, and Heavy rainfall paired with Low, Normal, and High consumption.
          </p>
        </div>
        <button
          type="button"
          onClick={() => exportScenarioComparisonCsv(building, matrix)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800"
        >
          <Download className="h-3.5 w-3.5" />
          Export Matrix CSV
        </button>
      </div>

      {/* 3x3 Heatmap Grid */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5">
        <div className="min-w-[680px]">
          <div className="grid grid-cols-4 gap-3 text-xs">
            <div className="flex items-end pb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Rainfall \ Demand
            </div>
            {demandOrder.map((d) => (
              <div
                key={d}
                className="pb-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-600"
              >
                {DEMAND_LABELS[d]}
              </div>
            ))}

            {rainOrder.map((r) => (
              <Fragment key={r}>
                <div
                  className="flex items-center font-semibold text-slate-800"
                >
                  {RAIN_LABELS[r]}
                </div>
                {demandOrder.map((d) => {
                  const cell = matrix.find(
                    (c) => c.rainfallScenario === r && c.consumptionScenario === d
                  );
                  if (!cell) return null;
                  const key = `${r}-${d}`;
                  const isSelected = key === selectedKey;

                  const tone =
                    cell.riskLevel === 'critical'
                      ? 'bg-red-50/80 border-red-200 hover:border-red-400'
                      : cell.riskLevel === 'warning'
                        ? 'bg-amber-50/80 border-amber-200 hover:border-amber-400'
                        : 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-400';

                  const Icon =
                    cell.riskLevel === 'critical'
                      ? ShieldAlert
                      : cell.riskLevel === 'warning'
                        ? AlertTriangle
                        : CheckCircle2;

                  const iconColor =
                    cell.riskLevel === 'critical'
                      ? 'text-red-700'
                      : cell.riskLevel === 'warning'
                        ? 'text-amber-700'
                        : 'text-emerald-700';

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedKey(key)}
                      className={`rounded-lg border p-3.5 text-left transition ${tone} ${
                        isSelected ? 'ring-2 ring-sky-700' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {POLICY_LABELS[cell.recommendedPolicy]}
                        </span>
                        <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} />
                      </div>
                      <dl className="mt-2.5 space-y-1 font-mono text-[11px] tabular-nums">
                        <div className="flex justify-between">
                          <dt className="text-slate-600">Overflow</dt>
                          <dd className="font-semibold text-slate-900">
                            {formatL(cell.totalOverflowL)}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-600">Shortage</dt>
                          <dd className="font-semibold text-slate-900">
                            {formatL(cell.totalShortageL)}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-600">Efficiency</dt>
                          <dd className="font-semibold text-slate-900">
                            {cell.efficiencyPct.toFixed(1)}%
                          </dd>
                        </div>
                      </dl>
                    </button>
                  );
                })}
              </Fragment>
            ))}
          </div>
        </div>
      </div>

      {/* Selected Scenario Detail Panel */}
      {selectedCell && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Selected Scenario: {RAIN_LABELS[selectedCell.rainfallScenario]} ×{' '}
              {DEMAND_LABELS[selectedCell.consumptionScenario]}
            </h2>
            <span className="font-mono text-xs font-semibold text-sky-700">
              Best Policy: {POLICY_LABELS[selectedCell.recommendedPolicy]}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <div className="text-[11px] text-slate-500">Total Inflow</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {formatL(selectedCell.totalInflowL)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Total Demand</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {formatL(selectedCell.totalDemandL)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Overflow Loss</div>
              <div className="mt-1 font-mono text-sm font-semibold text-amber-700 tabular-nums">
                {formatL(selectedCell.totalOverflowL)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Unmet Demand</div>
              <div className="mt-1 font-mono text-sm font-semibold text-red-700 tabular-nums">
                {formatL(selectedCell.totalShortageL)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Final Storage</div>
              <div className="mt-1 font-mono text-sm font-semibold text-sky-700 tabular-nums">
                {formatL(selectedCell.finalStorageL)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Capture Efficiency</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {selectedCell.efficiencyPct.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
