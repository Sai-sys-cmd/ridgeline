// The readings under the mountains: a number, what it means, and its picture.

import { localTime } from './forecast.js';
import { PICTURES } from './pictures.js';
import { moonPhase, nextFullMoon } from './sky.js';
import * as format from './units.js';
import * as words from './words.js';

const WIDE = new Set(['sun', 'wind', 'visibility', 'pressure']);

// What each panel says, or null when the weather service has no number for it.
function wordsFor({ forecast, air, units, clock }) {
  const { now, days: [today], yesterday, timeline, timezone } = forecast;
  const earlier = timeline.findLast((hour) => hour.time <= now.time - 3 * 3600);
  const phase = moonPhase(now.time);
  const fullMoon = format.calendarDay(localTime(nextFullMoon(now.time), timezone).date);
  return {
    sun: today.sunrise && today.sunset
      ? ['Sun', `${clock(today.sunrise)} to ${clock(today.sunset)}`, `${format.duration(today.daylight)} of daylight. ${words.daylightWords(today.daylight, yesterday?.daylight)}`]
      : ['Sun', today.daylight > 0 ? 'Up all day' : 'Down all day', 'That’s how it goes this far from the equator.'],
    wind: ['Wind', format.speed(now.wind, units), `From the ${words.compass(now.windFrom)}, gusting to ${format.speed(now.gust, units)}.`],
    uv: today.uv != null && ['Highest UV today', String(Math.round(today.uv)), words.uvWords(today.uv)],
    humidity: ['Humidity', `${Math.round(now.humidity)}%`, `${words.humidityWords(now.dewPoint, now.humidity)} Dew point ${format.temperature(now.dewPoint, units)}.`],
    air: air != null && ['Air quality index', String(Math.round(air)), words.airWords(air)],
    moon: ['Moon', words.moonName(phase), `${words.moonLit(phase)}% lit. Full around ${fullMoon.replace(' ', '\u00a0')}.`],
    visibility: now.visibility != null && ['Visibility', format.distance(now.visibility, units), words.visibilityWords(now.visibility)],
    pressure: ['Pressure', format.pressure(now.pressure, units), words.pressureWords(now.pressure, earlier?.pressure)],
  };
}

export function createReadings({ root, stage }) {
  let data = null;
  const panels = Object.entries(PICTURES).map(([id, picture]) => {
    const element = document.createElement('div');
    element.className = WIDE.has(id) ? 'reading wide' : 'reading';
    const [name, value, note, art] = ['dt', 'dd', 'dd', 'dd'].map((tag) => document.createElement(tag));
    value.className = 'value';
    const canvas = document.createElement('canvas');
    art.setAttribute('aria-hidden', 'true');
    art.append(canvas);
    element.append(name, value, note, art);
    const draw = picture();
    stage.add(canvas, (context, frame) => {
      if (data && !element.hidden) draw(context, frame, data);
    });
    return { id, element, name, value, note, canvas };
  });
  root.replaceChildren(...panels.map((panel) => panel.element));

  return {
    update(next, { animate = false } = {}) {
      data = next;
      const text = wordsFor(next);
      for (const panel of panels) {
        panel.element.hidden = !text[panel.id];
        if (!text[panel.id]) continue;
        [panel.name.textContent, panel.value.textContent, panel.note.textContent] = text[panel.id];
        if (animate) stage.restart(panel.canvas);
      }
      stage.redraw();
    },
  };
}
