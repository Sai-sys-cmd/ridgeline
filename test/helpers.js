// A made up Open-Meteo answer. `start` is local midnight of the first day, which
// the app treats as yesterday.
export function rawForecast({ start, hours = 9 * 24, timezone = 'America/Toronto', temp = () => 10, precip = () => 0, snow = () => 0, code = () => 3, dailyStarts, daylight = 9 * 3600 }) {
  const column = (value) => Array.from({ length: hours }, (_, i) => value(i));
  const days = dailyStarts ?? Array.from({ length: Math.ceil(hours / 24) }, (_, i) => start + i * 86400);
  return {
    latitude: 43.65,
    timezone,
    current: {
      temperature_2m: 10, apparent_temperature: 8, relative_humidity_2m: 50, dew_point_2m: 2, is_day: 1, weather_code: 3,
      pressure_msl: 1010, wind_speed_10m: 12, wind_direction_10m: 180, wind_gusts_10m: 20, visibility: 20000,
    },
    hourly: {
      time: column((i) => start + i * 3600),
      temperature_2m: column(temp),
      apparent_temperature: column(temp),
      is_day: column((i) => (i % 24 >= 8 && i % 24 < 17 ? 1 : 0)),
      weather_code: column(code),
      precipitation: column(precip),
      precipitation_probability: column((i) => (precip(i) ? 80 : 0)),
      snowfall: column(snow),
      cloud_cover: column(() => 40),
      wind_speed_10m: column(() => 10),
      wind_direction_10m: column(() => 90),
      pressure_msl: column(() => 1010),
    },
    daily: {
      time: days,
      sunrise: days.map((day) => day + 8 * 3600),
      sunset: days.map((day) => day + 8 * 3600 + daylight),
      uv_index_max: days.map(() => 1),
      daylight_duration: days.map(() => daylight),
    },
  };
}

export const at = (iso) => Date.parse(iso) / 1000;
