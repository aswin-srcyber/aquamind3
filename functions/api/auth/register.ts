import { json, readJson, methodNotAllowed, type Ctx } from '../../_lib/types';
import { USERNAME_RE, createSession, getKv, hashPassword, loadUser, randomHex, userKey, type StoredUser } from '../../_lib/auth';

export const onRequest = async ({ request, env }: Ctx): Promise<Response> => {
  if (request.method !== 'POST') return methodNotAllowed();
  const kv = getKv(env);
  if (kv instanceof Response) return kv;

  const body = await readJson(request);
  const rawUser = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!USERNAME_RE.test(rawUser)) {
    return json({ error: 'Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens.' }, 400);
  }
  if (password.length < 6 || password.length > 128) {
    return json({ error: 'Password must be between 6 and 128 characters.' }, 400);
  }

  const key = rawUser.toLowerCase();
  if (await loadUser(kv, key)) {
    return json({ error: 'That username is already registered. Please sign in instead.' }, 409);
  }

  const salt = randomHex(16);
  const user: StoredUser = {
    username: rawUser,
    salt,
    passwordHash: await hashPassword(password, salt),
    createdAt: new Date().toISOString(),
    runs: [],
  };
  await kv.put(userKey(key), JSON.stringify(user));
  const token = await createSession(kv, key);
  return json({ token, user: { username: user.username, createdAt: user.createdAt }, runs: [] }, 201);
};
