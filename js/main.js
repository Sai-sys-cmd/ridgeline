import { WeatherError, fetchAirQuality, fetchForecast, searchPlaces } from './api.js';
import { css, temperatureColor } from './colors.js';
import { localTime, shapeForecast } from './forecast.js';
import { renderHours } from './hours.js';
import { createPlaces } from './places.js';
import { createRange } from './range.js';
import { createReadings } from './readings.js';
import { createSearch } from './search.js';
import { createStage } from './stage.js';
import * as storage from './storage.js';
import * as format from './units.js';
import * as words from './words.js';

const $ = (id) => document.getElementById(id);
const REFRESH = 15 * 60 * 1000;

const state = {
  place: null,
  forecast: null,
  air: null,
  units: storage.units(),
  day: 0,
  hour: null, // the hour someone picked
  hover: null, // the hour under the mouse, wins over the picked one
  loadedAt: 0,
  failed: null, // the place that didn't load, for Try again
};

let clock = String;
let loading = null;
let playing = null; // { time, frame } while the week plays

const hourElements = {
  axis: $('axis'), light: $('light'), sunTimes: $('sun-times'), conditions: $('conditions'), wet: $('wet'), wind: $('wind'),
  wetName: $('wet-name'), wetTotal: $('wet-total'), windUnit: $('wind-unit'),
};

const labels = Array.from({ length: 7 }, (_, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.append(document.createElement('strong'), document.createElement('span'));
  button.addEventListener('click', () => pick(index, null));
  $('days').append(button);
  return button;
});

const range = createRange({
  scene: $('sky'),
  root: $('range'),
  canvas: $('canvas'),
  plot: $('plot'),
  readout: $('readout'),
  labels,
  onHover: hover,
  onPick: pick,
  onMove: (across) => $('needle').style.setProperty('--at', across),
});

const stage = createStage();
const readings = createReadings({ root: $('readings'), stage });
const places = createPlaces({
  saved: $('places'),
  savedList: $('places-list'),
  elsewhere: $('elsewhere'),
  elsewhereList: $('elsewhere-list'),
  stage,
  getSaved: storage.savedPlaces,
  getUnits: () => state.units,
  onPick(place) {
    go(place);
    scrollTo({ top: 0, behavior: moving() ? 'smooth' : 'auto' });
  },
});

// ---- What's being looked at ----

function hover(hour) {
  if (hour === state.hover || !state.forecast || playing) return;
  state.hover = hour;
  renderView();
}

function pick(day, hour) {
  if (!state.forecast?.days[day]) return;
  stop();
  const changedDay = day !== state.day;
  state.day = day;
  state.hour = hour;
  state.hover = null;
  if (changedDay) renderDay();
  renderView();
}

// Runs through the week, about seven seconds a day.
const PACE = 3600 / 0.3;

function play() {
  const { days, now } = state.forecast;
  const last = days.length - 1;
  let time = days[state.day].hours[state.hour]?.time ?? (state.day === 0 ? now.time : days[state.day].start);
  if (state.day === last && time >= days[last].end - 3600) {
    // Already at the end, so go again from now.
    state.day = 0;
    time = now.time;
    renderDay();
  }
  state.hover = null;
  playing = { time, frame: 0 };
  let previous = performance.now();
  const step = (moment) => {
    // The clamp stops it from leaping ahead after the tab was in the background.
    playing.time += Math.min(0.1, Math.max(0, moment - previous) / 1000) * PACE;
    previous = moment;
    if (playing.time >= days[state.day].end) {
      if (state.day === last) {
        stop();
        return renderView();
      }
      state.day += 1;
      state.hour = 0;
      renderDay();
      renderView();
    }
    const day = days[state.day];
    const hour = Math.min(day.hours.length - 1, Math.floor((playing.time - day.start) / 3600));
    if (hour !== state.hour) {
      state.hour = hour;
      renderView();
    } else {
      range.setView({ day: state.day, cursor: playing.time, playing: true });
    }
    playing.frame = requestAnimationFrame(step);
  };
  renderPlay();
  playing.frame = requestAnimationFrame(step);
}

function stop() {
  if (!playing) return;
  cancelAnimationFrame(playing.frame);
  playing = null;
  renderPlay();
}

function renderPlay() {
  $('play').hidden = !state.forecast;
  $('play-icon').setAttribute('href', playing ? '#i-stop' : '#i-play');
  $('play-text').textContent = playing ? 'Stop' : 'Play the week';
}

const degrees = (celsius) => format.temperature(celsius, state.units);

