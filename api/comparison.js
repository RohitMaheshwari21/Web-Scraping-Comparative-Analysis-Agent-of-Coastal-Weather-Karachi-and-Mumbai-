import { comparison } from '../lib/route.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Use GET.' });
  const { status, body } = await comparison(new URL(req.url, 'https://localhost'));
  res.setHeader('Cache-Control', status === 200 && new URL(req.url, 'https://localhost')
    .searchParams.get('explain') !== '1' ? 'public, s-maxage=900' : 'no-store');
  return res.status(status).json(body);
}
