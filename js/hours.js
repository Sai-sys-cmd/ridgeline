// The rows under the mountains. They share the ridge's left and right edges,
// so 3 pm in every row is directly below 3 pm on the crest.

import { isSnow, wetSpells } from './forecast.js';
import { amount, speedNumber } from './units.js';
import { capital, compass, condition, precipName } from './words.js';

const node = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
};

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

export function iconFor(code, isDay) {
  if (code <= 1) return isDay ? 'sun' : 'moon';
  if (code === 2) return isDay ? 'sun-cloud' : 'moon-cloud';
  if (code === 3) return 'cloud';
  if (code <= 48) return 'fog';
  if (code >= 95) return 'thunder';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  return 'rain';
}

const percent = (day, time) => `${((time - day.start) / (day.end - day.start)) * 100}%`;

export function renderHours(elements, day, { units, clock }) {
  const every = (step) => day.hours.filter((hour) => hour.hour % step === 0);
  const at = (element, time) => {
    element.style.left = percent(day, time);
    return element;
  };

  elements.axis.replaceChildren(...every(3).map((hour) => at(node('span', hour.hour % 6 ? 'minor' : '', clock(hour.time)), hour.time)));

  const { sunrise, sunset } = day;
  elements.light.replaceChildren();
  if (sunrise && sunset) {
    const band = at(node('div', 'band'), Math.max(day.start, sunrise));
    band.style.right = `calc(100% - ${percent(day, Math.min(day.end, sunset))})`;
    band.append(node('span', '', clock(sunrise)), node('span', '', clock(sunset)));
    elements.sunTimes.textContent = `${clock(sunrise)} to ${clock(sunset)}`;
    elements.light.append(band);
  } else {
    // Polar day or polar night.
    const bright = day.hours.filter((hour) => hour.isDay).length > day.hours.length / 2;
    const band = at(node('div', bright ? 'band' : 'band dark'), day.start);
    band.style.right = '0';
    const text = bright ? 'The sun doesn’t set' : 'The sun doesn’t rise';
    band.append(node('span', '', text));
    elements.sunTimes.textContent = text;
    elements.light.append(band);
  }

  elements.conditions.replaceChildren(...every(2).map((hour) => {
    const spot = at(node('span', hour.hour % 4 ? 'spot minor' : 'spot'), hour.time + 1800);
    spot.title = `${clock(hour.time)}, ${condition(hour.code, hour.isDay).text}`;
    spot.append(icon(iconFor(hour.code, hour.isDay)));
    return spot;
  }));

  const before = [...elements.wet.children].map((bar) => bar.style.getPropertyValue('--chance'));
  const bars = day.hours.map((hour, i) => {
    const chance = hour.chance ?? (hour.precip > 0 ? 100 : 0);
    const bar = at(node('span', isSnow(hour) ? 'bar snow' : 'bar'), hour.time);
    bar.style.width = `${3600 / (day.end - day.start) * 100}%`;
    bar.style.setProperty('--chance', before[i] ?? 0);
    bar.dataset.chance = chance / 100;
    if (chance >= 20 && hour.hour % 3 === 1) bar.append(node('small', '', `${chance}%`));
    return bar;
  });
  elements.wet.replaceChildren(...bars);
  // Start from the last day's bars, then grow or shrink into this one's.
  elements.wet.getBoundingClientRect();
  for (const bar of bars) bar.style.setProperty('--chance', bar.dataset.chance);
  elements.wetName.textContent = capital(precipName(day.low, day.high));
  const total = wetSpells(day.hours).reduce((sum, spell) => sum + spell.amount, 0);
  elements.wetTotal.textContent = total ? `${amount(total, units)} in total` : 'None expected';

  elements.wind.replaceChildren(...every(2).map((hour) => {
    const spot = at(node('span', hour.hour % 4 ? 'spot minor' : 'spot'), hour.time + 1800);
    spot.title = `${clock(hour.time)}, from the ${compass(hour.windFrom)}`;
    const arrow = icon('arrow');
    // The arrow points where the wind is going, not where it comes from.
    arrow.style.transform = `rotate(${(hour.windFrom + 180) % 360}deg)`;
    const sway = node('span', 'sway');
    sway.style.setProperty('--pace', `${(2.2 - Math.min(1.7, hour.wind / 32)).toFixed(2)}s`);
    sway.style.setProperty('--swing', `${(3 + Math.min(15, hour.wind / 3.5)).toFixed(1)}deg`);
    sway.append(arrow);
    spot.append(sway, node('small', '', speedNumber(hour.wind, units)));
    return spot;
  }));
  elements.windUnit.textContent = units === 'imperial' ? 'mph' : 'km/h';
}
