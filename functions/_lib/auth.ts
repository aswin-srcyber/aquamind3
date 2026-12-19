import { json, type Env, type KVNamespaceLike } from './types';

export const SESSION_TTL_S = 60 * 60 * 24;
export const MAX_RUNS_PER_USER = 25;
export const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;

export interface StoredUser {
  username: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
  runs: Record<string, unknown>[];
}

const enc = new TextEncoder();
const toHex = (buf: ArrayBuffer | Uint8Array) =>
  Array.from(new Uint8Array(buf as ArrayBuffer), (b) => b.toString(16).padStart(2, '0')).join('');

export function randomHex(bytes: number): string {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 },
    key,
    256
  );
  return toHex(bits);
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function getKv(env: Env): KVNamespaceLike | Response {
  if (!env.AQUAMIND_KV) {
    return json(
      { error: 'Sign-in storage is not configured. Bind a KV namespace named AQUAMIND_KV in Cloudflare Pages settings.' },
      503
    );
  }
  return env.AQUAMIND_KV;
}

export const userKey = (u: string) => `user:${u}`;
export const sessionKey = (t: string) => `session:${t}`;

export async function loadUser(kv: KVNamespaceLike, key: string): Promise<StoredUser | null> {
  const raw = await kv.get(userKey(key));
  return raw ? (JSON.parse(raw) as StoredUser) : null;
}

export async function createSession(kv: KVNamespaceLike, username: string): Promise<string> {
  const token = randomHex(32);
  await kv.put(sessionKey(token), username, { expirationTtl: SESSION_TTL_S });
  return token;
}

export function bearer(request: Request): string | null {
  const h = request.headers.get('Authorization');
  if (!h || !h.startsWith('Bearer ')) return null;
  const t = h.slice(7).trim();
  return t || null;
}

export async function requireUser(
  request: Request,
  kv: KVNamespaceLike
): Promise<{ key: string } | Response> {
  const token = bearer(request);
  if (!token) return json({ error: 'Please sign in with your username and password.' }, 401);
  const key = await kv.get(sessionKey(token));
  if (!key) return json({ error: 'Your session expired. Please sign in again.' }, 401);
  return { key };
}

export function finiteInRange(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
