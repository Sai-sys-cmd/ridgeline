// One small picture per reading. Each one is drawn from the real number, so the
// water stands at the humidity and the turbines turn with the wind.

import { GROUND, SNOW, css, mix, overcast, skyAt } from './colors.js';
import { weatherAt } from './forecast.js';
import { seeded } from './random.js';
import { bodiesAt, drawMoonDisc, moonPhase, paintCloud, paintMist } from './sky.js';
import { plantTrees, traceTrees } from './trees.js';
import { createWind } from './wind.js';

const TAU = Math.PI * 2;
const SHADOW = [5, 11, 20];
const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const wrap = (value, size) => ((value % size) + size) % size;

const steps = (value, colors) => colors.find(([limit]) => value < limit)[1];
const GREEN = [122, 205, 146];
const YELLOW = [240, 210, 100];
const ORANGE = [245, 154, 75];
const RED = [238, 92, 86];
const PURPLE = [184, 126, 242];
export const uvColor = (uv) => steps(Math.round(uv), [[3, GREEN], [6, YELLOW], [8, ORANGE], [11, RED], [Infinity, PURPLE]]);
export const airColor = (aqi) => steps(aqi, [[51, GREEN], [101, YELLOW], [151, ORANGE], [201, RED], [Infinity, PURPLE]]);

// ---- Shared pieces ----

export function wash(context, width, height, top, bottom) {
  const fill = context.createLinearGradient(0, 0, 0, height);
  fill.addColorStop(0, css(top));
  fill.addColorStop(1, css(bottom));
  context.fillStyle = fill;
  context.fillRect(0, 0, width, height);
}

const random = seeded(31);
const STARS = Array.from({ length: 60 }, () => ({ x: random(), y: random(), size: 0.5 + random() ** 3 * 1.1, phase: random() * TAU, pace: 0.6 + random() * 1.6 }));

export function drawStars(context, width, height, seconds, strength) {
  if (strength < 0.03) return;
  context.fillStyle = '#fff';
  for (const { x, y, size, phase, pace } of STARS.slice(0, Math.round(width / 8))) {
    context.globalAlpha = strength * (0.35 + 0.65 * Math.sin(seconds * pace + phase) ** 2);
    context.beginPath();
    context.arc(x * width, y * height, size, 0, TAU);
    context.fill();
  }
  context.globalAlpha = 1;
}

let clouds = null;
export function drawClouds(context, { width, height, seconds, flow, cover, light, scale = 0.5, count = 5 }) {
  clouds ??= Array.from({ length: 3 }, () => paintCloud(random));
  for (let i = 0; i < count; i++) {
    const amount = clamp((cover - i / count) * 5);
    if (!amount) continue;
    const near = 0.6 + ((i * 0.618) % 1) * 0.6;
    const w = 460 * scale * near;
    const span = width + w * 2;
    const x = wrap(i * 0.381966 * span + seconds * (flow * 0.35 + Math.sign(flow || 1) * 2) * near, span) - w;
    context.globalAlpha = amount * (0.16 + near * 0.12) * (0.75 + light * 0.45);
    context.drawImage(clouds[i % 3], x, ((i * 0.55) % 1) * height * 0.5, w, 170 * scale * near);
  }
  context.globalAlpha = 1;
}

export function drawSunDisc(context, x, y, radius, seconds, strength = 1, color = [255, 214, 130]) {
  const reach = radius * (5 + Math.sin(seconds * 0.9) * 0.4);
  const glow = context.createRadialGradient(x, y, radius * 0.6, x, y, reach);
  glow.addColorStop(0, css(color, 0.5 * strength));
  glow.addColorStop(0.4, css(color, 0.13 * strength));
  glow.addColorStop(1, css(color, 0));
  context.fillStyle = glow;
  context.fillRect(x - reach, y - reach, reach * 2, reach * 2);
  context.fillStyle = css(color, 0.15 + 0.85 * strength);
  context.beginPath();
  context.arc(x, y, radius, 0, TAU);
  context.fill();
}

const hills = (seed, size) => (x) => Math.sin(x * 0.011 + seed * 2.3) * size + Math.sin(x * 0.027 + seed * 5.1) * size * 0.4;

function fillLand(context, width, height, groundAt, color) {
  context.beginPath();
  for (let x = 0; x <= width + 6; x += 6) context.lineTo(x, groundAt(x));
  context.lineTo(width + 6, height);
  context.lineTo(0, height);
  context.fillStyle = color;
  context.fill();
}

