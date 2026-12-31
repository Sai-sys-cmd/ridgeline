// Numbers in, plain words out.

import { wetSpells } from './forecast.js';

// WMO weather codes. The second word is what goes between the temperature and
// the description: "2° and overcast", "2° with light snow".
const CODES = {
  1: ['mostly clear', 'and'], 2: ['partly cloudy', 'and'], 3: ['overcast', 'and'],
  45: ['foggy', 'and'], 48: ['freezing fog', 'with'],
  51: ['light drizzle', 'with'], 53: ['drizzle', 'with'], 55: ['heavy drizzle', 'with'],
  56: ['freezing drizzle', 'with'], 57: ['freezing drizzle', 'with'],
  61: ['light rain', 'with'], 63: ['rain', 'with'], 65: ['heavy rain', 'with'],
  66: ['freezing rain', 'with'], 67: ['heavy freezing rain', 'with'],
  71: ['light snow', 'with'], 73: ['snow', 'with'], 75: ['heavy snow', 'with'], 77: ['snow grains', 'with'],
  80: ['light showers', 'with'], 81: ['showers', 'with'], 82: ['violent showers', 'with'],
  85: ['snow showers', 'with'], 86: ['heavy snow showers', 'with'],
  95: ['a thunderstorm', 'with'], 96: ['a thunderstorm and hail', 'with'], 99: ['a thunderstorm and heavy hail', 'with'],
};

export function condition(code, isDay) {
  if (code === 0) return { text: isDay ? 'sunny' : 'clear', joiner: 'and' };
  if (code === 1 && isDay) return { text: 'mostly sunny', joiner: 'and' };
  const [text, joiner] = CODES[code] ?? ['unsettled', 'and'];
  return { text, joiner };
}

export function headline(temp, code, isDay) {
  const { text, joiner } = condition(code, isDay);
  return `${temp} ${joiner} ${text}`;
}

export const capital = (text) => text[0].toUpperCase() + text.slice(1);

// "Snow from 3 pm to 8 pm." `from` is when to start looking, so today's
// sentence doesn't go on about rain that already fell.
export function precipSentence(day, clock, from = day.start) {
  const spells = wetSpells(day.hours.filter((hour) => hour.time + 3600 > from));
  const rest = from <= day.start ? 'all day' : day.end - from <= 6 * 3600 ? 'tonight' : 'for the rest of the day';
  if (!spells.length) return rest === 'all day' ? 'Dry all day.' : `Staying dry ${rest}.`;

  const kinds = new Set(spells.map((spell) => spell.kind));
  const kind = kinds.size === 1 ? spells[0].kind : 'rain and snow';
  const start = spells[0].start;
  const end = spells.at(-1).end;
  const started = start <= from;
  const lasts = end >= day.end;

  const onAndOff = spells.length > 1 ? ' on and off' : '';
  if (started && lasts) return `${capital(kind)}${onAndOff} ${rest}.`;
  if (started) return `${capital(kind)}${onAndOff} until ${clock(end)}.`;
  if (lasts) return `${capital(kind)}${onAndOff} from ${clock(start)} into the night.`;
  return `${capital(kind)}${onAndOff} from ${clock(start)} to ${clock(end)}.`;
}

// What could fall at these temperatures, so nobody reads about snow in July.
export function precipName(low, high = low) {
  if (low > 3) return 'rain';
  return high < 0 ? 'snow' : 'rain or snow';
}

// Compares highs in the unit on screen, so the difference matches what's shown.
export function comparedWith(high, otherHigh, otherName) {
  const difference = Math.round(high) - Math.round(otherHigh);
  if (Math.abs(difference) < 2) return `About the same as ${otherName}.`;
  return `${Math.abs(difference)}° ${difference > 0 ? 'warmer' : 'colder'} than ${otherName}.`;
}

const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];

export function compass(degrees) {
  return COMPASS[Math.round(degrees / 45) % 8];
}

function pick(value, steps) {
  return steps.find(([limit]) => value < limit)[1];
}

export function uvWords(uv) {
  return pick(Math.round(uv), [
    [3, 'Low. You’re fine without sunscreen.'],
    [6, 'Moderate. Sunscreen if you’re out for a while.'],
    [8, 'High. Wear sunscreen.'],
    [11, 'Very high. Wear sunscreen and find shade at midday.'],
    [Infinity, 'Extreme. Stay out of the midday sun.'],
  ]);
}

export function airWords(aqi) {
  return pick(aqi, [
    [51, 'Good.'],
    [101, 'Okay for most people.'],
    [151, 'Take it easy if you have asthma.'],
    [201, 'Unhealthy. Cut back on hard exercise outside.'],
    [301, 'Very unhealthy. Stay in if you can.'],
    [Infinity, 'Hazardous. Stay inside.'],
  ]);
}

// Once it's warm, dew point says more about how the air feels than humidity
// does. In the cold it's always low, so it says nothing.
export function humidityWords(dewPoint, humidity) {
  if (dewPoint < 10) return pick(humidity, [[35, 'Dry air.'], [80, 'Comfortable.'], [Infinity, 'Damp.']]);
  return pick(dewPoint, [
    [16, 'Comfortable.'],
    [19, 'A little sticky.'],
    [24, 'Muggy.'],
    [Infinity, 'Oppressive.'],
  ]);
}

export function visibilityWords(metres) {
  return pick(metres, [
    [1000, 'Fog. Drive slowly.'],
    [5000, 'Poor.'],
    [10000, 'A bit hazy.'],
    [Infinity, 'Clear.'],
  ]);
}

export function pressureWords(nowValue, before) {
  if (before == null) return '';
  const change = nowValue - before;
  if (change > 1) return 'Rising, so the weather should settle.';
  if (change < -1) return 'Falling, so expect a change.';
  return 'Steady.';
}

export function daylightWords(today, yesterday) {
  if (today == null || yesterday == null) return '';
  const seconds = Math.round(today - yesterday);
  if (Math.abs(seconds) < 10) return 'Same amount of light as yesterday.';
  const size = Math.abs(seconds) < 60
    ? `${Math.abs(seconds)} seconds`
    : `${Math.round(Math.abs(seconds) / 60)} minute${Math.round(Math.abs(seconds) / 60) === 1 ? '' : 's'}`;
  return `${size} ${seconds > 0 ? 'more' : 'less'} light than yesterday.`;
}

export const moonLit = (phase) => Math.round(((1 - Math.cos(phase * Math.PI * 2)) / 2) * 100);

// Each named moon gets about two days, the way people use the words.
export function moonName(phase) {
  const near = (point) => Math.abs(phase - point) < 0.034;
  if (near(0) || near(1)) return 'New moon';
  if (near(0.25)) return 'First quarter';
  if (near(0.5)) return 'Full moon';
  if (near(0.75)) return 'Last quarter';
  return `${phase < 0.5 ? 'Waxing' : 'Waning'} ${phase > 0.25 && phase < 0.75 ? 'gibbous' : 'crescent'}`;
}
