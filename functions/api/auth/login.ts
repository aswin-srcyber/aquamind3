import { json, readJson, methodNotAllowed, type Ctx } from '../../_lib/types';
import { createSession, getKv, hashPassword, loadUser, safeEqual } from '../../_lib/auth';

export const onRequest = async ({ request, env }: Ctx): Promise<Response> => {
  if (request.method !== 'POST') return methodNotAllowed();
  const kv = getKv(env);
  if (kv instanceof Response) return kv;

  const body = await readJson(request);
  const rawUser = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!rawUser || !password) return json({ error: 'Please enter both username and password.' }, 400);

  const key = rawUser.toLowerCase();
  const user = await loadUser(kv, key);
  if (!user || !safeEqual(await hashPassword(password, user.salt), user.passwordHash)) {
    return json({ error: 'Invalid username or password.' }, 401);
  }
  const token = await createSession(kv, key);
  return json({ token, user: { username: user.username, createdAt: user.createdAt }, runs: user.runs });
};
