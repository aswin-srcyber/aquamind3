import { Router, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_QUESTION_CHARS = 1200;
const MAX_DESCRIPTION_CHARS = 800;
const MAX_CONTEXT_CHARS = 4000;
const MAX_IMAGE_BASE64_BYTES = 5_500_000; // ~4 MB binary image

let cachedAi: GoogleGenAI | null = null;
let cachedKey: string | undefined;

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    return null;
  }
  if (!cachedAi || cachedKey !== key) {
    cachedAi = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKey = key;
  }
  return cachedAi;
}

function handleGeminiError(err: unknown, res: Response): void {
  const message = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;

  if (status === 403 || message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
    res.status(403).json({
      error: 'The AI service could not verify the API key. Please check Settings > Secrets.',
    });
    return;
  }
  if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
    res.status(429).json({
      error: 'AI request limit reached right now. Please wait a moment and try again.',
    });
    return;
  }
  res.status(502).json({
    error: 'The AI helper ran into a temporary issue. Please try again in a moment.',
  });
}

function sanitizeContext(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.slice(0, MAX_CONTEXT_CHARS).trim();
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function createGeminiRouter(): Router {
  const router = Router();

  // 1. Everyday plain-English Q&A + optional roof/tank/gutter photo check
  router.post('/ask', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'The AI helper is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const context = sanitizeContext(req.body?.context);
    const image = req.body?.image as { mimeType?: unknown; data?: unknown } | undefined;

    const hasImage =
      image &&
      typeof image.mimeType === 'string' &&
      ALLOWED_IMAGE_MIME.has(image.mimeType) &&
      typeof image.data === 'string' &&
      image.data.length > 0 &&
      image.data.length <= MAX_IMAGE_BASE64_BYTES;

    if (image && !hasImage) {
      res.status(400).json({
        error: 'Please upload a JPEG, PNG, or WebP photo smaller than 4 MB.',
      });
      return;
    }

    const question =
      rawQuestion || (hasImage ? 'Please inspect this roof, gutter, or rainwater tank photo and give simple maintenance tips.' : '');

    if (!question || question.length > MAX_QUESTION_CHARS) {
      res.status(400).json({
        error: 'Please enter a short question (under 1,200 characters).',
      });
      return;
    }

    const systemInstruction = [
      'You are AquaMind, a friendly everyday rainwater helper for homeowners, apartment residents, and building caretakers.',
      'Write in plain, warm, easy-to-understand English. Avoid engineering jargon, Greek letters, or math equations unless the user asks for them.',
      'Ground your advice in the user\'s current tank, roof, forecast, and alert numbers when provided.',
      'Keep answers concise (about 80 to 180 words) using short sentences and simple bullet points when helpful.',
      'If the user shares a photo of a roof, gutter, or tank, describe what you notice visually, list 2-4 practical maintenance or cleanliness tips, and briefly remind them that a photo check is general guidance and not a professional structural or water-safety test.',
      'If they ask about drinking rainwater, remind them rainwater needs proper filtration/disinfection before drinking.',
    ].join(' ');

    const userPrompt = context
      ? `Here is the user's current AquaMind setup and 10-day outlook:\n${context}\n\nUser question: ${question}`
      : question;

    try {
      const input = hasImage
        ? [
            {
              type: 'image' as const,
              mime_type: image.mimeType as string,
              data: image.data as string,
            },
            {
              type: 'text' as const,
              text: userPrompt,
            },
          ]
        : userPrompt;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const answer = interaction.output_text?.trim();
      if (!answer) {
        res.status(502).json({ error: 'The AI helper returned an empty reply. Please try again.' });
        return;
      }

      res.json({ answer });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  // 2. One-click plain-English 10-day briefing + rainy-day checklist
  router.post('/briefing', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'The AI briefing is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const context = sanitizeContext(req.body?.context);
    if (!context) {
      res.status(400).json({ error: 'Missing building and forecast details for briefing.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You translate rainwater tank data and weather forecasts into a calm, friendly, jargon-free daily briefing for normal people. Keep every field short, practical, and easy to skim.',
        input: `Summarize this building's next 10 days for an everyday homeowner or caretaker:\n${context}`,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: {
                type: 'string',
                description: 'One friendly short sentence (max 12 words) capturing the overall outlook.',
              },
              weatherPlainEnglish: {
                type: 'string',
                description: '1-2 simple sentences describing upcoming rain and dry days.',
              },
              whatToDoToday: {
                type: 'string',
                description: '1-2 clear, practical actions the person should take today with their stored water.',
              },
              watchOutFor: {
                type: 'string',
                description: '1 short sentence naming the main risk (overflow, running low, or all clear).',
              },
              checklist: {
                type: 'array',
                items: { type: 'string' },
                description: '3 to 4 crisp everyday action items (each under 14 words).',
              },
              waterSavingTip: {
                type: 'string',
                description: 'One everyday household tip tailored to their demand and tank status.',
              },
            },
            required: [
              'headline',
              'weatherPlainEnglish',
              'whatToDoToday',
              'watchOutFor',
              'checklist',
              'waterSavingTip',
            ],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Could not generate briefing summary.' });
        return;
      }

      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      res.json({
        headline: String(parsed.headline ?? 'Your 10-day rainwater summary'),
        weatherPlainEnglish: String(parsed.weatherPlainEnglish ?? ''),
        whatToDoToday: String(parsed.whatToDoToday ?? ''),
        watchOutFor: String(parsed.watchOutFor ?? ''),
        checklist: Array.isArray(parsed.checklist)
          ? parsed.checklist.map((item) => String(item)).slice(0, 5)
          : [],
        waterSavingTip: String(parsed.waterSavingTip ?? ''),
      });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  // 3. Smart Home Setup Helper (plain-English home description -> BuildingConfig estimate)
  router.post('/estimate-home', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'The Smart Home Setup helper is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    if (!description || description.length > MAX_DESCRIPTION_CHARS) {
      res.status(400).json({
        error: 'Please describe your home in 1–3 short sentences (under 800 characters).',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You help everyday people set up their home rainwater tank without needing engineering terms. Given a plain-English home description, return realistic practical estimates for roof area (m²), runoff coefficient (0.65-0.95 depending on roof material), tank capacity (liters), current starting storage (liters), daily family/building water demand (liters), minimum reserve (liters, roughly 10-20% of tank capacity), approximate city latitude/longitude, best starting policy (retention, release, or hybrid), and a friendly 2-sentence plain-English explanation of what you assumed.',
        input: `Estimate rainwater setup settings for this place:\n"${description}"`,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              name: { type: 'string', description: 'Short friendly label for the home or building.' },
              locationName: { type: 'string', description: 'City and country label.' },
              latitude: { type: 'number' },
              longitude: { type: 'number' },
              roofAreaM2: { type: 'number' },
              runoffCoefficient: { type: 'number' },
              tankCapacityL: { type: 'number' },
              initialStorageL: { type: 'number' },
              dailyDemandL: { type: 'number' },
              minimumReserveL: { type: 'number' },
              activePolicy: { type: 'string', enum: ['retention', 'release', 'hybrid'] },
              explanation: {
                type: 'string',
                description: '2 simple sentences explaining the estimates in everyday language.',
              },
            },
            required: [
              'name',
              'locationName',
              'latitude',
              'longitude',
              'roofAreaM2',
              'runoffCoefficient',
              'tankCapacityL',
              'initialStorageL',
              'dailyDemandL',
              'minimumReserveL',
              'activePolicy',
              'explanation',
            ],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Could not estimate home settings.' });
        return;
      }

      const p = JSON.parse(rawJson) as Record<string, unknown>;
      const tankCapacityL = Math.round(clampNum(p.tankCapacityL, 500, 500000, 5000));
      const initialStorageL = Math.round(clampNum(p.initialStorageL, 0, tankCapacityL, Math.round(tankCapacityL * 0.45)));
      const minimumReserveL = Math.round(clampNum(p.minimumReserveL, 0, tankCapacityL * 0.85, Math.round(tankCapacityL * 0.12)));
      const policy =
        p.activePolicy === 'retention' || p.activePolicy === 'release' || p.activePolicy === 'hybrid'
          ? p.activePolicy
          : 'hybrid';

      res.json({
        name: String(p.name ?? 'My Home Tank').slice(0, 80),
        locationName: String(p.locationName ?? 'Bengaluru, IN').slice(0, 80),
        latitude: Number(clampNum(p.latitude, -90, 90, 12.9716).toFixed(4)),
        longitude: Number(clampNum(p.longitude, -180, 180, 77.5946).toFixed(4)),
        roofAreaM2: Math.round(clampNum(p.roofAreaM2, 10, 20000, 120)),
        runoffCoefficient: Number(clampNum(p.runoffCoefficient, 0.4, 0.98, 0.82).toFixed(2)),
        tankCapacityL,
        initialStorageL,
        dailyDemandL: Math.round(clampNum(p.dailyDemandL, 50, 200000, 600)),
        minimumReserveL,
        activePolicy: policy,
        explanation: String(p.explanation ?? 'These estimates are based on a typical home with your description.'),
      });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  return router;
}
