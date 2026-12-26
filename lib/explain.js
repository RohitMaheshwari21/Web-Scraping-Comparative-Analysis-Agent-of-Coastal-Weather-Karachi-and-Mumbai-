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
  const providers = [
    {
      name: 'Gemini', key: geminiKey,
      url: 'https://generativelanguage.googleapis.com/v1beta/models/' +
        encodeURIComponent(env.GEMINI_MODEL || 'gemini-2.5-flash') + ':generateContent',
      headers: { 'x-goog-api-key': geminiKey },
      body: { contents: [{ parts: [{ text: prompt }] }] },
      read: data => data.candidates?.[0]?.content?.parts?.filter(part => !part.thought)
        .map(part => part.text || '').join(' '),
    },
    {
      name: 'Groq', key: env.COASTLINE_GROQ_API_KEY,
      url: 'https://api.groq.com/openai/v1/chat/completions',
      headers: { Authorization: 'Bearer ' + env.COASTLINE_GROQ_API_KEY },
      body: { model: env.GROQ_MODEL || 'llama-3.1-8b-instant',
        messages: [{ role: 'user', content: prompt }] },
      read: data => data.choices?.[0]?.message?.content,
    },
  ];
  for (const provider of providers) {
    if (!provider.key) continue;
    try {
      const response = await get(provider.url, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...provider.headers },
        body: JSON.stringify(provider.body), signal: AbortSignal.timeout(4500),
      });
      if (!response.ok) continue;
      const text = provider.read(await response.json())?.trim();
      if (text) return { provider: provider.name, text };
    } catch {
      // A failed provider leaves the next provider and built-in result available.
    }
  }
  return { provider: 'Built-in analysis', text: evidence };
}

