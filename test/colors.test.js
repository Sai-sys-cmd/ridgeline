import assert from 'node:assert/strict';
import { test } from 'node:test';
import { skyAt, temperatureColor } from '../js/colors.js';

test('colors stop at the ends of the scale', () => {
  assert.deepEqual(temperatureColor(-60), temperatureColor(-25));
  assert.deepEqual(temperatureColor(60), temperatureColor(42));
  assert.notDeepEqual(temperatureColor(0), temperatureColor(10));
});

test('the sky is always dark enough for white text', () => {
  const luminance = (color) => color
    .map((channel) => channel / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
    .reduce((sum, channel, i) => sum + channel * [0.2126, 0.7152, 0.0722][i], 0);
  const sun = { sunrise: 8 * 3600, sunset: 17 * 3600 };
  for (let time = 0; time < 86400; time += 600) {
    const { horizon } = skyAt(time, sun);
    assert.ok(1.05 / (luminance(horizon) + 0.05) >= 4.5, `too bright at ${time / 3600}`);
  }
});

test('polar day and night have no dusk', () => {
  assert.deepEqual(skyAt(0, { sunrise: null, sunset: null, isDay: false }), skyAt(9e9, { sunrise: null, sunset: null, isDay: false }));
});
