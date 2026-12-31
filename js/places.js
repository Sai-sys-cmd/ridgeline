// Postcards: a small live view of each saved place, and of the four cities
// having the most extreme day.

import { fetchGlances } from './api.js';
import { CITIES, extremes } from './cities.js';
import { GROUND, RAIN, SNOW, css, mix, overcast, skyAt, temperatureColor } from './colors.js';
import { shapeGlance } from './forecast.js';
import { drawClouds, drawStars, drawSunDisc, wash } from './pictures.js';
import { bodiesAt, drawMoonDisc, moonPhase } from './sky.js';
import { keepViews, recentViews } from './storage.js';
import { plantTrees, traceTrees } from './trees.js';
import * as format from './units.js';
import { capital, condition } from './words.js';

const TAU = Math.PI * 2;

function postcard(glance, index) {
  const now = () => Math.min(glance.end - 1, Date.now() / 1000);
  const wet = glance.snowing ? SNOW : RAIN;
  const middle = (Math.max(...glance.temps) + Math.min(...glance.temps)) / 2;
  const warm = middle > 17;
  let trees = null;

  return (context, { width, height, seconds, settle }) => {
    const time = now();
    const sky = overcast(skyAt(time, glance), { cover: glance.cover, rain: glance.falling ? 1 : 0, storm: glance.code >= 95 });
    const night = 1 - sky.light;
    if (trees?.width !== width) trees = { width, list: plantTrees({ index: index % 6, width, small: true, keepClear: { from: 0, to: 0 }, warm }) };
    wash(context, width, height, sky.top, sky.horizon);
    drawStars(context, width, height * 0.75, seconds, night * (1 - glance.cover * 0.85));

    const { sun, moon } = bodiesAt(time, { ...glance, hours: [glance] });
    const floor = height - 34;
    const spot = ({ progress, height: up }) => [width * (0.6 + progress * 0.32), floor - 6 - up * (floor - 76)];
    if (sun.height > -0.2) drawSunDisc(context, ...spot(sun), 13, seconds, 1 - glance.cover ** 1.5 * 0.8, mix([255, 146, 96], [255, 222, 144], Math.min(1, Math.max(0, sun.height * 1.8))));
    if (moon.height > -0.2 && night > 0.05) {
      const [x, y] = spot(moon);
      drawMoonDisc(context, { x, y, radius: 11, phase: moonPhase(time), south: glance.south, strength: night * (1 - glance.cover * 0.6) });
    }
    drawClouds(context, { width, height: height * 0.8, seconds: seconds + index * 171, flow: glance.flow, cover: glance.cover, light: sky.light, scale: 0.42, count: 4 });

    // Today's ridge, rising out of the ground the first time you see it.
    const temps = glance.temps;
    const perDegree = Math.min(46 / Math.max(6, Math.max(...temps) - Math.min(...temps)), 4);
    const ys = temps.map((temp) => floor - (temp - middle) * perDegree * settle + (1 - settle) * 46);
    const groundAt = (x) => {
      const position = Math.max(0, Math.min(temps.length - 1.001, (x / width) * (temps.length - 1)));
      const i = Math.floor(position);
      // Cosine blending keeps the hourly points from showing as corners.
      const part = (1 - Math.cos((position - i) * Math.PI)) / 2;
      return ys[i] + (ys[i + 1] - ys[i]) * part;
    };
    const rock = mix(GROUND, sky.horizon, 0.18);
    traceTrees(context, trees.list, { flow: glance.flow, seconds, groundAt });
    context.fillStyle = css(mix(rock, [5, 11, 20], 0.55));
    context.fill();
    const crest = context.createLinearGradient(0, 0, width, 0);
    const lit = context.createLinearGradient(0, 0, width, 0);
    temps.forEach((temp, i) => {
      crest.addColorStop(i / (temps.length - 1), css(temperatureColor(temp)));
      lit.addColorStop(i / (temps.length - 1), css(mix(rock, temperatureColor(temp), 0.34)));
    });
    context.beginPath();
    for (let x = 0; x <= width; x += 4) context.lineTo(x, groundAt(x));
    context.lineTo(width, groundAt(width));
    context.strokeStyle = crest;
    context.lineWidth = 5;
    context.stroke();
    context.lineTo(width, height);
    context.lineTo(0, height);
    context.fillStyle = lit;
    context.fill();

    if (glance.falling) {
      const slant = Math.max(-0.5, Math.min(0.5, glance.flow / 80));
      context.strokeStyle = context.fillStyle = css(wet, 0.6);
      context.lineWidth = 1.2;
      context.beginPath();
      for (let i = 0; i < width / 9; i++) {
        const pace = glance.snowing ? 26 + (i % 5) * 6 : 300 + (i % 7) * 34;
        const y = (i * 61.8 + seconds * pace) % (height + 16) - 8;
        const x = (((i * 97.3 + y * slant) % (width + 20)) + width + 20) % (width + 20) - 10;
        if (glance.snowing) {
          const swing = x + Math.sin(seconds + i) * 5;
          context.moveTo(swing + 1.5, y);
          context.arc(swing, y, 1.5, 0, TAU);
        } else {
          context.moveTo(x, y);
          context.lineTo(x - slant * 10, y - 10);
        }
      }
      if (glance.snowing) context.fill(); else context.stroke();
    }

    const x = ((time - glance.start) / (glance.end - glance.start)) * width;
    const y = groundAt(x);
    const color = temperatureColor(glance.temp);
    const pulse = (seconds * 0.55 + index * 0.17) % 1;
    context.fillStyle = css(color, 0.35 * (1 - pulse));
    context.beginPath();
    context.arc(x, y, 5 + pulse * 10, 0, TAU);
    context.fill();
    context.fillStyle = css(color);
    context.strokeStyle = css(GROUND);
    context.lineWidth = 2.5;
    context.beginPath();
    context.arc(x, y, 5, 0, TAU);
    context.stroke();
    context.fill();
  };
}

