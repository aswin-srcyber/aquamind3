import { json, readJson, methodNotAllowed, type Ctx } from '../../_lib/types';
import { MAX_RUNS_PER_USER, finiteInRange, getKv, loadUser, randomHex, requireUser, userKey } from '../../_lib/auth';

export const onRequest = async ({ request, env }: Ctx): Promise<Response> => {
  const kv = getKv(env);
  if (kv instanceof Response) return kv;
  const auth = await requireUser(request, kv);
  if (auth instanceof Response) return auth;
  const user = await loadUser(kv, auth.key);
  if (!user) return json({ error: 'Account not found.' }, 404);

  if (request.method === 'GET') return json({ runs: user.runs });
  if (request.method !== 'POST') return methodNotAllowed();

  const b = await readJson(request);
  const format = b.format === 'single' || b.format === 'series' || b.format === 'forecast' ? b.format : 'forecast';
  const policy = b.policy === 'retention' || b.policy === 'release' || b.policy === 'hybrid' ? b.policy : 'hybrid';

  const run = {
    id: `run-${Date.now()}-${randomHex(3)}`,
    createdAt: new Date().toISOString(),
    label: typeof b.label === 'string' && b.label.trim() ? b.label.trim().slice(0, 80) : 'Overview Simulation Run',
    format,
    policy,
    daysCount: Math.round(finiteInRange(b.daysCount, 1, 60, 10)),
    roofAreaM2: finiteInRange(b.roofAreaM2, 1, 100000, 200),
    runoffCoefficient: finiteInRange(b.runoffCoefficient, 0.05, 1, 0.8),
    tankCapacityL: finiteInRange(b.tankCapacityL, 100, 10000000, 10000),
    initialStorageL: finiteInRange(b.initialStorageL, 0, 10000000, 4000),
    dailyDemandL: finiteInRange(b.dailyDemandL, 0, 1000000, 2000),
    minimumReserveL: finiteInRange(b.minimumReserveL, 0, 10000000, 1000),
    rainfallInput: typeof b.rainfallInput === 'string' ? b.rainfallInput.slice(0, 240) : '',
    totalRainfallMm: finiteInRange(b.totalRainfallMm, 0, 100000, 0),
    totalInflowL: finiteInRange(b.totalInflowL, 0, 100000000, 0),
    totalOverflowL: finiteInRange(b.totalOverflowL, 0, 100000000, 0),
    totalShortageL: finiteInRange(b.totalShortageL, 0, 100000000, 0),
    finalStorageL: finiteInRange(b.finalStorageL, 0, 10000000, 0),
  };
  user.runs = [run, ...user.runs].slice(0, MAX_RUNS_PER_USER);
  await kv.put(userKey(auth.key), JSON.stringify(user));
  return json({ run, runs: user.runs }, 201);
};
