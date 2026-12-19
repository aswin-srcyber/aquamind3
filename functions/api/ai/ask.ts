import { json, readJson, methodNotAllowed, type Ctx } from '../../_lib/types';
import {
  ALLOWED_IMAGE_MIME, MAX_IMAGE_BASE64_BYTES, MAX_QUESTION_CHARS,
  generate, geminiErrorResponse, notConfigured, sanitizeContext,
} from '../../_lib/gemini';

const SYSTEM = [
  'You are AquaMind, a friendly everyday rainwater helper for homeowners, apartment residents, and building caretakers.',
  'Write in plain, warm, easy-to-understand English. Avoid engineering jargon, Greek letters, or math equations unless the user asks for them.',
  "Ground your advice in the user's current tank, roof, forecast, and alert numbers when provided.",
  'Keep answers concise (about 80 to 180 words) using short sentences and simple bullet points when helpful.',
  'If the user shares a photo of a roof, gutter, or tank, describe what you notice visually, list 2-4 practical maintenance or cleanliness tips, and briefly remind them that a photo check is general guidance and not a professional structural or water-safety test.',
  'If they ask about drinking rainwater, remind them rainwater needs proper filtration/disinfection before drinking.',
].join(' ');

export const onRequest = async ({ request, env }: Ctx): Promise<Response> => {
  if (request.method !== 'POST') return methodNotAllowed();
  if (!env.GEMINI_API_KEY?.trim()) return notConfigured('The AI helper');

  const body = await readJson(request);
  const rawQuestion = typeof body.question === 'string' ? body.question.trim() : '';
  const context = sanitizeContext(body.context);
  const image = body.image as { mimeType?: unknown; data?: unknown } | undefined;

  const hasImage =
    !!image &&
    typeof image.mimeType === 'string' &&
    ALLOWED_IMAGE_MIME.has(image.mimeType) &&
    typeof image.data === 'string' &&
    image.data.length > 0 &&
    image.data.length <= MAX_IMAGE_BASE64_BYTES;

  if (image && !hasImage) return json({ error: 'Please upload a JPEG, PNG, or WebP photo smaller than 4 MB.' }, 400);

  const question =
    rawQuestion || (hasImage ? 'Please inspect this roof, gutter, or rainwater tank photo and give simple maintenance tips.' : '');
  if (!question || question.length > MAX_QUESTION_CHARS) {
    return json({ error: 'Please enter a short question (under 1,200 characters).' }, 400);
  }

  const text = context
    ? `Here is the user's current AquaMind setup and 10-day outlook:\n${context}\n\nUser question: ${question}`
    : question;

  try {
    const answer = await generate(env, {
      system: SYSTEM,
      text,
      image: hasImage ? { mimeType: image!.mimeType as string, data: image!.data as string } : undefined,
    });
    if (!answer) return json({ error: 'The AI helper returned an empty reply. Please try again.' }, 502);
    return json({ answer });
  } catch (err) {
    return geminiErrorResponse(err);
  }
};