// Trees only change when the picture changes size.
function forest(index) {
  let planted = null;
  return (width, warm, scale) => {
    if (planted?.width !== width || planted.warm !== warm) {
      const trees = plantTrees({ index, width, small: true, keepClear: { from: 0, to: 0 }, warm });
      for (const tree of trees) tree.height *= scale;
      planted = { width, warm, trees };
    }
    return planted.trees;
  };
}

function momentOf({ now, days: [today] }) {
  const weather = weatherAt(today, now.time);
  return { weather, sky: overcast(skyAt(now.time, { ...today, isDay: now.isDay }), weather) };
}

const isWarm = ({ days: [today] }) => (today.high + today.low) / 2 > 17;

// ---- The pictures ----

// The sun's whole trip, over the ground by day and under it by night.
function sun() {
  const trees = forest(4);
  return (context, { width, height, seconds, settle }, { forecast }) => {
    const { now, days: [today] } = forecast;
    const { sky, weather } = momentOf(forecast);
    const roomy = width > 540;
    // Starts where the words end.
    const [left, right] = roomy ? [Math.max(width * 0.52, 356), width - 30] : [32, width - 32];
    const horizon = height - (roomy ? 70 : 58);
    const [middle, reach] = [(left + right) / 2, (right - left) / 2];
    const peak = horizon - (roomy ? 42 : 142);

    // 0 is sunrise, 1 is sunset, 2 is sunrise again.
    let at = (turn) => {
      const angle = (1 - turn) * Math.PI;
      return [middle + Math.cos(angle) * reach, horizon - Math.sin(angle) * (turn <= 1 ? peak : 40)];
    };
    const { sun: up, moon: down } = bodiesAt(now.time, today);
    let turn = up.progress >= 0 && up.progress <= 1 ? up.progress : 1 + clamp(down.progress);
    if (!today.sunrise) {
      // Round and round without ever crossing the horizon.
      const level = today.daylight > 0 ? horizon - 62 : horizon + 34;
      at = (part) => [middle - Math.cos(part * Math.PI) * reach, level - Math.sin(part * Math.PI) * 18];
      turn = ((now.time - today.start) / 86400) * 2;
    }

    wash(context, width, height, sky.top, sky.horizon);
    drawStars(context, width, horizon, seconds, (1 - sky.light) * (1 - weather.cover * 0.8));

    const line = (from, to) => {
      context.beginPath();
      for (let i = 0; i <= 60; i++) context.lineTo(...at(from + ((to - from) * i) / 60));
    };
    line(0, 2);
    context.setLineDash([2, 7]);
    context.lineCap = 'round';
    context.lineWidth = 2;
    context.strokeStyle = css(SNOW, 0.38);
    context.stroke();
    context.setLineDash([]);
    // Before sunrise nothing of today's trip is behind it yet.
    const early = today.sunrise && now.time < today.sunrise;
    const reached = early ? 1 + (turn - 1) * settle : turn * settle;
    line(0, early ? 0 : Math.min(reached, today.sunrise ? 1 : 2));
    context.strokeStyle = css([255, 205, 120], 0.75);
    context.lineWidth = 2.5;
    context.stroke();
    const [x, y] = at(reached);
    const height01 = clamp((horizon - y) / peak);
    drawSunDisc(context, x, y, roomy ? 17 : 14, seconds, 1, mix([255, 146, 96], [255, 222, 144], clamp(height01 * 1.8)));

    traceTrees(context, trees(width, isWarm(forecast), 1.1), { flow: weather.flow, seconds, groundAt: () => horizon });
    context.fillStyle = css(mix(GROUND, SHADOW, 0.6));
    context.fill();
    context.fillStyle = css(mix(GROUND, SHADOW, 0.35), 0.5);
    context.fillRect(0, horizon, width, height - horizon);
    context.fillStyle = css(SNOW, 0.3);
    context.fillRect(0, horizon, width, 1);
  };
}

