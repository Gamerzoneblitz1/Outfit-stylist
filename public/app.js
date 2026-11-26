const btnWeather = document.getElementById("btn-weather");
const weatherOutput = document.getElementById("weather-output");

const skinNotesInput = document.getElementById("skin-notes");
const btnSaveProfile = document.getElementById("btn-save-profile");
const profileStatus = document.getElementById("profile-status");

const clothInput = document.getElementById("cloth-input");
const clothLabelInput = document.getElementById("cloth-label");
const btnAddCloth = document.getElementById("btn-add-cloth");
const wardrobeGrid = document.getElementById("wardrobe-grid");

const STORAGE_KEYS = {
  profile: "outfit_stylist_profile_v1",
  wardrobe: "outfit_stylist_wardrobe_v1"
};

function loadProfile() {
  const raw = localStorage.getItem(STORAGE_KEYS.profile);
  if (!raw) return;
  const profile = JSON.parse(raw);
  skinNotesInput.value = profile.notes || "";
  profileStatus.textContent = profile.notes
    ? `Gespeichert: ${profile.notes}`
    : "Profil geladen.";
}

btnSaveProfile.addEventListener("click", () => {
  const notes = skinNotesInput.value.trim();
  localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify({ notes, updatedAt: Date.now() }));
  profileStatus.textContent = "Profil gespeichert.";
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

function renderWardrobe() {
  const items = getWardrobe();
  wardrobeGrid.innerHTML = "";

  for (const item of items) {
    const card = document.createElement("div");
    card.className = "item";
    card.innerHTML = `
      <img src="${item.imageDataUrl}" alt="${item.label}" />
      <div>${item.label}</div>
    `;
    wardrobeGrid.appendChild(card);
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

btnAddCloth.addEventListener("click", async () => {
  const file = clothInput.files?.[0];
  const label = clothLabelInput.value.trim() || "Kleidungsstück";

  if (!file) {
    alert("Bitte zuerst ein Bild auswählen oder aufnehmen.");
    return;
  }

  const imageDataUrl = await readFileAsDataUrl(file);
  const items = getWardrobe();
  items.unshift({ id: crypto.randomUUID(), label, imageDataUrl });

  try {
    localStorage.setItem(STORAGE_KEYS.wardrobe, JSON.stringify(items));
    clothInput.value = "";
    clothLabelInput.value = "";
    renderWardrobe();
  } catch {
    alert("Speicher im Browser voll – nimm kleinere/komprimiertere Bilder.");
  }
});

loadProfile();
renderWardrobe();
