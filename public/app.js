const tabButtons = document.querySelectorAll(".tab-btn");
const tabPanels = document.querySelectorAll(".tab-panel");

const weatherPill = document.getElementById("weather-pill");
const btnWeather = document.getElementById("btn-weather");
const statTemp = document.getElementById("stat-temp");
const statFeels = document.getElementById("stat-feels");
const statRain = document.getElementById("stat-rain");
const statWind = document.getElementById("stat-wind");
const weatherStats = document.getElementById("weather-stats");
const weatherPlaceValue = createWeatherPlaceTile(weatherStats);

const skinNotesInput = document.getElementById("skin-notes");
const preferredColorsInput = document.getElementById("preferred-colors");
const btnSaveProfile = document.getElementById("btn-save-profile");
const profileStatus = document.getElementById("profile-status");

const clothInput = document.getElementById("cloth-input");
const clothLabelInput = document.getElementById("cloth-label");
const clothCategorySelect = document.getElementById("cloth-category");
const clothWarmthSelect = document.getElementById("cloth-warmth");
const clothWeatherProofSelect = document.getElementById("cloth-weather-proof");
const clothColorInput = document.getElementById("cloth-color");
const detectedColorHint = document.getElementById("detected-color-hint");
const btnAddCloth = document.getElementById("btn-add-cloth");
const wardrobeGrid = document.getElementById("wardrobe-grid");
const wardrobeCount = document.getElementById("wardrobe-count");
const filterBar = document.getElementById("filter-bar");

const btnGenerateOutfit = document.getElementById("btn-generate-outfit");
const btnRerollOutfit = document.getElementById("btn-reroll-outfit");
const outfitResult = document.getElementById("outfit-result");
const outfitContext = document.getElementById("outfit-context");

const STORAGE_KEYS = {
  profile: "outfit_stylist_profile_v2",
  wardrobe: "outfit_stylist_wardrobe_v2"
};

let currentWeather = null;
let activeFilter = "all";

const CATEGORY_LABELS = {
  top: "Oberteil",
  bottom: "Hose",
  outerwear: "Jacke",
  shoes: "Schuhe"
};

const WARMTH_LABELS = {
  light: "Leicht",
  medium: "Mittel",
  warm: "Warm"
};

const NEUTRAL_COLORS = new Set([
  "schwarz", "black", "weiß", "weiss", "white",
  "grau", "grey", "gray", "beige", "creme", "cream",
  "navy", "dunkelblau", "braun", "brown", "olive", "oliv", "khaki"
]);

const SEASON_PALETTES = {
  warm: ["olive", "oliv", "beige", "braun", "brown", "creme", "khaki", "schwarz", "weiß", "weiss"],
  cool: ["navy", "dunkelblau", "grau", "grey", "schwarz", "weiß", "weiss", "blau", "bordeaux"]
};

// Tabs wechseln
tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab;
    tabButtons.forEach((b) => b.classList.toggle("active", b === btn));
    tabPanels.forEach((panel) => panel.classList.toggle("active", panel.id === `tab-${target}`));
  });
});

// Filter im Kleiderschrank
filterBar.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  activeFilter = chip.dataset.filter;
  filterBar.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === chip));
  renderWardrobe();
});

function getProfile() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.profile) || "{}");
  } catch {
    return {};
  }
}

function loadProfile() {
  const profile = getProfile();
  skinNotesInput.value = profile.notes || "";
  preferredColorsInput.value = (profile.preferredColors || []).join(", ");

  const parts = [];
  if (profile.notes) parts.push(`Typ: ${profile.notes}`);
  if (profile.preferredColors?.length) parts.push(`Farben: ${profile.preferredColors.join(", ")}`);
  profileStatus.textContent = parts.length
    ? `Gespeichert — ${parts.join(" | ")}`
    : "Noch kein Profil gespeichert.";
}

