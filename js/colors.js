const hex = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));

export const mix = (a, b, amount) => a.map((channel, i) => channel + (b[i] - channel) * amount);

export const css = ([r, g, b], alpha = 1) => `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)} / ${alpha})`;

// Fixed to real temperatures, not to the forecast on screen, so a cold city
// looks cold and a hot one looks hot.
const SCALE = [
  [-25, hex('#b7a2f2')],
  [-10, hex('#8cb0ff')],
  [0, hex('#8adcf0')],
  [10, hex('#86d8a4')],
  [18, hex('#e6dc7c')],
  [26, hex('#ffb558')],
  [34, hex('#ff7f50')],
  [42, hex('#f2496c')],
];

export function temperatureColor(celsius) {
  if (celsius <= SCALE[0][0]) return SCALE[0][1];
  for (let i = 1; i < SCALE.length; i++) {
    const [to, color] = SCALE[i];
    const [from, previous] = SCALE[i - 1];
    if (celsius <= to) return mix(previous, color, (celsius - from) / (to - from));
  }
  return SCALE.at(-1)[1];
}

export const GROUND = hex('#0f1b2a');
export const RAIN = hex('#b4dcf5');
export const SNOW = hex('#ffffff');

const NIGHT = { top: hex('#0c1730'), horizon: hex('#43618c') };
const DUSK = { top: hex('#222450'), horizon: hex('#8f5a6e') };
const DAY = { top: hex('#123c58'), horizon: hex('#4b7c96') };
const TWILIGHT = 70 * 60;

// How the sky looks at a moment. Always dark, but night, dusk and day are
// different kinds of dark, and it slides between them as you move through a day.
export function skyAt(time, { sunrise, sunset, isDay }) {
  let light = isDay ? 1 : 0;
  let glow = 0;
  // No sunrise or sunset near the poles for part of the year.
  if (sunrise && sunset) {
    const intoDay = Math.min(time - sunrise, sunset - time);
    light = Math.min(1, Math.max(0, 0.5 + intoDay / (2 * TWILIGHT)));
    glow = Math.max(0, 1 - Math.abs(intoDay) / TWILIGHT);
  }
  const blend = (part) => mix(mix(NIGHT[part], DAY[part], light), DUSK[part], glow);
  return { top: blend('top'), horizon: blend('horizon'), light };
}

// Cloud takes the color out of the sky, and rain and storms take the light.
export function overcast(sky, { cover, rain, storm }) {
  const gloom = Math.min(0.8, cover * 0.42 + Math.min(1, rain) * 0.2 + (storm ? 0.25 : 0));
  return {
    light: sky.light,
    top: mix(sky.top, mix([12, 17, 28], [34, 46, 60], sky.light), gloom),
    horizon: mix(sky.horizon, mix([44, 56, 76], [84, 104, 120], sky.light), gloom),
  };
}
