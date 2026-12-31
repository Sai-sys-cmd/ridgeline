import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { WeatherError, fetchAirQuality, fetchForecast, fetchGlances, searchPlaces } from '../js/api.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

function answer(body, status = 200) {
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(new URL(url));
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  };
  return urls;
}

const here = { lat: 43.65, lon: -79.38 };

test('whatever you type stays inside the name parameter', async () => {
  const urls = answer({ results: [] });
  await searchPlaces('  Paris&count=100#x ');
  assert.equal(urls[0].searchParams.get('name'), 'Paris&count=100#x');
  assert.equal(urls[0].searchParams.get('count'), '6');
  assert.equal(urls[0].hash, '');
});

test('short searches never leave the browser', async () => {
  const urls = answer({});
  assert.deepEqual(await searchPlaces(' a '), []);
  assert.equal(urls.length, 0);
});

test('regions skip blanks and repeats', async () => {
  answer({ results: [{ name: 'Singapore', country: 'Singapore', latitude: 1.3, longitude: 103.8, timezone: 'Asia/Singapore' }] });
  assert.equal((await searchPlaces('singapore'))[0].region, '');
  answer({}); // Open-Meteo leaves out `results` when nothing matches
  assert.deepEqual(await searchPlaces('zzqx'), []);
});

test('each kind of failure gets its own message', async () => {
  const kind = (expected) => (error) => error instanceof WeatherError && error.kind === expected;
  answer({}, 429);
  await assert.rejects(fetchForecast(here), kind('busy'));
  answer({}, 500);
  await assert.rejects(fetchForecast(here), kind('service'));
  answer('<html>nope</html>');
  await assert.rejects(fetchForecast(here), kind('service'));
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(fetchForecast(here), kind('offline'));
});

test('a cancelled request is not reported as an error', async () => {
  const controller = new AbortController();
  globalThis.fetch = async (_, { signal }) => { controller.abort(); throw signal.reason; };
  await assert.rejects(fetchForecast(here, { signal: controller.signal }), { name: 'AbortError' });
});

test('the page survives without air quality', async () => {
  answer({}, 500);
  assert.equal(await fetchAirQuality(here), null);
});

test('one saved place comes back as an object, several as a list', async () => {
  const entry = { current: { temperature_2m: 4 } };
  answer(entry);
  assert.equal((await fetchGlances([here])).length, 1);
  answer([entry, entry]);
  assert.equal((await fetchGlances([here, here])).length, 2);
  assert.deepEqual(await fetchGlances([]), []);
});

test('waits its turn when requests collide, but not when the limit is used up', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return calls < 3
      ? new Response('{"reason":"Too many concurrent requests","error":true}', { status: 429 })
      : new Response('{"fine":true}');
  };
  assert.deepEqual(await fetchForecast(here), { fine: true });
  assert.equal(calls, 3);

  const urls = answer({ reason: 'Minutely API request limit exceeded. Please try again in one minute.' }, 429);
  await assert.rejects(fetchForecast(here), { kind: 'busy' });
  assert.equal(urls.length, 1);
});
