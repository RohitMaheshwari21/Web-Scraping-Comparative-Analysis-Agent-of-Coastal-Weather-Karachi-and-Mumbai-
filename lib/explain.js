export function builtIn(stats, unit, names = ['Clifton','Gulshan-e-Iqbal']) {
  if (!stats.largest) return 'There are no matching readings for this date.';
  const { time, gap } = stats.largest;
  const direction = gap > 0 ? 'higher in ' + names[1] : 'higher in ' + names[0];
  const peak = gap === 0 ? 'The values were equal at every matched hour.'
    : 'The largest gap was ' + Math.abs(gap) + ' ' + unit + ', ' + direction +
      ' at ' + time.slice(11, 16) + ' Karachi time.';
  return peak + ' The comparison covers ' + stats.matched + ' of ' + stats.total + ' hours.';
}

export async function explain(evidence, get = fetch, env = process.env) {
  const geminiKey = env.COASTLINE_GEMINI_API_KEY;
  const prompt = 'In one or two sentences explain how to interpret this Karachi weather comparison. ' +
    'Use only this evidence. These are modeled values, not station observations. ' +
    'Do not suggest causes, add numbers, or make claims about other times. ' + evidence;
  const fallback = { provider: 'Built-in analysis', text: evidence };
  if (!geminiKey) return fallback;

  const model = encodeURIComponent(env.GEMINI_MODEL || 'gemini-2.5-flash');
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
  try {
    const response = await get(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) return fallback;
    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts
      ?.filter(part => !part.thought).map(part => part.text || '').join(' ').trim();
    return text ? { provider: 'Gemini', text } : fallback;
  } catch {
    return fallback;
  }
}
