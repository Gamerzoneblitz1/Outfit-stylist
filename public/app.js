const tabButtons = document.querySelectorAll(".tab-btn");
const tabPanels = document.querySelectorAll(".tab-panel");

const weatherPill = document.getElementById("weather-pill");
const btnWeather = document.getElementById("btn-weather");
const statTemp = document.getElementById("stat-temp");
const statFeels = document.getElementById("stat-feels");
const statRain = document.getElementById("stat-rain");
const statWind = document.getElementById("stat-wind");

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

function updateWeatherUI(data) {
  currentWeather = data;
  statTemp.textContent = `${data.temperatureC}°C`;
  statFeels.textContent = `${data.apparentTemperatureC}°C`;
  statRain.textContent = `${data.precipitationMm} mm`;
  statWind.textContent = `${data.windSpeedKmh} km/h`;
  weatherPill.innerHTML = `<strong>${data.apparentTemperatureC}°C</strong><span>· ${data.windSpeedKmh} km/h · ${data.precipitationMm} mm Regen</span>`;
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
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Fehler");
        updateWeatherUI(data);
        generateOutfit(false);
      } catch (err) {
        weatherPill.textContent = `Fehler: ${err.message}`;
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

function compressImageFile(file, maxSize = 640, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

btnAddCloth.addEventListener("click", async () => {
  const file = clothInput.files?.[0];
  const label = clothLabelInput.value.trim() || "Kleidungsstück";
  const category = clothCategorySelect.value;
  const warmth = clothWarmthSelect.value;
  const weatherProof = clothWeatherProofSelect.value;
  const color = clothColorInput.value.trim().toLowerCase();

  if (!file) {
    alert("Bitte zuerst ein Bild auswählen oder aufnehmen.");
    return;
  }

  const imageDataUrl = await compressImageFile(file);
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

function getColorHarmonyBonus(item, anchorColor, pickedColors, paletteColors) {
  const color = (item.color || "").trim().toLowerCase();
  if (!color) return 0;

  let bonus = 0;

  if (paletteColors.has(color)) {
    bonus += 6;
  }

  const isNeutral = NEUTRAL_COLORS.has(color);
  if (isNeutral) {
    bonus += 3;
  }

  if (anchorColor) {
    const anchorIsNeutral = NEUTRAL_COLORS.has(anchorColor);
    if (color === anchorColor) {
      bonus += 4;
    } else if (isNeutral || anchorIsNeutral) {
      bonus += 5;
    } else {
      bonus -= 3;
    }
  }

  const nonNeutralCount = pickedColors.filter((c) => !NEUTRAL_COLORS.has(c)).length;
  if (!isNeutral && nonNeutralCount >= 1) {
    bonus -= 4;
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

function scoreItem(item, targetWarmth, weather, context, randomize = false) {
  let score = 0;

  if (item.warmth === targetWarmth) score += 10;
  else if (
    (targetWarmth === "medium" && (item.warmth === "light" || item.warmth === "warm")) ||
    (targetWarmth !== "medium" && item.warmth === "medium")
  ) {
    score += 4;
  }

  const isRainy = (weather?.precipitationMm || 0) > 0.2;
  const isWindy = (weather?.windSpeedKmh || 0) >= 25;

  if (isRainy && item.weatherProof === "rain") score += 8;
  if (isWindy && (item.weatherProof === "wind" || item.weatherProof === "rain")) score += 6;

  score += getColorHarmonyBonus(
    item,
    context.anchorColor,
    context.pickedColors,
    context.paletteColors
  );

  score += Math.random() * (randomize ? 6 : 1.5);
  return score;
}

function pickBest(items, category, targetWarmth, weather, context, randomize) {
  const candidates = items.filter((i) => i.category === category);
  if (!candidates.length) return null;
  candidates.sort(
    (a, b) =>
      scoreItem(b, targetWarmth, weather, context, randomize) -
      scoreItem(a, targetWarmth, weather, context, randomize)
  );
  return candidates[0];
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
    ? `Wetter: ${currentWeather.apparentTemperatureC}°C gefühlt, ${currentWeather.precipitationMm} mm Regen, ${currentWeather.windSpeedKmh} km/h Wind · Ziel-Wärme: ${WARMTH_LABELS[targetWarmth]} · Farbharmonie aktiv`
    : `Kein Standort-Wetter geladen (Standard: ${WARMTH_LABELS[targetWarmth]}) · Farbharmonie aktiv`;

  outfitResult.innerHTML = `
    <div class="grid">
      ${picked
        .map(
          (item) => `
          <div class="item">
            <img src="${item.imageDataUrl}" alt="${item.label}" />
            <span class="badge">${CATEGORY_LABELS[item.category] || item.category}</span>
            <div class="item-title">${item.label}</div>
            <div class="item-meta">${WARMTH_LABELS[item.warmth] || item.warmth}${item.color ? ` · ${item.color}` : ""}</div>
          </div>
        `
        )
        .join("")}
    </div>
  `;
}

btnGenerateOutfit.addEventListener("click", () => generateOutfit(false));
btnRerollOutfit.addEventListener("click", () => generateOutfit(true));

loadProfile();
renderWardrobe();
generateOutfit(false);
