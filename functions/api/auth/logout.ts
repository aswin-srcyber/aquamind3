import { json, methodNotAllowed, type Ctx } from '../../_lib/types';
import { bearer, sessionKey } from '../../_lib/auth';

export const onRequest = async ({ request, env }: Ctx): Promise<Response> => {
  if (request.method !== 'POST') return methodNotAllowed();
  const token = bearer(request);
  if (token && env.AQUAMIND_KV) await env.AQUAMIND_KV.delete(sessionKey(token));
  return json({ ok: true });
};
