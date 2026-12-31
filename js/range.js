// The scene: a mountain range under a moving sky. One ridge per day: left to
// right is midnight to midnight, up is warmer, and the color of the crest is the
// temperature. The wind, clouds and rain are the forecast for the moment you're
// looking at.

import { GROUND, RAIN, SNOW, css, mix, overcast, skyAt, temperatureColor } from './colors.js';
import { isSnow, isWet, smoothTemperature, weatherAt } from './forecast.js';
import { seeded } from './random.js';
import { bodiesAt, createSky } from './sky.js';
import { plantTrees, traceTrees } from './trees.js';
import { createWind } from './wind.js';

const SAMPLES = 180;
const MORPH = 850;
const STAGGER = 80;
const HOUR = 3600;
const SHADOW = [5, 11, 20];
const CALM = { flow: 12, cover: 0.35, rain: 0, snow: 0, fog: 0, storm: false };

const ease = (t) => 1 - (1 - t) ** 3;
const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));

export function createRange({ scene, root, canvas, plot, readout, labels, onHover, onPick, onMove }) {
  const context = canvas.getContext('2d');
  const sky = createSky();
  const wind = createWind();
  let forecast = null;
  let selected = 0;
  let cursor = null; // the moment being looked at, or null for a whole day
  let haste = 1; // clouds hurry while the week is playing
  let size = null;
  let ridges = [];
  let morph = null;
  let frame = 0;
  let onScreen = true;
  let moving = true;
  let previous = 0;
  let sharpness = Math.min(devicePixelRatio || 1, 2);
  let slowFrames = 0;
  // What's on screen, which glides towards what was asked for.
  const shown = { time: null, jump: 0, dot: 0, haste: 1, look: 0 };
  let look = 0;

  function measure() {
    const width = scene.clientWidth;
    const height = scene.clientHeight;
    // An empty box that CSS lines up with the rows below, so midnight is in the
    // same place in both.
    const left = plot.offsetLeft;
    const right = left + plot.offsetWidth;
    const small = width < 760;
    const top = root.offsetTop;
    const swing = small ? 74 : 104;
    const gap = small ? 37 : 43;
    const horizon = height - 14 - swing / 2 - 6 * gap;
    const text = readout.offsetTop + readout.offsetHeight;
    size = {
      width, height, left, right, small, swing, gap, top, horizon, text,
      // The sun and moon keep to the side the words aren't on.
      path: small
        ? { from: width * 0.5, to: width * 0.9, horizon, top: Math.min(horizon - 36, text + 8) }
        : { from: width * 0.57, to: width * 0.93, horizon, top: 128 },
    };
    const [w, h] = [Math.round(width * sharpness), Math.round(height * sharpness)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    context.setTransform(sharpness, 0, 0, sharpness, 0, 0);
  }

  const timeAt = (day, x) => day.start + ((x - size.left) / (size.right - size.left)) * (day.end - day.start);
  const xAt = (day, time) => size.left + ((time - day.start) / (day.end - day.start)) * (size.right - size.left);

  function build() {
    const temperatureAt = smoothTemperature(forecast.timeline);
    const widest = Math.max(...forecast.days.map((day) => day.high - day.low));
    const average = forecast.days.reduce((sum, day) => sum + (day.high + day.low) / 2, 0) / forecast.days.length;
    // Every ridge uses the same scale, so a tall one really is a bigger swing.
    // Weeks that barely change stay flatter instead of being blown up to fit.
    const perDegree = size.swing / Math.max(widest, 5);
    const floor = size.height - 14 - size.swing / 2;

    return forecast.days.map((day, index) => {
      const middle = (day.high + day.low) / 2;
      const base = floor - index * size.gap;
      const temps = [];
      const ys = [];
      for (let i = 0; i <= SAMPLES; i++) {
        const temp = temperatureAt(timeAt(day, (i / SAMPLES) * size.width));
        temps.push(temp);
        // The bits before and after midnight belong to other days and can be
        // much warmer or colder, so they're kept from running off the picture.
        ys.push(base - clamp((temp - middle) * perDegree, -size.swing * 0.6, size.swing * 0.6));
      }
      return {
        day,
        temps,
        ys,
        base,
        glow: index === selected ? 1 : 0,
        frost: middle < 0.5,
        drops: weatherOver(day, index),
        trees: plantTrees({
          index,
          width: size.width,
          small: size.small,
          warm: average > 17,
          // Leaves the day names readable.
          keepClear: size.small ? { from: 12, to: 138 } : { from: size.left - 146, to: size.left - 4 },
        }),
      };
    });
  }

  // Where the rain and snow falls on one ridge.
  function weatherOver(day, index) {
    const drops = [];
    const random = seeded(index);
    for (const hour of day.hours) {
      if (!isWet(hour)) continue;
      const snow = isSnow(hour);
      const count = Math.min(size.small ? 6 : 12, Math.ceil(3 + hour.precip * (snow ? 6 : 3)));
      for (let i = 0; i < count; i++) {
        drops.push({
          x: xAt(day, hour.time + random() * HOUR),
          phase: random(),
          speed: (snow ? 0.22 : 1.35) * (0.8 + random() * 0.4),
          fall: 34 + random() * 26,
          snow,
        });
      }
    }
    return drops;
  }

  const sample = (values, x) => {
    const position = clamp((x / size.width) * SAMPLES, 0, SAMPLES);
    const i = Math.min(SAMPLES - 1, Math.floor(position));
    return values[i] + (values[i + 1] - values[i]) * (position - i);
  };

  function trace(ys) {
    context.beginPath();
    for (let i = 0; i <= SAMPLES; i++) context.lineTo((i / SAMPLES) * size.width, ys[i]);
  }

  function drawDrops(drops, ys, seconds, slant, strength) {
    for (const drop of drops) {
      const progress = (drop.phase + seconds * drop.speed) % 1;
      const above = drop.fall * (1 - progress);
      const alpha = Math.min(1, progress * 3) * strength;
      const y = sample(ys, drop.x) - above;
      if (drop.snow) {
        context.fillStyle = css(SNOW, alpha * 0.9);
        context.beginPath();
        context.arc(drop.x + Math.sin((progress + drop.phase) * 6) * 4 - above * slant, y, 1.5, 0, Math.PI * 2);
        context.fill();
        continue;
      }
      const x = drop.x - above * slant;
      context.strokeStyle = css(RAIN, alpha * 0.8);
      context.lineWidth = 1.3;
      context.beginPath();
      if (progress > 0.9) {
        // A little splash where it lands.
        const spread = (progress - 0.9) * 50;
        context.moveTo(drop.x - spread, sample(ys, drop.x) - 3 - spread * 0.4);
        context.lineTo(drop.x - spread * 0.4, sample(ys, drop.x) - 2);
        context.moveTo(drop.x + spread, sample(ys, drop.x) - 3 - spread * 0.4);
        context.lineTo(drop.x + spread * 0.4, sample(ys, drop.x) - 2);
      } else {
        context.moveTo(x - slant * 10, y - 10);
        context.lineTo(x, y);
      }
      context.stroke();
    }
  }

  // The shape of every ridge right now, part way between two cities if needed.
  function shapesAt(now) {
    if (!morph) return ridges;
    const elapsed = now - morph.start;
    const last = ridges.length - 1;
    if (elapsed > MORPH + last * STAGGER) {
      morph = null;
      return ridges;
    }
    return ridges.map((ridge, index) => {
      const before = morph.from[index];
      if (!before) return ridge;
      // The far ones go first, and the rest follow towards you.
      const amount = ease(clamp((elapsed - (last - index) * STAGGER) / MORPH));
      const blend = (key) => ridge[key].map((value, i) => before[key][i] + (value - before[key][i]) * amount);
      return { ...ridge, ys: blend('ys'), temps: blend('temps') };
    });
  }

  function drawRidge(shape, index, count, colors, weather, seconds) {
    const { width, height, swing } = size;
    const { ys, temps, day, base, drops, trees, glow, frost } = shape;
    const distance = index / Math.max(1, count - 1);
    const rock = mix(GROUND, colors.horizon, distance * 0.62);

    traceTrees(context, trees, { flow: weather.flow, seconds, groundAt: (x) => sample(ys, x) });
    context.fillStyle = css(frost ? mix(mix(rock, SHADOW, 0.35), SNOW, 0.26) : mix(rock, SHADOW, 0.5));
    context.fill();

    const crest = context.createLinearGradient(0, 0, width, 0);
    const lit = context.createLinearGradient(0, 0, width, 0);
    for (let i = 0; i <= SAMPLES; i += 5) {
      const time = timeAt(day, (i / SAMPLES) * width);
      const inside = time >= day.start && time <= day.end;
      const past = index === 0 && time < forecast.now.time;
      const color = temperatureColor(temps[i]);
      crest.addColorStop(i / SAMPLES, css(color, (0.8 + 0.2 * glow) * (inside ? 1 : 0.35) * (past ? 0.55 : 1)));
      lit.addColorStop(i / SAMPLES, css(mix(rock, color, 0.26 + 0.16 * glow)));
    }

    // Lit by its own temperature at the top, dark rock further down.
    trace(ys);
    context.lineTo(width, height);
    context.lineTo(0, height);
    context.closePath();
    context.fillStyle = lit;
    context.fill();
    const shade = context.createLinearGradient(0, base - swing / 2, 0, base + swing / 2 + 8);
    shade.addColorStop(0, css(rock, 0));
    shade.addColorStop(1, css(rock));
    context.fillStyle = shade;
    context.fill();

    trace(ys);
    context.strokeStyle = crest;
    context.lineWidth = 2 + 2 * glow;
    context.stroke();

    if (!morph) drawDrops(drops, ys, seconds, clamp(weather.flow / 80, -0.55, 0.55), 1);
  }

  function draw(now, dt) {
    const { width, height, horizon } = size;
    const seconds = now / 1000;
    const day = forecast?.days[selected];
    const time = day ? day.start + shown.time : 0;
    const weather = day ? weatherAt(day, time) : CALM;
    const colors = overcast(skyAt(time, day ? { ...day, isDay: day.hours[12]?.isDay } : { isDay: false }), weather);
    const night = 1 - colors.light;
    const shapes = shapesAt(now);
    const view = {
      ...size, ...weather, seconds, time, night, light: colors.light, look: shown.look,
      haste: shown.haste, south: forecast?.south, layers: shapes.length,
      crest: (layer, x) => (shapes[layer] ? sample(shapes[layer].ys, x) : horizon),
    };
    if (dt) {
      sky.advance(dt, view);
      wind.advance(dt, view);
    }

    const backdrop = context.createLinearGradient(0, 0, 0, horizon + 30);
    backdrop.addColorStop(0, css(colors.top));
    backdrop.addColorStop(1, css(colors.horizon));
    context.fillStyle = backdrop;
    context.fillRect(0, 0, width, height);

    const below = { progress: 0, height: -1 };
    sky.drawBehind(context, view, day ? bodiesAt(time, day) : { sun: below, moon: below });
    wind.draw(context, -1, width);

    context.lineJoin = 'round';
    for (let index = shapes.length - 1; index >= 0; index--) {
      drawRidge(shapes[index], index, shapes.length, colors, weather, seconds);
      if (index > 0) sky.drawMist(context, view, index, shapes[index].base + size.gap * 0.5);
      wind.draw(context, index, width);
    }

    if (day && shapes[selected]) {
      const { ys, temps } = shapes[selected];
      if (selected > 0) {
        // Closer ridges can hide parts of the one you picked, so trace it faintly.
        trace(ys);
        context.strokeStyle = css(SNOW, 0.28);
        context.lineWidth = 1.5;
        context.stroke();
      }
      if (shown.dot > 0.01) {
        const x = xAt(day, time);
        const y = sample(ys, x) + shown.jump;
        const color = temperatureColor(sample(temps, x));
        context.globalAlpha = shown.dot;
        context.strokeStyle = css(SNOW, 0.45);
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x, height);
        context.stroke();
        const pulse = dt ? (seconds * 0.55) % 1 : 0;
        context.fillStyle = css(color, 0.35 * (1 - pulse));
        context.beginPath();
        context.arc(x, y, 7 + pulse * 15, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = css(color);
        context.strokeStyle = css(GROUND);
        context.lineWidth = 3;
        context.beginPath();
        context.arc(x, y, 7, 0, Math.PI * 2);
        context.stroke();
        context.fill();
        context.globalAlpha = 1;
      }
    }
    sky.drawFalling(context, view);

    // The ground has to end up exactly the color of the page under it.
    const ground = context.createLinearGradient(0, height - 26, 0, height);
    ground.addColorStop(0, css(GROUND, 0));
    ground.addColorStop(1, css(GROUND));
    context.fillStyle = ground;
    context.fillRect(0, height - 26, width, 26);
  }

  // Glides what's on screen towards what was asked for.
  function follow(dt) {
    const day = forecast?.days[selected];
    if (!day) return;
    const target = (cursor ?? (day.start + day.end) / 2) - day.start;
    const pull = (rate) => (dt ? 1 - Math.exp(-dt * rate) : 1);
    shown.time = shown.time == null ? target : shown.time + (target - shown.time) * pull(haste > 1 ? 20 : 9);
    if (Math.abs(target - shown.time) < 5) shown.time = target;
    shown.time = clamp(shown.time, 0, day.end - day.start);
    shown.jump += (0 - shown.jump) * pull(10);
    shown.dot += ((cursor == null ? 0 : 1) - shown.dot) * pull(10);
    shown.haste += (haste - shown.haste) * pull(3);
    shown.look += (look - shown.look) * pull(3);
    ridges.forEach((ridge, index) => { ridge.glow += ((index === selected ? 1 : 0) - ridge.glow) * pull(10); });
    onMove(shown.time / (day.end - day.start));
  }

  // Older machines get a softer picture before they get a slow one.
  function watchSpeed(gap) {
    slowFrames = gap > 26 && gap < 200 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5);
    if (slowFrames > 45 && sharpness > 1) {
      sharpness = Math.max(1, sharpness - 0.5);
      slowFrames = 0;
      measure();
    }
  }

  function tick(now) {
    frame = 0;
    if (!size?.width) return;
    const gap = now - previous;
    // 120 Hz screens would only do twice the work for the same picture.
    if (moving && gap < 11) return schedule();
    previous = now;
    const dt = moving ? Math.min(gap / 1000, 0.05) : 0;
    follow(dt);
    draw(moving ? now : 4200, dt);
    if (moving) {
      watchSpeed(gap);
      schedule();
    }
  }

  function schedule() {
    if (!frame && onScreen && !document.hidden) frame = requestAnimationFrame(tick);
  }

  function placeLabels() {
    let limit = Infinity;
    ridges.forEach((ridge, index) => {
      const label = labels[index];
      if (!label) return;
      const from = size.small ? size.left : size.left - 130;
      let lowest = -Infinity;
      for (let x = from; x < from + 110; x += 10) lowest = Math.max(lowest, sample(ridge.ys, Math.max(0, x)));
      const y = Math.min(lowest - size.top + 5, limit - (size.small ? 28 : 34));
      limit = y;
      label.style.transform = `translateY(${Math.round(y)}px)`;
    });
  }

  function layout({ animate = false } = {}) {
    const before = ridges;
    measure();
    if (!size.width) return;
    if (forecast) {
      ridges = build();
      if (animate && moving && !document.hidden) {
        // First time: the range rises out of the ground. After that, one city's
        // mountains turn into the next one's.
        const from = before.length ? before : ridges.map(({ ys, temps }) => ({ ys: ys.map(() => size.height + 20), temps }));
        morph = { from, start: performance.now() };
      }
      placeLabels();
    }
    // Resizing wipes the canvas, so fill it again before anyone sees it empty.
    follow(0.001);
    draw(moving ? performance.now() : 4200, 0);
    schedule();
  }

  function pointAt(event) {
    const box = scene.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const ridge = ridges.findIndex((candidate) => y >= sample(candidate.ys, x));
    return { x, ridge: ridge === -1 ? selected : ridge };
  }

  function hourAt(day, x) {
    const time = clamp(timeAt(day, x), day.start, day.end - 1);
    return Math.min(day.hours.length - 1, Math.floor((time - day.start) / HOUR));
  }

  root.addEventListener('pointermove', (event) => {
    if (!ridges.length) return;
    const { x, ridge } = pointAt(event);
    root.style.cursor = ridge === selected ? 'default' : 'pointer';
    const hour = hourAt(ridges[selected].day, x);
    // A mouse previews. A finger has no hover, so dragging picks as it goes.
    if (event.pointerType === 'mouse') onHover(hour);
    else if (event.buttons) onPick(selected, hour);
  });
  root.addEventListener('pointerleave', () => onHover(null));
  root.addEventListener('click', (event) => {
    // Keyboard clicks on the day labels are handled by the labels.
    if (!ridges.length || event.target.closest('button')) return;
    const { x, ridge } = pointAt(event);
    onPick(ridge, hourAt(ridges[ridge].day, x));
  });
  // The sky shifts a touch as the mouse crosses it, which gives it depth.
  scene.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') look = 0.5 - event.clientX / size.width;
  });

  new ResizeObserver(() => layout()).observe(scene);
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    schedule();
  }).observe(scene);
  document.addEventListener('visibilitychange', schedule);

  return {
    setForecast(next, { animate }) {
      forecast = next;
      selected = 0;
      layout({ animate });
    },
    setView(view) {
      if (view.day !== selected && ridges[view.day] && ridges[selected]) {
        // The marker hops from one ridge to the other instead of teleporting.
        const x = size.left + shown.time / (24 * HOUR) * (size.right - size.left);
        shown.jump += sample(ridges[selected].ys, x) - sample(ridges[view.day].ys, x);
        // Midnight to midnight is the same moment, not a day apart.
        if (view.playing) shown.time = 0;
      }
      selected = view.day;
      cursor = view.cursor;
      haste = view.playing ? 4 : 1;
      schedule();
    },
    setMotion(on) {
      moving = on;
      if (!on) morph = null;
      schedule();
    },
  };
}
