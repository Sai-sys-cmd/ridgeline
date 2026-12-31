import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import * as storage from '../js/storage.js';

let data;
beforeEach(() => {
  data = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) },
  });
});

const toronto = { name: 'Toronto', region: 'Ontario, Canada', lat: 43.6532, lon: -79.3839 };

test('saving twice removes it again', () => {
  assert.equal(storage.toggleSaved(toronto), true);
  assert.equal(storage.isSaved({ ...toronto, lat: 43.6533 }), true);
  assert.equal(storage.toggleSaved(toronto), false);
  assert.deepEqual(storage.savedPlaces(), []);
});

test('junk in storage is ignored', () => {
  data.set('ridgeline', 'not json');
  assert.deepEqual(storage.savedPlaces(), []);
  data.set('ridgeline', JSON.stringify({ places: [toronto, { name: 'Nowhere', lat: 999, lon: 0 }, null], last: 5 }));
  assert.deepEqual(storage.savedPlaces().map((place) => place.name), ['Toronto']);
  assert.equal(storage.lastPlace(), null);
});

test('works when storage is blocked', () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
  assert.deepEqual(storage.savedPlaces(), []);
  assert.doesNotThrow(() => storage.rememberPlace(toronto));
});

test('Fahrenheit is only the default in the US', () => {
  assert.equal(storage.units('America/Toronto'), 'metric');
  assert.equal(storage.units('America/New_York'), 'imperial');
  assert.equal(storage.units('Europe/London'), 'metric');
  storage.setUnits('metric');
  assert.equal(storage.units('America/New_York'), 'metric');
});

test('the animation follows the system until someone picks', () => {
  assert.equal(storage.motion(), null);
  storage.setMotion(false);
  assert.equal(storage.motion(), false);
});

test('postcards are remembered for ten minutes', () => {
  const view = { at: 1_000_000, glance: { temps: [1, 2] } };
  storage.keepViews(new Map([['1,2', view], ['3,4', { at: 1_000_000 }]]));
  assert.deepEqual([...storage.recentViews(1_000_000 + 60_000)], [['1,2', view]]);
  assert.equal(storage.recentViews(1_000_000 + 11 * 60_000).size, 0);
  assert.equal(storage.recentViews(1_000_000 - 1).size, 0);
});
