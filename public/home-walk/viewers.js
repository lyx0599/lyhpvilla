import * as THREE from 'three';
import { GLTFLoader } from './vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from './vendor/three/examples/jsm/controls/OrbitControls.js';

export function makeRenderer(canvas) {
  const context = canvas.getContext('webgl2', { antialias: true });
  if (!context) throw new Error('WebGL unavailable');

  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

export function observeSize(stage, renderer, camera, render, onResize = () => {}) {
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    onResize();
    render();
  };
  new ResizeObserver(resize).observe(stage);
  resize();
}

const modelLoads = new WeakMap();

async function fetchPart(part, signal) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetch(new URL(part.url, import.meta.url), {
        cache: attempt ? 'reload' : 'default',
        signal,
      });
      if (!response.ok) throw new Error('Model part download failed');
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength !== part.bytes) throw new Error('Model part size mismatch');
      return bytes;
    } catch (error) {
      if (signal.aborted || attempt >= 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
    }
  }
}

async function unpackHouse(house, progress) {
  if (typeof DecompressionStream !== 'function') throw new Error('Gzip unavailable');

  const parts = new Array(house.parts.length);
  const total = house.parts.reduce((sum, part) => sum + part.bytes, 0);
  const controller = new AbortController();
  let next = 0;
  let received = 0;

  async function download() {
    while (next < parts.length && !controller.signal.aborted) {
      const index = next++;
      const bytes = await fetchPart(house.parts[index], controller.signal);
      parts[index] = bytes;
      received += bytes.byteLength;
      progress(`正在下载模型 · ${Math.floor(received * 100 / total)}%`);
    }
  }

  progress('正在下载模型 · 0%');
  try {
    await Promise.all(Array.from({ length: Math.min(4, parts.length) }, download));
  } catch (error) {
    controller.abort();
    throw error;
  }

  progress('正在解压模型');
  const stream = new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'));
  const decoded = await new Response(stream).arrayBuffer();
  if (decoded.byteLength !== house.bytes) throw new Error('Model size mismatch');
  progress('正在打开模型');
  return new GLTFLoader().parseAsync(decoded, '');
}

export async function loadHouse(house, onProgress) {
  if (!modelLoads.has(house)) {
    const state = { message: '', listeners: new Set() };
    state.promise = unpackHouse(house, (message) => {
      state.message = message;
      for (const listener of state.listeners) listener(message);
    });
    modelLoads.set(house, state);
  }

  const state = modelLoads.get(house);
  state.listeners.add(onProgress);
  if (state.message) onProgress(state.message);
  try {
    return (await state.promise).scene.clone(true);
  } finally {
    state.listeners.delete(onProgress);
  }
}

