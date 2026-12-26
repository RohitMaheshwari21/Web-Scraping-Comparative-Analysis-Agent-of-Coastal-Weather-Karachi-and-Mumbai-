import { areas } from '../public/areas.js';
import { loadWeather, metrics, summarize } from './weather.js';
import { builtIn, explain } from './explain.js';

export function localDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
}

export async function comparison(url) {
  const metric = url.searchParams.get('metric') || 'temperature_2m';
  const date = url.searchParams.get('date') || localDate();
  const parsed = new Date(date + 'T00:00:00Z');
  if (!Object.hasOwn(metrics, metric) || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    return { status: 400, body: { error: 'Choose a supported metric and a valid date.' } };
  }
  try {
    const points = ['from','to'].map((key,index) => areas[url.searchParams.get(key) ?? index]);
    if (points.some(point => !Array.isArray(point))) return {status:400,body:{error:'Invalid location'}};
    const rows = await loadWeather(metric, date, fetch, points.map(([name,lat,lon])=>({name,lat,lon}))); 
    const stats = summarize(rows);
    const unit = metrics[metric].unit === '%' ? 'percentage points' : metrics[metric].unit;
    const evidence = builtIn(stats, unit, points.map(point=>point[0]));
    const answer = url.searchParams.get('explain') === '1' && stats.matched
      ? await explain(evidence) : { provider: 'Built-in analysis', text: evidence };
    return { status: 200, body: { date, metric: metrics[metric], rows, stats, evidence, answer } };
  } catch (error) {
    const detail = error.message.startsWith('The source returned the same grid point')
      ? error.message : 'Weather data is unavailable for this date. Try today or a recent date.';
    return { status: 502, body: { error: detail } };
  }
}