function wind() {
  const gusts = createWind();
  let turned = 0;
  let blown = 0;

  function turbine(context, x, ground, size, color, offset) {
    const hub = ground - size;
    context.fillStyle = css(color);
    context.beginPath();
    context.moveTo(x - size * 0.022, ground + 4);
    context.lineTo(x - size * 0.011, hub);
    context.lineTo(x + size * 0.011, hub);
    context.lineTo(x + size * 0.022, ground + 4);
    context.fill();
    const blade = size * 0.52;
    for (let i = 0; i < 3; i++) {
      context.save();
      context.translate(x, hub);
      context.rotate(turned + offset + (i * TAU) / 3);
      context.beginPath();
      context.moveTo(-size * 0.008, 0);
      context.quadraticCurveTo(-size * 0.05, -blade * 0.24, -size * 0.004, -blade);
      context.lineTo(size * 0.012, 0);
      context.fill();
      context.restore();
    }
    context.beginPath();
    context.arc(x, hub, size * 0.028, 0, TAU);
    context.fill();
  }

  return (context, { width, height, seconds, dt, settle }, { forecast }) => {
    const { now } = forecast;
    const { sky, weather } = momentOf(forecast);
    const roomy = width > 480;
    // Swells between the steady wind and the gusts.
    const swell = Math.max(0, Math.sin(seconds * 0.55) * Math.sin(seconds * 0.23 + 1));
    const speed = now.wind + Math.max(0, now.gust - now.wind) * swell;
    const flow = Math.sign(weather.flow || 1) * speed;
    turned += dt * settle * (0.04 + speed * 0.12) * Math.sign(flow);
    blown += dt * flow;

    wash(context, width, height, sky.top, sky.horizon);
    drawStars(context, width, height * 0.6, seconds, (1 - sky.light) * (1 - weather.cover * 0.8));
    drawClouds(context, { width, height, seconds: blown * 0.05 + seconds * 0.1, flow: 8, cover: weather.cover, light: sky.light, scale: 0.55 });

    const far = (x) => height - 46 + hills(3, 7)(x);
    const near = (x) => height - 26 + hills(7, 6)(x);
    gusts.advance(dt, { flow, haste: 1, width, horizon: height - 30, text: roomy ? 116 : 128, small: true, layers: 1, crest: (_, x) => near(x) });
    gusts.draw(context, -1, width);

    const pale = [226, 235, 243];
    const farColor = mix(sky.horizon, pale, 0.45);
    if (roomy) {
      turbine(context, width * 0.64, far(width * 0.64), 82, farColor, 0.7);
      turbine(context, width * 0.93, far(width * 0.93), 96, farColor, 1.6);
    } else {
      turbine(context, width * 0.42, far(width * 0.42), 58, farColor, 0.7);
    }
    fillLand(context, width, height, far, css(mix(GROUND, sky.horizon, 0.42)));
    const main = width * (roomy ? 0.77 : 0.8);
    turbine(context, main, near(main), roomy ? 146 : 92, mix(sky.horizon, pale, 0.85), 0);
    fillLand(context, width, height, near, css(mix(GROUND, SHADOW, 0.25)));

    // Grass leaning over as each gust runs through it.
    context.beginPath();
    for (let x = 3; x < width; x += 5) {
      const tall = 7 + ((x * 7.3) % 9);
      const gust = Math.sin(seconds * (1.4 + speed * 0.03) - x * 0.02 * Math.sign(flow)) * 0.5 + 0.5;
      const bend = Math.sign(flow) * tall * Math.min(1.5, speed / 32) * (0.45 + gust * 0.75) + Math.sin(seconds * 2 + x) * 0.8;
      const y = near(x) + 3;
      context.moveTo(x, y);
      context.quadraticCurveTo(x, y - tall * 0.6, x + bend, y - tall / (1 + Math.abs(bend) * 0.03));
    }
    context.strokeStyle = css(mix(GROUND, [96, 140, 122], 0.55));
    context.lineWidth = 1.4;
    context.stroke();
    gusts.draw(context, 0, width);
  };
}

// Eleven rays around the sun, and as many of them lit as the index says.
function uv() {
  return (context, { width, height, seconds, settle }, { forecast }) => {
    const index = forecast.days[0].uv;
    const color = uvColor(index);
    wash(context, width, height, mix(GROUND, color, 0.1), mix(GROUND, color, 0.36));
    const roomy = width > 230;
    const [x, y, radius] = roomy ? [width - 84, height - 76, 25] : [width - 60, height - 56, 17];
    const lit = Math.round(index) * settle;
    context.lineCap = 'round';
    context.lineWidth = roomy ? 6 : 4.5;
    for (let i = 0; i < 11; i++) {
      const angle = -Math.PI / 2 + (i / 11) * TAU + seconds * 0.05;
      const on = clamp(lit - i);
      const length = radius * (0.5 + 0.42 * on * (1 + Math.sin(seconds * 2.2 - i * 0.9) * 0.2));
      const from = radius * 1.42;
      context.strokeStyle = css(mix(mix(GROUND, color, 0.55), color, on), 0.45 + 0.55 * on);
      context.beginPath();
      context.moveTo(x + Math.cos(angle) * from, y + Math.sin(angle) * from);
      context.lineTo(x + Math.cos(angle) * (from + length), y + Math.sin(angle) * (from + length));
      context.stroke();
    }
    drawSunDisc(context, x, y, radius, seconds, 1, mix(color, [255, 240, 200], 0.35));
  };
}