btnSaveProfile.addEventListener("click", () => {
  const notes = skinNotesInput.value.trim();
  const preferredColors = preferredColorsInput.value
    .split(",")
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);

  localStorage.setItem(
    STORAGE_KEYS.profile,
    JSON.stringify({ notes, preferredColors, updatedAt: Date.now() })
  );
  loadProfile();
  generateOutfit(false);
});

// The weather API resolves the GPS fix to a city name, so the card can say
// which place its values belong to. The tile reuses the stat-box styling of the
// strip underneath, which keeps the two blocks visually identical.
function createWeatherPlaceTile(strip) {
  const box = document.createElement("div");
  box.className = "stat-box";

  const label = document.createElement("div");
  label.className = "stat-label";
  label.append(createPinIcon(), "Stadt");

  const value = document.createElement("div");
  value.className = "stat-value";
  value.setAttribute("aria-live", "polite");
  value.textContent = "–";

  box.append(label, value);
  strip.before(box);
  return value;
}

function createPinIcon() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  const path = document.createElementNS(ns, "path");
  path.setAttribute(
    "d",
    "M12 21c4-3.8 6.2-7 6.2-10.2a6.2 6.2 0 1 0-12.4 0C5.8 14 8 17.2 12 21Z"
  );

  const dot = document.createElementNS(ns, "circle");
  dot.setAttribute("cx", "12");
  dot.setAttribute("cy", "10.7");
  dot.setAttribute("r", "2.3");

  svg.append(path, dot);
  return svg;
}

// Without a resolved place the tile stays neutral instead of inventing one.
function weatherCity(weather) {
  return typeof weather?.city === "string" ? weather.city.trim() : "";
}

function describeWeather(weather) {
  const city = weatherCity(weather);
  return `Wetter ${city ? `in ${city}` : "an deinem Standort"}: ${weather.apparentTemperatureC}°C gefühlt, ${weather.precipitationMm} mm Regen, ${weather.windSpeedKmh} km/h Wind`;
}

function updateWeatherUI(data) {
  currentWeather = data;
  statTemp.textContent = `${data.temperatureC}°C`;
  statFeels.textContent = `${data.apparentTemperatureC}°C`;
  statRain.textContent = `${data.precipitationMm} mm`;
  statWind.textContent = `${data.windSpeedKmh} km/h`;
  weatherPlaceValue.textContent = weatherCity(data) || "Aktueller Standort";
  weatherPill.replaceChildren();
  const temp = document.createElement("strong");
  temp.textContent = `${data.apparentTemperatureC}°C`;
  const details = document.createElement("span");
  details.textContent = `· ${data.windSpeedKmh} km/h · ${data.precipitationMm} mm Regen`;
  weatherPill.append(temp, details);
}

