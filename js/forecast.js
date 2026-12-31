// Turns Open-Meteo's columns of numbers into days made of hours.

import { DAYS } from './api.js';

const formatters = new Map();

function partsFormatter(timezone) {
  if (!formatters.has(timezone)) {
    formatters.set(timezone, new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }));
  }
  return formatters.get(timezone);
}

// The date and clock time somewhere else in the world. Days are grouped with
// this and not with a fixed offset, so they stay right when the clocks change.
export function localTime(time, timezone) {
  const parts = {};
  for (const { type, value } of partsFormatter(timezone).formatToParts(new Date(time * 1000))) parts[type] = value;
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), minute: Number(parts.minute) };
}

const sunRises = (daylight) => daylight > 60 && daylight < 86_340;

export function shapeForecast(raw, now = Date.now() / 1000) {
  const { timezone, hourly, daily, current } = raw;

  const timeline = hourly.time.map((time, i) => ({
    time,
    ...localTime(time, timezone),
    temp: hourly.temperature_2m[i],
    feels: hourly.apparent_temperature[i],
    isDay: hourly.is_day[i] === 1,
    code: hourly.weather_code[i],
    precip: hourly.precipitation[i] ?? 0,
    snow: hourly.snowfall[i] ?? 0,
    chance: hourly.precipitation_probability[i],
    cloud: hourly.cloud_cover[i] ?? 0,
    wind: hourly.wind_speed_10m[i],
    windFrom: hourly.wind_direction_10m[i],
    pressure: hourly.pressure_msl[i],
  })).filter((hour) => hour.temp != null);

  const byDate = new Map();
  for (const hour of timeline) {
    if (!byDate.has(hour.date)) byDate.set(hour.date, []);
    byDate.get(hour.date).push(hour);
  }

  const sun = new Map(daily.time.map((time, i) => {
    // Near the poles the sun can stay up or down all day. Open-Meteo still sends
    // a sunrise and sunset for those, both at midnight.
    const daylight = daily.daylight_duration[i];
    const rises = sunRises(daylight);
    return [
      // Noon is safely inside the right day, whatever the clocks are doing.
      localTime(time + 12 * 3600, timezone).date,
      {
        sunrise: rises ? daily.sunrise[i] : null,
        sunset: rises ? daily.sunset[i] : null,
        uv: daily.uv_index_max[i],
        daylight,
      },
    ];
  }));

  const all = [...byDate].map(([date, hours]) => ({
    date,
    hours,
    start: hours[0].time,
    end: hours.at(-1).time + 3600,
    high: Math.max(...hours.map((hour) => hour.temp)),
    low: Math.min(...hours.map((hour) => hour.temp)),
    ...sun.get(date),
  }));

  const today = localTime(now, timezone).date;
  const first = Math.max(0, all.findIndex((day) => day.date === today));

  return {
    timezone,
    south: raw.latitude < 0,
    timeline,
    days: all.slice(first, first + DAYS),
    yesterday: all[first - 1] ?? null,
    now: {
      time: now,
      temp: current.temperature_2m,
      feels: current.apparent_temperature,
      humidity: current.relative_humidity_2m,
      dewPoint: current.dew_point_2m,
      isDay: current.is_day === 1,
      code: current.weather_code,
      pressure: current.pressure_msl,
      wind: current.wind_speed_10m,
      windFrom: current.wind_direction_10m,
      gust: current.wind_gusts_10m,
      visibility: current.visibility,
    },
  };
}

