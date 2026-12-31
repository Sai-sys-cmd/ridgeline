// Runs all the small pictures under the mountains from one clock, and only
// draws the ones you can see.

const ENTRANCE = 1.6;

export function createStage() {
  const pictures = new Map();
  let moving = true;
  let frame = 0;
  let previous = 0;

  function paint(picture, dt) {
    const { canvas, context, width, height, draw } = picture;
    if (!width || !picture.draw) return;
    const sharpness = Math.min(devicePixelRatio || 1, 2);
    const [w, h] = [Math.round(width * sharpness), Math.round(height * sharpness)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    context.setTransform(sharpness, 0, 0, sharpness, 0, 0);
    context.globalAlpha = 1;
    context.lineJoin = 'round';
    // Goes from 0 to 1 when a picture first shows up, so its value can settle in.
    const settle = moving ? 1 - (1 - Math.min(1, picture.age / ENTRANCE)) ** 3 : 1;
    draw(context, { width, height, dt, settle, seconds: moving ? performance.now() / 1000 : 4.2 });
  }

  function tick(now) {
    frame = 0;
    const gap = now - previous;
    if (moving && gap < 11) return schedule();
    previous = now;
    const dt = moving ? Math.min(gap / 1000, 0.05) : 0;
    for (const picture of pictures.values()) {
      if (!picture.visible) continue;
      if (picture.started) picture.age += dt;
      paint(picture, dt);
    }
    if (moving) schedule();
  }

  function schedule() {
    if (frame || document.hidden) return;
    for (const { visible } of pictures.values()) {
      if (!visible) continue;
      frame = requestAnimationFrame(tick);
      return;
    }
  }

  const watcher = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      const picture = pictures.get(target);
      if (!picture) continue;
      picture.visible = isIntersecting;
      picture.started ||= intersectionRatio >= 0.3;
    }
    schedule();
  }, { threshold: [0, 0.3] });

  const sizes = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const picture = pictures.get(target);
      if (!picture) continue;
      [picture.width, picture.height] = [target.clientWidth, target.clientHeight];
      // Resizing wipes a canvas, so fill it again before anyone sees it empty.
      if (picture.visible) paint(picture, 0);
    }
  });

  document.addEventListener('visibilitychange', schedule);

  return {
    add(canvas, draw) {
      pictures.set(canvas, { canvas, context: canvas.getContext('2d'), draw, width: 0, height: 0, age: 0, visible: false, started: false });
      sizes.observe(canvas);
      watcher.observe(canvas);
    },
    remove(canvas) {
      pictures.delete(canvas);
      sizes.unobserve(canvas);
      watcher.unobserve(canvas);
    },
    // Plays the entrance again, for a new city.
    restart(canvas) {
      pictures.get(canvas).age = 0;
    },
    redraw: schedule,
    setMotion(on) {
      moving = on;
      schedule();
    },
  };
}
