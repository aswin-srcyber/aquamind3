// Cloudflare Worker entry: serves /api/* via the handlers in functions/, static files via the assets binding.
import type { Env } from '../functions/_lib/types';
import { onRequest as health } from '../functions/api/health';
import { onRequest as weather } from '../functions/api/weather';
import { onRequest as register } from '../functions/api/auth/register';
import { onRequest as login } from '../functions/api/auth/login';
import { onRequest as logout } from '../functions/api/auth/logout';
import { onRequest as runs } from '../functions/api/auth/runs';
import { onRequest as ask } from '../functions/api/ai/ask';
import { onRequest as briefing } from '../functions/api/ai/briefing';
import { onRequest as estimateHome } from '../functions/api/ai/estimate-home';

type Handler = (ctx: { request: Request; env: Env }) => Promise<Response>;

const ROUTES: Record<string, Handler> = {
  '/api/health': health,
  '/api/weather': weather,
  '/api/auth/register': register,
  '/api/auth/login': login,
  '/api/auth/logout': logout,
  '/api/auth/runs': runs,
  '/api/ai/ask': ask,
  '/api/ai/briefing': briefing,
  '/api/ai/estimate-home': estimateHome,
};

interface WorkerEnv extends Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const { pathname } = new URL(request.url);
    const handler = ROUTES[pathname.replace(/\/$/, '')];
    if (handler) return handler({ request, env });
    if (pathname.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'Not found.' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return env.ASSETS.fetch(request);
  },
};
