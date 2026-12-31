import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bodiesAt, moonPhase, nextFullMoon } from '../js/sky.js';
import { at } from './helpers.js';

test('moon phases match the real ones', () => {
  const near = (time, phase) => assert.ok(Math.abs(moonPhase(at(time)) - phase) < 0.03, `${time} was ${moonPhase(at(time))}`);
  near('2024-04-08T18:21Z', 0.999); // total solar eclipse, so a new moon
  near('2025-03-14T06:55Z', 0.5); // total lunar eclipse, so a full one
  near('2026-03-03T11:38Z', 0.5);
});

test('the sun is up between sunrise and sunset and the moon takes the night', () => {
  const day = { start: 0, sunrise: 8 * 3600, sunset: 17 * 3600, hours: [{ isDay: false }] };
  const noon = bodiesAt(12.5 * 3600, day);
  assert.ok(Math.abs(noon.sun.height - 1) < 1e-9 && noon.moon.height < 0);
  for (const hour of [2, 22]) {
    const { sun, moon } = bodiesAt(hour * 3600, day);
    assert.ok(sun.height < 0 && moon.height > 0, `hour ${hour}`);
  }
  assert.ok(Math.abs(bodiesAt(8 * 3600, day).sun.height) < 1e-9);
});

test('polar summer keeps the sun and polar winter keeps the moon', () => {
  const day = (isDay) => ({ start: 0, sunrise: null, sunset: null, hours: [{ isDay }] });
  assert.ok(bodiesAt(3600, day(true)).sun.height > 0);
  assert.ok(bodiesAt(3600, day(false)).sun.height < 0);
  assert.ok(bodiesAt(12 * 3600, day(false)).moon.height > 0);
});

test('finds the next full moon, also right after one', () => {
  const next = nextFullMoon(at('2025-03-01T00:00Z'));
  assert.ok(Math.abs(next - at('2025-03-14T06:55Z')) < 86400);
  const after = at('2025-03-16T00:00Z');
  assert.ok(nextFullMoon(after) > after + 25 * 86400);
});
