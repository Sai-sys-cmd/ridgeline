import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CITIES, extremes } from '../js/cities.js';
import { shapeGlance } from '../js/forecast.js';
import { isPlace, samePlace } from '../js/storage.js';

const city = (name, temp, wind, rainToday) => ({ place: { name }, glance: { temp, wind, rainToday } });
const summary = (entries) => extremes(entries).map(({ kind, place }) => `${kind}: ${place.name}`);

test('picks one city for each extreme and never the same one twice', () => {
  assert.deepEqual(summary([
    city('Oven', 45, 90, 80), city('Freezer', -40, 80, 0), city('Gale', 10, 70, 60), city('Sponge', 20, 5, 50), city('Plain', 15, 5, 0),
  ]), ['Hottest: Oven', 'Coldest: Freezer', 'Windiest: Gale', 'Wettest today: Sponge']);
});

test('leaves out what it has no answer for', () => {
  assert.deepEqual(summary([city('A', 30, 10, 0), city('B', 5, 9, 0.2), city('C', 6, 8, 0)]), ['Hottest: A', 'Coldest: B', 'Windiest: C']);
  assert.deepEqual(extremes([{ place: { name: 'Unknown' } }]), []);
});

test('every city is a real, different place', () => {
  assert.ok(CITIES.every(isPlace));
  CITIES.forEach((a, i) => CITIES.slice(i + 1).forEach((b) => assert.ok(!samePlace(a, b), a.name)));
});

test('a postcard knows about wind direction, snow and days without a sunrise', () => {
  const raw = {
    latitude: -54, timezone: 'UTC',
    current: { temperature_2m: -2, weather_code: 73, is_day: 1, cloud_cover: 80, wind_speed_10m: 20, wind_direction_10m: 270 },
    hourly: { time: [0, 3600], temperature_2m: [-3, null] },
    daily: { sunrise: [0], sunset: [0], daylight_duration: [86400], precipitation_sum: [4] },
  };
  const glance = shapeGlance(raw);
  assert.equal(glance.sunrise, null);
  assert.ok(glance.south && glance.falling && glance.snowing && glance.flow > 0);
  assert.equal(glance.end, 7200);
  assert.deepEqual(glance.temps, [-3]);
});
