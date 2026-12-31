// Everything above the mountains: stars, sun, moon, clouds, mist and weather
// that fills the whole view.

import { RAIN, SNOW, css, mix } from './colors.js';
import { seeded } from './random.js';

const DAY = 86400;
const TAU = Math.PI * 2;
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14) / 1000;
const LUNAR_MONTH = 29.530588853 * DAY;

// 0 is a new moon, 0.5 is full.
export function moonPhase(time) {
  return (((time - NEW_MOON) / LUNAR_MONTH) % 1 + 1) % 1;
}

export function nextFullMoon(time) {
  return time + ((((0.5 - moonPhase(time)) % 1) + 1) % 1) * LUNAR_MONTH;
}

// How far across the sky the sun and moon are (0 to 1) and how high (1 is the
// top, below 0 is under the horizon).
export function bodiesAt(time, { start, sunrise, sunset, hours }) {
  const across = (progress) => ({ progress, height: Math.sin(Math.min(1.5, Math.max(-0.5, progress)) * Math.PI) });
  if (!sunrise || !sunset) {
    // The sun circles low in polar summer. In polar winter there's only the moon.
    const progress = Math.min(1, Math.max(0, (time - start) / DAY));
    const low = { progress, height: 0.3 };
    const down = { progress, height: -1 };
    return hours[Math.floor(hours.length / 2)].isDay ? { sun: low, moon: down } : { sun: down, moon: across(progress) };
  }
  const night = DAY - (sunset - sunrise);
  const sinceSunset = time >= sunrise ? time - sunset : time + DAY - sunset;
  return { sun: across((time - sunrise) / (sunset - sunrise)), moon: across(sinceSunset / night) };
}

// A cloud is a pile of circles, bright on top and fading out underneath.
export function paintCloud(random) {
  const canvas = document.createElement('canvas');
  const [width, height] = [canvas.width, canvas.height] = [460, 170];
  const context = canvas.getContext('2d');
  // Steps are always shorter than the circles are wide, so nothing comes loose.
  const base = height - 58;
  const peak = 0.3 + random() * 0.4;
  context.beginPath();
  for (let x = 46; x < width - 46; x += 20 + random() * 24) {
    const t = (x - 46) / (width - 92);
    const swell = Math.sin(Math.PI * t ** (Math.log(0.5) / Math.log(peak)));
    const radius = 20 + swell * (24 + random() * 24);
    const y = base - swell * (18 + random() * 26);
    context.moveTo(x + radius, y);
    context.arc(x, y, radius, 0, TAU);
  }
  context.fill();
  context.globalCompositeOperation = 'source-in';
  const fade = context.createLinearGradient(0, 24, 0, base + 16);
  fade.addColorStop(0, 'rgb(255 255 255 / 1)');
  fade.addColorStop(0.45, 'rgb(236 243 250 / 0.55)');
  fade.addColorStop(1, 'rgb(220 232 245 / 0)');
  context.fillStyle = fade;
  context.fillRect(0, 0, width, height);
  return canvas;
}

export function paintMist() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [512, 128];
  const context = canvas.getContext('2d');
  context.scale(1, 0.25);
  const glow = context.createRadialGradient(256, 256, 0, 256, 256, 256);
  glow.addColorStop(0, 'rgb(225 236 246 / 1)');
  glow.addColorStop(1, 'rgb(225 236 246 / 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, 512, 512);
  return canvas;
}

// Dark patches on the face of the moon: across, down, size.
const SEAS = [[0.3, -0.42, 0.21], [0.52, -0.12, 0.17], [-0.12, -0.36, 0.24], [0.2, 0.02, 0.13], [-0.36, 0.06, 0.2], [0.36, 0.44, 0.1], [-0.1, 0.52, 0.12], [0.02, 0.8, 0.05]];

export function drawMoonDisc(context, { x, y, radius, phase, south, strength }) {
  const lit = (1 - Math.cos(phase * TAU)) / 2;
  const glow = context.createRadialGradient(x, y, radius * 0.5, x, y, radius * 6);
  glow.addColorStop(0, css([214, 228, 255], 0.28 * lit * strength));
  glow.addColorStop(1, css([214, 228, 255], 0));
  context.fillStyle = glow;
  context.fillRect(x - radius * 6, y - radius * 6, radius * 12, radius * 12);

  context.save();
  context.translate(x, y);
  // The lit side is flipped south of the equator.
  context.scale((phase < 0.5 ? 1 : -1) * (south ? -1 : 1), 1);
  context.rotate(-0.35);
  context.fillStyle = css([160, 180, 214], 0.16 * strength);
  context.beginPath();
  context.arc(0, 0, radius, 0, TAU);
  context.fill();
  context.fillStyle = css([240, 244, 255], strength);
  context.beginPath();
  context.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2);
  context.ellipse(0, 0, radius * Math.abs(1 - 2 * lit), radius, 0, Math.PI / 2, -Math.PI / 2, lit < 0.5);
  context.fill();
  if (radius > 24) {
    context.clip();
    context.fillStyle = css([176, 188, 222], 0.38 * strength);
    for (const [dx, dy, size] of SEAS) {
      context.beginPath();
      context.arc(dx * radius, dy * radius, size * radius, 0, TAU);
      context.fill();
    }
  }
  context.restore();
}

