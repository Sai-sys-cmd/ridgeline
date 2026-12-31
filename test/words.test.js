import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shapeForecast } from '../js/forecast.js';
import { clockFor } from '../js/units.js';
import * as words from '../js/words.js';
import { at, rawForecast } from './helpers.js';

const clock = clockFor('America/Toronto');

// Today, with something falling in the given local hours.
function today(wet, kind = 'rain') {
  const falls = (i) => (i >= 24 && i < 48 && wet.includes(i - 24) ? 1 : 0);
  return shapeForecast(rawForecast({
    start: at('2026-12-28T00:00-05:00'),
    precip: falls,
    snow: kind === 'snow' ? falls : () => 0,
  }), at('2026-12-29T12:00-05:00')).days[0];
}

test('headlines read like a sentence', () => {
  assert.equal(words.headline('2°', 3, true), '2° and overcast');
  assert.equal(words.headline('2°', 71, false), '2° with light snow');
  assert.equal(words.headline('30°', 0, true), '30° and sunny');
  assert.equal(words.headline('30°', 0, false), '30° and clear');
  assert.equal(words.headline('5°', 1234, true), '5° and unsettled');
});

test('says when rain or snow starts and stops', () => {
  assert.equal(words.precipSentence(today([]), clock), 'Dry all day.');
  assert.equal(words.precipSentence(today([15, 16, 17]), clock), 'Rain from 3 pm to 6 pm.');
  assert.equal(words.precipSentence(today([15, 16], 'snow'), clock), 'Snow from 3 pm to 5 pm.');
  assert.equal(words.precipSentence(today([0, 1, 2]), clock), 'Rain until 3 am.');
  assert.equal(words.precipSentence(today([22, 23]), clock), 'Rain from 10 pm into the night.');
  assert.equal(words.precipSentence(today([3, 9, 15]), clock), 'Rain on and off from 3 am to 4 pm.');
  assert.equal(words.precipSentence(today([...Array(24).keys()]), clock), 'Rain all day.');
});

test('today only talks about what is left of it', () => {
  const noon = at('2026-12-29T12:30-05:00');
  assert.equal(words.precipSentence(today([2, 3]), clock, noon), 'Staying dry for the rest of the day.');
  assert.equal(words.precipSentence(today([2, 3]), clock, noon + 8 * 3600), 'Staying dry tonight.');
  assert.equal(words.precipSentence(today([11, 12, 13]), clock, noon), 'Rain until 2 pm.');
});

test('comparisons match the rounded numbers on screen', () => {
  assert.equal(words.comparedWith(5.4, 2.6, 'yesterday'), '2° warmer than yesterday.');
  assert.equal(words.comparedWith(-8, -2, 'today'), '6° colder than today.');
  assert.equal(words.comparedWith(3.4, 2.5, 'yesterday'), 'About the same as yesterday.');
});

test('compass wraps around at north', () => {
  assert.deepEqual([0, 44, 90, 200, 350, 360].map(words.compass), ['north', 'northeast', 'east', 'south', 'north', 'north']);
});

test('no talk of snow in summer or rain in a deep freeze', () => {
  assert.equal(words.precipName(20), 'rain');
  assert.equal(words.precipName(-9, -4), 'snow');
  assert.equal(words.precipName(-1, 6), 'rain or snow');
});

test('cold fog is damp, not dry', () => {
  assert.equal(words.humidityWords(-1, 91), 'Damp.');
  assert.equal(words.humidityWords(-15, 30), 'Dry air.');
  assert.equal(words.humidityWords(25, 80), 'Oppressive.');
});

test('daylight changes', () => {
  assert.equal(words.daylightWords(30061, 30000), '1 minute more light than yesterday.');
  assert.equal(words.daylightWords(29979, 30000), '21 seconds less light than yesterday.');
  assert.equal(words.daylightWords(30000, undefined), '');
});

test('moons get the names people use', () => {
  const names = [[0, 'New moon'], [0.12, 'Waxing crescent'], [0.25, 'First quarter'], [0.4, 'Waxing gibbous'], [0.5, 'Full moon'], [0.68, 'Waning gibbous'], [0.75, 'Last quarter'], [0.9, 'Waning crescent'], [0.99, 'New moon']];
  for (const [phase, name] of names) assert.equal(words.moonName(phase), name, String(phase));
  assert.deepEqual([0, 0.25, 0.5].map(words.moonLit), [0, 50, 100]);
});
