import { type FormEvent, useMemo, useState } from 'react';
import {
  ArrowRight,
  History,
  LogOut,
  Play,
  RotateCcw,
  UserCheck,
} from 'lucide-react';
import { POLICY_LABELS, formatL } from '../engine/waterBalance';
import type {
  AuthUser,
  PolicyType,
  SavedSimulationRun,
  SimulationInputFormat,
} from '../types/aquamind';

export interface WorkflowSubmitPayload {
  label: string;
  format: SimulationInputFormat;
  policy: PolicyType;
  daysCount: number;
  roofAreaM2: number;
  runoffCoefficient: number;
  tankCapacityL: number;
  initialStorageL: number;
  dailyDemandL: number;
  minimumReserveL: number;
  rainfallInput: string;
  parsedDailyRainMm: number[] | null;
}

export interface WorkflowDraftValues {
  runLabel: string;
  format: SimulationInputFormat;
  policy: PolicyType;
  daysCountStr: string;
  roofAreaStr: string;
  coeffStr: string;
  capacityStr: string;
  storageStr: string;
  demandStr: string;
  reserveStr: string;
  singleRainStr: string;
  seriesRainStr: string;
}

export const EMPTY_WORKFLOW_DRAFT: WorkflowDraftValues = {
  runLabel: '',
  format: 'single',
  policy: 'hybrid',
  daysCountStr: '',
  roofAreaStr: '',
  coeffStr: '',
  capacityStr: '',
  storageStr: '',
  demandStr: '',
  reserveStr: '',
  singleRainStr: '',
  seriesRainStr: '',
};

interface OverviewWorkflowPanelProps {
  draft: WorkflowDraftValues;
  onChangeDraft: (next: WorkflowDraftValues) => void;
  authUser: AuthUser | null;
  savedRuns: SavedSimulationRun[];
  onLogout: () => Promise<void>;
  onRunWorkflow: (payload: WorkflowSubmitPayload) => void;
  onClearAll: () => void;
}

const FORMAT_OPTIONS: Array<{
  id: SimulationInputFormat;
  label: string;
  hint: string;
}> = [
  {
    id: 'single',
    label: 'Daily Fixed (mm)',
    hint: 'Enter one daily rainfall value.',
  },
  {
    id: 'series',
    label: 'Custom Series (mm)',
    hint: 'Enter comma-separated daily mm.',
  },
  {
    id: 'forecast',
    label: 'Live Weather Forecast',
    hint: 'Use location forecast rainfall.',
  },
];

function parseSeriesValues(raw: string): number[] {
  return raw
    .split(/[,\s;]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map((part) => Number(part))
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 500);
}

function formatRunDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function OverviewWorkflowPanel({
  draft,
  onChangeDraft,
  authUser,
  savedRuns,
  onLogout,
  onRunWorkflow,
  onClearAll,
}: OverviewWorkflowPanelProps) {
  const [showSavedRuns, setShowSavedRuns] = useState<boolean>(false);
  const [workflowError, setWorkflowError] = useState<string | null>(null);

  const parsedSeriesPreview = useMemo(
    () => parseSeriesValues(draft.seriesRainStr),
    [draft.seriesRainStr]
  );

  function updateField<K extends keyof WorkflowDraftValues>(
    key: K,
    value: WorkflowDraftValues[K]
  ) {
    onChangeDraft({ ...draft, [key]: value });
    if (workflowError) setWorkflowError(null);
  }

  function handleRunSubmit(e: FormEvent) {
    e.preventDefault();
    setWorkflowError(null);

    if (
      !draft.roofAreaStr.trim() ||
      !draft.coeffStr.trim() ||
      !draft.capacityStr.trim() ||
      !draft.storageStr.trim() ||
      !draft.demandStr.trim() ||
      !draft.reserveStr.trim()
    ) {
      setWorkflowError('Please enter all tank and roof values before running the prediction.');
      return;
    }

    const roofAreaM2 = Number(draft.roofAreaStr);
    const runoffCoefficient = Number(draft.coeffStr);
    const tankCapacityL = Number(draft.capacityStr);
    const initialStorageL = Number(draft.storageStr);
    const dailyDemandL = Number(draft.demandStr);
    const minimumReserveL = Number(draft.reserveStr);

    if (!Number.isFinite(roofAreaM2) || roofAreaM2 <= 0 || roofAreaM2 > 100000) {
      setWorkflowError('Enter a valid roof/collection area between 1 and 100,000 m².');
      return;
    }
    if (!Number.isFinite(runoffCoefficient) || runoffCoefficient < 0.05 || runoffCoefficient > 1) {
      setWorkflowError('Collection efficiency must be between 0.05 and 1.00.');
      return;
    }
    if (!Number.isFinite(tankCapacityL) || tankCapacityL < 100 || tankCapacityL > 10000000) {
      setWorkflowError('Tank capacity must be between 100 and 10,000,000 L.');
      return;
    }
    if (!Number.isFinite(initialStorageL) || initialStorageL < 0 || initialStorageL > tankCapacityL) {
      setWorkflowError('Current water stored must be between 0 and your tank capacity.');
      return;
    }
    if (!Number.isFinite(dailyDemandL) || dailyDemandL < 0 || dailyDemandL > 1000000) {
      setWorkflowError('Daily water usage must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(minimumReserveL) || minimumReserveL < 0 || minimumReserveL >= tankCapacityL) {
      setWorkflowError('Safety reserve must be between 0 and less than your tank capacity.');
      return;
    }

    let daysCount = 10;
    let parsedDailyRainMm: number[] | null = null;
    let rainfallInput = 'active-forecast';

    if (draft.format === 'single') {
      if (!draft.daysCountStr.trim() || !draft.singleRainStr.trim()) {
        setWorkflowError('Please enter both the number of days and the daily rainfall (mm).');
        return;
      }
      daysCount = Math.round(Number(draft.daysCountStr));
      const rainVal = Number(draft.singleRainStr);
      if (!Number.isFinite(daysCount) || daysCount < 1 || daysCount > 30) {
        setWorkflowError('Number of days must be between 1 and 30.');
        return;
      }
      if (!Number.isFinite(rainVal) || rainVal < 0 || rainVal > 500) {
        setWorkflowError('Daily rainfall must be between 0 and 500 mm.');
        return;
      }
      parsedDailyRainMm = Array.from({ length: daysCount }, () => rainVal);
      rainfallInput = String(rainVal);
    } else if (draft.format === 'series') {
      const values = parseSeriesValues(draft.seriesRainStr);
      if (values.length === 0) {
        setWorkflowError('Enter at least one daily rainfall value (for example: 8, 22, 15, 0, 10).');
        return;
      }
      parsedDailyRainMm = values.slice(0, 30);
      daysCount = parsedDailyRainMm.length;
      rainfallInput = draft.seriesRainStr.trim();
    } else if (draft.daysCountStr.trim()) {
      const parsedDays = Math.round(Number(draft.daysCountStr));
      if (!Number.isFinite(parsedDays) || parsedDays < 1 || parsedDays > 30) {
        setWorkflowError('Number of days must be between 1 and 30.');
        return;
      }
      daysCount = parsedDays;
    }

    onRunWorkflow({
      label: draft.runLabel.trim() || `Water Prediction · ${daysCount} days`,
      format: draft.format,
      policy: draft.policy,
      daysCount,
      roofAreaM2,
      runoffCoefficient,
      tankCapacityL,
      initialStorageL,
      dailyDemandL,
      minimumReserveL,
      rainfallInput,
      parsedDailyRainMm,
    });
  }

  function handleLoadSavedRun(run: SavedSimulationRun) {
    const nextDraft: WorkflowDraftValues = {
      runLabel: run.label,
      format: run.format,
      policy: run.policy,
      daysCountStr: String(run.daysCount),
      roofAreaStr: String(run.roofAreaM2),
      coeffStr: String(run.runoffCoefficient),
      capacityStr: String(run.tankCapacityL),
      storageStr: String(run.initialStorageL),
      demandStr: String(run.dailyDemandL),
      reserveStr: String(run.minimumReserveL),
      singleRainStr: run.format === 'single' ? run.rainfallInput : '',
      seriesRainStr: run.format === 'series' ? run.rainfallInput : '',
    };
    onChangeDraft(nextDraft);

    let parsedDailyRainMm: number[] | null = null;
    if (run.format === 'single') {
      const val = Number(run.rainfallInput);
      const safeVal = Number.isFinite(val) && val >= 0 ? val : 0;
      parsedDailyRainMm = Array.from({ length: Math.max(1, run.daysCount) }, () => safeVal);
    } else if (run.format === 'series') {
      const vals = parseSeriesValues(run.rainfallInput);
      if (vals.length > 0) parsedDailyRainMm = vals;
    }

    onRunWorkflow({
      label: run.label,
      format: run.format,
      policy: run.policy,
      daysCount: parsedDailyRainMm ? parsedDailyRainMm.length : run.daysCount,
      roofAreaM2: run.roofAreaM2,
      runoffCoefficient: run.runoffCoefficient,
      tankCapacityL: run.tankCapacityL,
      initialStorageL: run.initialStorageL,
      dailyDemandL: run.dailyDemandL,
      minimumReserveL: run.minimumReserveL,
      rainfallInput: run.rainfallInput,
      parsedDailyRainMm,
    });
    setShowSavedRuns(false);
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
        <div>
          <h2 className="text-base font-bold tracking-tight text-slate-900">
            Enter Your Water Storage Values
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            No preset numbers are applied. Type your own tank, roof, usage, and rainfall details to generate your prediction and graphs.
          </p>
        </div>

        {authUser && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800">
              <UserCheck className="h-3.5 w-3.5" />
              {authUser.username}
            </span>
            <button
              type="button"
              onClick={() => setShowSavedRuns((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <History className="h-3.5 w-3.5" />
              Saved Runs ({savedRuns.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setShowSavedRuns(false);
                void onLogout();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        )}
      </div>

      {/* Saved Runs Drawer */}
      {authUser && showSavedRuns && (
        <div className="border-b border-slate-200 bg-slate-50/70 px-6 py-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800">
              Saved Runs for {authUser.username}
            </span>
            <button
              type="button"
              onClick={() => setShowSavedRuns(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Close
            </button>
          </div>
          {savedRuns.length === 0 ? (
            <p className="text-xs text-slate-500">
              No saved runs yet. Enter your values, run the simulation, and save it from the results page.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Label</th>
                    <th className="px-3 py-2 font-semibold">Format</th>
                    <th className="px-3 py-2 font-semibold">Policy</th>
                    <th className="px-3 py-2 text-right font-semibold">Rain / Inflow</th>
                    <th className="px-3 py-2 text-right font-semibold">Ending</th>
                    <th className="px-3 py-2 font-semibold">Saved</th>
                    <th className="px-3 py-2 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {savedRuns.map((run) => (
                    <tr key={run.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-medium text-slate-900">{run.label}</td>
                      <td className="px-3 py-2 capitalize text-slate-600">{run.format}</td>
                      <td className="px-3 py-2 text-slate-600">{POLICY_LABELS[run.policy]}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                        {run.totalRainfallMm.toFixed(1)} mm / {formatL(run.totalInflowL)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                        {formatL(run.finalStorageL)}
                      </td>
                      <td className="px-3 py-2 text-slate-500">{formatRunDate(run.createdAt)}</td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleLoadSavedRun(run)}
                          className="rounded border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100"
                        >
                          Load &amp; View Graphs
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Clean Empty-by-Default Form */}
      <form onSubmit={handleRunSubmit} className="space-y-6 p-6">
        {/* Rainfall Format */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Rainfall Input Format
            </span>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {FORMAT_OPTIONS.map((opt) => {
                const active = draft.format === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateField('format', opt.id)}
                    className={`rounded-lg border px-3 py-2.5 text-left transition ${
                      active
                        ? 'border-sky-600 bg-sky-50 text-sky-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="mt-0.5 text-[10px] leading-snug text-slate-500">
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
            <label className="block">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Prediction Name (Optional)
              </span>
              <input
                type="text"
                value={draft.runLabel}
                onChange={(e) => updateField('runLabel', e.target.value)}
                maxLength={80}
                placeholder="e.g. My Home Tank Plan"
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />
            </label>

            {draft.format === 'single' && (
              <label className="block">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Daily Rainfall (mm/day)
                </span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  step="0.1"
                  value={draft.singleRainStr}
                  onChange={(e) => updateField('singleRainStr', e.target.value)}
                  placeholder="Enter mm per day"
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 tabular-nums focus:border-sky-600 focus:outline-none"
                />
              </label>
            )}

            {draft.format === 'series' && (
              <label className="block">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Daily Series (mm, comma-separated)
                </span>
                <input
                  type="text"
                  value={draft.seriesRainStr}
                  onChange={(e) => updateField('seriesRainStr', e.target.value)}
                  placeholder="e.g. 5, 18, 30, 12, 0"
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 tabular-nums focus:border-sky-600 focus:outline-none"
                />
                {parsedSeriesPreview.length > 0 && (
                  <span className="mt-1 block font-mono text-[10px] text-slate-500 tabular-nums">
                    {parsedSeriesPreview.length} days ·{' '}
                    {parsedSeriesPreview.reduce((a, b) => a + b, 0).toFixed(1)} mm total
                  </span>
                )}
              </label>
            )}

            {draft.format === 'forecast' && (
              <div className="flex flex-col justify-end rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                <div className="font-semibold text-slate-800">Uses forecast rainfall series</div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Combine with your own roof, tank, and usage values below.
                </div>
              </div>
            )}
          </div>
        </div>

        {/* User-Entered Numeric Inputs */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="block text-xs font-semibold text-slate-700">
              Roof / Collection Area (m²)
            </span>
            <input
              type="number"
              min={1}
              max={100000}
              step="any"
              value={draft.roofAreaStr}
              onChange={(e) => updateField('roofAreaStr', e.target.value)}
              placeholder="Enter roof area"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 tabular-nums focus:border-sky-600 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-slate-700">
              Collection Efficiency (0.05 – 1.00)
            </span>
            <input
              type="number"
              min={0.05}
              max={1}
              step="0.01"
              value={draft.coeffStr}
              onChange={(e) => updateField('coeffStr', e.target.value)}
              placeholder="e.g. 0.80"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 tabular-nums focus:border-sky-600 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-slate-700">
              Tank Capacity (L)
            </span>
            <input
              type="number"
              min={100}
              max={10000000}
              step="any"
              value={draft.capacityStr}
              onChange={(e) => updateField('capacityStr', e.target.value)}
              placeholder="Enter total tank size"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 tabular-nums focus:border-sky-600 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-slate-700">
              Current Water Stored (L)
            </span>
            <input
              type="number"
              min={0}
              max={10000000}
              step="any"
              value={draft.storageStr}
              onChange={(e) => updateField('storageStr', e.target.value)}
              placeholder="Enter current water level"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 tabular-nums focus:border-sky-600 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-slate-700">
              Daily Water Usage (L/day)
            </span>
            <input
              type="number"
              min={0}
              max={1000000}
              step="any"
              value={draft.demandStr}
              onChange={(e) => updateField('demandStr', e.target.value)}
              placeholder="Enter daily demand"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 tabular-nums focus:border-sky-600 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-slate-700">
              Safety Reserve (L)
            </span>
            <input
              type="number"
              min={0}
              max={10000000}
              step="any"
              value={draft.reserveStr}
              onChange={(e) => updateField('reserveStr', e.target.value)}
              placeholder="Minimum water to keep"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 tabular-nums focus:border-sky-600 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-slate-700">
              Prediction Days (1 – 30)
            </span>
            <input
              type="number"
              min={1}
              max={30}
              step="1"
              value={draft.daysCountStr}
              disabled={draft.format === 'series'}
              onChange={(e) => updateField('daysCountStr', e.target.value)}
              placeholder={draft.format === 'series' ? 'Auto from series' : 'Enter days'}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 tabular-nums focus:border-sky-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-slate-700">
              Storage Policy
            </span>
            <select
              value={draft.policy}
              onChange={(e) => updateField('policy', e.target.value as PolicyType)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
            >
              <option value="hybrid">Hybrid (Balanced)</option>
              <option value="retention">Retention (Save Water)</option>
              <option value="release">Release (Prevent Overflow)</option>
            </select>
          </label>
        </div>

        {workflowError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
            {workflowError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-sky-800 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              Run Prediction &amp; Show Graphs
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setWorkflowError(null);
                onClearAll();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear Inputs
            </button>
          </div>

          <span className="font-mono text-[11px] text-slate-500">
            Formula: 1 mm rain on 1 m² = 1 L
          </span>
        </div>
      </form>
    </section>
  );
}