function dayTitle(index) {
  const { date } = state.forecast.days[index];
  const name = format.dayName(date, index);
  return index === 0 ? name : `${name}, ${format.calendarDay(date)}`;
}

function describeNow() {
  const { now, days, yesterday } = state.forecast;
  const inUnits = (celsius) => format.toUnit(celsius, state.units);
  return {
    headline: words.headline(degrees(now.temp), now.code, now.isDay),
    when: `Right now, ${clock(now.time)}.`,
    sentence: [
      `Feels like ${degrees(now.feels)}.`,
      words.precipSentence(days[0], clock, now.time),
      yesterday && words.comparedWith(inUnits(days[0].high), inUnits(yesterday.high), 'yesterday'),
    ].filter(Boolean).join(' '),
  };
}

function describeDay(index) {
  const { days } = state.forecast;
  const day = days[index];
  const inUnits = (celsius) => format.toUnit(celsius, state.units);
  return {
    headline: `High ${degrees(day.high)}, low ${degrees(day.low)}`,
    when: `${dayTitle(index)}.`,
    sentence: `${words.precipSentence(day, clock)} ${words.comparedWith(inUnits(day.high), inUnits(days[index - 1].high), index === 1 ? 'today' : 'the day before')}`,
  };
}

function describeHour(index, hour) {
  const chance = hour.chance ? ` ${hour.chance}% chance of ${words.precipName(hour.temp)}.` : '';
  return {
    headline: words.headline(degrees(hour.temp), hour.code, hour.isDay),
    when: `${format.dayName(state.forecast.days[index].date, index)}, ${clock(hour.time)}.`,
    sentence: `Feels like ${degrees(hour.feels)}. Wind ${format.speed(hour.wind, state.units)} from the ${words.compass(hour.windFrom)}.${chance}`,
  };
}

// Everything that changes as you move along a ridge.
function renderView() {
  const { forecast } = state;
  if (!forecast) return;
  const day = forecast.days[state.day];
  const hour = day.hours[state.hover ?? state.hour];
  const isNow = !hour && state.day === 0;

  const text = hour ? describeHour(state.day, hour) : isNow ? describeNow() : describeDay(state.day);
  $('headline').textContent = text.headline;
  $('when').textContent = text.when;
  $('sentence').textContent = text.sentence;
  $('back').hidden = isNow || state.hover != null || Boolean(playing);

  const cursor = playing ? playing.time : hour ? hour.time : isNow ? forecast.now.time : null;
  range.setView({ day: state.day, cursor, playing: Boolean(playing) });
  $('needle').hidden = cursor == null;

  const scrubber = $('scrubber');
  const index = state.hover ?? state.hour ?? (isNow ? nowIndex() : 0);
  scrubber.setAttribute('aria-valuemax', String(day.hours.length - 1));
  scrubber.setAttribute('aria-valuenow', String(index));
  scrubber.setAttribute('aria-valuetext', `${text.when} ${text.headline}. ${text.sentence}`);
}

function nowIndex() {
  const { days, now } = state.forecast;
  return Math.max(0, days[0].hours.findLastIndex((hour) => hour.time <= now.time));
}

// Everything that changes when you pick another day.
function renderDay() {
  const { forecast } = state;
  renderHours(hourElements, forecast.days[state.day], { units: state.units, clock });
  labels.forEach((label, index) => {
    const day = forecast.days[index];
    label.hidden = !day;
    if (!day) return;
    const [name, temps] = label.children;
    name.textContent = format.dayName(day.date, index, true);
    temps.textContent = `${degrees(day.high)} / ${degrees(day.low)}`;
    label.setAttribute('aria-pressed', String(index === state.day));
    label.setAttribute('aria-label', `${dayTitle(index)}. High ${degrees(day.high)}, low ${degrees(day.low)}. ${words.precipSentence(day, clock)}`);
  });
}

// ---- The rest of the page ----

function renderReadings({ animate = false } = {}) {
  const { forecast, air, units, place } = state;
  $('details-title').textContent = place.here ? 'Right now where you are' : `Right now in ${place.name}`;
  readings.update({ forecast, air, units, clock }, { animate });
}

function renderScale() {
  const stops = [-20, -10, 0, 10, 20, 30, 40];
  $('scale').replaceChildren(...stops.map((celsius) => {
    const mark = document.createElement('span');
    mark.textContent = degrees(celsius);
    mark.style.setProperty('--color', css(temperatureColor(celsius)));
    return mark;
  }));
}

function renderPlace() {
  const { place } = state;
  $('place').textContent = place.name;
  $('region').textContent = place.region ?? '';
  $('guess').hidden = !place.guessed;
  $('save').hidden = Boolean(place.here);
  const saved = storage.isSaved(place);
  $('save').setAttribute('aria-pressed', String(saved));
  $('save-text').textContent = saved ? 'Saved' : 'Save';
}

