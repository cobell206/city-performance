// Court paths sampled at one-pixel intervals so dots travel at a steady speed.
const CURVE_STEPS = 180;
const NORMAL_RADIUS = 2;
export const clamp = (time) => Math.max(0, Math.min(1, time));
export const mix = (start, end, fraction) => start + (end - start) * fraction;

function addNormals(points) {
  const last = points.length - 1;
  for (let i = 0; i <= last; i++) {
    const before = points[Math.max(0, i - NORMAL_RADIUS)];
    const after = points[Math.min(last, i + NORMAL_RADIUS)];
    const dx = after[0] - before[0];
    const dy = after[1] - before[1];
    const length = Math.hypot(dx, dy) || 1;
    points[i].push(-dy / length, dx / length);
  }
}

function position(points, time, offset) {
  const last = points.length - 1;
  const index = clamp(time) * last;
  const i = Math.min(last - 1, Math.floor(index));
  const start = points[i];
  const end = points[i + 1];
  const fraction = index - i;
  return [
    mix(start[0], end[0], fraction) + offset * mix(start[2], end[2], fraction),
    mix(start[1], end[1], fraction) + offset * mix(start[3], end[3], fraction),
  ];
}

function route(start, ...pieces) {
  const path = new Path2D();
  const points = [start];
  let [x, y] = start;
  let total = 0;
  let next = 1;
  path.moveTo(x, y);
  for (const [firstX, firstY, secondX, secondY, endX, endY] of pieces) {
    path.bezierCurveTo(firstX, firstY, secondX, secondY, endX, endY);
    let lastX = x;
    let lastY = y;
    for (let i = 1; i <= CURVE_STEPS; i++) {
      const time = i / CURVE_STEPS;
      const remaining = 1 - time;
      const sampleX =
        remaining * remaining * remaining * x +
        3 * remaining * remaining * time * firstX +
        3 * remaining * time * time * secondX +
        time * time * time * endX;
      const sampleY =
        remaining * remaining * remaining * y +
        3 * remaining * remaining * time * firstY +
        3 * remaining * time * time * secondY +
        time * time * time * endY;
      const length = Math.hypot(sampleX - lastX, sampleY - lastY);
      while (next <= total + length) {
        const fraction = (next - total) / length;
        points.push([mix(lastX, sampleX, fraction), mix(lastY, sampleY, fraction)]);
        next++;
      }
      total += length;
      lastX = sampleX;
      lastY = sampleY;
    }
    x = endX;
    y = endY;
  }
  points.push([x, y]);
  addNormals(points);
  return { path, total, at: (time, offset = 0) => position(points, time, offset) };
}

function heldGrid(columns, right, center, step) {
  return (k, count) => [
    right - (k % columns) * step,
    center + (Math.floor(k / columns) - (Math.ceil(count / columns) - 1) / 2) * step,
  ];
}

function desktop(width, height) {
  const HELD_Y = 36;
  const HELD_COLUMNS = 11;
  const y = 138;
  const foot = height - 24;
  const radius = Math.min(3.95, 2.08 + width * 0.00155);
  const courtWidth = Math.min(210, width * 0.19);
  const court = {
    x: width * 0.237,
    y: y + 13,
    width: courtWidth,
    height: Math.min(124, courtWidth * 0.4 + 50),
  };
  const grid = heldGrid(HELD_COLUMNS, width * 0.514, HELD_Y, radius * 2.14);
  const start = [width * 0.345, y];
  const fork = [width * 0.687, y];
  const right = width * 0.915;
  const left = width * 0.085;
  const destination = [grid(HELD_COLUMNS - 1, HELD_COLUMNS)[0], HELD_Y];
  const track = {
    in: route([-6, y], [0.12 * width, y, 0.17 * width, y, ...start]),
    held: route(start, [0.401 * width, y, 0.393 * width, HELD_Y, ...destination]),
    other: route(start, [0.411 * width, y, 0.407 * width, 84, 0.514 * width, 84]),
    released: route(start, [width * 0.46, y, width * 0.6, y, ...fork]),
    out: route(fork, [width * 0.815, y, width * 0.895, y - 4, width + 8, y + 2]),
    back: route(
      fork,
      [width * 0.818, y, right, y + 16, right, y + 70],
      [right, foot - 14, 0.755 * width, foot, 0.512 * width, foot],
      [0.3 * width, foot, left, foot - 22, left, y + 92],
      [left, y + 50, 0.145 * width, y + 38, 0.238 * width, y + 38],
    ),
  };
  return {
    court,
    grid,
    track,
    radius,
    rate: Math.round(width / 23),
    intake: 2.08,
    releaseTime: 1.67,
    returnTime: 7.5,
    holdTime: 1.19,
    endTime: 0.98,
    exitTime: 1.62,
  };
}

function mobile(width, height) {
  const HELD_Y = 258;
  const HELD_COLUMNS = 9;
  const x = 0.38 * width;
  const radius = Math.min(3.25, width / 116);
  const court = { x: x + 16, y: 136, width: 112, height: 78 };
  const step = Math.min(radius * 2.18, width * 0.028);
  const grid = heldGrid(HELD_COLUMNS, 0.232 * width, HELD_Y, step);
  const start = [x, 185];
  const fork = [x, 417];
  const track = {
    in: route([x + 13, -6], [x + 13, 55, x, 79, ...start]),
    held: route(start, [x, 234, 0.3 * width, HELD_Y, 0.238 * width, HELD_Y]),
    other: route(start, [x, HELD_Y, 0.295 * width, 268, 0.295 * width, 347]),
    released: route(start, [x, 245, x, 337, ...fork]),
    out: route(fork, [x, 461, x + 4, 512, x, height + 6]),
    back: route(
      fork,
      [x, 486, 0.45 * width, 513, 0.654 * width, 513],
      [0.94 * width, 513, 0.947 * width, 425, 0.947 * width, 315],
      [0.947 * width, 209, 0.947 * width, 48, 0.64 * width, 48],
      [0.49 * width, 48, x + 40, 61, x + 40, 130],
    ),
  };
  return {
    court,
    grid,
    track,
    radius,
    rate: 21,
    intake: 2,
    releaseTime: 2,
    returnTime: 7,
    holdTime: 1.14,
    endTime: 1.2,
    exitTime: 1.44,
  };
}

export function routes(width, height, phone) {
  return phone ? mobile(width, height) : desktop(width, height);
}
