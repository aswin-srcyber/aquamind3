import { json, readJson, methodNotAllowed, type Ctx } from '../../_lib/types';
import { MAX_DESCRIPTION_CHARS, clampNum, generate, geminiErrorResponse, notConfigured } from '../../_lib/gemini';

const num = { type: 'NUMBER' };
const SCHEMA = {
  type: 'OBJECT',
  properties: {
    name: { type: 'STRING', description: 'Short friendly label for the home or building.' },
    locationName: { type: 'STRING', description: 'City and country label.' },
    latitude: num, longitude: num, roofAreaM2: num, runoffCoefficient: num,
    tankCapacityL: num, initialStorageL: num, dailyDemandL: num, minimumReserveL: num,
    activePolicy: { type: 'STRING', enum: ['retention', 'release', 'hybrid'] },
    explanation: { type: 'STRING', description: '2 simple sentences explaining the estimates in everyday language.' },
  },
  required: ['name', 'locationName', 'latitude', 'longitude', 'roofAreaM2', 'runoffCoefficient', 'tankCapacityL', 'initialStorageL', 'dailyDemandL', 'minimumReserveL', 'activePolicy', 'explanation'],
};

export const onRequest = async ({ request, env }: Ctx): Promise<Response> => {
  if (request.method !== 'POST') return methodNotAllowed();
  if (!env.GEMINI_API_KEY?.trim()) return notConfigured('The Smart Home Setup helper');

  const body = await readJson(request);
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!description || description.length > MAX_DESCRIPTION_CHARS) {
    return json({ error: 'Please describe your home in 1–3 short sentences (under 800 characters).' }, 400);
  }

  try {
    const raw = await generate(env, {
      system:
        'You help everyday people set up their home rainwater tank without needing engineering terms. Given a plain-English home description, return realistic practical estimates for roof area (m²), runoff coefficient (0.65-0.95 depending on roof material), tank capacity (liters), current starting storage (liters), daily family/building water demand (liters), minimum reserve (liters, roughly 10-20% of tank capacity), approximate city latitude/longitude, best starting policy (retention, release, or hybrid), and a friendly 2-sentence plain-English explanation of what you assumed.',
      text: `Estimate rainwater setup settings for this place:\n"${description}"`,
      schema: SCHEMA,
    });
    if (!raw) return json({ error: 'Could not estimate home settings.' }, 502);
    const p = JSON.parse(raw) as Record<string, unknown>;

    const tankCapacityL = Math.round(clampNum(p.tankCapacityL, 500, 500000, 5000));
    const initialStorageL = Math.round(clampNum(p.initialStorageL, 0, tankCapacityL, Math.round(tankCapacityL * 0.45)));
    const minimumReserveL = Math.round(clampNum(p.minimumReserveL, 0, tankCapacityL * 0.85, Math.round(tankCapacityL * 0.12)));
    const policy = p.activePolicy === 'retention' || p.activePolicy === 'release' || p.activePolicy === 'hybrid' ? p.activePolicy : 'hybrid';

    return json({
      name: String(p.name ?? 'My Home Tank').slice(0, 80),
      locationName: String(p.locationName ?? 'Bengaluru, IN').slice(0, 80),
      latitude: Number(clampNum(p.latitude, -90, 90, 12.9716).toFixed(4)),
      longitude: Number(clampNum(p.longitude, -180, 180, 77.5946).toFixed(4)),
      roofAreaM2: Math.round(clampNum(p.roofAreaM2, 10, 20000, 120)),
      runoffCoefficient: Number(clampNum(p.runoffCoefficient, 0.4, 0.98, 0.82).toFixed(2)),
      tankCapacityL, initialStorageL,
      dailyDemandL: Math.round(clampNum(p.dailyDemandL, 50, 200000, 600)),
      minimumReserveL,
      activePolicy: policy,
      explanation: String(p.explanation ?? 'These estimates are based on a typical home with your description.'),
    });
  } catch (err) {
    return geminiErrorResponse(err);
  }
};