function renderAll({ animate = false } = {}) {
  renderPlace();
  renderDay();
  renderView();
  renderReadings({ animate });
  renderScale();
}

// ---- Loading ----

function showNotice(message) {
  $('notice-text').textContent = message;
  $('notice').hidden = false;
}

// The words come in with the new mountains.
function arrive() {
  if (!moving()) return;
  [document.querySelector('.where'), $('headline'), document.querySelector('.sentence')].forEach((element, i) => {
    element.animate(
      [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }],
      { duration: 520, delay: i * 70, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'backwards' },
    );
  });
}

const placeHash = (place) => {
  const { name, region, lat, lon } = place;
  return `#${new URLSearchParams({ name, ...(region && { region }), lat: lat.toFixed(4), lon: lon.toFixed(4) })}`;
};

function placeFromHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  if (!params.get('lat') || !params.get('lon')) return null;
  const place = {
    name: (params.get('name') ?? '').slice(0, 80),
    region: (params.get('region') ?? '').slice(0, 120),
    lat: Number(params.get('lat')),
    lon: Number(params.get('lon')),
  };
  return storage.isPlace(place) ? place : null;
}

async function load(place, { quiet = false } = {}) {
  loading?.abort();
  const current = new AbortController();
  loading = current;
  const { signal } = current;
  if (!quiet) {
    document.body.classList.add('loading');
    $('notice').hidden = true;
  }
  try {
    const [raw, air] = await Promise.all([fetchForecast(place, { signal }), fetchAirQuality(place, { signal })]);
    if (signal.aborted) return;
    const forecast = shapeForecast(raw);
    stop();
    clock = format.clockFor(forecast.timezone);
    const sameDay = quiet && state.forecast?.days[0].date === forecast.days[0].date;
    Object.assign(state, { place, forecast, air, loadedAt: Date.now(), failed: null });
    if (!sameDay) Object.assign(state, { day: 0, hour: null, hover: null });
    $('notice').hidden = true;
    $('hours').hidden = false;
    $('details').hidden = false;
    range.setForecast(forecast, { animate: !quiet });
    renderAll({ animate: !quiet });
    renderPlay();
    if (!quiet) {
      arrive();
      document.title = `${place.name}, Ridgeline`;
      $('status').textContent = `Showing ${place.name}. ${$('headline').textContent}.`;
    }
  } catch (error) {
    if (signal.aborted) return;
    if (!(error instanceof WeatherError)) console.error(error);
    // A failed refresh keeps the forecast that's already up.
    if (quiet) return;
    state.failed = place;
    if (!state.forecast) $('place').textContent = place.name;
    showNotice(error instanceof WeatherError ? error.message : 'Something broke while reading the forecast. Try again.');
  } finally {
    if (loading === current) {
      document.body.classList.remove('loading');
      places.start();
    }
  }
}

// Goes somewhere new and puts it in the address bar, so the link can be shared.
function go(place) {
  history.pushState({ place }, '', placeHash(place));
  storage.rememberPlace(place);
  return load(place);
}

// A first guess that doesn't need a permission prompt or an IP lookup.
async function guessPlace() {
  const fallback = { name: 'Toronto', region: 'Ontario, Canada', lat: 43.6532, lon: -79.3839 };
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  const city = timeZone?.includes('/') && !timeZone.startsWith('Etc/') ? timeZone.split('/').at(-1).replaceAll('_', ' ') : null;
  if (!city) return { ...fallback, guessed: true };
  const found = await searchPlaces(city);
  return { ...(found.find((place) => place.timezone === timeZone) ?? found[0] ?? fallback), guessed: true };
}

// Each history entry remembers its own place, since the first guess and your own
// location aren't in the address bar.
const placeFromHistory = (entry) => (storage.isPlace(entry?.place) ? entry.place : placeFromHash());

async function start() {
  try {
    const place = placeFromHistory(history.state) ?? storage.lastPlace() ?? await guessPlace();
    history.replaceState({ place }, '');
    await load(place);
  } catch (error) {
    state.failed = null;
    showNotice(error.message);
  }
}

// ---- Buttons and keys ----

createSearch({
  form: $('search'), input: $('city'), popup: $('popup'), list: $('matches'), note: $('search-note'), onPick: go,
});

