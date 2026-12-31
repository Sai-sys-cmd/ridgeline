// Trees along the ridges, bending with the real wind. Pines where it's cool,
// round ones where it's warm.

import { seeded } from './random.js';

export function plantTrees({ index, width, small, keepClear, warm }) {
  const random = seeded(index + 11);
  const scale = (small ? 0.72 : 1) * (1 - index * 0.105);
  const trees = [];
  let x = random() * 30;
  while (x < width) {
    // Some stretches are thick with them and some are bare.
    const grove = Math.sin(x * 0.011 + index * 2.1) + Math.sin(x * 0.027 + index * 5.3);
    if (grove > -0.35 && !(x > keepClear.from && x < keepClear.to)) {
      trees.push({ x, height: scale * (9 + random() * 13 + Math.max(0, grove) * 4), phase: random() * 6, warm });
    }
    x += scale * (grove > 0.5 ? (warm ? 13 : 7) + random() * 14 : 18 + random() * 46);
  }
  return trees;
}

export function traceTrees(context, trees, { flow, seconds, groundAt }) {
  const push = Math.max(-1, Math.min(1, flow / 55));
  context.beginPath();
  for (const { x, height, phase, warm } of trees) {
    // A gust travels along the ridge, so neighbors bend one after another.
    const gust = Math.sin(seconds * 2.1 - x * 0.013 * Math.sign(flow || 1)) * 0.5 + Math.sin(seconds * 4.7 + phase) * 0.2;
    const bend = height * (push * 0.34 + (0.05 + Math.abs(push) * 0.22) * gust);
    const y = groundAt(x) + 2;
    if (warm) {
      const top = y - height * 0.78;
      const lean = (up) => x + bend * up;
      context.moveTo(x - height * 0.05, y);
      context.lineTo(lean(0.7) - 0.4, top);
      context.lineTo(lean(0.7) + 0.4, top);
      context.lineTo(x + height * 0.05, y);
      // Clumps of leaves in a dome, the top ones swinging the most.
      for (const [side, up, r] of [[-0.34, 0.6, 0.15], [0.35, 0.62, 0.15], [-0.15, 0.76, 0.19], [0.17, 0.78, 0.18], [0, 0.63, 0.2]]) {
        const cx = lean(up) + side * height;
        context.moveTo(cx + r * height, y - up * height);
        context.arc(cx, y - up * height, r * height, 0, Math.PI * 2);
      }
      continue;
    }
    const half = height * 0.23;
    const at = (side, up) => context.lineTo(x + bend * up ** 1.5 + side * half, y - height * up);
    context.moveTo(x - half, y - height * 0.12);
    at(-0.42, 0.42);
    at(-0.78, 0.4);
    at(-0.26, 0.7);
    at(-0.5, 0.68);
    at(0, 1);
    at(0.5, 0.68);
    at(0.26, 0.7);
    at(0.78, 0.4);
    at(0.42, 0.42);
    at(1, 0.12);
    context.closePath();
  }
}
