import io

def rd(p):
    return io.open(p, newline='').read()

def wr(p, s):
    io.open(p, 'w', newline='').write(s)

def crlf(s):
    return s.replace('\r\n', '\n').replace('\n', '\r\n')

s = rd('server.js')
if 'api.met.no' in s:
    print('already applied')
    raise SystemExit(0)

start = s.index('app.get("/api/weather"')
end = s.index('app.get("*"')
block = '''function upstreamError(label, response, body, url) {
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

'''
wr('server.js', s[:start] + crlf(block) + s[end:])

h = rd('public/index.html')
a = h.index('    <footer class="attribution">')
b = h.index('    </footer>') + len('    </footer>')
footer = '''    <footer class="attribution">
      <p class="hint">
        Wetterdaten von
        <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo.com</a>
        (CC BY 4.0), bei Nichtverfügbarkeit ersatzweise von
        <a href="https://www.met.no/" target="_blank" rel="noopener noreferrer">MET Norway</a>
        (CC BY 4.0).
      </p>
    </footer>'''
wr('public/index.html', h[:a] + crlf(footer) + h[b:])

r = rd('README.md')

r = r.replace("""- The free tier is for **non-commercial use only**.""",
"""- If Open-Meteo still refuses the request (for example because Render's shared IP has
  used up the free quota), `/api/weather` retries once against
  [MET Norway](https://www.met.no/) (`api.met.no`), which is also free, keyless and
  non-commercial. It needs a descriptive `User-Agent`, which the server sends, and its
  wind speed arrives in m/s and is converted to km/h. The response carries
  `source: "open-meteo"` or `source: "met.no"` so you can see which one answered.
- The free tier is for **non-commercial use only**.""", 1)

r = r.replace("""  so attribution is required: the app footer links to Open-Meteo and to the licence.""",
"""  so attribution is required: the app footer links to Open-Meteo and to the licence, and
  it names MET Norway (also CC BY 4.0) as the backup source.""", 1)

r = r.replace("""If reliability becomes a problem despite the cache, the options are a paid Open-Meteo
plan (API key, commercial licence, no hard rate limits) or self-hosting the
open-source Open-Meteo server.""",
"""If reliability becomes a problem despite the cache and the met.no backup, the options
are a paid Open-Meteo plan (API key, commercial licence, no hard rate limits) or
self-hosting the open-source Open-Meteo server.""", 1)

r = r.replace("""- **Weather**: asks the browser for your location and reads temperature, feels-like
  temperature, rain and wind from [Open-Meteo](https://open-meteo.com/) through the
  app's own `/api/weather` endpoint.""",
"""- **Weather**: asks the browser for your location and reads temperature, feels-like
  temperature, rain and wind through the app's own `/api/weather` endpoint, which uses
  [Open-Meteo](https://open-meteo.com/) first and [MET Norway](https://www.met.no/) as a
  backup.""", 1)

wr('README.md', r)
print('edits applied')
