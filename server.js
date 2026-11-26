const path = require("path");
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "10mb" }));
app.use(express.static(path.join(__dirname, "public")));

// Wetter über Open-Meteo abrufen (kein API-Key nötig)
app.get("/api/weather", async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);

  if (Number.isNaN(lat) || Number.isNaN(lon)) {
    return res.status(400).json({ error: "Ungültige Koordinaten (lat / lon)" });
  }

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${encodeURIComponent(lat)}` +
      `&longitude=${encodeURIComponent(lon)}` +
      `&current=temperature_2m,apparent_temperature,precipitation,wind_speed_10m,weather_code`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Open-Meteo Fehler: ${response.status}`);
    }

    const data = await response.json();
    res.json({
      temperatureC: data.current.temperature_2m,
      apparentTemperatureC: data.current.apparent_temperature,
      precipitationMm: data.current.precipitation,
      windSpeedKmh: data.current.wind_speed_10m,
      weatherCode: data.current.weather_code
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Wetter konnte nicht geladen werden" });
  }
});

// Fallback auf index.html
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server läuft auf http://localhost:${PORT}`);
});