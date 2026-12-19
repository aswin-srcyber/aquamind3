import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router, type NextFunction, type Request, type Response } from 'express';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'aquamind-users.json');
const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;
const SESSION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const MAX_RUNS_PER_USER = 25;

export interface SavedSimulationRun {
  id: string;
  createdAt: string;
  label: string;
  format: 'forecast' | 'single' | 'series';
  policy: 'retention' | 'release' | 'hybrid';
  daysCount: number;
  roofAreaM2: number;
  runoffCoefficient: number;
  tankCapacityL: number;
  initialStorageL: number;
  dailyDemandL: number;
  minimumReserveL: number;
  rainfallInput: string;
  totalRainfallMm: number;
  totalInflowL: number;
  totalOverflowL: number;
  totalShortageL: number;
  finalStorageL: number;
}

interface StoredUser {
  username: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
  runs: SavedSimulationRun[];
}

interface AuthStore {
  users: Record<string, StoredUser>;
}

interface ActiveSession {
  username: string;
  expiresAt: number;
}

interface AuthedRequest extends Request {
  authUsername?: string;
}

// Active sessions stay strictly in server memory (never exposed or written to client storage)
const sessions = new Map<string, ActiveSession>();

function loadStore(): AuthStore {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return { users: {} };
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as AuthStore;
    if (parsed && typeof parsed.users === 'object' && parsed.users !== null) {
      return parsed;
    }
  } catch {
    // Fall back to empty store on read/parse errors
  }
  return { users: {} };
}

function saveStore(store: AuthStore): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, user: StoredUser): boolean {
  const derived = crypto.scryptSync(password, user.salt, 64);
  const storedBuf = Buffer.from(user.passwordHash, 'hex');
  if (derived.length !== storedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, storedBuf);
}

function createSession(username: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, {
    username,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Please sign in with your username and password.' });
    return;
  }
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) sessions.delete(token);
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
    return;
  }
  req.authUsername = session.username;
  next();
}

function finiteInRange(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function createAuthRouter(): Router {
  const router = Router();

  router.post('/register', (req: Request, res: Response) => {
    const rawUser = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!USERNAME_RE.test(rawUser)) {
      res.status(400).json({
        error: 'Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens.',
      });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        error: 'Password must be between 6 and 128 characters.',
      });
      return;
    }

    const key = rawUser.toLowerCase();
    const store = loadStore();
    if (store.users[key]) {
      res.status(409).json({
        error: 'That username is already registered. Please sign in instead.',
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const user: StoredUser = {
      username: rawUser,
      salt,
      passwordHash: hashPassword(password, salt),
      createdAt: new Date().toISOString(),
      runs: [],
    };
    store.users[key] = user;
    saveStore(store);

    const token = createSession(key);
    res.status(201).json({
      token,
      user: { username: user.username, createdAt: user.createdAt },
      runs: [],
    });
  });

  router.post('/login', (req: Request, res: Response) => {
    const rawUser = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawUser || !password) {
      res.status(400).json({ error: 'Please enter both username and password.' });
      return;
    }

    const key = rawUser.toLowerCase();
    const store = loadStore();
    const user = store.users[key];
    if (!user || !verifyPassword(password, user)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = createSession(key);
    res.json({
      token,
      user: { username: user.username, createdAt: user.createdAt },
      runs: user.runs,
    });
  });

  router.post('/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      sessions.delete(token);
    }
    res.json({ ok: true });
  });

  router.get('/runs', requireAuth, (req: AuthedRequest, res: Response) => {
    const key = req.authUsername!;
    const store = loadStore();
    const user = store.users[key];
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ runs: user.runs });
  });

  router.post('/runs', requireAuth, (req: AuthedRequest, res: Response) => {
    const key = req.authUsername!;
    const store = loadStore();
    const user = store.users[key];
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const b = req.body as Record<string, unknown>;
    const format =
      b.format === 'single' || b.format === 'series' || b.format === 'forecast'
        ? b.format
        : 'forecast';
    const policy =
      b.policy === 'retention' || b.policy === 'release' || b.policy === 'hybrid'
        ? b.policy
        : 'hybrid';

    const run: SavedSimulationRun = {
      id: `run-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      createdAt: new Date().toISOString(),
      label:
        typeof b.label === 'string' && b.label.trim()
          ? b.label.trim().slice(0, 80)
          : 'Overview Simulation Run',
      format,
      policy,
      daysCount: Math.round(finiteInRange(b.daysCount, 1, 60, 10)),
      roofAreaM2: finiteInRange(b.roofAreaM2, 1, 100000, 200),
      runoffCoefficient: finiteInRange(b.runoffCoefficient, 0.05, 1, 0.8),
      tankCapacityL: finiteInRange(b.tankCapacityL, 100, 10000000, 10000),
      initialStorageL: finiteInRange(b.initialStorageL, 0, 10000000, 4000),
      dailyDemandL: finiteInRange(b.dailyDemandL, 0, 1000000, 2000),
      minimumReserveL: finiteInRange(b.minimumReserveL, 0, 10000000, 1000),
      rainfallInput:
        typeof b.rainfallInput === 'string' ? b.rainfallInput.slice(0, 240) : '',
      totalRainfallMm: finiteInRange(b.totalRainfallMm, 0, 100000, 0),
      totalInflowL: finiteInRange(b.totalInflowL, 0, 100000000, 0),
      totalOverflowL: finiteInRange(b.totalOverflowL, 0, 100000000, 0),
      totalShortageL: finiteInRange(b.totalShortageL, 0, 100000000, 0),
      finalStorageL: finiteInRange(b.finalStorageL, 0, 10000000, 0),
    };

    user.runs = [run, ...user.runs].slice(0, MAX_RUNS_PER_USER);
    saveStore(store);

    res.status(201).json({ run, runs: user.runs });
  });

  return router;
}
