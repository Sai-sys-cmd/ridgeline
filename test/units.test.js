import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as format from '../js/units.js';
import { at } from './helpers.js';

test('temperatures round, convert, and never say minus zero', () => {
  assert.equal(format.temperature(-0.4, 'metric'), '0°');
  assert.equal(format.temperature(-3.6, 'metric'), '\u22124°');
  assert.equal(format.temperature(0, 'imperial'), '32°');
  assert.equal(format.temperature(-40, 'imperial'), '\u221240°');
});

test('other units', () => {
  assert.equal(format.speed(100, 'metric'), '100 km/h');
  assert.equal(format.speed(100, 'imperial'), '62 mph');
  assert.equal(format.amount(5.64, 'metric'), '5.6 mm');
  assert.equal(format.amount(25.4, 'imperial'), '1 in');
  assert.equal(format.amount(0.1, 'imperial'), 'a trace');
  assert.equal(format.distance(24140, 'imperial'), '15 mi');
  assert.equal(format.distance(400, 'metric'), '0.4 km');
  assert.equal(format.pressure(1013.25, 'metric'), '1,013 hPa');
  assert.equal(format.duration(8 * 3600 + 59 * 60 + 40), '9 h 0 min');
});

test('clock times are in the city’s time zone', () => {
  const clock = format.clockFor('America/Toronto');
  assert.equal(clock(at('2026-12-29T00:00-05:00')), '12 am');
  assert.equal(clock(at('2026-12-29T12:00-05:00')), '12 pm');
  assert.equal(clock(at('2026-12-29T07:50-05:00')), '7:50 am');
  assert.equal(format.clockFor('Asia/Kolkata')(at('2026-12-29T00:00Z')), '5:30 am');
});

test('day names', () => {
  assert.equal(format.dayName('2026-12-29', 0), 'Today');
  assert.equal(format.dayName('2026-12-30', 1), 'Tomorrow');
  assert.equal(format.dayName('2026-12-30', 1, true), 'Wed');
  assert.equal(format.calendarDay('2027-01-01'), 'January 1');
});
