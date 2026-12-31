// Dots follow the case counts through arraignment, release and rearrest.
import { clamp, mix } from './routes.js';

const LANES = 5;
const MIDDLE_LANE = 2;
const MIN_OPACITY = 0.003;
const GLOW_LAYERS = 6;
const GUIDE_PADDING = 50;
const LANE_GAP = 2.42;
const JITTER_SEED = 73215;
const HELD_SCALE = 0.92;
const HELD_OPACITY = 0.93;
const RETURN_WAVE = 0.028;

function ease(time) {
  const fraction = clamp(time);
  return fraction * fraction * (3 - 2 * fraction);
}

function random(seed) {
  seed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  seed = Math.imul(seed ^ (seed >>> 15), 0x846ca68b);
  return ((seed ^ (seed >>> 16)) >>> 0) / 4294967296;
}

// Rounding cumulative counts at each fork sends each dot down exactly one route.
const released = (index, counts) =>
  counts.arraigned ? Math.round((index * counts.released) / counts.arraigned) : 0;
const held = (index, counts) =>
  Math.round(
    ((index - released(index, counts)) * counts.held) /
      Math.max(1, counts.arraigned - counts.released),
  );
const rearrested = (index, counts) =>
  Math.round((index * counts.rearrested) / Math.max(1, counts.released));

const arrival = (time) => time + 0.055 * Math.sin(2 * Math.PI * time);
const spread = (time) => 1 + 0.58 * (1 - ease(time * 3));
const returnSpread = (progress) =>
  1 + 0.32 * Math.sin(Math.PI * progress) ** 2 - 0.45 * ease((progress - 0.85) / 0.15);

export function bed(context, mute, curve, width, opacity = 1) {
  context.lineCap = 'round';
  for (let k = 1; k <= GLOW_LAYERS; k++) {
    context.strokeStyle = mute;
    context.globalAlpha = opacity * 0.013;
    context.lineWidth = width * (0.55 + 0.12 * k);
    context.stroke(curve.path);
    context.globalAlpha = 1;
  }
}

function guide({ context, track, intake, releaseTime, returnTime, radius, mute }, time) {
  const curve = track.back;
  const lead = clamp((time - intake - releaseTime) / returnTime);
  if (!lead) return;
  context.save();
  context.lineCap = 'round';
  if (lead < 1)
    context.setLineDash([
      curve.total * (lead - RETURN_WAVE * Math.sin(2 * Math.PI * lead)),
      curve.total + GUIDE_PADDING,
    ]);
  bed(context, mute, curve, radius * 7);
  context.restore();
}

function disc(context, x, y, dotRadius, color, alpha) {
  context.globalAlpha = alpha;
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, dotRadius, 0, 2 * Math.PI);
  context.fill();
}

function moving(context, path, time, offset, dotRadius, color, alpha, trail) {
  if (alpha < MIN_OPACITY) return;
  const [x, y] = path.at(time, offset);
  if (trail > 0) {
    const step = trail / path.total;
    const [tailX, tailY] = path.at(time - step, offset);
    const [midX, midY] = path.at(time - step * 0.48, offset);
    context.lineCap = 'round';
    context.strokeStyle = color;
    context.beginPath();
    context.moveTo(tailX, tailY);
    context.quadraticCurveTo(midX, midY, x, y);
    context.lineWidth = dotRadius * 1.26;
    context.globalAlpha = alpha * 0.09;
    context.stroke();
    context.beginPath();
    context.moveTo(midX, midY);
    context.lineTo(x, y);
    context.lineWidth = dotRadius * 1.69;
    context.globalAlpha = alpha * 0.16;
    context.stroke();
  }
  disc(context, x, y, dotRadius, color, alpha);
}

function detained({ context, grid, track, holdTime, radius }, dot, position, heldSlots) {
  const { after, lane, dotRadius, color } = dot;
  const time = after / holdTime;
  if (time >= 1 || !heldSlots) return;
  const [x, y] = grid((position - 1) % heldSlots, heldSlots);
  const progress = time * (1.44 - 0.44 * time);
  const settle = ease((time - 0.5) * 2);
  const [startX, startY] = track.held.at(progress, lane * (1 - 0.75 * progress));
  const fade = position <= heldSlots ? 1 : 1 - ease((time - 0.7) / 0.23);
  disc(
    context,
    mix(startX, x, settle),
    mix(startY, y, settle),
    mix(dotRadius, radius * HELD_SCALE, time),
    color,
    HELD_OPACITY * fade,
  );
}

