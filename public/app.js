const btnWeather = document.getElementById("btn-weather");
const weatherOutput = document.getElementById("weather-output");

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

const btnGenerateOutfit = document.getElementById("btn-generate-outfit");
const outfitResult = document.getElementById("outfit-result");

const STORAGE_KEYS = {
  profile: "outfit_stylist_profile_v2",
  wardrobe: "outfit_stylist_wardrobe_v2"
};

let currentWeather = null;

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
  profileStatus.textContent = parts.length ? `Gespeichert — ${parts.join(" | ")}` : "Noch kein Profil gespeichert.";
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
});

btnWeather.addEventListener("click", () => {
  if (!navigator.geolocation) {
    weatherOutput.textContent = "GPS wird von diesem Browser nicht unterstützt.";
    return;
  }

  weatherOutput.textContent = "Suche Standort...";
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      try {
        const { latitude, longitude } = pos.coords;
        const res = await fetch(`/api/weather?lat=${latitude}&lon=${longitude}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Fehler");

        currentWeather = data;
        weatherOutput.textContent =
          `${data.temperatureC}°C (gefühlt ${data.apparentTemperatureC}°C), ` +
          `Regen: ${data.precipitationMm} mm, Wind: ${data.windSpeedKmh} km/h`;
      } catch (err) {
        weatherOutput.textContent = `Fehler beim Wetterabruf: ${err.message}`;
      }
    },
    () => {
      weatherOutput.textContent = "Standortzugriff abgelehnt oder fehlgeschlagen.";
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
}

function renderWardrobe() {
  const items = getWardrobe();
  wardrobeGrid.innerHTML = "";

  if (!items.length) {
    wardrobeGrid.innerHTML = "<p>Noch keine Kleidungsstücke gespeichert.</p>";
    return;
  }

  for (const item of items) {
    const card = document.createElement("div");
    card.className = "item";

    const img = document.createElement("img");
    img.src = item.imageDataUrl;
    img.alt = item.label;

    const title = document.createElement("div");
    title.style.fontWeight = "600";
    title.textContent = item.label;

    const meta = document.createElement("div");
    meta.style.opacity = "0.8";
    meta.style.marginTop = "2px";
    meta.textContent = `${CATEGORY_LABELS[item.category] || item.category} · ${WARMTH_LABELS[item.warmth] || item.warmth}`;

    const colorText = document.createElement("div");
    colorText.style.opacity = "0.75";
    colorText.textContent = item.color ? `Farbe: ${item.color}` : "";

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.textContent = "Löschen";
    delBtn.style.marginTop = "6px";
    delBtn.style.padding = "6px";
    delBtn.style.fontSize = "0.8rem";
    delBtn.style.background = "#374151";
    delBtn.addEventListener("click", () => deleteCloth(item.id));

    card.append(img, title, meta);
    if (item.color) card.appendChild(colorText);
    card.appendChild(delBtn);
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
  } catch {
    alert("Speicher im Browser voll – lösche alte Teile oder nutze weniger Bilder.");
  }
});

function getTargetWarmth(weather) {
  if (!weather) return "medium";
  const temp = weather.apparentTemperatureC ?? weather.temperatureC;
  if (temp >= 20) return "light";
  if (temp >= 11) return "medium";
  return "warm";
}

function scoreItem(item, targetWarmth, weather, preferredColors) {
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

  if (item.color && preferredColors.includes(item.color.toLowerCase())) {
    score += 7;
  }

  score += Math.random() * 2;
  return score;
}

function pickBest(items, category, targetWarmth, weather, preferredColors) {
  const candidates = items.filter((i) => i.category === category);
  if (!candidates.length) return null;
  candidates.sort(
    (a, b) =>
      scoreItem(b, targetWarmth, weather, preferredColors) -
      scoreItem(a, targetWarmth, weather, preferredColors)
  );
  return candidates[0];
}

btnGenerateOutfit.addEventListener("click", () => {
  const wardrobe = getWardrobe();
  if (!wardrobe.length) {
    outfitResult.innerHTML = "<p>Füge zuerst Kleidungsstücke im Kleiderschrank hinzu.</p>";
    return;
  }

  const profile = getProfile();
  const preferredColors = profile.preferredColors || [];
  const targetWarmth = getTargetWarmth(currentWeather);
  const needsOuterwear =
    !currentWeather ||
    (currentWeather.apparentTemperatureC ?? currentWeather.temperatureC) < 17 ||
    (currentWeather.precipitationMm || 0) > 0.2 ||
    (currentWeather.windSpeedKmh || 0) >= 22;

  const picked = [
    pickBest(wardrobe, "top", targetWarmth, currentWeather, preferredColors),
    pickBest(wardrobe, "bottom", targetWarmth, currentWeather, preferredColors),
    needsOuterwear ? pickBest(wardrobe, "outerwear", targetWarmth, currentWeather, preferredColors) : null,
    pickBest(wardrobe, "shoes", targetWarmth, currentWeather, preferredColors)
  ].filter(Boolean);

  if (!picked.length) {
    outfitResult.innerHTML = "<p>Keine passenden Teile gefunden.</p>";
    return;
  }

  const weatherInfo = currentWeather
    ? `${currentWeather.apparentTemperatureC}°C gefühlt, ${currentWeather.precipitationMm} mm Regen, ${currentWeather.windSpeedKmh} km/h Wind`
    : "Kein Wetter geladen (nutze Standard-Mittelwerte)";

  const cardsHtml = picked
    .map(
      (item) => `
      <div class="item">
        <img src="${item.imageDataUrl}" alt="${item.label}" />
        <div><strong>${CATEGORY_LABELS[item.category] || item.category}:</strong> ${item.label}</div>
        <div style="opacity:0.75">${WARMTH_LABELS[item.warmth] || item.warmth}${item.color ? ` · ${item.color}` : ""}</div>
      </div>
    `
    )
    .join("");

  outfitResult.innerHTML = `
    <p style="margin:6px 0 10px;opacity:0.85">Basis: ${weatherInfo} · Ziel-Wärme: <strong>${WARMTH_LABELS[targetWarmth]}</strong></p>
    <div class="grid">${cardsHtml}</div>
  `;
});

loadProfile();
renderWardrobe();