$('locate').addEventListener('click', () => {
  if (!navigator.geolocation) return showNotice('This browser can’t share your location. Search for your city.');
  const button = $('locate');
  button.disabled = true;
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    button.disabled = false;
    // About a kilometre is plenty for weather, and it never goes in the address
    // bar, so sharing the link can't give away where you live.
    const place = {
      name: 'Your location', region: '', here: true,
      lat: Number(coords.latitude.toFixed(2)), lon: Number(coords.longitude.toFixed(2)),
    };
    history.pushState({ place }, '', location.pathname);
    load(place);
  }, (error) => {
    button.disabled = false;
    state.failed = null;
    showNotice(error.code === error.PERMISSION_DENIED
      ? 'Your browser is blocking location for this page. Allow it, or search for your city.'
      : 'Couldn’t work out where you are. Search for your city.');
  }, { timeout: 10_000, maximumAge: 10 * 60 * 1000 });
});

$('save').addEventListener('click', () => {
  storage.toggleSaved(state.place);
  renderPlace();
  places.render();
});

$('back').addEventListener('click', () => {
  pick(0, null);
  $('scrubber').focus({ preventScroll: true });
});

$('play').addEventListener('click', () => {
  if (playing) {
    stop();
    renderView();
  } else {
    play();
  }
});

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const moving = () => storage.motion() ?? !calm.matches;

function renderMotion() {
  document.documentElement.classList.toggle('still', !moving());
  $('motion').textContent = moving() ? 'Turn off the animation' : 'Turn on the animation';
  range.setMotion(moving());
  stage.setMotion(moving());
}

$('motion').addEventListener('click', () => {
  storage.setMotion(!moving());
  renderMotion();
});
calm.addEventListener('change', renderMotion);

$('retry').addEventListener('click', () => {
  if (state.failed) load(state.failed);
  else if (state.forecast) $('notice').hidden = true;
  else start();
});

document.querySelectorAll('input[name="units"]').forEach((radio) => {
  radio.checked = radio.value === state.units;
  radio.addEventListener('change', () => {
    state.units = radio.value;
    storage.setUnits(radio.value);
    renderScale();
    if (state.forecast) renderAll();
    places.render();
  });
});

const scrubber = $('scrubber');

function hourUnder(event) {
  const box = $('conditions').getBoundingClientRect();
  const { hours } = state.forecast.days[state.day];
  const position = (event.clientX - box.left) / box.width;
  return Math.max(0, Math.min(hours.length - 1, Math.floor(position * hours.length)));
}
scrubber.addEventListener('pointermove', (event) => {
  if (!state.forecast) return;
  if (event.pointerType === 'mouse') hover(hourUnder(event));
  else if (event.buttons) pick(state.day, hourUnder(event));
});
scrubber.addEventListener('pointerleave', () => hover(null));
scrubber.addEventListener('click', (event) => {
  if (state.forecast) pick(state.day, hourUnder(event));
});
scrubber.addEventListener('keydown', (event) => {
  if (!state.forecast || event.metaKey || event.ctrlKey || event.altKey) return;
  const { days } = state.forecast;
  const last = days[state.day].hours.length - 1;
  const hour = state.hour ?? (state.day === 0 ? nowIndex() : 0);
  const moves = {
    ArrowRight: () => (hour < last ? pick(state.day, hour + 1) : pick(state.day + 1, 0)),
    ArrowLeft: () => (hour > 0 ? pick(state.day, hour - 1) : state.day > 0 && pick(state.day - 1, days[state.day - 1].hours.length - 1)),
    PageDown: () => pick(state.day + 1, Math.min(hour, 23)),
    PageUp: () => pick(state.day - 1, Math.min(hour, 23)),
    Home: () => pick(state.day, 0),
    End: () => pick(state.day, last),
    Escape: () => pick(0, null),
  };
  moves.ArrowUp = moves.ArrowRight;
  moves.ArrowDown = moves.ArrowLeft;
  if (!moves[event.key]) return;
  event.preventDefault();
  moves[event.key]();
});

// Back, forward, and links pasted into the same tab.
addEventListener('popstate', (event) => {
  const place = placeFromHistory(event.state);
  if (!place) start();
  else if (!storage.samePlace(place, state.place) || state.failed) load(place);
});

function keepFresh() {
  if (document.hidden || !state.forecast || playing) return;
  const now = Date.now();
  const newDay = localTime(now / 1000, state.forecast.timezone).date !== state.forecast.days[0].date;
  if (newDay || now - state.loadedAt > REFRESH) {
    load(state.place, { quiet: true });
    places.render();
  } else {
    state.forecast.now.time = now / 1000;
    renderView();
  }
}
setInterval(keepFresh, 60_000);
document.addEventListener('visibilitychange', keepFresh);

renderMotion();
renderScale();
places.render();
start();
