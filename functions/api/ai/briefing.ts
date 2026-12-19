import { json, readJson, methodNotAllowed, type Ctx } from '../../_lib/types';
import { generate, geminiErrorResponse, notConfigured, sanitizeContext } from '../../_lib/gemini';

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    headline: { type: 'STRING', description: 'One friendly short sentence (max 12 words) capturing the overall outlook.' },
    weatherPlainEnglish: { type: 'STRING', description: '1-2 simple sentences describing upcoming rain and dry days.' },
    whatToDoToday: { type: 'STRING', description: '1-2 clear, practical actions the person should take today with their stored water.' },
    watchOutFor: { type: 'STRING', description: '1 short sentence naming the main risk (overflow, running low, or all clear).' },
    checklist: { type: 'ARRAY', items: { type: 'STRING' }, description: '3 to 4 crisp everyday action items (each under 14 words).' },
    waterSavingTip: { type: 'STRING', description: 'One everyday household tip tailored to their demand and tank status.' },
  },
  required: ['headline', 'weatherPlainEnglish', 'whatToDoToday', 'watchOutFor', 'checklist', 'waterSavingTip'],
};

export const onRequest = async ({ request, env }: Ctx): Promise<Response> => {
  if (request.method !== 'POST') return methodNotAllowed();
  if (!env.GEMINI_API_KEY?.trim()) return notConfigured('The AI briefing');

  const context = sanitizeContext((await readJson(request)).context);
  if (!context) return json({ error: 'Missing building and forecast details for briefing.' }, 400);

  try {
    const raw = await generate(env, {
      system:
        'You translate rainwater tank data and weather forecasts into a calm, friendly, jargon-free daily briefing for normal people. Keep every field short, practical, and easy to skim.',
      text: `Summarize this building's next 10 days for an everyday homeowner or caretaker:\n${context}`,
      schema: SCHEMA,
    });
    if (!raw) return json({ error: 'Could not generate briefing summary.' }, 502);
    const p = JSON.parse(raw) as Record<string, unknown>;
    return json({
      headline: String(p.headline ?? 'Your 10-day rainwater summary'),
      weatherPlainEnglish: String(p.weatherPlainEnglish ?? ''),
      whatToDoToday: String(p.whatToDoToday ?? ''),
      watchOutFor: String(p.watchOutFor ?? ''),
      checklist: Array.isArray(p.checklist) ? p.checklist.map(String).slice(0, 5) : [],
      waterSavingTip: String(p.waterSavingTip ?? ''),
    });
  } catch (err) {
    return geminiErrorResponse(err);
  }
};
