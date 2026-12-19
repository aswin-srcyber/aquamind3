import { json, type Ctx } from '../_lib/types';

type Daily = {
  time?: string[];
  precipitation_sum?: Array<number | null>;
  temperature_2m_max?: Array<number | null>;
  temperature_2m_min?: Array<number | null>;
  relative_humidity_2m_mean?: Array<number | null>;
  wind_speed_10m_max?: Array<number | null>;
};

export const onRequest = async ({ request }: Ctx): Promise<Response> => {
  const url = new URL(request.url);
  const lat = Number(url.searchParams.get('lat'));
  const lon = Number(url.searchParams.get('lon'));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return json({ error: 'Invalid coordinates. Provide finite lat (-90..90) and lon (-180..180).' }, 400);
  }
  try {
    const api = new URL('https://api.open-meteo.com/v1/forecast');
    api.searchParams.set('latitude', lat.toFixed(4));
    api.searchParams.set('longitude', lon.toFixed(4));
    api.searchParams.set('past_days', '14');
    api.searchParams.set('forecast_days', '10');
    api.searchParams.set('daily', 'precipitation_sum,temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean,wind_speed_10m_max');
    api.searchParams.set('timezone', 'auto');
    const upstream = await fetch(api.toString(), { signal: AbortSignal.timeout(8000) });
    if (!upstream.ok) return json({ error: 'Upstream weather provider returned an error.' }, 502);

    const daily = ((await upstream.json()) as { daily?: Daily }).daily;
    const todayIso = new Date().toISOString().slice(0, 10);
    const all = Array.isArray(daily?.time)
      ? daily!.time!.map((date, i) => ({
          date,
          rainfallMm: Number(daily!.precipitation_sum?.[i] ?? 0),
          tempMaxC: Number(daily!.temperature_2m_max?.[i] ?? 26),
          tempMinC: Number(daily!.temperature_2m_min?.[i] ?? 18),
          humidityPct: Number(daily!.relative_humidity_2m_mean?.[i] ?? 75),
          windSpeedKmh: Number(daily!.wind_speed_10m_max?.[i] ?? 10),
          source: date < todayIso ? ('historical' as const) : ('forecast' as const),
        }))
      : [];
    return json({
      source: 'open-meteo',
      historical: all.filter((d) => d.source === 'historical'),
      forecast: all.filter((d) => d.source === 'forecast'),
    });
  } catch {
    return json({ error: 'Live weather service unreachable. Use local illustrative forecast fallback.' }, 503);
  }
};
