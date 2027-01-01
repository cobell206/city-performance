// The model map: land slabs with a tower of stacked bands for each city.
import {
  BoxGeometry,
  Color,
  GreaterDepth,
  DirectionalLight,
  ExtrudeGeometry,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PCFShadowMap,
  Scene,
  Shape,
  Vector3,
  WebGLRenderer,
} from '../../../vendor/three.js';
import { createOrbit, mapBounds, pickTower } from './camera.js';

const MAX_BANDS = 8;
const FLAT = 0.05;
const MAX_PIXELS = 2;
// Top, middle and bottom layers of the slab: top edge and thickness.
const LAYERS = [
  ['top', 0, 0.3],
  ['stripe', -0.3, 0.16],
  ['base', -0.46, 0.5],
];

function outlineShape(points) {
  const shape = new Shape();
  points.forEach(([x, y], index) => (index ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  return shape;
}

function buildSlab(scene, map) {
  const shapes = [map.outline, ...map.islands].map(outlineShape);
  const materials = {};
  for (const [name, top, depth] of LAYERS) {
    materials[name] = new MeshLambertMaterial();
    const geometry = new ExtrudeGeometry(shapes, { depth, bevelEnabled: false });
    const layer = new Mesh(geometry, materials[name]);
    layer.position.z = top - depth;
    layer.receiveShadow = true;
    scene.add(layer);
  }
  return materials;
}

function addLights(scene) {
  const sun = new DirectionalLight('#fff', 1.9);
  sun.position.set(-30, -34, 62);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.radius = 2.5;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, {
    left: -27,
    right: 27,
    top: 22,
    bottom: -22,
    near: 20,
    far: 140,
  });
  const sky = new HemisphereLight('#fff', '#c9ccd2', 1.75);
  sky.position.set(0, 0, 1);
  scene.add(sun, sky);
}

// Returns null when the browser can't draw in 3D.
export function createScene(map) {
  map.tower ??= 0.55;
  const canvas = document.createElement('canvas');
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch {
    return null;
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new Scene();
  const slab = buildSlab(scene, map);
  addLights(scene);
  const ids = Object.keys(map.cities);
  const box = new BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
  const bands = new InstancedMesh(box, new MeshLambertMaterial(), ids.length * MAX_BANDS);
  bands.castShadow = bands.receiveShadow = true;
  bands.frustumCulled = false;
  const plate = new Mesh(box, new MeshLambertMaterial());
  plate.receiveShadow = true;
  plate.scale.set(map.tower + 0.1, map.tower + 0.1, 0.045);
  // The selected tower shows faintly through any tower in front of it.
  const ghost = new Mesh(
    box,
    new MeshBasicMaterial({
      transparent: true,
      opacity: 0.5,
      depthFunc: GreaterDepth,
      depthWrite: false,
    }),
  );
  ghost.renderOrder = 1;
  scene.add(bands, plate, ghost);

  const orbit = createOrbit();
  const bounds = mapBounds(map);
  const heights = Object.fromEntries(ids.map((id) => [id, 0]));
  const matrix = new Matrix4();
  const point = new Vector3();
  let size = [1, 1];

  return {
    canvas,
    orbit,
    heights,

    paint(colors) {
      for (const [name] of LAYERS) slab[name].color.set(colors[name]);
      plate.material.color.set(colors.plate);
      ghost.material.color.set(colors.plate);
    },

    // towers: { id: [[height, color], ...] }, lowest band first
    build(towers, selected) {
      const color = new Color();
      ids.forEach((id, city) => {
        const [x, y] = map.cities[id];
        let z = 0;
        for (let band = 0; band < MAX_BANDS; band++) {
          const [height, paint] = towers[id]?.[band] ?? [0, '#000'];
          const width = height > 0 ? map.tower : 0;
          matrix.makeScale(width, width, Math.max(height, 1e-4)).setPosition(x, y, z);
          const index = city * MAX_BANDS + band;
          bands.setMatrixAt(index, matrix);
          bands.setColorAt(index, color.set(paint));
          z += height;
        }
        heights[id] = z;
      });
      bands.instanceMatrix.needsUpdate = true;
      bands.instanceColor.needsUpdate = true;
      plate.visible = Boolean(towers[selected]);
      ghost.visible = plate.visible;
      if (plate.visible) {
        plate.position.set(...map.cities[selected], 0);
        // Slightly larger than the tower, so the tower never counts as being in front of it.
        ghost.position.set(...map.cities[selected], 0.05);
        ghost.scale.set(
          map.tower * 1.03,
          map.tower * 1.03,
          Math.max(heights[selected] - 0.03, 1e-4),
        );
      }
      renderer.shadowMap.needsUpdate = true;
    },

    resize(width, height) {
      size = [width, height];
      renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXELS));
      renderer.setSize(width, height, false);
    },

    render() {
      orbit.fit(bounds(heights), size[0] / size[1]);
      renderer.render(scene, orbit.camera);
    },

    pick(ids, x, y) {
      return pickTower(
        orbit.camera,
        map,
        heights,
        ids,
        (2 * x) / size[0] - 1,
        1 - (2 * y) / size[1],
      );
    },

    // Where a tower's foot and top are on the canvas, in CSS pixels, and how far away it is.
    locate(id) {
      const [x, y] = map.cities[id];
      const at = (z) => {
        point.set(x, y, z).project(orbit.camera);
        return [((point.x + 1) / 2) * size[0], ((1 - point.y) / 2) * size[1]];
      };
      const foot = at(0);
      const top = at(Math.max(heights[id], FLAT));
      const half = map.tower / 2;
      const halfWidth = Math.max(
        ...[-half, half].map((dy) => {
          point.set(x + half, y + dy, 0).project(orbit.camera);
          return Math.abs(((point.x + 1) / 2) * size[0] - foot[0]);
        }),
      );
      const distance = Math.hypot(orbit.camera.position.x - x, orbit.camera.position.y - y);
      return { foot, top, halfWidth, distance };
    },
  };
}
