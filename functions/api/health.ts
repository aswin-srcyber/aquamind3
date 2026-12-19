import { json } from '../_lib/types';
export const onRequest = async (): Promise<Response> => json({ status: 'ok', service: 'aquamind' });