export async function showModel(stage, house, onProgress, festivalLayout) {
  const canvas = stage.querySelector('canvas');
  const renderer = makeRenderer(canvas);
  let model;
  try {
    model = await loadHouse(house, onProgress);
  } catch (error) {
    renderer.dispose();
    throw error;
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe6e1d8);
  scene.add(model, new THREE.HemisphereLight(0xffffff, 0xa1917c, 2.1));
  const key = new THREE.DirectionalLight(0xfff6e8, 2.1);
  key.position.set(-5, 10, 6);
  scene.add(key);

  model.updateMatrixWorld(true);
  const contents = new THREE.Box3();
  const ceilings = new THREE.Box3();
  const livingFloor = new THREE.Box3();
  const size = new THREE.Vector3();
  model.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.visible) return;
    const box = new THREE.Box3().setFromObject(mesh);
    const name = mesh.name.replaceAll('_', ' ');
    if (/^ROOM-1F-005-/.test(name) && box.max.y - box.min.y < 0.05 && Math.abs(box.max.y) < 0.1) {
      livingFloor.union(box);
    }
    if (/viewer.hide|independent ceiling|(^|[\s|])(roof|ceiling)([\s|]|$)|顶板|天花/i.test(name)) {
      ceilings.union(box);
      return;
    }

    box.getSize(size);
    // The exported room sits within a roughly 12 × 9 m footprint.
    const outdoorPlane = size.y < 0.35 && (size.x > 16 || size.z > 13);
    const exterior = /(^|[\s|])(terrain|ground plane|outdoor ground|site ground|backdrop)([\s|]|$)/i;
    if (!outdoorPlane && !exterior.test(name)) contents.union(box);
  });

  if (contents.isEmpty()) contents.setFromObject(model);
  if (!livingFloor.isEmpty() && !ceilings.isEmpty()) {
    contents.copy(livingFloor).expandByScalar(0.24);
    contents.min.y = livingFloor.min.y;
    contents.max.y = ceilings.max.y;
  }
  contents.getSize(size);
  const center = contents.getCenter(new THREE.Vector3());
  const span = Math.max(size.length(), 1);
  const camera = new THREE.PerspectiveCamera(42, 1, span / 150, span * 12);
  const controls = new OrbitControls(camera, canvas);
  controls.minDistance = span * 0.12;
  controls.maxDistance = span * 4;
  controls.maxPolarAngle = Math.PI * 0.49;

  const minY = contents.min.y;
  const height = Math.max(size.y, 0.1);
  const top = ceilings.isEmpty() ? contents.max.y : Math.max(contents.max.y, ceilings.max.y);
  const cutRange = Math.max(top - minY, height);
  const defaultCutY = Math.min(minY + height * 0.73, ceilings.min.y - height * 0.02);
  const defaultCut = THREE.MathUtils.clamp(Math.floor((defaultCutY - minY) * 100 / cutRange), 10, 95);
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0));
  const slider = stage.querySelector('[data-control="cut"]');
  const render = () => {
    if (stage.clientWidth && stage.clientHeight) renderer.render(scene, camera);
  };

  function setCut(percent) {
    slider.value = percent;
    plane.constant = minY + cutRange * percent / 100;
    renderer.clippingPlanes = percent >= 100 ? [] : [plane];
    render();
  }

  const direction = festivalLayout
    ? new THREE.Vector3(0.26, 1.45, 0.8).normalize()
    : new THREE.Vector3(0.67, 0.94, 1).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
  const up = new THREE.Vector3().crossVectors(direction, right);
  let atDefaultView = true;
  let fitting = false;

  function fitModel() {
    const vertical = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const horizontal = camera.aspect * vertical;
    let distance = 0;
    const corner = new THREE.Vector3();
    for (const x of [contents.min.x, contents.max.x]) {
      for (const y of [minY, minY + height]) {
        for (const z of [contents.min.z, contents.max.z]) {
          corner.set(x, y, z).sub(center);
          const fit = Math.max(Math.abs(corner.dot(right)) / horizontal, Math.abs(corner.dot(up)) / vertical);
          distance = Math.max(distance, corner.dot(direction) + fit * 1.13);
        }
      }
    }
    fitting = true;
    controls.maxDistance = Math.max(span * 4, distance * 2);
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(direction, Math.max(distance, span * 0.45));
    controls.update();
    fitting = false;
  }

  controls.addEventListener('change', () => {
    if (!fitting) atDefaultView = false;
    render();
  });
  slider.addEventListener('input', () => setCut(Number(slider.value)));
  stage.querySelector('[data-control="cut-reset"]').addEventListener('click', () => {
    atDefaultView = true;
    fitModel();
    setCut(defaultCut);
  });

  slider.value = defaultCut;
  plane.constant = minY + cutRange * defaultCut / 100;
  renderer.clippingPlanes = [plane];
  observeSize(stage, renderer, camera, render, () => {
    if (atDefaultView) fitModel();
  });
}

export async function showPanorama(stage, url) {
  const canvas = stage.querySelector('canvas');
  const renderer = makeRenderer(canvas);
  let texture;
  try {
    texture = await new THREE.TextureLoader().loadAsync(url);
  } catch (error) {
    renderer.dispose();
    throw error;
  }
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 100);
  const geometry = new THREE.SphereGeometry(30, 64, 40);
  // Invert the geometry so increasing image U runs left to right from inside.
  geometry.scale(-1, 1, 1);
  scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture })));

  const pointers = new Map();
  const gaze = new THREE.Vector3();
  let yaw = 0;
  let pitch = 0;

  function render() {
    if (!stage.clientWidth || !stage.clientHeight) return;
    const level = Math.cos(pitch);
    gaze.set(-Math.cos(yaw) * level, Math.sin(pitch), Math.sin(yaw) * level);
    camera.lookAt(gaze);
    renderer.render(scene, camera);
  }

  const zoomIn = stage.querySelector('[data-control="pano-in"]');
  const zoomOut = stage.querySelector('[data-control="pano-out"]');
  function zoom(multiplier) {
    camera.fov = THREE.MathUtils.clamp(camera.fov * multiplier, 28, 95);
    camera.updateProjectionMatrix();
    zoomIn.disabled = camera.fov <= 28;
    zoomOut.disabled = camera.fov >= 95;
    render();
  }

  zoomIn.addEventListener('click', () => zoom(0.82));
  zoomOut.addEventListener('click', () => zoom(1 / 0.82));
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    zoom(Math.exp(Math.sign(event.deltaY) * Math.min(0.35, Math.abs(event.deltaY) * 0.002)));
  }, { passive: false });

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointers.size >= 2) return;
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  });
  canvas.addEventListener('pointermove', (event) => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;

    const point = { x: event.clientX, y: event.clientY };
    pointers.set(event.pointerId, point);
    if (pointers.size === 2) {
      const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)[1];
      const before = Math.hypot(previous.x - other.x, previous.y - other.y);
      const after = Math.hypot(point.x - other.x, point.y - other.y);
      zoom(Math.max(1, before) / Math.max(1, after));
      return;
    }

    const radiansPerPixel = THREE.MathUtils.degToRad(camera.fov) / canvas.clientHeight;
    yaw = (yaw + (point.x - previous.x) * radiansPerPixel) % (2 * Math.PI);
    pitch = THREE.MathUtils.clamp(pitch - (point.y - previous.y) * radiansPerPixel, -1.54, 1.54);
    render();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (event) => pointers.delete(event.pointerId));
  }

  observeSize(stage, renderer, camera, render);
}
