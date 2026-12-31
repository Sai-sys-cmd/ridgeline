// Saved places and the unit setting. They only live in this browser.

const KEY = 'ridgeline';
const LIMIT = 12;

function read(key = KEY) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {}; // private mode, or something else wrote junk here
  }
}

function write(changes) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...changes }));
  } catch {
    // Storage is full or blocked. The app still works, it just won't remember.
  }
}

export function isPlace(place) {
  return !!place && typeof place.name === 'string' && place.name !== ''
    && Number.isFinite(place.lat) && Math.abs(place.lat) <= 90
    && Number.isFinite(place.lon) && Math.abs(place.lon) <= 180;
}

export const samePlace = (a, b) => !!a && !!b && Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lon - b.lon) < 0.01;

export function savedPlaces() {
  const { places } = read();
  return Array.isArray(places) ? places.filter(isPlace) : [];
}

export const isSaved = (place) => savedPlaces().some((saved) => samePlace(saved, place));

export function toggleSaved(place) {
  const places = savedPlaces();
  const without = places.filter((saved) => !samePlace(saved, place));
  if (without.length < places.length) {
    write({ places: without });
    return false;
  }
  const { name, region, lat, lon } = place;
  write({ places: [{ name, region, lat, lon }, ...places].slice(0, LIMIT) });
  return true;
}

export function lastPlace() {
  const { last } = read();
  return isPlace(last) ? last : null;
}

export function rememberPlace({ name, region, lat, lon }) {
  write({ last: { name, region, lat, lon } });
}

// Lots of people outside the US have their browser set to US English, so the
// time zone is the better hint for who wants Fahrenheit.
const US_ZONES = /^(US\/|Pacific\/Honolulu|America\/(New_York|Detroit|Kentucky|Louisville|Indiana|Chicago|Menominee|North_Dakota|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak))/;

export function units(timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const { units: saved } = read();
  if (saved === 'metric' || saved === 'imperial') return saved;
  return US_ZONES.test(timeZone) ? 'imperial' : 'metric';
}

export const setUnits = (value) => write({ units: value });

// Null until someone picks, so the system setting decides.
export function motion() {
  const { motion: saved } = read();
  return typeof saved === 'boolean' ? saved : null;
}

export const setMotion = (value) => write({ motion: value });

// Weather for the postcards. The free service allows 600 cities a minute, so
// refreshing the page shouldn't ask about all of them again.
const VIEWS = 'ridgeline-views';
const FRESH = 10 * 60 * 1000;

export function recentViews(now = Date.now()) {
  return new Map(Object.entries(read(VIEWS)).filter(([, view]) => now - view?.at >= 0 && now - view.at < FRESH && Array.isArray(view.glance?.temps)));
}

export function keepViews(views) {
  try {
    localStorage.setItem(VIEWS, JSON.stringify(Object.fromEntries(views)));
  } catch {
    // Same as above, it only means asking again next time.
  }
}
