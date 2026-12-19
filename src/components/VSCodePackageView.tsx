import { useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  FileCode2,
  Folder,
  FolderArchive,
  Terminal,
} from 'lucide-react';
import { VSCODE_PROJECT_TREE } from '../data/vscodeBundleExtras';

interface VSCodePackageViewProps {
  onDownloadZip: () => void;
  isDownloading: boolean;
  downloadError: string | null;
}

const SETUP_COMMANDS = [
  {
    id: 'web',
    title: '1. Run Web App + Express Server in VS Code',
    cmd: `code aquamind
npm install
cp .env.example .env
npm run dev`,
    note: 'Starts the full-stack AquaMind app on http://localhost:3000 with live Open-Meteo proxy.',
  },
  {
    id: 'python',
    title: '2. Optional: Train & Run Python ML Backend',
    cmd: `cd python_backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python train_model.py
uvicorn main:app --reload --port 8000`,
    note: 'Trains Linear Regression, Random Forest & XGBoost chronologically and starts FastAPI docs on /docs.',
  },
  {
    id: 'postgres',
    title: '3. Optional: Load PostgreSQL Schema',
    cmd: `createdb aquamind
psql -d aquamind -f database/schema.sql`,
    note: 'Creates all 11 normalized tables (users, buildings, tanks, weather_data, simulations, alerts, reports).',
  },
];

export function VSCodePackageView({
  onDownloadZip,
  isDownloading,
  downloadError,
}: VSCodePackageViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function copyCommand(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            VS Code Project Package
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Download the complete, clean AquaMind repository ready to open and run directly in Visual Studio Code.
          </p>
        </div>

        <button
          type="button"
          onClick={onDownloadZip}
          disabled={isDownloading}
          className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-800 disabled:opacity-60"
        >
          <Download className="h-4 w-4" />
          {isDownloading ? 'Generating ZIP…' : 'Download AquaMind-VSCode-Project.zip'}
        </button>
      </div>

      {downloadError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {downloadError}
        </div>
      )}

      {/* Package Contents Summary */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 md:grid-cols-3">
        <div className="bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <FolderArchive className="h-4 w-4 text-sky-700" />
            Full-Stack Web App
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Complete React 19, TypeScript, Tailwind CSS v4, Recharts, Vite, and Express server (<code className="font-mono text-slate-800">server.ts</code>) with zero private secrets included.
          </p>
        </div>
        <div className="bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <Terminal className="h-4 w-4 text-sky-700" />
            Python ML Microservice
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            FastAPI service and chronological model trainer (<code className="font-mono text-slate-800">train_model.py</code>) comparing Linear Regression, Random Forest, and XGBoost.
          </p>
        </div>
        <div className="bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <Database className="h-4 w-4 text-sky-700" />
            PostgreSQL &amp; VS Code Config
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Includes normalized <code className="font-mono text-slate-800">database/schema.sql</code>, <code className="font-mono text-slate-800">.vscode/launch.json</code> debug configs, recommended extensions, and <code className="font-mono text-slate-800">README.md</code>.
          </p>
        </div>
      </div>

      {/* Directory Tree + Setup Commands */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-6">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Archive Structure (AquaMind-VSCode-Project.zip)
            </h2>
          </div>
          <ul className="divide-y divide-slate-100 text-xs">
            {VSCODE_PROJECT_TREE.map((item) => {
              const Icon = item.kind === 'dir' ? Folder : FileCode2;
              return (
                <li
                  key={item.path}
                  className="flex items-center justify-between gap-3 px-5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2 font-mono text-slate-800">
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        item.kind === 'dir' ? 'text-sky-700' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.path}</span>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-500">
                    {item.note}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="space-y-4 lg:col-span-6">
          {SETUP_COMMANDS.map((step) => (
            <div
              key={step.id}
              className="rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-900">
                  {step.title}
                </h3>
                <button
                  type="button"
                  onClick={() => copyCommand(step.id, step.cmd)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                >
                  {copiedId === step.id ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-700" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="mt-2.5 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
                {step.cmd}
              </pre>
              <p className="mt-2 text-[11px] text-slate-500">{step.note}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
