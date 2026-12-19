import { type FormEvent, useState } from 'react';
import {
  ArrowRight,
  CloudRain,
  Droplets,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Radio,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';

interface SignInPageProps {
  authBusy: boolean;
  authError: string | null;
  onLogin: (username: string, password: string) => Promise<boolean>;
  onRegister: (username: string, password: string) => Promise<boolean>;
  onClearAuthError: () => void;
  onContinueAsGuest: () => void;
}

const HIGHLIGHTS = [
  {
    icon: Radio,
    title: 'Virtual Sensors',
    text: 'Software-based rainfall, tank level, flow, demand, and overflow monitoring.',
  },
  {
    icon: SlidersHorizontal,
    title: 'Typed Simulation Workflow',
    text: 'Enter exact tank specs, choose a rainfall format, and run scenarios live.',
  },
  {
    icon: CloudRain,
    title: 'Rainfall Forecast & Analytics',
    text: '10-day confidence bands, historical trends, and overflow records.',
  },
  {
    icon: History,
    title: 'Saved Simulation Runs',
    text: 'Keep your custom runs tied to your username and reload them anytime.',
  },
];

export function SignInPage({
  authBusy,
  authError,
  onLogin,
  onRegister,
  onClearAuthError,
  onContinueAsGuest,
}: SignInPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    const trimmed = username.trim();
    if (!trimmed || !password) {
      setLocalError('Please enter both your username and password.');
      return;
    }
    const ok =
      mode === 'login'
        ? await onLogin(trimmed, password)
        : await onRegister(trimmed, password);
    if (ok) {
      setPassword('');
    }
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 px-6 py-10 lg:grid-cols-12 lg:gap-14">
        {/* Left Brand & Platform Context */}
        <div className="space-y-8 lg:col-span-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-700 text-white">
              <Droplets className="h-5 w-5" />
            </span>
            <div>
              <div className="text-xl font-extrabold tracking-tight text-slate-900">
                AquaMind
              </div>
              <div className="text-xs font-medium text-slate-500">
                Smart Rainwater Storage &amp; Virtual Sensor Platform
              </div>
            </div>
          </div>

          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Predict rainfall. Optimize storage. Prevent overflow.
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-600">
              Sign in with your username and password to open your AquaMind Overview, monitor software-based virtual sensors, run typed water-balance simulations, and save your results.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <Icon className="h-4 w-4 text-sky-700" />
                    {item.title}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {item.text}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="inline-flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 font-mono text-[11px] text-slate-600 tabular-nums">
            <span className="font-semibold text-slate-800">Verified Physics:</span>
            <span>Inflow (L) = Rainfall (mm) × Roof Area (m²) × Efficiency</span>
          </div>
        </div>

        {/* Right Sign-In / Create Account Card */}
        <div className="lg:col-span-6 lg:flex lg:justify-end">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7">
            <div className="mb-6">
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                {mode === 'login' ? 'Sign in to AquaMind' : 'Create your AquaMind account'}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {mode === 'login'
                  ? 'Enter your credentials to open your Overview dashboard.'
                  : 'Register with a username and password to save simulation runs.'}
              </p>
            </div>

            {/* Mode Switch */}
            <div className="mb-5 grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setLocalError(null);
                  onClearAuthError();
                }}
                className={`rounded-md py-2 font-semibold transition ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setLocalError(null);
                  onClearAuthError();
                }}
                className={`rounded-md py-2 font-semibold transition ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="block">
                <span className="block text-xs font-semibold text-slate-700">
                  Username
                </span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  placeholder="e.g. alex_home"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
                />
                {mode === 'register' && (
                  <span className="mt-1 block text-[11px] text-slate-500">
                    3–32 characters: letters, numbers, dots, underscores, or hyphens.
                  </span>
                )}
              </label>

              <label className="block">
                <span className="block text-xs font-semibold text-slate-700">
                  Password
                </span>
                <div className="relative mt-1.5">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter your password'}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </label>

              {(authError || localError) && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  {authError ?? localError}
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-800 disabled:opacity-60"
              >
                <KeyRound className="h-4 w-4" />
                {authBusy
                  ? mode === 'login'
                    ? 'Signing in…'
                    : 'Creating account…'
                  : mode === 'login'
                    ? 'Sign In & Open Overview'
                    : 'Create Account & Open Overview'}
              </button>
            </form>

            <div className="mt-5 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                Passwords are stored as salted hashes on the server. Sessions stay in memory while this tab is open.
              </span>
            </div>

            <div className="mt-5 border-t border-slate-100 pt-4 text-center">
              <button
                type="button"
                onClick={onContinueAsGuest}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition hover:text-sky-700"
              >
                Preview Overview as guest
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
