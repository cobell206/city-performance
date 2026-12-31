export function barHeight(desktopHeight = 236) {
  if (innerWidth > 1080) return desktopHeight;
  if (innerWidth > 640) return 100;
  return 72;
}

export const EDGE = 8;

export function fitCard(value, limit) {
  return Math.max(EDGE, Math.min(limit - EDGE, value));
}