// A smooth line through the hourly temperatures that never overshoots them, so
// a hill is never taller than the forecast says (monotone cubic interpolation).
export function smoothTemperature(timeline) {
  const n = timeline.length;
  const xs = timeline.map((hour) => hour.time);
  const ys = timeline.map((hour) => hour.temp);
  const slopes = [];
  for (let i = 0; i < n - 1; i++) slopes.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const tangents = ys.map((_, i) => {
    if (i === 0) return slopes[0] ?? 0;
    if (i === n - 1) return slopes[n - 2];
    const [a, b] = [slopes[i - 1], slopes[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });

  return (time) => {
    if (time <= xs[0]) return ys[0];
    if (time >= xs[n - 1]) return ys[n - 1];
    let low = 0;
    let high = n - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (xs[middle] <= time) low = middle; else high = middle;
    }
    const step = xs[high] - xs[low];
    const t = (time - xs[low]) / step;
    return ys[low] * (1 + 2 * t) * (1 - t) ** 2
      + tangents[low] * step * t * (1 - t) ** 2
      + ys[high] * t * t * (3 - 2 * t)
      + tangents[high] * step * t * t * (t - 1);
  };
}

// The short version of today that the postcards use.
export function shapeGlance({ latitude, timezone, current, hourly, daily }) {
  const code = current.weather_code;
  const rises = sunRises(daily.daylight_duration[0]);
  const across = -Math.sin((current.wind_direction_10m * Math.PI) / 180) * current.wind_speed_10m;
  return {
    timezone,
    south: latitude < 0,
    temp: current.temperature_2m,
    code,
    isDay: current.is_day === 1,
    cover: (current.cloud_cover ?? 0) / 100,
    wind: current.wind_speed_10m,
    flow: (across < 0 ? -1 : 1) * Math.max(Math.abs(across), current.wind_speed_10m * 0.6),
    falling: code >= 51,
    snowing: isSnow({ snow: 0, code }),
    rainToday: daily.precipitation_sum[0] ?? 0,
    temps: hourly.temperature_2m.filter((temp) => temp != null),
    start: hourly.time[0],
    end: hourly.time.at(-1) + 3600,
    sunrise: rises ? daily.sunrise[0] : null,
    sunset: rises ? daily.sunset[0] : null,
  };
}

export function isWet(hour) {
  return hour.precip >= 0.1 && (hour.chance == null || hour.chance >= 30);
}

export function isSnow(hour) {
  return hour.snow > 0 || (hour.code >= 71 && hour.code <= 77) || hour.code === 85 || hour.code === 86;
}

// The weather between two hours, so the scene can slide from one to the next.
// `flow` is the wind across the screen in km/h: positive blows to the right.
export function weatherAt(day, time) {
  const position = Math.max(0, Math.min(day.hours.length - 1, (time - day.start) / 3600));
  const hour = day.hours[Math.floor(position)];
  const next = day.hours[Math.ceil(position)];
  const part = position % 1;
  const blend = (value) => value(hour) + (value(next) - value(hour)) * part;

  const across = blend((at) => -Math.sin((at.windFrom * Math.PI) / 180) * at.wind);
  const speed = blend((at) => at.wind);
  return {
    // A wind from straight ahead still has to blow somewhere on a flat picture.
    flow: (across < 0 ? -1 : 1) * Math.max(Math.abs(across), speed * 0.6),
    cover: blend((at) => at.cloud / 100),
    rain: blend((at) => (isWet(at) && !isSnow(at) ? at.precip : 0)),
    snow: blend((at) => (isWet(at) && isSnow(at) ? at.precip : 0)),
    fog: blend((at) => (at.code === 45 || at.code === 48 ? 1 : 0)),
    storm: hour.code >= 95,
  };
}

// Stretches of rain or snow. A single dry hour in the middle doesn't end one.
export function wetSpells(hours) {
  const spells = [];
  for (const hour of hours) {
    if (!isWet(hour)) continue;
    const last = spells.at(-1);
    if (last && hour.time - last.end <= 3600) {
      last.end = hour.time + 3600;
      last.hours.push(hour);
    } else {
      spells.push({ start: hour.time, end: hour.time + 3600, hours: [hour] });
    }
  }
  return spells.map(({ start, end, hours: wet }) => {
    const snowy = wet.filter(isSnow).length;
    const kind = snowy === 0 ? 'rain' : snowy === wet.length ? 'snow' : 'rain and snow';
    return { start, end, kind, amount: wet.reduce((sum, hour) => sum + hour.precip, 0) };
  });
}