// A tank filled to the humidity.
function humidity() {
  const bubbles = Array.from({ length: 16 }, () => ({ x: random(), y: random(), size: 1 + random() * 2.6, pace: 0.05 + random() * 0.07, phase: random() * TAU }));
  return (context, { width, height, seconds, settle }, { forecast }) => {
    const level = height * (1 - (forecast.now.humidity / 100) * settle);
    // Sloshes as it fills, then calms down.
    const slosh = 1 + (1 - settle) * 3;
    const wave = (shift, size) => (x) => level + (Math.sin(x * 0.019 + seconds * 1.1 + shift) * 4.2 + Math.sin(x * 0.037 - seconds * 0.8 + shift) * 2.2) * size * slosh;
    wash(context, width, height, mix(GROUND, [40, 110, 140], 0.16), mix(GROUND, [40, 110, 140], 0.4));
    fillLand(context, width, height, wave(2.4, 1.5), css([70, 156, 184], 0.32));
    const front = wave(0, 1);
    const water = context.createLinearGradient(0, level, 0, height);
    water.addColorStop(0, css([29, 90, 116], 0.94));
    water.addColorStop(1, css([14, 48, 70], 0.96));
    fillLand(context, width, height, front, water);
    context.beginPath();
    for (let x = 0; x <= width + 6; x += 6) context.lineTo(x, front(x));
    // Faint on the left, where it can run behind the words.
    const surface = context.createLinearGradient(0, 0, width, 0);
    surface.addColorStop(0.35, css([170, 226, 240], 0.16));
    surface.addColorStop(1, css([170, 226, 240], 0.9));
    context.strokeStyle = surface;
    context.lineWidth = 1.8;
    context.stroke();

    context.strokeStyle = css([190, 232, 244]);
    context.lineWidth = 1.2;
    for (const { x, y, size, pace, phase } of bubbles) {
      const rise = wrap(y - seconds * pace, 1);
      const top = level + 12 + rise * (height - level);
      if (top > height + 4) continue;
      context.globalAlpha = 0.5 * Math.min(1, rise * 6);
      context.beginPath();
      context.arc(x * width + Math.sin(seconds * 1.6 + phase) * 4, top, size, 0, TAU);
      context.stroke();
    }
    context.globalAlpha = 1;
    // Marks every tenth, so you can read the level off the side.
    for (let i = 1; i < 10; i++) {
      context.fillStyle = css(SNOW, i === 5 ? 0.6 : 0.32);
      const length = i === 5 ? 16 : 9;
      context.fillRect(width - length, height * (i / 10), length, 1.5);
    }
  };
}