function returning(
  { context, track, returnTime, radius },
  dot,
  sinceRelease,
  releaseLane,
  returnIndex,
) {
  const { jitter, variation, direction, dotRadius, color } = dot;
  const time = sinceRelease / returnTime;
  if (time >= 1) return;
  const progress =
    time - RETURN_WAVE * Math.sin(time * 2 * Math.PI) + jitter * 0.004 * Math.sin(time * Math.PI);
  const side = direction * ((returnIndex % 2 ? -1.55 : 1.55) + jitter * 0.75) * radius;
  const offset =
    mix(releaseLane, side, ease(time * 10)) * returnSpread(progress) +
    radius * (variation - 0.5) * Math.sin(4 * Math.PI * progress);
  const fade = 1 - ease((progress - 0.955) / 0.045);
  moving(
    context,
    track.back,
    progress,
    offset,
    dotRadius * 1.09,
    color,
    fade * (0.87 + 0.13 * variation),
    dotRadius * (4.6 + 3.1 * Math.sin(time * Math.PI)),
  );
}

function releasedDot(scene, dot, releaseIndex, counts) {
  const { context, track, radius, releaseTime, exitTime, phone } = scene;
  const { after, lane, jitter, variation, dotRadius, color, alpha } = dot;
  const releaseLane = lane * 0.91;
  const sinceRelease = after - releaseTime;
  if (sinceRelease < 0) {
    const time = after / releaseTime;
    moving(
      context,
      track.released,
      time + jitter * 0.011 * Math.sin(time * Math.PI),
      mix(lane, releaseLane, ease(time * 3)) +
        radius * (variation - 0.5) * Math.sin(2 * Math.PI * time),
      dotRadius,
      color,
      alpha,
      dotRadius * 3.1,
    );
    return;
  }
  if (rearrested(releaseIndex, counts) === rearrested(releaseIndex - 1, counts)) {
    const time = sinceRelease / exitTime;
    if (time < 1)
      moving(
        context,
        track.out,
        time + jitter * 0.036 * Math.sin(Math.PI * time),
        releaseLane * (1 + time * (phone ? 0.8 : 1.12)),
        dotRadius,
        color,
        alpha * (1 - ease((time - 0.08) / 0.92)),
        dotRadius * 3.5,
      );
    return;
  }
  returning(scene, dot, sinceRelease, releaseLane, rearrested(releaseIndex, counts));
}

function drawDot(scene, index, age, counts, heldSlots) {
  const { context, track, intake, radius, phone, blue: color, endTime } = scene;
  const after = age - intake;
  const variation = random(index);
  const jitter = random(index + JITTER_SEED) - 0.5;
  const dotRadius = radius * (0.92 + 0.16 * variation);
  // Five lanes, visited out of order so neighbors in time are not side by side.
  const direction = phone ? -1 : 1;
  const lane =
    direction * (((index * 2) % LANES) - MIDDLE_LANE + jitter * 0.36) * radius * LANE_GAP;
  const alpha = 0.82 + variation * 0.18;
  if (after < 0) {
    const time = age / intake;
    const progress = arrival(time) + jitter * 0.008 * Math.sin(time * Math.PI);
    moving(
      context,
      track.in,
      progress,
      lane * spread(progress) + radius * (variation - 0.5) * Math.sin(2 * Math.PI * progress),
      dotRadius,
      color,
      alpha * ease(time * 9),
      dotRadius * 2.8,
    );
    return;
  }
  const releaseIndex = released(index, counts);
  if (releaseIndex === released(index - 1, counts)) {
    const position = held(index, counts);
    if (position !== held(index - 1, counts)) {
      detained(scene, { after, lane, dotRadius, color }, position, heldSlots);
      return;
    }
    const time = after / endTime;
    if (time < 1)
      moving(
        context,
        track.other,
        time,
        lane * (1 - 0.72 * time),
        dotRadius,
        color,
        alpha * (1 - ease((time - 0.35) / 0.65)),
        dotRadius * 2,
      );
    return;
  }
  releasedDot(
    scene,
    { after, lane, jitter, variation, dotRadius, color, alpha, direction },
    releaseIndex,
    counts,
  );
}

export function drawStream(scene, time, counts, heldSlots) {
  const {
    context,
    rate,
    intake,
    holdTime,
    endTime,
    releaseTime,
    returnTime,
    exitTime,
    grid,
    radius,
    blue,
  } = scene;
  guide(scene, time);
  const passed = (delay) => (rate ? Math.max(0, Math.floor((time - delay) * rate + 1e-7)) : 0);
  const settled = Math.min(held(passed(intake + holdTime), counts), heldSlots);
  for (let k = 0; k < settled; k++) {
    const [x, y] = grid(k, heldSlots);
    disc(context, x, y, radius * HELD_SCALE, blue, HELD_OPACITY);
  }
  const lifetime =
    intake + Math.max(holdTime, endTime, releaseTime + Math.max(returnTime, exitTime));
  const first = passed(lifetime) + 1;
  const last = passed(0);
  for (let index = first; index <= last; index++) {
    drawDot(scene, index, time - index / rate, counts, heldSlots);
  }
  context.globalAlpha = 1;
}
