import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';
import { VSCODE_BUNDLE_EXTRAS } from './src/data/vscodeBundleExtras.ts';
import { createGeminiRouter } from './server/geminiRoutes.ts';
import { createAuthRouter } from './server/authRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Explicit allowlist of safe project root files and source directories for ZIP export.
// Strictly excludes node_modules, dist, .git, .env, and any uploaded assets in public/assets/aistudio.
const ZIP_ALLOWED_FILES = [
  '.env.example',
  '.gitignore',
  'index.html',
  'metadata.json',
  'package.json',
  'server.ts',
  'tsconfig.json',
  'vite.config.ts',
];

const ZIP_ALLOWED_DIRS = ['src', 'server'];

const EXCLUDED_SEGMENTS = new Set([
  'node_modules',
  'dist',
  '.git',
  '.env',
  'data',
  'aistudio',
]);

function isSafeRelativePath(candidate: string): boolean {
  const resolved = path.resolve(ROOT_DIR, candidate);
  if (!resolved.startsWith(ROOT_DIR + path.sep)) {
    return false;
  }
  const rel = path.relative(ROOT_DIR, resolved);
  const parts = rel.split(path.sep);
  return !parts.some((seg) => EXCLUDED_SEGMENTS.has(seg) || seg.startsWith('.env') && seg !== '.env.example');
}

function addDirectoryToZip(zip: JSZip, relativeDir: string, archivePrefix: string): void {
  const absDir = path.resolve(ROOT_DIR, relativeDir);
  if (!absDir.startsWith(ROOT_DIR + path.sep) || !fs.existsSync(absDir)) {
    return;
  }
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  for (const entry of entries) {
    if (EXCLUDED_SEGMENTS.has(entry.name)) continue;
    const childRel = path.join(relativeDir, entry.name);
    if (!isSafeRelativePath(childRel)) continue;

    const absChild = path.resolve(ROOT_DIR, childRel);
    const posixRel = childRel.split(path.sep).join('/');
    if (entry.isDirectory()) {
      addDirectoryToZip(zip, childRel, archivePrefix);
    } else if (entry.isFile()) {
      const content = fs.readFileSync(absChild);
      zip.file(`${archivePrefix}/${posixRel}`, content);
    }
  }
}

interface OpenMeteoResponse {
  daily?: {
    time?: string[];
    precipitation_sum?: Array<number | null>;
    temperature_2m_max?: Array<number | null>;
    temperature_2m_min?: Array<number | null>;
    relative_humidity_2m_mean?: Array<number | null>;
    wind_speed_10m_max?: Array<number | null>;
  };
}

function mapOpenMeteoDays(data: OpenMeteoResponse) {
  const daily = data.daily;
  if (!daily || !Array.isArray(daily.time)) {
    return [];
  }
  const todayIso = new Date().toISOString().slice(0, 10);
  return daily.time.map((date, idx) => ({
    date,
    rainfallMm: Number(daily.precipitation_sum?.[idx] ?? 0),
    tempMaxC: Number(daily.temperature_2m_max?.[idx] ?? 26),
    tempMinC: Number(daily.temperature_2m_min?.[idx] ?? 18),
    humidityPct: Number(daily.relative_humidity_2m_mean?.[idx] ?? 75),
    windSpeedKmh: Number(daily.wind_speed_10m_max?.[idx] ?? 10),
    source: date < todayIso ? ('historical' as const) : ('forecast' as const),
  }));
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '7mb' }));

  app.use('/api/ai', createGeminiRouter());
  app.use('/api/auth', createAuthRouter());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'aquamind' });
  });

  // Safe fixed-host proxy to Open-Meteo (validates finite coordinates, zero SSRF surface)
  app.get('/api/weather', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      res.status(400).json({ error: 'Invalid coordinates. Provide finite lat (-90..90) and lon (-180..180).' });
      return;
    }

    try {
      const apiUrl = new URL('https://api.open-meteo.com/v1/forecast');
      apiUrl.searchParams.set('latitude', lat.toFixed(4));
      apiUrl.searchParams.set('longitude', lon.toFixed(4));
      apiUrl.searchParams.set('past_days', '14');
      apiUrl.searchParams.set('forecast_days', '10');
      apiUrl.searchParams.set(
        'daily',
        'precipitation_sum,temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean,wind_speed_10m_max'
      );
      apiUrl.searchParams.set('timezone', 'auto');

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const upstream = await fetch(apiUrl.toString(), { signal: controller.signal });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ error: 'Upstream weather provider returned an error.' });
        return;
      }

      const json = (await upstream.json()) as OpenMeteoResponse;
      const allDays = mapOpenMeteoDays(json);
      const historical = allDays.filter((d) => d.source === 'historical');
      const forecast = allDays.filter((d) => d.source === 'forecast');

      res.json({
        source: 'open-meteo',
        historical,
        forecast,
      });
    } catch {
      res.status(503).json({
        error: 'Live weather service unreachable. Use local illustrative forecast fallback.',
      });
    }
  });

  // Generates a clean, downloadable VS Code-ready AquaMind .zip archive
  app.get('/api/download-vscode-zip', async (_req: Request, res: Response) => {
    try {
      const zip = new JSZip();
      const prefix = 'aquamind';

      for (const fileName of ZIP_ALLOWED_FILES) {
        if (!isSafeRelativePath(fileName)) continue;
        const absFile = path.resolve(ROOT_DIR, fileName);
        if (fs.existsSync(absFile) && fs.statSync(absFile).isFile()) {
          zip.file(`${prefix}/${fileName}`, fs.readFileSync(absFile));
        }
      }

      for (const dirName of ZIP_ALLOWED_DIRS) {
        addDirectoryToZip(zip, dirName, prefix);
      }

      for (const extra of VSCODE_BUNDLE_EXTRAS) {
        zip.file(`${prefix}/${extra.path}`, extra.content);
      }

      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="AquaMind-VSCode-Project.zip"'
      );
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(buffer);
    } catch {
      res.status(500).json({ error: 'Unable to generate VS Code ZIP archive.' });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AquaMind server listening on http://localhost:${PORT}`);
  });
}

createApp();
