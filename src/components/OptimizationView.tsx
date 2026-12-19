import { CheckCircle2, Star } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  POLICY_DESCRIPTIONS,
  POLICY_LABELS,
  formatL,
} from '../engine/waterBalance';
import type { BuildingConfig, PolicyType, SimulationSummary } from '../types/aquamind';

interface OptimizationViewProps {
  building: BuildingConfig;
  results: Record<PolicyType, SimulationSummary>;
  recommended: PolicyType;
  reason: string;
  onApplyPolicy: (policy: PolicyType) => void;
}

export function OptimizationView({
  building,
  results,
  recommended,
  reason,
  onApplyPolicy,
}: OptimizationViewProps) {
  const order: PolicyType[] = ['hybrid', 'retention', 'release'];

  const chartData = order.map((p) => ({
    policy: POLICY_LABELS[p],
    overflow: results[p].totalOverflowL,
    shortage: results[p].totalShortageL,
    preRelease: results[p].totalPreReleaseL,
    finalStorage: results[p].finalStorageL,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Decision Optimization Engine
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {reason}
        </p>
      </div>

      {/* Policy Comparison Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {order.map((p) => {
          const sim = results[p];
          const isBest = p === recommended;
          const isActive = p === building.activePolicy;
          return (
            <div
              key={p}
              className={`flex flex-col justify-between rounded-xl border bg-white p-5 ${
                isBest ? 'border-sky-600 ring-1 ring-sky-600' : 'border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {POLICY_LABELS[p]} Policy
                    </h2>
                    <div className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                      Objective penalty: {sim.objectiveScore.toLocaleString()}
                    </div>
                  </div>
                  {isBest && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700">
                      <Star className="h-3.5 w-3.5 fill-sky-700" />
                      Recommended
                    </span>
                  )}
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-600">
                  {POLICY_DESCRIPTIONS[p]}
                </p>

                <dl className="mt-4 divide-y divide-slate-100 border-t border-slate-100 text-xs">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-500">Expected overflow</dt>
                    <dd
                      className={`font-mono font-semibold tabular-nums ${
                        sim.totalOverflowL > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatL(sim.totalOverflowL)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-500">Expected shortage</dt>
                    <dd
                      className={`font-mono font-semibold tabular-nums ${
                        sim.totalShortageL > 0 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatL(sim.totalShortageL)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-500">Controlled pre-release</dt>
                    <dd className="font-mono font-medium text-slate-800 tabular-nums">
                      {formatL(sim.totalPreReleaseL)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-500">Final day-10 storage</dt>
                    <dd className="font-mono font-semibold text-sky-700 tabular-nums">
                      {formatL(sim.finalStorageL)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-500">Capture efficiency</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                      {sim.efficiencyPct.toFixed(1)}%
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-5 pt-2">
                {isActive ? (
                  <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    Active Policy
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onApplyPolicy(p)}
                    className={`w-full rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                      isBest
                        ? 'bg-sky-700 text-white hover:bg-sky-800'
                        : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    Apply {POLICY_LABELS[p]}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Policy Bar Comparison Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">
          Trade-Off Comparison (Liters across 10-Day Forecast)
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Lower objective penalty scores prioritize shortage avoidance (1.65× weight), then overflow loss (1.10×), then pre-release (0.25×).
        </p>

        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="policy"
                tick={{ fill: '#334155', fontSize: 12 }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#64748b', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${Math.round(v / 1000)}k`}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  fontSize: 12,
                  fontFamily: 'JetBrains Mono, monospace',
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="finalStorage" name="Final Storage (L)" fill="#0369a1" radius={[3, 3, 0, 0]} />
              <Bar dataKey="overflow" name="Overflow Loss (L)" fill="#d97706" radius={[3, 3, 0, 0]} />
              <Bar dataKey="shortage" name="Shortage (L)" fill="#dc2626" radius={[3, 3, 0, 0]} />
              <Bar dataKey="preRelease" name="Pre-Release (L)" fill="#64748b" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
