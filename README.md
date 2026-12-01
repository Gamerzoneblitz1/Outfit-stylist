# Outfit Stylist

A small, mobile-friendly outfit planner in German. It combines current weather,
a colour-type profile and your own photo wardrobe into a scored outfit
suggestion for the day.

Live: <https://outfit-stylist-v0bk.onrender.com/>

## What it does

- **Weather**: asks the browser for your location and reads temperature, feels-like
  temperature, rain and wind through the app's own `/api/weather` endpoint, which uses
  [Open-Meteo](https://open-meteo.com/) first and [MET Norway](https://www.met.no/) as a
  backup.
- **Wardrobe** ("Kleiderschrank"): add clothing items with a photo, name, category,
  warmth level, weather protection and colour. The dominant colour is estimated in
  the browser from the photo, so no image ever leaves your device.
- **Profile** ("Profil & Wetter"): store a colour-type note (for example "warm, olive")
  and preferred colours, which feed the harmony scoring.
- **Outfit suggestion**: scores every wardrobe item against the target warmth
  (derived from the weather, defaulting to "medium" without weather), rain and wind,
  and colour harmony with the chosen top. "Neu würfeln" rerolls with extra randomness.

Everything runs in one small Express app: `server.js` serves `public/` and proxies the
weather request. There is no server-side state — wardrobe and profile live in the
browser's `localStorage`.

## Run it locally

```bash
npm install
npm start
```

Then open <http://localhost:3000>. Node.js 18 or newer is required.

The server uses `process.env.PORT` and falls back to port `3000`.

## Geolocation needs localhost or HTTPS

The "Wetter an meinem Standort laden" button uses `navigator.geolocation`, which browsers
only allow on `https://` pages or on `http://localhost`. Opening the page over plain HTTP
on a LAN IP (for example `http://192.168.1.20:3000`) will not show the location prompt.

## Wardrobe photos and storage limits

Photos are resized to a maximum of 640 px and stored as JPEG data URLs in
`localStorage`. That space is small (typically 5 MB per origin), so a wardrobe of large
photos fills up quickly. When the quota is exceeded the app shows a warning — remove a
few items or use smaller photos. Clearing site data in the browser deletes the wardrobe
and the profile for good; nothing is backed up on the server.

## Deployment (Render, free tier)

The app is deployed on Render as a Node web service that auto-deploys from `main`.
`render.yaml` in the repository mirrors that setup (Node runtime, `npm install`,
`npm start`, health check on `/`).

On the free plan the service **sleeps after about 15 minutes without traffic**. The next
visit has to wait for a cold start (tens of seconds), and that first request can time out
in the browser. Uptime is not guaranteed on the free plan.

## Weather API: free-tier limits and attribution

This app uses the public Open-Meteo endpoint, which requires **no API key and no
sign-up**:

- Per IP: fewer than 600 calls/minute, 5,000/hour and 10,000/day (300,000/month).
- Rate limits apply per IP **and** per application. Open-Meteo explicitly warns that
  shared hosts such as Render, Vercel or Netlify are rate-limited earlier than expected,
  and that the free tier allows only one concurrent request per IP. That is why
  `/api/weather` caches successful responses per rounded coordinate (2 decimal places)
  for 10 minutes, serves stale cache when upstream fails, and aborts upstream calls
  after 5 seconds.
- If Open-Meteo still refuses the request (for example because Render's shared IP has
  used up the free quota), `/api/weather` retries once against
  [MET Norway](https://www.met.no/) (`api.met.no`), which is also free, keyless and
  non-commercial. It needs a descriptive `User-Agent`, which the server sends, and its
  wind speed arrives in m/s and is converted to km/h. The response carries
  `source: "open-meteo"` or `source: "met.no"` so you can see which one answered.
- The free tier is for **non-commercial use only**. Commercial use requires a paid
  subscription, which comes with an API key for `customer-api.open-meteo.com`.
- API data is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/),
  so attribution is required: the app footer links to Open-Meteo and to the licence, and
  it names MET Norway (also CC BY 4.0) as the backup source.

If reliability becomes a problem despite the cache and the met.no backup, the options
are a paid Open-Meteo plan (API key, commercial licence, no hard rate limits) or
self-hosting the open-source Open-Meteo server.

## Project layout

```
server.js            Express app: static files + /api/weather proxy with caching
public/index.html    Markup for the three tabs
public/style.css     Styles
public/app.js        UI logic, colour detection, scoring and outfit rendering
render.yaml          Render service definition (mirrors the live dashboard)
```
