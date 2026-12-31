// Gusts you can see: thin lines that run with the wind, ride over the ridges,
// loop the loop now and then, and curl up when they run out of breath.

const STEP = 5;
const TAU = Math.PI * 2;

function gustPath({ x, y, direction, length, loops, curl }) {
  const points = [];
  const steps = Math.round(length / STEP);
  const wave = { size: 0.1 + Math.random() * 0.13, pace: 0.006 + Math.random() * 0.006, phase: Math.random() * TAU };
  const turns = Array.from({ length: loops }, (_, i) => ({
    at: length * (0.3 + (i + Math.random() * 0.6) * 0.3),
    size: TAU * (15 + Math.random() * 20),
    way: Math.random() < 0.75 ? -1 : 1,
  }));
  const tail = curl ? 210 : 0;
  const way = Math.random() < 0.75 ? -1 : 1;
  let turned = 0;
  for (let i = 0; i <= steps; i++) {
    const along = i * STEP;
    points.push([x, y]);
    for (const turn of turns) {
      const u = (along - turn.at) / turn.size;
      // Eases in and out of a full circle, so loops have no corners.
      if (u >= 0 && u < 1) turned += turn.way * (TAU / turn.size) * (1 - Math.cos(u * TAU)) * STEP;
    }
    const left = length - along;
    if (left < tail) turned += way * ((1 - left / tail) ** 1.6 / 9) * STEP;
    const heading = wave.size * Math.sin(along * wave.pace + wave.phase) + turned;
    x += direction * Math.cos(heading) * STEP;
    y += Math.sin(heading) * STEP;
  }
  return points;
}

export function createWind() {
  const gusts = [];
  let wait = 0;

  return {
    advance(dt, { flow, haste, width, horizon, text, small, layers, crest }) {
      const strength = Math.abs(flow);
      for (let i = gusts.length - 1; i >= 0; i--) {
        const gust = gusts[i];
        gust.head += (gust.speed * dt * Math.min(haste, 2)) / STEP;
        if (gust.head - gust.trail > gust.points.length) gusts.splice(i, 1);
      }
      wait -= dt * Math.min(haste, 2);
      const most = Math.min(small ? 6 : 13, 1 + strength / (small ? 6 : 3));
      if (wait > 0 || gusts.length >= most) return;
      // Gusts cross faster in a strong wind, so more have to start to keep up.
      wait = (0.12 + Math.random() * 0.5) * Math.min(1.4, 18 / (8 + strength));

      const direction = Math.sign(flow) || 1;
      const layer = Math.random() < 0.45 ? -1 : Math.floor(Math.random() * layers);
      const length = (small ? 420 : 760) + Math.random() * (small ? 260 : 620);
      const x = direction > 0 ? -60 + Math.random() * width * 0.65 : width + 60 - Math.random() * width * 0.65;
      // On a phone the words fill the sky, so gusts stay in the gap below them.
      const highest = small ? Math.min(text, horizon - 60) : 70;
      const y = layer < 0 ? highest + Math.random() * (horizon - 20 - highest) : crest(layer, x) - 6 - Math.random() * 30;
      const points = gustPath({ x, y, direction, length, loops: Math.random() < 0.5 ? 1 : 0, curl: Math.random() < 0.6 });
      if (layer >= 0) {
        // Lifts it over the hill in front of it.
        const from = crest(layer, x);
        for (const point of points) point[1] += (crest(layer, point[0]) - from) * 0.85;
      }
      gusts.push({
        points,
        behindText: layer < 0 && !small && y < text,
        layer,
        head: 0,
        trail: (small ? 44 : 62) + Math.random() * 40,
        speed: 130 + strength * 8 + Math.random() * 90,
        width: 1 + Math.random() * 1.1,
        alpha: 0.38 + Math.random() * 0.34,
      });
    },

    // Each one is a filled shape, thin at both ends like a brush stroke.
    draw(context, layer, screen) {
      // Fades where the words are, so it never makes them harder to read.
      const faded = context.createLinearGradient(screen * 0.46, 0, screen * 0.6, 0);
      faded.addColorStop(0, 'rgb(234 244 255 / 0.22)');
      faded.addColorStop(1, 'rgb(234 244 255 / 1)');
      for (const { layer: own, points, head, trail, width, alpha, behindText } of gusts) {
        if (own !== layer) continue;
        const from = Math.max(0, Math.ceil(head - trail));
        const to = Math.min(points.length - 1, Math.floor(head));
        if (to - from < 3) continue;
        const sides = [[], []];
        for (let j = from; j <= to; j++) {
          const [x, y] = points[j];
          const [ax, ay] = points[Math.max(0, j - 1)];
          const [bx, by] = points[Math.min(points.length - 1, j + 1)];
          const reach = Math.hypot(bx - ax, by - ay) || 1;
          // Fat a little behind the front, then a long thin tail.
          const u = (j - (head - trail)) / trail;
          const half = 0.2 + width * Math.sin(Math.PI * Math.min(1, Math.max(0, u)) ** 1.7);
          const [nx, ny] = [(-(by - ay) / reach) * half, ((bx - ax) / reach) * half];
          sides[0].push([x + nx, y + ny]);
          sides[1].push([x - nx, y - ny]);
        }
        context.fillStyle = behindText ? faded : '#eaf4ff';
        context.globalAlpha = alpha;
        context.beginPath();
        for (const [x, y] of sides[0]) context.lineTo(x, y);
        for (const [x, y] of sides[1].reverse()) context.lineTo(x, y);
        context.fill();
      }
      context.globalAlpha = 1;
    },
  };
}
