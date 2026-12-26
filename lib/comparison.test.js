import assert from 'node:assert/strict';
import test from 'node:test';
import { compare, loadWeather, summarize } from './weather.js';
import { explain, builtIn } from './explain.js';
import { comparison } from './route.js';

const metric = 'temperature_2m';
const coast = { time: ['2026-12-26T12:00', '2026-12-26T13:00'], [metric]: [27, 28] };
const inland = { time: ['2026-12-26T13:00'], [metric]: [30] };

test('matches by timestamp and keeps missing hours visible', () => {
  const rows = compare(coast, inland, metric);
  assert.deepEqual(rows.map(row => row.gap), [null, 2]);
  assert.match(builtIn(summarize(rows), '°C'), /2 °C.*13:00.*1 of 2/);
});

test('rejects comparisons when both locations resolve to the same grid point', async () => {
  const get = async () => Response.json({ latitude: 24.8, longitude: 67, hourly: coast });
  await assert.rejects(loadWeather(metric, '2026-12-26', get), /same grid point/);
});

test('uses Gemini first and does not call Groq when it succeeds', async () => {
  const get = async url => {
    assert.match(url, /googleapis/);
    return Response.json({ candidates: [{ content: { parts: [{ text: 'Gemini summary' }] } }] });
  };
  assert.deepEqual(await explain('evidence', get, {
    COASTLINE_GEMINI_API_KEY: 'test', COASTLINE_GROQ_API_KEY: 'test',
  }), { provider: 'Gemini', text: 'Gemini summary' });
});

test('falls back to Groq after a Gemini quota error', async () => {
  const get = async url => url.includes('googleapis')
    ? new Response(null, { status: 429 })
    : Response.json({ choices: [{ message: { content: 'Groq summary' } }] });
  assert.deepEqual(await explain('evidence', get, {
    COASTLINE_GEMINI_API_KEY: 'test', COASTLINE_GROQ_API_KEY: 'test',
  }), { provider: 'Groq', text: 'Groq summary' });
});

test('returns the calculated evidence when both providers fail', async () => {
  const get = async () => { throw new Error('offline'); };
  assert.deepEqual(await explain('evidence', get, {
    COASTLINE_GEMINI_API_KEY: 'test', COASTLINE_GROQ_API_KEY: 'test',
  }), { provider: 'Built-in analysis', text: 'evidence' });
});

test('validates query input before making network requests', async () => {
  for (const query of ['metric=constructor', 'date=2026-02-31', 'date=junk']) {
    assert.equal((await comparison(new URL('https://example.org/?' + query))).status, 400);
  }
});

test('ignores unrelated credentials', async () => {
  let calls = 0;
  await explain('sample', async () => { calls++; }, {
    GEMINI_API_KEY: 'fake', GOOGLE_GENERATIVE_AI_API_KEY: 'fake', GROQ_API_KEY: 'fake',
  });
  assert.equal(calls, 0);
});
