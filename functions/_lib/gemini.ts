import { json, type Env } from './types';

export const MAX_QUESTION_CHARS = 1200;
export const MAX_DESCRIPTION_CHARS = 800;
export const MAX_CONTEXT_CHARS = 4000;
export const MAX_IMAGE_BASE64_BYTES = 5_500_000;
export const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const sanitizeContext = (raw: unknown): string =>
  typeof raw === 'string' ? raw.slice(0, MAX_CONTEXT_CHARS).trim() : '';

export function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function notConfigured(what: string): Response {
  return json({ error: `${what} is not configured yet. Add GEMINI_API_KEY as a secret in Cloudflare Pages settings.` }, 503);
}

interface GenerateOpts {
  system: string;
  text: string;
  image?: { mimeType: string; data: string };
  schema?: Record<string, unknown>;
}

export class GeminiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function generate(env: Env, opts: GenerateOpts): Promise<string> {
  const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const parts: Record<string, unknown>[] = [];
  if (opts.image) parts.push({ inlineData: { mimeType: opts.image.mimeType, data: opts.image.data } });
  parts.push({ text: opts.text });

  const body: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: [{ role: 'user', parts }],
  };
  if (opts.schema) {
    body.generationConfig = { responseMimeType: 'application/json', responseSchema: opts.schema };
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY! },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok) throw new GeminiError(res.status, await res.text().catch(() => ''));
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
}

export function geminiErrorResponse(err: unknown): Response {
  const status = err instanceof GeminiError ? err.status : 0;
  if (status === 400 || status === 403) {
    return json({ error: 'The AI service could not verify the API key. Please check the GEMINI_API_KEY secret.' }, 403);
  }
  if (status === 429) {
    return json({ error: 'AI request limit reached right now. Please wait a moment and try again.' }, 429);
  }
  return json({ error: 'The AI helper ran into a temporary issue. Please try again in a moment.' }, 502);
}