const node = (tag, className, text = '') => {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
};

export function createPlaces({ saved, savedList, elsewhere, elsewhereList, stage, getSaved, getUnits, onPick }) {
  let known = recentViews();
  const keyOf = ({ lat, lon }) => `${lat},${lon}`;
  let request = null;
  let near = false;

  function card(entry, index) {
    const { place, kind, glance } = entry;
    const units = getUnits();
    const item = document.createElement('li');
    const button = node('button', 'card');
    button.type = 'button';
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    const name = node('span', 'name');
    if (kind) name.append(node('small', 'kind', kind));
    name.append(node('strong', '', place.name));
    const line = place.region ? node('small', '', place.region) : null;
    if (line) name.append(line);
    button.append(canvas, name);
    if (glance) {
      const { text } = condition(glance.code, glance.isDay);
      name.append(node('small', '', `${capital(text)}, ${format.clockFor(glance.timezone)(Date.now() / 1000)}`));
      const figure = kind === 'Windiest' ? format.speed(glance.wind, units)
        : kind === 'Wettest today' ? format.amount(glance.rainToday, units)
          : format.temperature(glance.temp, units);
      button.append(node('span', 'figure', figure));
      stage.add(canvas, postcard(glance, index));
    }
    button.addEventListener('click', () => onPick(place));
    item.append(button);
    return item;
  }

  function show(list, entries) {
    for (const canvas of list.querySelectorAll('canvas')) stage.remove(canvas);
    list.replaceChildren(...entries.map(card));
  }

  function draw() {
    const withGlance = (place) => ({ place, glance: known.get(keyOf(place))?.glance });
    const mine = getSaved().map(withGlance);
    saved.hidden = !mine.length;
    show(savedList, mine);
    const world = extremes(CITIES.map(withGlance));
    elsewhere.hidden = !world.length;
    show(elsewhereList, world);
  }

  async function render() {
    draw();
    if (!near) return;
    const fresh = recentViews();
    const missing = [...getSaved(), ...CITIES].filter((place, i, all) => (
      !fresh.has(keyOf(place)) && all.findIndex((other) => keyOf(other) === keyOf(place)) === i
    ));
    if (!missing.length) return;
    request?.abort();
    const current = new AbortController();
    request = current;
    try {
      const raw = await fetchGlances(missing, { signal: current.signal });
      if (current.signal.aborted) return;
      known = fresh;
      raw.forEach((entry, i) => known.set(keyOf(missing[i]), { at: Date.now(), glance: shapeGlance(entry) }));
      keepViews(known);
      draw();
    } catch {
      // The names still work as links without their views.
    }
  }

  // Nobody pays for the rest of the world until they scroll towards it.
  const approach = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    approach.disconnect();
    near = true;
    render();
  }, { rootMargin: '900px' });

  return {
    render,
    // Called once the main forecast is in, so this never holds it up.
    start() {
      if (!near) approach.observe(document.querySelector('footer'));
    },
  };
}
