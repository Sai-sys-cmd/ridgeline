// Everything that talks to Open-Meteo. No API key needed.

const GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const AIR = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const TIMEOUT = 12_000;

export const DAYS = 7;

export class WeatherError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = 'WeatherError';
    this.kind = kind; // 'offline' | 'busy' | 'service'
  }
}

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function getJson(base, params, signal, tries = 3) {
  const url = `${base}?${new URLSearchParams(params)}`;
  const timeout = AbortSignal.timeout(TIMEOUT);
  let response;
  let body;
  try {
    response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    body = await response.json().catch((error) => {
      if (error instanceof SyntaxError) return null;
      throw error;
    });
  } catch (error) {
    // The caller moved on to something else, let it know quietly.
    if (signal?.aborted) throw error;
    throw new WeatherError('offline', 'Couldn’t reach the weather service. Check your connection and try again.');
  }
  if (response.status === 429) {
    // It also says no when several requests from one address land at the same
    // moment, like a few people on the same wifi. That clears up right away.
    if (tries > 1 && /concurrent/i.test(body?.reason)) {
      await pause(300 + Math.random() * 500);
      signal?.throwIfAborted();
      return getJson(base, params, signal, tries - 1);
    }
    throw new WeatherError('busy', 'The weather service is getting too many requests. Wait a minute and try again.');
  }
  if (!response.ok || !body) {
    throw new WeatherError('service', 'The weather service had a problem. Try again in a bit.');
  }
  return body;
}

export function toPlace(result) {
  const region = [result.admin1, result.country].filter((part) => part && part !== result.name);
  return {
    name: result.name,
    region: [...new Set(region)].join(', '),
    lat: result.latitude,
    lon: result.longitude,
    timezone: result.timezone,
  };
}

export async function searchPlaces(query, { signal, count = 6 } = {}) {
  const name = query.trim();
  if (name.length < 2) return [];
  const data = await getJson(GEOCODE, { name, count, language: 'en', format: 'json' }, signal);
  return (data.results ?? []).map(toPlace);
}

export function fetchForecast({ lat, lon }, { signal } = {}) {
  return getJson(FORECAST, {
    latitude: lat,
    longitude: lon,
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,is_day,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility',
    hourly: 'temperature_2m,apparent_temperature,is_day,weather_code,precipitation,precipitation_probability,snowfall,cloud_cover,wind_speed_10m,wind_direction_10m,pressure_msl',
    daily: 'sunrise,sunset,uv_index_max,daylight_duration',
    // Yesterday and one spare day, so the first and last ridge can run off
    // both sides of the screen, and today can be compared with yesterday.
    past_days: 1,
    forecast_days: DAYS + 1,
    timezone: 'auto',
    timeformat: 'unixtime',
  }, signal);
}

// Nice to have. If it fails the rest of the page still works.
export async function fetchAirQuality({ lat, lon }, { signal } = {}) {
  try {
    const data = await getJson(AIR, { latitude: lat, longitude: lon, current: 'us_aqi', timezone: 'auto' }, signal);
    return data.current?.us_aqi ?? null;
  } catch (error) {
    if (signal?.aborted) throw error;
    return null;
  }
}

// Today in short for a list of places, in one request.
export async function fetchGlances(places, { signal } = {}) {
  if (!places.length) return [];
  const data = await getJson(FORECAST, {
    latitude: places.map((place) => place.lat).join(','),
    longitude: places.map((place) => place.lon).join(','),
    current: 'temperature_2m,weather_code,is_day,cloud_cover,wind_speed_10m,wind_direction_10m',
    hourly: 'temperature_2m',
    daily: 'sunrise,sunset,daylight_duration,precipitation_sum',
    forecast_days: 1,
    timezone: 'auto',
    timeformat: 'unixtime',
  }, signal);
  return Array.isArray(data) ? data : [data];
}
