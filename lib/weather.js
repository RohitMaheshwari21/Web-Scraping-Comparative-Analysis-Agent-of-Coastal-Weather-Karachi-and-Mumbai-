export const places = [
  { name: 'Clifton', lat: 24.815, lon: 67.029 },
  { name: 'Gulshan-e-Iqbal', lat: 24.925, lon: 67.091 },
];

export const metrics = {
  temperature_2m: { label: 'Temperature', unit: '°C' },
  relative_humidity_2m: { label: 'Relative humidity', unit: '%' },
  wind_speed_10m: { label: 'Wind speed', unit: 'km/h' },
};

export function compare(coast, inland, metric) {
  const values = new Map(inland.time.map((time, index) => [time, inland[metric][index]]));
  return coast.time.map((time, index) => {
    const coastal = coast[metric][index];
    const interior = values.get(time);
    const gap = Number.isFinite(coastal) && Number.isFinite(interior)
      ? Math.round((interior - coastal) * 10) / 10 : null;
    return { time, coastal, inland: interior ?? null, gap };
  });
}

export function summarize(rows) {
  const matched = rows.filter(row => row.gap !== null);
  const largest = matched.reduce((peak, row) =>
    !peak || Math.abs(row.gap) > Math.abs(peak.gap) ? row : peak, null);
  return { matched: matched.length, total: rows.length, largest };
}

export async function loadWeather(metric, date, get = fetch, points = places) {
  const locations = await Promise.all(points.map(async place => {
    const params = new URLSearchParams({
      latitude: place.lat, longitude: place.lon, timezone: 'Asia/Karachi',
      hourly: metric, start_date: date, end_date: date,
    });
    const response = await get('https://api.open-meteo.com/v1/forecast?' + params,
      { signal: AbortSignal.timeout(7000) });
    if (!response.ok) throw new Error('Weather source unavailable');
    const data = await response.json();
    if (!Array.isArray(data.hourly?.time) || !Array.isArray(data.hourly[metric])) {
      throw new Error('Weather source returned incomplete data');
    }
    return { ...data, name: place.name };
  }));
  if (locations[0].latitude === locations[1].latitude &&
      locations[0].longitude === locations[1].longitude) {
    throw new Error('The source returned the same grid point for both locations');
  }
  return compare(locations[0].hourly, locations[1].hourly, metric);
}