// A city with as many specks in the air as there should be.
function air() {
  const specks = Array.from({ length: 220 }, () => ({ x: random(), y: random(), near: 0.3 + random() * 0.7, phase: random() * TAU }));
  let skyline = null;

  function build(width) {
    const layer = (narrow, wide, low, high) => {
      const blocks = [];
      for (let x = -6; x < width; ) {
        const w = narrow + random() * (wide - narrow);
        const h = low + random() ** 1.6 * (high - low);
        const windows = [];
        for (let row = 0; row < h / 9 - 1; row++) {
          for (let column = 0; column < Math.floor((w - 5) / 6); column++) {
            if (random() < 0.34) windows.push([4 + column * 6, 6 + row * 9, random() * TAU]);
          }
        }
        blocks.push({ x, w, h, windows, mast: random() < 0.22 ? 6 + random() * 10 : 0 });
        x += w + (random() < 0.3 ? 5 : 1);
      }
      return blocks;
    };
    return { width, far: layer(14, 26, 24, 74), near: layer(18, 36, 14, 50) };
  }

  return (context, { width, height, seconds, settle }, { forecast, air: aqi }) => {
    const { weather, sky } = momentOf(forecast);
    const color = airColor(aqi);
    const night = 1 - sky.light;
    if (skyline?.width !== width) skyline = build(width);
    const base = mix(GROUND, color, 0.42);
    wash(context, width, height, mix(GROUND, color, 0.12), base);

    const haze = Math.min(0.8, aqi / 240) * settle;
    const draw = (blocks, paint, glow) => {
      context.fillStyle = css(paint);
      for (const { x, w, h, mast } of blocks) {
        context.fillRect(x, height - h, w, h);
        if (mast) context.fillRect(x + w / 2 - 0.75, height - h - mast, 1.5, mast);
      }
      for (const { x, h, windows } of blocks) {
        for (const [wx, wy, phase] of windows) {
          context.fillStyle = css([255, 214, 140], glow * (0.75 + 0.25 * Math.sin(seconds * 0.4 + phase)));
          context.fillRect(x + wx, height - h + wy, 2.4, 3.6);
        }
      }
    };
    draw(skyline.far, mix(mix(GROUND, SHADOW, 0.2), base, 0.35 + haze * 0.5), (0.1 + night * 0.45) * (1 - haze));
    draw(skyline.near, mix(mix(GROUND, SHADOW, 0.55), base, haze * 0.4), (0.12 + night * 0.7) * (1 - haze * 0.7));
    const smog = context.createLinearGradient(0, height * 0.35, 0, height);
    smog.addColorStop(0, css(color, 0));
    smog.addColorStop(1, css(color, haze * 0.34));
    context.fillStyle = smog;
    context.fillRect(0, 0, width, height);

    context.fillStyle = css(mix(color, [255, 255, 255], 0.35));
    const count = Math.round(clamp(8 + aqi * 0.75, 8, 220) * settle * Math.min(1, width / 260));
    for (const { x, y, near, phase } of specks.slice(0, count)) {
      const drift = seconds * (weather.flow * 0.6 + Math.sign(weather.flow || 1) * 4) * near;
      context.globalAlpha = 0.16 + near * 0.42;
      context.beginPath();
      context.arc(
        wrap(x * width + drift + Math.sin(seconds * 0.5 + phase) * 8, width + 10) - 5,
        wrap(y * height + Math.sin(seconds * 0.7 + phase) * 9, height),
        0.6 + near * 1.5, 0, TAU,
      );
      context.fill();
    }
    context.globalAlpha = 1;
  };
}

function moon() {
  return (context, { width, height, seconds, settle }, { forecast }) => {
    const phase = moonPhase(forecast.now.time);
    wash(context, width, height, [16, 20, 46], [48, 52, 96]);
    drawStars(context, width, height, seconds, 0.9);
    const roomy = width > 230;
    const radius = roomy ? 45 : 30;
    const x = width - radius - (roomy ? 34 : 24);
    const y = height - radius - 26 + Math.sin(seconds * 0.5) * 2.5;
    // Runs through the month up to today's phase.
    drawMoonDisc(context, { x, y, radius, phase: phase * settle, south: forecast.south, strength: 1 });
  };
}

// Ridges at known distances, each as faint as it really is from here.
const DISTANCES = { metric: [2, 5, 10, 20, 40], imperial: [1, 3, 6, 12, 25] };
function visibility() {
  let mist = null;
  const trees = forest(1);
  return (context, { width, height, seconds, settle }, { forecast, units }) => {
    mist ??= paintMist();
    const { sky, weather } = momentOf(forecast);
    const sees = Math.max(50, forecast.now.visibility * settle);
    const haze = mix(sky.horizon, [196, 210, 222], 0.24 + sky.light * 0.08);
    // Thick fog hides the sky too.
    wash(context, width, height, mix(sky.top, haze, 0.4 * clamp(1 - sees / 6000)), haze);
    const roomy = width > 480;
    const gap = roomy ? 31 : 24;
    context.font = '500 13px "National Park", sans-serif';
    context.textAlign = 'right';
    const distances = DISTANCES[units];
    const labels = [];
    for (let i = distances.length - 1; i >= 0; i--) {
      const metres = distances[i] * (units === 'imperial' ? 1609 : 1000);
      const clear = Math.exp((-1.5 * metres) / sees);
      const ground = (x) => height - 30 - i * gap + hills(i * 1.7 + 2, 6 + i * 2.4)(x * (1 + i * 0.16));
      const color = mix(haze, mix(GROUND, SHADOW, 0.35), clear * 0.94);
      labels[i] = { clear, ground };
      if (clear < 0.02) continue;
      if (i < 2) {
        traceTrees(context, trees(width, isWarm(forecast), i ? 0.75 : 1.2), { flow: weather.flow, seconds, groundAt: ground });
        context.fillStyle = css(color);
        context.fill();
      }
      fillLand(context, width, height, ground, css(color));
      const w = width * 0.8;
      context.globalAlpha = 0.05 + 0.4 * (1 - clear) * clamp(9000 / sees) + 0.05 * (1 - clear);
      context.drawImage(mist, wrap(i * 0.37 * (width + w) + seconds * (6 + i * 2) * Math.sign(weather.flow || 1), width + w) - w, height - 62 - i * gap, w, 60);
      context.globalAlpha = 1;
    }
    // Last, so no ridge covers a label. Each sits in the strip its ridge shows.
    labels.forEach(({ clear, ground }, i) => {
      const x = width - 20 - i * (roomy ? 62 : 38);
      const hidden = labels[i - 1]?.ground(x - 18) ?? height - 4;
      const y = Math.min(ground(x - 18) + 19, hidden - 7);
      context.fillStyle = css(SNOW, 0.34 + 0.56 * clear);
      context.fillText(`${distances[i]} ${units === 'imperial' ? 'mi' : 'km'}`, x, y);
    });
    context.textAlign = 'left';
  };
}

