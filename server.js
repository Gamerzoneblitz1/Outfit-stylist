const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

// Open-Meteo's free tier is rate-limited per public IP, and Render shares public
// IPs between services, so successful responses are cached per rounded coordinate.
const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;
const WEATHER_STALE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const WEATHER_CACHE_MAX_ENTRIES = 500;
const WEATHER_TIMEOUT_MS = 5000;
const WEATHER_UNAVAILABLE_MESSAGE =
  "Wetter gerade nicht verfügbar. Die App nutzt die Standard-Wärme.";

const weatherCache = new Map();

app.use(express.static(path.join(__dirname, "public")));

function getCacheKey(lat, lon) {
  return `${lat.toFixed(2)},${lon.toFixed(2)}`;
}

function pruneWeatherCache(now) {
  for (const [key, entry] of weatherCache) {
    if (now - entry.fetchedAt > WEATHER_STALE_MAX_AGE_MS) {
      weatherCache.delete(key);
    }
  }
  while (weatherCache.size > WEATHER_CACHE_MAX_ENTRIES) {
    const oldestKey = weatherCache.keys().next().value;
    if (oldestKey === undefined) break;
    weatherCache.delete(oldestKey);
  }
}

function upstreamError(label, response, body, url) {
  return `${label} ${response.status} ${response.statusText}: ${body.slice(0, 300)} (${url})`;
}

async function fetchOpenMeteoWeather(lat, lon) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}` +
    `&longitude=${lon.toFixed(2)}` +
    `&current=temperature_2m,apparent_temperature,precipitation,wind_speed_10m` +
    `&timezone=auto`;
  // A queued upstream call must not hang a Render request indefinitely.
  const response = await fetch(url, { signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS) });

  if (!response.ok) {
    const body = await response.text().catch(() => "<body unreadable>");
    throw new Error(upstreamError("Open-Meteo responded", response, body, url));
  }

  const data = await response.json();
  const current = data.current || {};
  return {
    temperatureC: current.temperature_2m ?? null,
    apparentTemperatureC: current.apparent_temperature ?? null,
    precipitationMm: current.precipitation ?? 0,
    windSpeedKmh: current.wind_speed_10m ?? 0,
    source: "open-meteo"
  };
}

// MET Norway (api.met.no) is a free, keyless backup for when Open-Meteo refuses
// Render's shared IP. Their terms require a descriptive User-Agent; wind arrives
// in m/s and is converted to km/h so the client keeps one unit.
const METNO_USER_AGENT =
  "Outfit-Stylist/1.0 (https://github.com/Gamerzoneblitz1/Outfit-stylist)";

async function fetchMetNoWeather(lat, lon) {
  const url =
    `https://api.met.no/weatherapi/locationforecast/2.0/compact` +
    `?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`;
  const response = await fetch(url, {
    headers: { "User-Agent": METNO_USER_AGENT },
    signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS)
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "<body unreadable>");
    throw new Error(upstreamError("met.no responded", response, body, url));
  }

  const data = await response.json();
  const first = data?.properties?.timeseries?.[0];
  const details = first?.data?.instant?.details || {};
  const nextHour = first?.data?.next_1_hours?.details || {};

  if (typeof details.air_temperature !== "number") {
    throw new Error(`met.no returned no air_temperature (${url})`);
  }

  return {
    temperatureC: details.air_temperature,
    // met.no has no feels-like value; the air temperature is the closest stand-in.
    apparentTemperatureC: details.air_temperature,
    precipitationMm: nextHour.precipitation_amount ?? 0,
    windSpeedKmh:
      typeof details.wind_speed === "number" ? Math.round(details.wind_speed * 3.6) : 0,
    source: "met.no"
  };
}

app.get("/api/weather", async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return res.status(400).json({ error: "Ungültige Koordinaten (lat / lon)." });
  }

  const key = getCacheKey(lat, lon);
  const now = Date.now();
  const cached = weatherCache.get(key);

  // Fresh cache hit: no upstream call at all.
  if (cached && now - cached.fetchedAt < WEATHER_CACHE_TTL_MS) {
    return res.json({ ...cached.data, cached: true, stale: false });
  }

  let weather = null;

  try {
    weather = await fetchOpenMeteoWeather(lat, lon);
  } catch (err) {
    console.error(`[weather] Open-Meteo failed for ${lat},${lon}: ${err.message}`);
  }

  if (!weather) {
    try {
      weather = await fetchMetNoWeather(lat, lon);
    } catch (err) {
      console.error(`[weather] met.no fallback failed for ${lat},${lon}: ${err.message}`);
    }
  }

  if (weather) {
    weatherCache.set(key, { data: weather, fetchedAt: now });
    pruneWeatherCache(now);
    return res.json({ ...weather, cached: false, stale: false });
  }

  if (cached) {
    return res.json({ ...cached.data, cached: true, stale: true });
  }

  return res.status(503).json({ error: WEATHER_UNAVAILABLE_MESSAGE });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Server läuft auf http://localhost:${PORT}`);
});
