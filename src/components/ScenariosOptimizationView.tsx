import { useState } from 'react';
import { Activity, Grid3x3 } from 'lucide-react';
import type {
  BuildingConfig,
  PolicyType,
  ScenarioCell,
  SimulationSummary,
} from '../types/aquamind';
import { OptimizationView } from './OptimizationView';
import { ScenariosView } from './ScenariosView';

interface ScenariosOptimizationViewProps {
  building: BuildingConfig;
  matrix: ScenarioCell[];
  results: Record<PolicyType, SimulationSummary>;
  recommended: PolicyType;
  reason: string;
  onApplyPolicy: (policy: PolicyType) => void;
  initialSection?: 'scenarios' | 'optimization';
}

export function ScenariosOptimizationView({
  building,
  matrix,
  results,
  recommended,
  reason,
  onApplyPolicy,
  initialSection = 'scenarios',
}: ScenariosOptimizationViewProps) {
  const [section, setSection] = useState<'scenarios' | 'optimization'>(initialSection);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5">
        <div>
          <h1 className="text-base font-bold tracking-tight text-slate-900">
            Scenarios &amp; Optimization
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Explore the 9 rainfall–demand scenarios or compare Hybrid, Retention, and Release policies.
          </p>
        </div>

        <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs">
          <button
            type="button"
            onClick={() => setSection('scenarios')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition ${
              section === 'scenarios'
                ? 'bg-white text-sky-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Grid3x3 className="h-3.5 w-3.5" />
            9-Scenario Matrix
          </button>
          <button
            type="button"
            onClick={() => setSection('optimization')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition ${
              section === 'optimization'
                ? 'bg-white text-sky-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            Policy Optimization
          </button>
        </div>
      </div>

      {section === 'scenarios' ? (
        <ScenariosView building={building} matrix={matrix} />
      ) : (
        <OptimizationView
          building={building}
          results={results}
          recommended={recommended}
          reason={reason}
          onApplyPolicy={onApplyPolicy}
        />
      )}
    </div>
  );
}
