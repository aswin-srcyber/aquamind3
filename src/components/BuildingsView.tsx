import { useState, type FormEvent } from 'react';
import { Building2, Check, Plus, Sparkles, Trash2 } from 'lucide-react';
import { computeRainInflowL, formatL, POLICY_LABELS } from '../engine/waterBalance';
import type { BuildingConfig, PolicyType } from '../types/aquamind';

interface BuildingsViewProps {
  buildings: BuildingConfig[];
  activeBuildingId: string;
  onSelectBuilding: (id: string) => void;
  onSaveBuilding: (building: BuildingConfig) => void;
  onDeleteBuilding: (id: string) => void;
  onOpenEasySetup: () => void;
}

const EMPTY_FORM: Omit<BuildingConfig, 'id'> = {
  name: '',
  locationName: 'Bengaluru, IN',
  latitude: 12.9716,
  longitude: 77.5946,
  roofAreaM2: 200,
  runoffCoefficient: 0.8,
  tankCapacityL: 10000,
  initialStorageL: 4000,
  dailyDemandL: 2000,
  minimumReserveL: 1000,
  activePolicy: 'hybrid',
  notes: '',
};

export function BuildingsView({
  buildings,
  activeBuildingId,
  onSelectBuilding,
  onSaveBuilding,
  onDeleteBuilding,
  onOpenEasySetup,
}: BuildingsViewProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<BuildingConfig, 'id'>>(EMPTY_FORM);
  const [formMessage, setFormMessage] = useState<string>('');

  function startEdit(b: BuildingConfig) {
    setEditingId(b.id);
    setForm({
      name: b.name,
      locationName: b.locationName,
      latitude: b.latitude,
      longitude: b.longitude,
      roofAreaM2: b.roofAreaM2,
      runoffCoefficient: b.runoffCoefficient,
      tankCapacityL: b.tankCapacityL,
      initialStorageL: b.initialStorageL,
      dailyDemandL: b.dailyDemandL,
      minimumReserveL: b.minimumReserveL,
      activePolicy: b.activePolicy,
      notes: b.notes ?? '',
    });
    setFormMessage('');
  }

  function startNew() {
    setEditingId('new');
    setForm(EMPTY_FORM);
    setFormMessage('');
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setFormMessage('Enter a building name before saving.');
      return;
    }
    const capacity = Math.max(500, Number(form.tankCapacityL) || 10000);
    const saved: BuildingConfig = {
      id: editingId && editingId !== 'new' ? editingId : `bldg-${Date.now()}`,
      name: trimmedName,
      locationName: form.locationName.trim() || 'Custom Site',
      latitude: Math.min(90, Math.max(-90, Number(form.latitude) || 12.97)),
      longitude: Math.min(180, Math.max(-180, Number(form.longitude) || 77.59)),
      roofAreaM2: Math.max(10, Number(form.roofAreaM2) || 200),
      runoffCoefficient: Math.min(1, Math.max(0.1, Number(form.runoffCoefficient) || 0.8)),
      tankCapacityL: capacity,
      initialStorageL: Math.min(capacity, Math.max(0, Number(form.initialStorageL) || 0)),
      dailyDemandL: Math.max(0, Number(form.dailyDemandL) || 0),
      minimumReserveL: Math.min(capacity * 0.9, Math.max(0, Number(form.minimumReserveL) || 0)),
      activePolicy: form.activePolicy,
      notes: form.notes?.trim() ?? '',
    };
    onSaveBuilding(saved);
    onSelectBuilding(saved.id);
    setEditingId(null);
    setFormMessage(`Saved "${saved.name}".`);
  }

  const preview10mm = computeRainInflowL(
    10,
    form.roofAreaM2,
    form.runoffCoefficient
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Building &amp; Tank Configuration
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage roof catchment area, runoff coefficient, tank capacity, demand, and protected reserve.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenEasySetup}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5 text-sky-700" />
            Easy Home Setup
          </button>
          <button
            type="button"
            onClick={startNew}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Building
          </button>
        </div>
      </div>

      {formMessage && (
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-sky-900">
          {formMessage}
        </div>
      )}

      {/* Building Directory Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Building</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3 text-right">Roof Area</th>
                <th className="px-4 py-3 text-right">Runoff</th>
                <th className="px-4 py-3 text-right">Tank Capacity</th>
                <th className="px-4 py-3 text-right">Daily Demand</th>
                <th className="px-4 py-3 text-right">Reserve</th>
                <th className="px-4 py-3">Policy</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {buildings.map((b) => {
                const isActive = b.id === activeBuildingId;
                return (
                  <tr
                    key={b.id}
                    className={`transition hover:bg-slate-50 ${
                      isActive ? 'bg-sky-50/50' : ''
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Building2 className={`h-4 w-4 shrink-0 ${isActive ? 'text-sky-700' : 'text-slate-400'}`} />
                        <div>
                          <div className="font-semibold text-slate-900">{b.name}</div>
                          {isActive && (
                            <div className="text-[11px] font-medium text-sky-700">
                              Active building
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{b.locationName}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                      {b.roofAreaM2.toLocaleString()} m²
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                      {b.runoffCoefficient.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                      {formatL(b.tankCapacityL)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                      {formatL(b.dailyDemandL)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-red-700">
                      {formatL(b.minimumReserveL)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {POLICY_LABELS[b.activePolicy]}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => onSelectBuilding(b.id)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Check className="h-3 w-3" />
                            Select
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => startEdit(b)}
                          className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        {buildings.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteBuilding(b.id)}
                            aria-label={`Delete ${b.name}`}
                            className="rounded border border-slate-200 p-1 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Form */}
      {editingId && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {editingId === 'new' ? 'New Building Configuration' : 'Edit Building Configuration'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Catchment preview: 10 mm rainfall yields{' '}
                <span className="font-mono font-semibold text-sky-700 tabular-nums">
                  {formatL(preview10mm)}
                </span>{' '}
                inflow.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Cancel
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Building Name</span>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Science Block B"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs">
              <span className="font-medium text-slate-700">Location Label</span>
              <input
                type="text"
                value={form.locationName}
                onChange={(e) => setForm({ ...form, locationName: e.target.value })}
                placeholder="Bengaluru, IN"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs">
              <span className="font-medium text-slate-700">Default Policy</span>
              <select
                value={form.activePolicy}
                onChange={(e) =>
                  setForm({ ...form, activePolicy: e.target.value as PolicyType })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                <option value="hybrid">Hybrid (Balanced)</option>
                <option value="retention">Retention (Drought Protection)</option>
                <option value="release">Release (Overflow Prevention)</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="font-medium text-slate-700">Latitude</span>
              <input
                type="number"
                step="0.0001"
                min={-90}
                max={90}
                value={form.latitude}
                onChange={(e) => setForm({ ...form, latitude: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs">
              <span className="font-medium text-slate-700">Longitude</span>
              <input
                type="number"
                step="0.0001"
                min={-180}
                max={180}
                value={form.longitude}
                onChange={(e) => setForm({ ...form, longitude: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs">
              <span className="font-medium text-slate-700">Roof Catchment Area (m²)</span>
              <input
                type="number"
                min={10}
                step={5}
                value={form.roofAreaM2}
                onChange={(e) => setForm({ ...form, roofAreaM2: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs">
              <span className="font-medium text-slate-700">Runoff Coefficient (0.10–1.00)</span>
              <input
                type="number"
                min={0.1}
                max={1}
                step={0.01}
                value={form.runoffCoefficient}
                onChange={(e) =>
                  setForm({ ...form, runoffCoefficient: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs">
              <span className="font-medium text-slate-700">Tank Capacity (L)</span>
              <input
                type="number"
                min={500}
                step={500}
                value={form.tankCapacityL}
                onChange={(e) => setForm({ ...form, tankCapacityL: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs">
              <span className="font-medium text-slate-700">Initial Storage (L)</span>
              <input
                type="number"
                min={0}
                step={100}
                value={form.initialStorageL}
                onChange={(e) =>
                  setForm({ ...form, initialStorageL: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs">
              <span className="font-medium text-slate-700">Daily Water Demand (L)</span>
              <input
                type="number"
                min={0}
                step={100}
                value={form.dailyDemandL}
                onChange={(e) => setForm({ ...form, dailyDemandL: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs">
              <span className="font-medium text-slate-700">Minimum Protected Reserve (L)</span>
              <input
                type="number"
                min={0}
                step={100}
                value={form.minimumReserveL}
                onChange={(e) =>
                  setForm({ ...form, minimumReserveL: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs sm:col-span-2 lg:col-span-3">
              <span className="font-medium text-slate-700">Engineering Notes</span>
              <input
                type="text"
                value={form.notes ?? ''}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Roof material, filtration setup, or cistern usage..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </label>
          </div>

          <div className="mt-5 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
            >
              Save Building
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
