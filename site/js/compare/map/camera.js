// An orbiting camera that keeps the whole map in view at zoom 1, whatever the angle or the shape of the card.
import { PerspectiveCamera, Vector3 } from '../../../vendor/three.js';

const HOME = { azimuth: -1.34, tilt: 0.85, zoom: 1, x: 0, y: 0 };
const MIN_TILT = 0.3;
const MAX_TILT = 1.35;
const MAX_ZOOM = 6;
const REACH = { x: 20, y: 12 };
// Share of the card the map may fill, leaving room for the labels above the towers.
const FILL = { x: 0.95, top: 0.8, bottom: 0.93 };

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export function createOrbit() {
  const camera = new PerspectiveCamera(16, 1, 1, 2000);
  camera.up.set(0, 0, 1);
  const view = { ...HOME };
  const point = new Vector3();

  function place(distance, x, y) {
    const flat = Math.cos(view.tilt) * distance;
    camera.position.set(
      x + Math.cos(view.azimuth) * flat,
      y + Math.sin(view.azimuth) * flat,
      Math.sin(view.tilt) * distance,
    );
    camera.lookAt(x, y, 0);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
  }

  function extent(points) {
    const box = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
    for (const [x, y, z] of points) {
      point.set(x, y, z).project(camera);
      box.left = Math.min(box.left, point.x);
      box.right = Math.max(box.right, point.x);
      box.bottom = Math.min(box.bottom, point.y);
      box.top = Math.max(box.top, point.y);
    }
    return box;
  }

  // Each pass scales the distance by how far the map over- or underfills the card.
  function fit(points, aspect) {
    camera.aspect = aspect;
    let distance = 150;
    let box;
    for (let pass = 0; pass < 5; pass++) {
      place(distance, 0, 0);
      box = extent(points);
      const scale = Math.max(
        (box.right - box.left) / (2 * FILL.x),
        (box.top - box.bottom) / (FILL.top + FILL.bottom),
      );
      distance *= scale;
    }
    place(distance, 0, 0);
    box = extent(points);
    const shiftX = (box.left + box.right) / 2;
    const shiftY = (box.top + box.bottom) / 2 - (FILL.top - FILL.bottom) / 2;
    // The offset that centers the map fades out as the visitor zooms in.
    const fade = 1 / view.zoom;
    place(distance / view.zoom, view.x, view.y);
    camera.projectionMatrix.elements[8] += shiftX * fade;
    camera.projectionMatrix.elements[9] += shiftY * fade;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  // The point on the ground under a position given in the camera's -1 to 1 coordinates.
  function ground(x, y) {
    point.set(x, y, 0.5).unproject(camera).sub(camera.position);
    const steps = -camera.position.z / point.z;
    return steps > 0
      ? [camera.position.x + point.x * steps, camera.position.y + point.y * steps]
      : [view.x, view.y];
  }

  function keepInReach() {
    const reach = Math.min(1, view.zoom - 1);
    view.x = clamp(view.x, -REACH.x * reach, REACH.x * reach);
    view.y = clamp(view.y, -REACH.y * reach, REACH.y * reach);
  }

  function glide(target) {
    const from = { ...view };
    return (progress) => {
      for (const key of Object.keys(target))
        view[key] = from[key] + (target[key] - from[key]) * progress;
      keepInReach();
    };
  }

  return {
    camera,
    fit,
    get zoom() {
      return view.zoom;
    },
    get moved() {
      return Object.keys(HOME).some((key) => Math.abs(view[key] - HOME[key]) > 1e-3);
    },
    turn(azimuth, tilt) {
      view.azimuth += azimuth;
      view.tilt = clamp(view.tilt + tilt, MIN_TILT, MAX_TILT);
    },
    pan(from, to) {
      const [startX, startY] = ground(...from);
      const [endX, endY] = ground(...to);
      view.x += startX - endX;
      view.y += startY - endY;
      keepInReach();
    },
    // Zooms about a place on the map, which stays where it is on the screen.
    zoomBy(factor, [x, y]) {
      const before = view.zoom;
      view.zoom = clamp(before * factor, 1, MAX_ZOOM);
      const share = 1 - before / view.zoom;
      view.x += (x - view.x) * share;
      view.y += (y - view.y) * share;
      keepInReach();
    },
    ground,
    // Both return a function that moves the view there as progress goes from 0 to 1.
    reset() {
      // Take the short way round after several turns.
      const turns = Math.round((view.azimuth - HOME.azimuth) / (2 * Math.PI));
      view.azimuth -= turns * 2 * Math.PI;
      return glide(HOME);
    },
    zoomTo(factor, [x, y]) {
      return glide({ zoom: clamp(view.zoom * factor, 1, MAX_ZOOM), x, y });
    },
  };
}

// The slab has two rims. Include the far corners of each roof even at a low tilt.
export function mapBounds(map) {
  const points = [map.outline, ...map.islands].flatMap((ring) =>
    ring.flatMap(([x, y]) => [
      [x, y, 0],
      [x, y, -0.96],
    ]),
  );
  const roofs = [];
  const half = map.tower / 2;
  for (const [id, [x, y]] of Object.entries(map.cities)) {
    for (const dx of [-half, half]) {
      for (const dy of [-half, half]) {
        const corner = [x + dx, y + dy, 0];
        points.push(corner);
        roofs.push([id, corner]);
      }
    }
  }
  return (heights) => {
    for (const [id, corner] of roofs) corner[2] = heights[id];
    return points;
  };
}

// Intersect the pointer ray with the actual boxes. A thin visible edge still picks
// its own city even when the center is behind a taller neighbor.
export function pickTower(camera, map, heights, ids, x, y) {
  const origin = camera.position;
  const ray = new Vector3(x, y, 0.5).unproject(camera).sub(origin);
  const half = map.tower / 2;
  let closest = Infinity;
  let hit;
  for (const id of ids) {
    const [a, b] = map.cities[id];
    const left = (a - half - origin.x) / ray.x;
    const right = (a + half - origin.x) / ray.x;
    const front = (b - half - origin.y) / ray.y;
    const back = (b + half - origin.y) / ray.y;
    const roof = (heights[id] - origin.z) / ray.z;
    const foot = -origin.z / ray.z;
    const enter = Math.max(Math.min(left, right), Math.min(front, back), Math.min(roof, foot), 0);
    const leave = Math.min(Math.max(left, right), Math.max(front, back), Math.max(roof, foot));
    if (enter <= leave && enter < closest) {
      closest = enter;
      hit = id;
    }
  }
  return hit;
}
