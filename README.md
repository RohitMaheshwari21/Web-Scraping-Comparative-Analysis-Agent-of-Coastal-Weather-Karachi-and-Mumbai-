# Karachi Coastal Weather Observatory

Compare modeled hourly temperature, humidity, and wind across Karachi neighborhoods. The dashboard shows both series, the signed hourly difference (second area minus first area), and the number of matched hours. Times are displayed in Karachi local time.

## Run locally

Use Node.js 22 or later. The web app has no npm dependencies. Map rendering uses Leaflet from unpkg and OpenStreetMap tiles.

```sh
npm test
npm run dev
```

Open http://localhost:3000. For AI, add the project keys below to .env.local beside package.json and restart npm run dev.

## Deploy to Vercel

Import the Git repository, select the karachi-observatory branch, and use the repository root. The included Vercel configuration serves `public/` and exposes the server-side function at `/api/comparison`.

| Environment variable | Purpose |
| --- | --- |
| `COASTLINE_GEMINI_API_KEY` | Primary Gemini credential |
| `COASTLINE_GROQ_API_KEY` | Backup Groq credential |
| `GEMINI_MODEL` | Optional model override |
| `GROQ_MODEL` | Optional model override |

The chart and calculated evidence work without model credentials. The AI explanation runs on demand. If a provider is unavailable, the app tries the next provider and finally displays the built-in evidence.

## Data

The web dashboard uses the Open-Meteo Forecast API. Its values are model estimates at returned grid points. The app rejects a comparison when both locations resolve to the same grid point. Forecast dates are limited to those supported by the source.

The original notebook, report, and CSVs remain as assignment materials. The standalone Python scraper now fetches Karachi only. The dashboard reads its own hourly feed and does not use the legacy merged CSV.


## Features without AI keys

- Today and week includes Roman Urdu keyword questions for rain, wind, heat and travel. Questions are processed in the browser.
- City map requests 24 hourly forecasts for 12 locations on demand. A sortable-by-measure list remains available if Leaflet fails.
- Plan my day includes a daily prediction challenge and a 14-day local weather profile. Guesses are stored in the current browser and scored after the predicted day ends using modeled highs.
- Compare areas loads the two-location analysis when opened. Only the optional explanation uses model credentials.

Use the free Open-Meteo endpoint for non-commercial use within its quotas. Review https://open-meteo.com/en/pricing and https://operations.osmfoundation.org/policies/tiles/ before scaling. Place data includes © OpenStreetMap contributors, ODbL 1.0.
