# Karachi Coastal Weather Observatory

Compare modeled hourly temperature, humidity, and wind for Clifton and Gulshan-e-Iqbal. The dashboard shows both series, the signed hourly difference (Gulshan-e-Iqbal minus Clifton), and the number of matched hours. Times are displayed in Karachi local time.

## Run locally

Use Node.js 22 or later. The web app has no package dependencies.

```sh
npm test
npm run dev
```

Open http://localhost:3000. For AI, add the project keys below to .env.local beside package.json and restart npm run dev.

## Deploy to Vercel

Import the Git repository, select the upgraded branch, and use the repository root. The included Vercel configuration serves `public/` and exposes the server-side function at `/api/comparison`.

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

