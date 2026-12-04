# Paddle · NorCal surf

A small web app that helps decide where to surf in the San Francisco Bay Area today and over the next 7 days.

Open it in Safari on an iPhone and choose **Share → Add to Home Screen** to use it like an app.

## How it works
- **Waves and swell:** [Open-Meteo Marine API](https://open-meteo.com/en/docs/marine-weather-api) (free for non-commercial use, CC BY 4.0)
- **Wind:** Open-Meteo weather forecast
- **Tides:** [NOAA CO-OPS](https://tidesandcurrents.noaa.gov/) tide predictions

The app estimates surf height at each spot from the offshore swell. It scales the swell by its period and by how directly it hits the beach, then applies a per-spot multiplier. Each hour from 6 am to 6 pm is rated on size (against the size you want), wind (offshore is best) and tide. Spots are scored against your answers: level, board, drive time, when you can go, wave size and wave feel.

## Tuning
All spot settings live in `spots.js`. Only Linda Mar has been tuned against a real surf report so far. Log what you see on each spot's page ("How was it?"), then copy the reports from the home screen so the multipliers can be adjusted.

## Files
- `index.html`: page shell and styles
- `app.js`: data loading, scoring and screens
- `spots.js`: spot settings and the seasonal trip guide
- `manifest.webmanifest`, `icon-*.png`: home-screen install
