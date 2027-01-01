// A single horizontal turn reveals towers behind their neighbors.
export const ZOOM_STEP = 1.5;
export const ARROW_TURNS = {
  ArrowLeft: [-0.35, 0],
  ArrowRight: [0.35, 0],
  ArrowUp: [0, 0.09],
  ArrowDown: [0, -0.09],
};

// On a phone the controls sit below the canvas. Use the closer clear strip
// above the roofs or below the feet, leaving a gap for the tower corners.
export function phoneLabel({ top, foot }, towers, width, height, labelWidth, labelHeight) {
  const gap = 8;
  const half = labelWidth / 2 + 6;
  const above = Math.min(...towers.map((tower) => tower.top[1])) - gap;
  const below = Math.max(...towers.map((tower) => tower.foot[1])) + gap;
  const under =
    below + labelHeight + 2 <= height &&
    (above < labelHeight + 2 || below - foot[1] < top[1] - above);
  const [tipX, tipY] = under ? foot : top;
  const x = Math.max(half, Math.min(width - half, tipX));
  const edge = under ? below : Math.max(labelHeight + 2, above);
  return {
    x,
    bottom: under ? edge + labelHeight : edge,
    under,
    shift: tipX - x,
    stem: Math.max(0, Math.abs(tipY - edge) - gap),
  };
}