btnWeather.addEventListener("click", () => {
  if (!navigator.geolocation) {
    weatherPill.textContent = "GPS nicht unterstützt";
    return;
  }

  weatherPill.textContent = "Standort wird gesucht…";
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      try {
        const { latitude, longitude } = pos.coords;
        const res = await fetch(`/api/weather?lat=${latitude}&lon=${longitude}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Wetter gerade nicht verfügbar.");
        updateWeatherUI(data);
        generateOutfit(false);
      } catch (err) {
        // Weather is optional: without it the outfit uses the default warmth.
        weatherPill.textContent = err.message || "Wetter gerade nicht verfügbar.";
      }
    },
    () => {
      weatherPill.textContent = "Standort abgelehnt";
    }
  );
});

function getWardrobe() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.wardrobe) || "[]");
  } catch {
    return [];
  }
}

function deleteCloth(id) {
  const next = getWardrobe().filter((item) => item.id !== id);
  localStorage.setItem(STORAGE_KEYS.wardrobe, JSON.stringify(next));
  renderWardrobe();
  generateOutfit(false);
}

function renderWardrobe() {
  const allItems = getWardrobe();
  wardrobeCount.textContent = String(allItems.length);

  const visibleItems =
    activeFilter === "all" ? allItems : allItems.filter((item) => item.category === activeFilter);

  wardrobeGrid.innerHTML = "";
  if (!visibleItems.length) {
    wardrobeGrid.innerHTML = '<p class="hint">Keine Teile in dieser Ansicht vorhanden.</p>';
    return;
  }

  for (const item of visibleItems) {
    const card = document.createElement("div");
    card.className = "item";

    const img = document.createElement("img");
    img.src = item.imageDataUrl;
    img.alt = item.label;

    const title = document.createElement("div");
    title.className = "item-title";
    title.textContent = item.label;

    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = CATEGORY_LABELS[item.category] || item.category;

    const meta = document.createElement("div");
    meta.className = "item-meta";
    meta.textContent = `${WARMTH_LABELS[item.warmth] || item.warmth}${item.color ? ` · ${item.color}` : ""}`;

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn-danger";
    delBtn.textContent = "Entfernen";
    delBtn.addEventListener("click", () => deleteCloth(item.id));

    card.append(img, badge, title, meta, delBtn);
    wardrobeGrid.appendChild(card);
  }
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function compressImageElement(img, maxSize = 640, quality = 0.72) {
  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h, s, l };
}

function classifyRgbColor(r, g, b) {
  const { h, s, l } = rgbToHsl(r, g, b);

  if (l < 0.14) return "schwarz";
  if (l > 0.86 && s < 0.18) return "weiß";
  if (s < 0.14) {
    if (l < 0.68) return "grau";
    return "beige";
  }

  if (h >= 345 || h < 15) return l < 0.35 ? "bordeaux" : "rot";
  if (h >= 15 && h < 38) return l < 0.36 ? "braun" : s < 0.45 ? "beige" : "orange";
  if (h >= 38 && h < 66) return s < 0.42 ? "beige" : "gelb";
  if (h >= 66 && h < 160) return s < 0.42 ? "olive" : "grün";
  if (h >= 160 && h < 205) return "blau";
  if (h >= 205 && h < 255) return l < 0.32 ? "navy" : "blau";
  if (h >= 255 && h < 300) return "lila";
  return "rosa";
}

function detectDominantColorFromImage(img) {
  const sampleSize = 80;
  const canvas = document.createElement("canvas");
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, sampleSize, sampleSize);

  const start = Math.floor(sampleSize * 0.2);
  const size = Math.floor(sampleSize * 0.6);
  const { data } = ctx.getImageData(start, start, size, size);

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 128) continue;
    sumR += data[i];
    sumG += data[i + 1];
    sumB += data[i + 2];
    count++;
  }

  if (!count) return "";
  return classifyRgbColor(
    Math.round(sumR / count),
    Math.round(sumG / count),
    Math.round(sumB / count)
  );
}

clothInput.addEventListener("change", async () => {
  const file = clothInput.files?.[0];
  if (!file) {
    if (detectedColorHint) detectedColorHint.textContent = "Wird beim Foto-Auswählen automatisch erkannt.";
    return;
  }

  try {
    if (detectedColorHint) detectedColorHint.textContent = "Analysiere Farbe aus dem Bild…";
    const img = await loadImageFromFile(file);
    const detected = detectDominantColorFromImage(img);
    if (detected) {
      clothColorInput.value = detected;
      if (detectedColorHint) {
        detectedColorHint.textContent = `Automatisch erkannt: ${detected} (bei Bedarf anpassbar)`;
      }
    } else if (detectedColorHint) {
      detectedColorHint.textContent = "Keine eindeutige Farbe erkannt – bitte manuell eintragen.";
    }
  } catch {
    if (detectedColorHint) {
      detectedColorHint.textContent = "Farberkennung fehlgeschlagen – bitte Farbe manuell eintragen.";
    }
  }
});

btnAddCloth.addEventListener("click", async () => {
  const file = clothInput.files?.[0];
  const label = clothLabelInput.value.trim() || "Kleidungsstück";
  const category = clothCategorySelect.value;
  const warmth = clothWarmthSelect.value;
  const weatherProof = clothWeatherProofSelect.value;

  if (!file) {
    alert("Bitte zuerst ein Bild auswählen oder aufnehmen.");
    return;
  }

  const img = await loadImageFromFile(file);
  const color = (clothColorInput.value.trim() || detectDominantColorFromImage(img)).toLowerCase();
  const imageDataUrl = compressImageElement(img);

  const items = getWardrobe();
  items.unshift({
    id: crypto.randomUUID(),
    label,
    category,
    warmth,
    weatherProof,
    color,
    imageDataUrl
  });

  try {
    localStorage.setItem(STORAGE_KEYS.wardrobe, JSON.stringify(items));
    clothInput.value = "";
    clothLabelInput.value = "";
    clothColorInput.value = "";
    if (detectedColorHint) detectedColorHint.textContent = "Wird beim Foto-Auswählen automatisch erkannt.";
    renderWardrobe();
    generateOutfit(false);
  } catch {
    alert("Speicher im Browser voll – lösche alte Teile oder nutze weniger Bilder.");
  }
});

function getPaletteFromProfile(profile) {
  const colors = new Set((profile.preferredColors || []).map((c) => c.toLowerCase()));
  const notes = (profile.notes || "").toLowerCase();

  if (notes.includes("warm") || notes.includes("herbst") || notes.includes("frühling") || notes.includes("erd")) {
    SEASON_PALETTES.warm.forEach((c) => colors.add(c));
  }
  if (notes.includes("kühl") || notes.includes("winter") || notes.includes("sommer")) {
    SEASON_PALETTES.cool.forEach((c) => colors.add(c));
  }
  return colors;
}

// Explanations are recorded in the same branch that awards the points, so a
// reason can never describe a rule the score does not apply. Without a
// `reasons` array (the default) nothing is recorded and the score is unchanged.
function addReason(reasons, group, text, points) {
  if (reasons) reasons.push({ group, text, points });
}

// One weight table for the score and the explanation: a branch reads its value
// from here instead of repeating a literal next to the addReason call.
const POINTS = {
  warmthMatch: 10,
  warmthNear: 4,
  rainProof: 8,
  windProof: 6,
  palette: 6,
  neutral: 3,
  anchorSame: 4,
  anchorPair: 5,
  clash: -3,
  saturated: -4
};

function getColorHarmonyBonus(item, anchorColor, pickedColors, paletteColors, reasons = null) {
  const color = (item.color || "").trim().toLowerCase();
  if (!color) return 0;

  let bonus = 0;

  if (paletteColors.has(color)) {
    bonus += POINTS.palette;
    addReason(reasons, "color", "Farbe aus deiner Palette", POINTS.palette);
  }

  const isNeutral = NEUTRAL_COLORS.has(color);
  if (isNeutral) {
    bonus += POINTS.neutral;
    addReason(reasons, "color", "Neutralton", POINTS.neutral);
  }

  if (anchorColor) {
    const anchorIsNeutral = NEUTRAL_COLORS.has(anchorColor);
    if (color === anchorColor) {
      bonus += POINTS.anchorSame;
      addReason(reasons, "color", "gleiche Farbe wie das Oberteil", POINTS.anchorSame);
    } else if (isNeutral || anchorIsNeutral) {
      bonus += POINTS.anchorPair;
      addReason(reasons, "color", `passt zu „${anchorColor}“`, POINTS.anchorPair);
    } else {
      bonus += POINTS.clash;
      addReason(reasons, "color", `Farbkollision mit „${anchorColor}“`, POINTS.clash);
    }
  }

  const nonNeutralCount = pickedColors.filter((c) => !NEUTRAL_COLORS.has(c)).length;
  if (!isNeutral && nonNeutralCount >= 1) {
    bonus += POINTS.saturated;
    addReason(reasons, "color", "zu viele kräftige Farben", POINTS.saturated);
  }

  return bonus;
}

function getTargetWarmth(weather) {
  if (!weather) return "medium";
  const temp = weather.apparentTemperatureC ?? weather.temperatureC;
  if (temp >= 20) return "light";
  if (temp >= 11) return "medium";
  return "warm";
}

// Pure: the same item, weather and context always give the same score.
// Reroll randomness is passed in explicitly as `jitter`.
function scoreItem(item, targetWarmth, weather, context, jitter = 0, reasons = null) {
  let score = 0;
  const targetLabel = WARMTH_LABELS[targetWarmth] || targetWarmth;

  if (item.warmth === targetWarmth) {
    score += POINTS.warmthMatch;
    addReason(reasons, "warmth", `Wärme-Treffer (Ziel: ${targetLabel})`, POINTS.warmthMatch);
  } else if (
    (targetWarmth === "medium" && (item.warmth === "light" || item.warmth === "warm")) ||
    (targetWarmth !== "medium" && item.warmth === "medium")
  ) {
    score += POINTS.warmthNear;
    addReason(reasons, "warmth", `Wärme fast passend (Ziel: ${targetLabel})`, POINTS.warmthNear);
  }

  const isRainy = (weather?.precipitationMm || 0) > 0.2;
  const isWindy = (weather?.windSpeedKmh || 0) >= 25;

  if (isRainy && item.weatherProof === "rain") {
    score += POINTS.rainProof;
    addReason(reasons, "weather", `regensicher (${weather.precipitationMm} mm Regen)`, POINTS.rainProof);
  }
  if (isWindy && (item.weatherProof === "wind" || item.weatherProof === "rain")) {
    score += POINTS.windProof;
    addReason(reasons, "weather", `windsicher (${weather.windSpeedKmh} km/h)`, POINTS.windProof);
  }

  score += getColorHarmonyBonus(
    item,
    context.anchorColor,
    context.pickedColors,
    context.paletteColors,
    reasons
  );

  return score + jitter;
}

function pickBest(items, category, targetWarmth, weather, context, randomize) {
  const candidates = items.filter((i) => i.category === category);
  if (!candidates.length) return null;

  // Score every candidate exactly once, then sort by that fixed score. Each
  // candidate collects its own reasons; only the winner keeps them.
  const jitterMax = randomize ? 6 : 1.5;
  const scored = candidates.map((item) => {
    const reasons = [];
    return {
      item,
      reasons,
      score: scoreItem(item, targetWarmth, weather, context, Math.random() * jitterMax, reasons)
    };
  });

  scored.sort((a, b) => b.score - a.score);

  const winner = scored[0];
  // A piece whose only reasons are deductions still needs the reason it is in
  // the outfit at all; a positive reason already answers that on its own.
  if (!winner.reasons.some((reason) => reason.points > 0)) {
    winner.reasons.push({
      group: "context",
      text:
        candidates.length === 1
          ? "einziges Teil dieser Kategorie"
          : winner.reasons.length
            ? "trotz Abzügen die beste Option"
            : "meiste Punkte im Vergleich",
      points: 0
    });
  }

  // A copy keeps the stored wardrobe item free of explanation data.
  return { ...winner.item, reasons: winner.reasons };
}

function renderOutfitItems(picked) {
  const grid = document.createElement("div");
  grid.className = "grid";

  for (const item of picked) {
    const card = document.createElement("div");
    card.className = "item";

    const img = document.createElement("img");
    img.src = item.imageDataUrl;
    img.alt = item.label;

    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = CATEGORY_LABELS[item.category] || item.category;

    const title = document.createElement("div");
    title.className = "item-title";
    title.textContent = item.label;

    const meta = document.createElement("div");
    meta.className = "item-meta";
    meta.textContent = `${WARMTH_LABELS[item.warmth] || item.warmth}${item.color ? ` · ${item.color}` : ""}`;

    card.append(img, badge, title, meta);
    grid.appendChild(card);
  }

  return grid;
}

const REASON_GROUP_ORDER = ["warmth", "weather", "color", "context"];

function formatPoints(points) {
  if (points > 0) return `+${points}`;
  if (points < 0) return `−${Math.abs(points)}`;
  return "";
}

// One sentence per scoring area (warmth / weather / colour) instead of a single
// run-on line; the signed point value stays visible because it is what was
// awarded — positive and negative reasons together add up to the score.
function summarizeReasons(reasons) {
  const groups = new Map();

  for (const reason of reasons) {
    const list = groups.get(reason.group) || [];
    const text = reason.points < 0 ? `Abzug: ${reason.text}` : reason.text;
    const points = formatPoints(reason.points);
    list.push(points ? `${text} ${points}` : text);
    groups.set(reason.group, list);
  }

  return REASON_GROUP_ORDER.filter((group) => groups.has(group))
    .map((group) => groups.get(group).join(", "))
    .join(" · ");
}

function renderOutfitWhy(picked) {
  const block = document.createElement("div");
  block.className = "outfit-why";

  const heading = document.createElement("h4");
  heading.className = "why-heading";
  heading.textContent = "Warum diese Teile?";

  const list = document.createElement("ul");
  list.className = "why-list";

  for (const item of picked) {
    const row = document.createElement("li");
    row.className = "why-row";

    const line = document.createElement("p");
    line.className = "why-line";

    const part = document.createElement("span");
    part.className = "why-part";
    part.textContent = CATEGORY_LABELS[item.category] || item.category;

    const name = document.createElement("span");
    name.className = "why-name";
    name.textContent = item.label;

    line.append(part, name);

    const reasons = document.createElement("p");
    reasons.className = "why-reasons";
    reasons.textContent = summarizeReasons(item.reasons);

    row.append(line, reasons);
    list.appendChild(row);
  }

  block.append(heading, list);
  return block;
}

function generateOutfit(randomize = false) {
  const wardrobe = getWardrobe();
  if (!wardrobe.length) {
    outfitResult.innerHTML = '<p class="hint">Füge zuerst Kleidungsstücke im Tab „Kleiderschrank“ hinzu.</p>';
    return;
  }

  const profile = getProfile();
  const paletteColors = getPaletteFromProfile(profile);
  const targetWarmth = getTargetWarmth(currentWeather);
  const needsOuterwear =
    !currentWeather ||
    (currentWeather.apparentTemperatureC ?? currentWeather.temperatureC) < 17 ||
    (currentWeather.precipitationMm || 0) > 0.2 ||
    (currentWeather.windSpeedKmh || 0) >= 22;

  const context = {
    paletteColors,
    anchorColor: null,
    pickedColors: []
  };

  const top = pickBest(wardrobe, "top", targetWarmth, currentWeather, context, randomize);
  if (top) {
    context.anchorColor = (top.color || "").trim().toLowerCase() || null;
    if (context.anchorColor) context.pickedColors.push(context.anchorColor);
  }

  const bottom = pickBest(wardrobe, "bottom", targetWarmth, currentWeather, context, randomize);
  if (bottom?.color) context.pickedColors.push(bottom.color.trim().toLowerCase());

  const outerwear = needsOuterwear
    ? pickBest(wardrobe, "outerwear", targetWarmth, currentWeather, context, randomize)
    : null;
  if (outerwear?.color) context.pickedColors.push(outerwear.color.trim().toLowerCase());

  const shoes = pickBest(wardrobe, "shoes", targetWarmth, currentWeather, context, randomize);

  const picked = [top, bottom, outerwear, shoes].filter(Boolean);

  if (!picked.length) {
    outfitResult.innerHTML = '<p class="hint">Keine passenden Teile gefunden.</p>';
    return;
  }

  outfitContext.textContent = currentWeather
    ? `${describeWeather(currentWeather)} · Ziel-Wärme: ${WARMTH_LABELS[targetWarmth]} · Farbharmonie aktiv`
    : `Kein Standort-Wetter geladen (Standard: ${WARMTH_LABELS[targetWarmth]}) · Farbharmonie aktiv`;

  // DOM nodes + textContent instead of innerHTML, so wardrobe labels and colors
  // (user input) are never parsed as HTML.
  outfitResult.replaceChildren(renderOutfitItems(picked), renderOutfitWhy(picked));
}

btnGenerateOutfit.addEventListener("click", () => generateOutfit(false));
btnRerollOutfit.addEventListener("click", () => generateOutfit(true));

loadProfile();
renderWardrobe();
generateOutfit(false);
