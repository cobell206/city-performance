// What this browser can draw.

// Why this browser can't draw the map, or empty when it can. Checked once, when first asked.
let support;
export function whyNoMap() {
  support ??= (() => {
    try {
      const context = document.createElement('canvas').getContext('webgl2');
      context?.getExtension('WEBGL_lose_context')?.loseContext();
      if (context) return '';
    } catch {
      // Treated as no 3D.
    }
    return 'This browser can’t draw in 3D.';
  })();
  return support;
}
