import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localTime, shapeForecast, smoothTemperature, weatherAt, wetSpells } from '../js/forecast.js';
import { at, rawForecast } from './helpers.js';

test('splits hours into seven local days starting today', () => {
  const forecast = shapeForecast(rawForecast({ start: at('2026-12-28T00:00-05:00') }), at('2026-12-29T15:20-05:00'));
  assert.equal(forecast.days.length, 7);
  assert.equal(forecast.days[0].date, '2026-12-29');
  assert.equal(forecast.days[6].date, '2027-01-04');
  assert.equal(forecast.yesterday.date, '2026-12-28');
  assert.ok(forecast.days.every((day) => day.hours.length === 24 && day.hours[0].hour === 0));
});

test('uses the date in the city, not on this computer', () => {
  const raw = rawForecast({ start: at('2026-12-29T00:00+11:00'), timezone: 'Australia/Sydney' });
  const forecast = shapeForecast(raw, at('2026-12-29T14:00Z')); // already the 30th in Sydney
  assert.equal(forecast.days[0].date, '2026-12-30');
});

test('days are still whole days when the clocks change', () => {
  const spring = shapeForecast(rawForecast({ start: at('2027-03-13T00:00-05:00') }), at('2027-03-14T12:00-04:00'));
  assert.equal(spring.days[0].hours.length, 23);
  assert.equal(spring.days[1].hours[0].hour, 0);
  assert.equal(spring.days[1].hours.length, 24);
  assert.ok(spring.days.slice(0, 6).every((day) => day.sunrise));

  const autumn = shapeForecast(rawForecast({ start: at('2026-10-31T00:00-04:00') }), at('2026-11-01T12:00-05:00'));
  assert.equal(autumn.days[0].hours.length, 25);
  assert.equal(autumn.days[1].hours[0].hour, 0);
});

test('high and low come from that day only', () => {
  const raw = rawForecast({ start: at('2026-12-28T00:00-05:00'), temp: (i) => (i === 30 ? 9 : i === 40 ? -7 : i === 60 ? 25 : 1) });
  const [today, tomorrow] = shapeForecast(raw, at('2026-12-29T12:00-05:00')).days;
  assert.deepEqual([today.high, today.low, tomorrow.high], [9, -7, 25]);
});

test('no sunrise or sunset when the sun stays up or down', () => {
  for (const daylight of [0, 86400]) {
    const [today] = shapeForecast(rawForecast({ start: at('2026-12-28T00:00-05:00'), daylight }), at('2026-12-29T12:00-05:00')).days;
    assert.equal(today.sunrise, null);
    assert.equal(today.sunset, null);
  }
});

test('the smooth line goes through every hour and never past it', () => {
  const temps = [3, 3, 8, 2, 2, -4, 0, 0, 12];
  const line = smoothTemperature(temps.map((temp, i) => ({ time: i * 3600, temp })));
  temps.forEach((temp, i) => assert.ok(Math.abs(line(i * 3600) - temp) < 1e-9));
  for (let i = 0; i < temps.length - 1; i++) {
    for (let step = 0; step <= 10; step++) {
      const value = line((i + step / 10) * 3600);
      assert.ok(value >= Math.min(temps[i], temps[i + 1]) - 1e-9 && value <= Math.max(temps[i], temps[i + 1]) + 1e-9);
    }
  }
  assert.equal(line(-999), 3);
  assert.equal(line(1e9), 12);
});

test('one dry hour does not split a wet spell, two do', () => {
  const hours = [1, 0, 1, 0, 0, 1].map((precip, i) => ({ time: i * 3600, precip, chance: 90, snow: 0, code: 61 }));
  const spells = wetSpells(hours);
  assert.equal(spells.length, 2);
  assert.deepEqual([spells[0].start, spells[0].end, spells[0].amount], [0, 3 * 3600, 2]);
});

test('unlikely rain is left out, and snow is told apart from rain', () => {
  const hour = { time: 0, precip: 1, chance: 90, snow: 0, code: 61 };
  assert.equal(wetSpells([{ ...hour, chance: 10 }]).length, 0);
  assert.equal(wetSpells([hour])[0].kind, 'rain');
  assert.equal(wetSpells([{ ...hour, code: 73, snow: 1 }])[0].kind, 'snow');
  assert.equal(wetSpells([hour, { ...hour, time: 3600, code: 73, snow: 1 }])[0].kind, 'rain and snow');
});

test('localTime handles midnight and half hour offsets', () => {
  assert.deepEqual(localTime(at('2026-12-29T18:30Z'), 'Asia/Kolkata'), { date: '2026-12-30', hour: 0, minute: 0 });
});

test('weather slides between hours, and wind keeps its direction past north', () => {
  const hour = { cloud: 0, wind: 20, windFrom: 270, precip: 0, chance: 0, snow: 0, code: 0 };
  const day = { start: 0, hours: [hour, { ...hour, cloud: 100, precip: 2, chance: 90, code: 61 }] };
  const between = weatherAt(day, 1800);
  assert.equal(between.cover, 0.5);
  assert.equal(between.rain, 1);
  assert.equal(between.snow, 0);
  assert.ok(Math.abs(between.flow - 20) < 1e-9); // from the west blows to the right
  assert.ok(weatherAt({ start: 0, hours: [{ ...hour, windFrom: 90 }] }, 0).flow < 0);
  // 350 and 10 degrees average out to north, not south.
  const north = weatherAt({ start: 0, hours: [{ ...hour, windFrom: 350 }, { ...hour, windFrom: 10 }] }, 1800);
  assert.ok(Math.abs(Math.abs(north.flow) - 12) < 1e-9);
  assert.equal(weatherAt(day, 1e9).cover, 1);
});