export function createSky() {
  const random = seeded(4);
  const sprites = Array.from({ length: 5 }, () => paintCloud(random));
  const mist = paintMist();
  const COUNT = 13;
  const clouds = Array.from({ length: COUNT }, (_, i) => ({
    sprite: sprites[i % sprites.length],
    x: (i * 0.381966) % 1, // golden ratio steps, so they never bunch up
    y: random(),
    near: 0.45 + random() * 0.55,
    threshold: i / COUNT,
  }));
  const stars = Array.from({ length: 170 }, () => ({
    x: random(), y: random() ** 1.4, size: 0.5 + random() ** 3 * 1.3, phase: random() * TAU, pace: 0.6 + random() * 1.8,
  }));
  const flakes = Array.from({ length: 190 }, () => ({ x: random(), y: random(), near: 0.4 + random() * 0.6, phase: random() * TAU }));
  let drift = 0;
  let fallen = 0;
  let blown = 0;
  let shooting = null;
  let nextShooting = 6;
  let bolt = null;
  let nextBolt = 2;

  const wrap = (value, size) => ((value % size) + size) % size;

  function drawStars(context, { width, horizon, seconds, night, cover, look }) {
    const strength = night * (1 - cover * 0.9);
    if (strength < 0.02) return;
    context.fillStyle = '#fff';
    for (const star of stars) {
      context.globalAlpha = strength * (0.45 + 0.55 * Math.sin(seconds * star.pace + star.phase) ** 2) * (1 - star.y * 0.7);
      context.beginPath();
      context.arc(wrap(star.x * width + look * 6, width), star.y * horizon, star.size, 0, TAU);
      context.fill();
    }
    if (shooting) {
      const { x, y, age } = shooting;
      const head = age * 620;
      const tail = context.createLinearGradient(x + head, y + head * 0.36, x + head - 130, y + (head - 130) * 0.36);
      tail.addColorStop(0, css(SNOW, 0.9));
      tail.addColorStop(1, css(SNOW, 0));
      context.globalAlpha = strength * Math.sin(Math.min(1, age / 0.9) * Math.PI);
      context.strokeStyle = tail;
      context.lineWidth = 1.8;
      context.beginPath();
      context.moveTo(x + head, y + head * 0.36);
      context.lineTo(x + head - 130, y + (head - 130) * 0.36);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function place({ progress, height }, { path }) {
    return { x: path.from + (path.to - path.from) * progress, y: path.horizon - height * (path.horizon - path.top) };
  }

  function drawSun(context, view, sun) {
    if (sun.height < -0.22) return;
    const { x, y } = place(sun, view);
    const radius = view.small ? 20 : 30;
    const color = mix([255, 138, 92], [255, 224, 150], Math.min(1, Math.max(0, sun.height * 1.7)));
    const strength = 1 - view.cover ** 1.5 * 0.86;
    const reach = radius * (6.5 + Math.sin(view.seconds * 0.8) * 0.35);
    const glow = context.createRadialGradient(x, y, radius * 0.6, x, y, reach);
    glow.addColorStop(0, css(color, 0.5 * strength));
    glow.addColorStop(0.35, css(color, 0.15 * strength));
    glow.addColorStop(1, css(color, 0));
    context.fillStyle = glow;
    context.fillRect(x - reach, y - reach, reach * 2, reach * 2);
    context.fillStyle = css(color, 0.08 + 0.92 * strength);
    context.beginPath();
    context.arc(x, y, radius, 0, TAU);
    context.fill();
  }

  function drawMoon(context, view, moon) {
    if (moon.height < -0.22 || view.night < 0.05) return;
    const { x, y } = place(moon, view);
    const radius = view.small ? 14 : 21;
    const strength = view.night * (1 - view.cover * 0.65);
    const phase = moonPhase(view.time);
    drawMoonDisc(context, { x, y, radius, phase, south: view.south, strength });
  }

  function drawClouds(context, { width, horizon, cover, light, small, look }) {
    for (const cloud of clouds) {
      const amount = Math.min(1, Math.max(0, (cover - cloud.threshold) * 6));
      if (!amount) continue;
      const scale = (small ? 0.62 : 1.05) * (0.55 + cloud.near * 0.75);
      const w = cloud.sprite.width * scale;
      const h = cloud.sprite.height * scale;
      const span = width + w * 2;
      const x = wrap(cloud.x * span + drift * cloud.near + look * 26 * cloud.near, span) - w;
      const y = 20 + cloud.y * (horizon - h * 0.75);
      context.globalAlpha = amount * (0.14 + cloud.near * 0.15) * (0.75 + light * 0.45);
      context.drawImage(cloud.sprite, x, y, w, h);
    }
    context.globalAlpha = 1;
  }

  return {
    // Moves everything along by `dt` seconds.
    advance(dt, { flow, haste, width, cover, night, storm, rain, snow }) {
      drift += (flow * 0.7 + Math.sign(flow || 1) * 3) * dt * haste;
      blown += flow * dt;
      fallen += dt;
      nextShooting -= dt;
      if (shooting && (shooting.age += dt) > 0.9) shooting = null;
      if (nextShooting < 0) {
        nextShooting = 9 + Math.random() * 12;
        if (night > 0.7 && cover < 0.6) shooting = { x: width * (0.35 + Math.random() * 0.4), y: 40 + Math.random() * 90, age: 0 };
      }
      nextBolt -= dt;
      if (bolt && (bolt.age += dt) > 0.7) bolt = null;
      if (nextBolt < 0) {
        nextBolt = 5 + Math.random() * 6;
        if (storm && rain + snow > 0) {
          let x = width * (0.45 + Math.random() * 0.45);
          bolt = { age: 0, points: Array.from({ length: 11 }, () => (x += (Math.random() - 0.5) * 46)) };
        }
      }
    },

    drawBehind(context, view, { sun, moon }) {
      drawStars(context, view);
      drawMoon(context, view, moon);
      drawSun(context, view, sun);
      if (bolt) {
        // One soft flash every few seconds at most, never a strobe.
        const fade = (1 - bolt.age / 0.7) ** 2;
        context.fillStyle = css([190, 205, 255], fade * 0.16);
        context.fillRect(0, 0, view.width, view.height);
        context.strokeStyle = css([225, 232, 255], fade);
        context.lineWidth = 2;
        context.beginPath();
        bolt.points.forEach((x, i) => context.lineTo(x, (i / 10) * view.horizon * 1.05));
        context.stroke();
      }
      drawClouds(context, view);
    },

    // Drifts along the foot of a ridge, thicker when it's foggy.
    drawMist(context, { width, fog, cover }, index, y) {
      const alpha = 0.035 + cover * 0.035 + fog * 0.26;
      for (let i = 0; i < 2; i++) {
        const w = width * (0.55 + i * 0.2);
        const span = width + w;
        const x = wrap((index * 0.37 + i * 0.51) * span + drift * (1.3 - index * 0.12), span) - w;
        context.globalAlpha = alpha;
        context.drawImage(mist, x, y - 34 - fog * 14, w, 74 + fog * 34);
      }
      context.globalAlpha = 1;
    },

    // Rain and snow right in front of you, when it's falling at this moment.
    drawFalling(context, { width, height, small, rain, snow, flow }) {
      const share = small ? 0.5 : 1;
      if (rain > 0.02) {
        const slant = Math.max(-0.5, Math.min(0.5, flow / 90));
        context.strokeStyle = css(RAIN);
        for (const drop of flakes.slice(0, Math.round(flakes.length * share * Math.min(1, 0.35 + rain * 0.35)))) {
          const travel = fallen * 980 * drop.near;
          const y = wrap(drop.y * height + travel, height + 40) - 20;
          const x = wrap(drop.x * width * 1.3 + (travel + drop.y * height) * slant, width + 80) - 40;
          const length = 11 + drop.near * 17;
          context.globalAlpha = Math.min(1, rain * 4) * (0.1 + drop.near * 0.22);
          context.lineWidth = 0.7 + drop.near * 0.8;
          context.beginPath();
          context.moveTo(x, y);
          context.lineTo(x - slant * length, y - length);
          context.stroke();
        }
      }
      if (snow > 0.02) {
        context.fillStyle = '#fff';
        for (const flake of flakes.slice(0, Math.round(flakes.length * share * Math.min(1, 0.4 + snow * 0.6)))) {
          const y = wrap(flake.y * height + fallen * (34 + flake.near * 58), height + 20) - 10;
          const x = wrap(flake.x * width + blown * 3.4 * flake.near + Math.sin(fallen * 0.9 + flake.phase) * 16, width + 20) - 10;
          context.globalAlpha = Math.min(1, snow * 4) * (0.25 + flake.near * 0.5);
          context.beginPath();
          context.arc(x, y, 0.8 + flake.near * 1.9, 0, TAU);
          context.fill();
        }
      }
      context.globalAlpha = 1;
    },
  };
}
