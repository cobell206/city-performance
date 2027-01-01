// The model map: a slab in the shape of the lower 48 states with a tower of stacked bands for each city.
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
import { createOrbit } from './camera.js';

const MAX_BANDS = 8;
const TOWER = 0.8;
const PLATE = 1.25;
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
  const materials = {};
  for (const [name, top, depth] of LAYERS) {
    materials[name] = new MeshLambertMaterial();
    for (const points of [map.outline, ...map.islands]) {
      const geometry = new ExtrudeGeometry(outlineShape(points), { depth, bevelEnabled: false });
      const layer = new Mesh(geometry, materials[name]);
      layer.position.z = top - depth;
      layer.receiveShadow = true;
      scene.add(layer);
    }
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
  plate.scale.set(PLATE, PLATE, 0.045);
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
  const edge = map.outline.map(([x, y]) => [x, y, -0.96]);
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
          const width = height > 0 ? TOWER : 0;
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
        ghost.scale.set(TOWER * 1.03, TOWER * 1.03, Math.max(heights[selected] - 0.03, 1e-4));
      }
      renderer.shadowMap.needsUpdate = true;
    },

    resize(width, height) {
      size = [width, height];
      renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXELS));
      renderer.setSize(width, height, false);
    },

    render() {
      const tops = ids.map((id) => [...map.cities[id], heights[id]]);
      orbit.fit([...edge, ...tops], size[0] / size[1]);
      renderer.render(scene, orbit.camera);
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
      const near = at(0);
      point.set(x + TOWER / 2, y, 0).project(orbit.camera);
      const halfWidth = Math.abs(((point.x + 1) / 2) * size[0] - near[0]) * 1.2;
      const distance = Math.hypot(orbit.camera.position.x - x, orbit.camera.position.y - y);
      return { foot, top, halfWidth, distance };
    },
  };
}