// A day back and a day ahead.
function pressure() {
  const COLOR = [172, 184, 248];
  return (context, { width, height, seconds, settle }, { forecast }) => {
    const { now, timeline } = forecast;
    const span = 24 * 3600;
    const hours = timeline.filter((hour) => Math.abs(hour.time - now.time) <= span + 3600 && hour.pressure != null);
    wash(context, width, height, mix(GROUND, [84, 82, 160], 0.16), mix(GROUND, [84, 82, 160], 0.46));
    if (hours.length < 2) return;
    const values = hours.map((hour) => hour.pressure);
    const [low, high] = [Math.min(...values), Math.max(...values)];
    // A quiet day shouldn't look like a storm.
    const scale = 62 / Math.max(10, high - low);
    const center = height - 78;
    const xAt = (time) => width / 2 + ((time - now.time) / span) * (width / 2);
    const points = hours.map((hour) => [xAt(hour.time), center - (hour.pressure - (low + high) / 2) * scale]);
    const yAt = (x) => {
      const i = clamp(points.findIndex((point) => point[0] >= x), 1, points.length - 1);
      const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
      return ay + ((by - ay) * (x - ax)) / (bx - ax);
    };
    const line = (from, to, shift = 0, sway = 0) => {
      context.beginPath();
      for (let x = from; x <= to; x += 5) context.lineTo(x, yAt(x) + shift + Math.sin(x * 0.012 + seconds * 0.7 + shift) * sway);
    };
    const edge = width * settle;

    line(0, edge + 5);
    context.lineTo(edge, height);
    context.lineTo(0, height);
    const fill = context.createLinearGradient(0, center - 34, 0, height);
    fill.addColorStop(0, css(COLOR, 0.24));
    fill.addColorStop(1, css(COLOR, 0));
    context.fillStyle = fill;
    context.fill();
    // Echoes below it, like the lines on a weather map.
    context.lineWidth = 1.2;
    for (let i = 1; i <= 4; i++) {
      line(0, edge, i * 14, i * 1.1);
      context.strokeStyle = css(COLOR, 0.3 - i * 0.055);
      context.stroke();
    }
    context.lineCap = 'round';
    line(0, Math.min(edge, width / 2));
    context.strokeStyle = css(COLOR);
    context.lineWidth = 3;
    context.stroke();
    if (edge > width / 2) {
      context.setLineDash([1, 8]);
      line(width / 2, edge);
      context.stroke();
      context.setLineDash([]);
      const pulse = (seconds * 0.5) % 1;
      const y = yAt(width / 2);
      context.fillStyle = css(COLOR, 0.35 * (1 - pulse));
      context.beginPath();
      context.arc(width / 2, y, 6 + pulse * 15, 0, TAU);
      context.fill();
      context.fillStyle = css(SNOW);
      context.beginPath();
      context.arc(width / 2, y, 6, 0, TAU);
      context.fill();
    }
    context.font = '400 13px "National Park", sans-serif';
    context.fillStyle = css([205, 212, 246], 0.85);
    context.fillText('A day ago', 20, height - 14);
    context.textAlign = 'center';
    context.fillText('Now', width / 2, height - 14);
    context.textAlign = 'right';
    context.fillText('In a day', width - 20, height - 14);
    context.textAlign = 'left';
  };
}

export const PICTURES = { sun, wind, uv, humidity, air, moon, visibility, pressure };
