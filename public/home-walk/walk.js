import * as THREE from 'three';
import { RoomEnvironment } from './vendor/three/examples/jsm/environments/RoomEnvironment.js';
import { loadHouse, makeRenderer, observeSize } from './viewers.js';

// ROOM-1F-005 from the c836 first-floor plan, in east/south millimetres.
const livingRoom = [
  [8001, 9086], [8001, 5624], [7643, 5624], [7643, 3567],
  [8046, 3567], [8046, 3278], [2160, 3278], [2160, 9086],
];
const presets = {
  // At the entry, the two tabletops are at about 157° and 131° from east.
  entry: { position: [7300, 3700], toward: [4350, 5690], tilt: -11 },
  dining: { position: [6980, 5580], toward: [4350, 7100], tilt: -12 },
  window: { position: [5000, 8230], toward: [3460, 9850], tilt: -5 },
};
const festivalPresets = {
  entry: { position: [7300, 3700], tilt: -10 },
  window: { position: [3480, 7850], toward: [3370, 9700], tilt: -5 },
};
const eyeHeight = 1.55;
const seatedEyeHeight = 1.17;
const playerRadius = 0.17;
const wallClearance = 0.10;
const feetY = 0.018;
const speed = 1.35;
const deg = THREE.MathUtils.degToRad;
const planX = (mm) => (mm - 6000) / 1000;
const planZ = (mm) => (mm - 4500) / 1000;
const boundary = livingRoom.map(([x, z]) => [planX(x), planZ(z)]);

function insideRoom(x, z) {
  let inside = false;
  for (let i = 0; i < boundary.length; i += 1) {
    const [ax, az] = boundary[i];
    const [bx, bz] = boundary[(i + 1) % boundary.length];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
    const ratio = THREE.MathUtils.clamp(
      ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2),
      0, 1,
    );
    const edgeX = ax + (bx - ax) * ratio;
    const edgeZ = az + (bz - az) * ratio;
    if ((x - edgeX) ** 2 + (z - edgeZ) ** 2 < (playerRadius + wallClearance) ** 2) return false;
  }
  return inside;
}

function clearsBox(x, z, box) {
  const nx = THREE.MathUtils.clamp(x, box.min.x, box.max.x);
  const nz = THREE.MathUtils.clamp(z, box.min.z, box.max.z);
  return (x - nx) ** 2 + (z - nz) ** 2 >= playerRadius ** 2;
}

function chairFootprint(chair) {
  const toLocal = chair.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const meshToLocal = new THREE.Matrix4();
  const meshBounds = new THREE.Box3();
  chair.traverse((child) => {
    if (!child.isMesh) return;
    child.geometry.computeBoundingBox();
    meshToLocal.multiplyMatrices(toLocal, child.matrixWorld);
    box.union(meshBounds.copy(child.geometry.boundingBox).applyMatrix4(meshToLocal));
  });
  return { toLocal, box };
}

function roomObstacles(model, festivalLayout) {
  const chairs = [];
  const measuredChairs = new Set();
  const fixedGroups = new Map();
  const tableNodes = new Map();
  model.updateMatrixWorld(true);
  model.traverse((object) => {
    const name = object.name.replaceAll('_', ' ');
    if (name === 'Main round table') tableNodes.set('round', object);
    if (/^(?:Mobile )?breakfast table$/i.test(name)) tableNodes.set('breakfast', object);
    const chairId = /^(?:Dining|Breakfast) chair ([RF]\d+)$/.exec(name)?.[1];
    if (chairId) {
      const chair = chairFootprint(object);
      if (!chair.box.isEmpty()) {
        chairs.push(chair);
        measuredChairs.add(chairId);
      }
    }
    const fixed = name.match(/^(V45-sofa|CANDIDATE-TV|R15-(?:coffee|coat|buffer|pantry)|furn-entry-slim-hanging|furn-1f-living-floor-lamp)/);
    if (object.isMesh && fixed) {
      const box = fixedGroups.get(fixed[0]) ?? new THREE.Box3();
      box.expandByObject(object);
      fixedGroups.set(fixed[0], box);
    }
  });
  const obstacles = [...fixedGroups.values()];
  for (const seat of festivalLayout?.chairs ?? []) {
    if (measuredChairs.has(seat.id)) continue;
    const [minX, minZ, maxX, maxZ] = seat.bounds;
    obstacles.push(new THREE.Box3(
      new THREE.Vector3(planX(minX), 0, planZ(minZ)),
      new THREE.Vector3(planX(maxX), 1, planZ(maxZ)),
    ));
  }
  const round = tableNodes.get('round');
  const roundCenter = round?.getWorldPosition(new THREE.Vector3());
  const roundSize = round && new THREE.Box3().setFromObject(round, true).getSize(new THREE.Vector3());
  const roundRadius = festivalLayout ? festivalLayout.diameter / 2000 : roundSize && Math.max(roundSize.x, roundSize.z) / 2;

  const breakfast = tableNodes.get('breakfast');
  const breakfastCenter = breakfast?.getWorldPosition(new THREE.Vector3());
  const breakfastSize = breakfast && new THREE.Box3().setFromObject(breakfast, true).getSize(new THREE.Vector3());
  const breakfastCorner = 0.09;
  const breakfastHalfWidth = breakfastSize && breakfastSize.x / 2;
  const breakfastHalfDepth = breakfastSize && breakfastSize.z / 2;
  const chairPoint = new THREE.Vector3();
  return (x, z) => insideRoom(x, z)
    && (!roundCenter || (x - roundCenter.x) ** 2 + (z - roundCenter.z) ** 2 >= (roundRadius + playerRadius) ** 2)
    && (!breakfastCenter || (
      Math.max(0, Math.abs(x - breakfastCenter.x) - breakfastHalfWidth + breakfastCorner) ** 2
      + Math.max(0, Math.abs(z - breakfastCenter.z) - breakfastHalfDepth + breakfastCorner) ** 2
      >= (breakfastCorner + playerRadius) ** 2
    ))
    && obstacles.every((box) => clearsBox(x, z, box))
    && chairs.every(({ toLocal, box }) => {
      chairPoint.set(x, feetY, z).applyMatrix4(toLocal);
      return clearsBox(chairPoint.x, chairPoint.z, box);
    });
}

function breakfastSeat(model) {
  const chairs = new Map();
  model.traverse((object) => {
    const match = /^Breakfast chair (R1|R4)$/.exec(object.name.replaceAll('_', ' '));
    if (match) chairs.set(match[1], object);
  });

  let eye;
  for (const [seat, x] of [['R1', 4100], ['R4', 4700]]) {
    const chair = chairs.get(seat);
    if (!chair) return null;
    const center = chair.getWorldPosition(new THREE.Vector3());
    const forward = new THREE.Vector3(1, 0, 0).transformDirection(chair.matrixWorld);
    if (Math.hypot(center.x - planX(x), center.z - planZ(4335)) > 0.02 || forward.z < 0.98) {
      return null;
    }
    // The seated eye is 90 mm forward of the chair origin, above the backrest.
    if (seat === 'R1') eye = center.addScaledVector(forward, 0.09);
  }

  return {
    position: [6000 + eye.x * 1000, 4500 + eye.z * 1000],
    toward: [3900, 7900],
    tilt: -16,
  };
}

function lightRoom(renderer, scene, model) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.transmissionResolutionScale = 0.55;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const environment = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(environment, 0.06).texture;
  scene.environmentIntensity = 0.32;
  environment.dispose();
  pmrem.dispose();

  const sky = new THREE.HemisphereLight(0xf5f3ff, 0xcbb399, 1.32);
  const windowLight = new THREE.SpotLight(0xfff1d8, 89, 10, 1.04, 0.65, 1.55);
  windowLight.position.set(planX(3420), 2.29, planZ(9030));
  windowLight.target.position.set(planX(5240), 0.42, planZ(5290));
  windowLight.castShadow = true;
  windowLight.shadow.camera.near = 0.15;
  windowLight.shadow.camera.far = 11;
  windowLight.shadow.mapSize.set(1024, 1024);
  windowLight.shadow.bias = -0.0003;
  windowLight.shadow.normalBias = 0.018;

  const bounce = new THREE.PointLight(0xffe1bf, 6, 8, 1.45);
  bounce.position.set(planX(6800), 2.55, planZ(4675));
  scene.add(sky, windowLight, windowLight.target, bounce);

  model.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const glass = materials.some((material) => material.transmission > 0);
    mesh.castShadow = !glass;
    mesh.receiveShadow = !glass;
    if (!glass) return;

    const tuned = materials.map((material) => {
      if (!material.transmission) return material;
      const pane = material.clone();
      pane.transmission = Math.max(material.transmission, 0.92);
      pane.roughness = Math.min(material.roughness, 0.24);
      pane.thickness = 0.035;
      pane.envMapIntensity = 0.75;
      return pane;
    });
    mesh.material = Array.isArray(mesh.material) ? tuned : tuned[0];
  });
}

export async function showWalk(stage, house, onProgress, festivalLayout) {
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
  scene.background = new THREE.Color(0xd7dfe1);
  scene.add(model);
  lightRoom(renderer, scene, model);

  const camera = new THREE.PerspectiveCamera(53, 1, 0.035, 60);
  const canStand = roomObstacles(model, festivalLayout);
  const seatPreset = festivalLayout ? null : breakfastSeat(model);
  const overheadClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.65);
  const standingPresets = festivalLayout ? festivalPresets : presets;
  const controls = stage.querySelector('.walk-input');
  const control = (name) => stage.querySelector(`[data-control="${name}"]`);
  const joystick = control('joystick');
  const seatButton = control('walk-sit');
  const diningButton = control('walk-dining');
  const hint = stage.querySelector('.walk-hint');
  const keys = new Set();
  const inputKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
  const velocity = new THREE.Vector2();
  const axis = new THREE.Vector2();
  const joystickAxis = new THREE.Vector2();
  const gaze = new THREE.Vector3();
  let heading = 0;
  let presetHeading = 0;
  let pitch = 0;
  let motionFrame = 0;
  let lastTime = 0;
  let lookPointer;
  let lookX = 0;
  let lookY = 0;
  let joystickPointer;
  let selectedPreset = 'entry';

  const render = () => {
    if (!stage.clientWidth || !stage.clientHeight) return;
    if (selectedPreset === 'overhead') {
      camera.up.set(0, 0, -1);
      camera.lookAt(camera.position.x, feetY, camera.position.z);
      renderer.render(scene, camera);
      return;
    }
    camera.up.set(0, 1, 0);
    const horizontal = Math.cos(pitch);
    gaze.set(Math.cos(heading) * horizontal, Math.sin(pitch), Math.sin(heading) * horizontal);
    camera.lookAt(gaze.add(camera.position));
    renderer.render(scene, camera);
  };

  function stopMovement() {
    keys.clear();
    velocity.set(0, 0);
    joystickAxis.set(0, 0);
    joystick.querySelector('span').style.transform = '';
  }

  function goTo(name) {
    const seated = name === 'seat';
    const overhead = name === 'overhead';
    const preset = seated ? seatPreset : standingPresets[name];
    if (!preset && !overhead) return;
    selectedPreset = name;
    stopMovement();
    joystick.hidden = seated || overhead;
    seatButton.setAttribute('aria-pressed', String(seated));
    hint.textContent = overhead ? '选「进门」开始步行'
      : seated ? '拖动转头 · 选视点起身' : 'WASD 或方向键移动 · 拖动转头';
    renderer.clippingPlanes = overhead ? [overheadClip] : [];
    canvas.classList.toggle('locked-view', overhead);
    if (festivalLayout) diningButton.setAttribute('aria-pressed', String(overhead));
    if (!overhead) {
      const { position: [x, z], toward: [tx, tz] = festivalLayout.center, tilt } = preset;
      camera.position.set(planX(x), feetY + (seated ? seatedEyeHeight : eyeHeight), planZ(z));
      heading = presetHeading = Math.atan2(tz - z, tx - x);
      pitch = deg(tilt);
    }
    fitFieldOfView();
    render();
  }

  function fitFieldOfView() {
    if (selectedPreset === 'overhead') {
      camera.fov = 45;
      const [x, z] = festivalLayout.center;
      const [left, near, right, far] = festivalLayout.bounds;
      const halfWidth = Math.max(x - left, right - x) / 1000;
      const halfDepth = Math.max(z - near, far - z) / 1000;
      const halfVertical = Math.tan(deg(camera.fov / 2));
      const distance = Math.max(halfWidth / camera.aspect, halfDepth) / halfVertical;
      camera.position.set(planX(x), feetY + 0.85 + distance * 1.18, planZ(z));
      camera.updateProjectionMatrix();
      return;
    }
    const vertical = (horizontal) => THREE.MathUtils.radToDeg(
      2 * Math.atan(Math.tan(deg(horizontal / 2)) / camera.aspect),
    );
    // In portrait, leave both tabletops in the entry frame.
    camera.fov = selectedPreset === 'entry'
      ? Math.max(THREE.MathUtils.clamp(vertical(78), 39, 72), Math.min(vertical(52), 94))
      : THREE.MathUtils.clamp(vertical(78), 39, 72);
    camera.updateProjectionMatrix();
  }

  const isWalking = () => selectedPreset !== 'seat' && selectedPreset !== 'overhead';

  function walk(now) {
    motionFrame = 0;
    if (!stage.clientWidth || document.hidden || !isWalking()) {
      stopMovement();
      return;
    }

    const dt = Math.min(0.035, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const held = (a, b) => Number(keys.has(a) || keys.has(b));
    axis.set(
      held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft') + joystickAxis.x,
      held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown') + joystickAxis.y,
    ).clampLength(0, 1);

    const hx = Math.cos(heading);
    const hz = Math.sin(heading);
    const mix = 1 - Math.exp(-dt * (axis.lengthSq() ? 9 : 13));
    velocity.x += ((hx * axis.y - hz * axis.x) * speed - velocity.x) * mix;
    velocity.y += ((hz * axis.y + hx * axis.x) * speed - velocity.y) * mix;

    const p = camera.position;
    const x = p.x + dt * velocity.x;
    const z = p.z + dt * velocity.y;
    if (canStand(x, z)) {
      p.x = x;
      p.z = z;
    } else {
      if (canStand(x, p.z)) p.x = x;
      if (canStand(p.x, z)) p.z = z;
    }
    render();
    if (axis.lengthSq() || velocity.lengthSq() > 0.001) startMotion(false);
  }

  function startMotion(fresh = true) {
    if (motionFrame) return;
    if (fresh) lastTime = performance.now();
    motionFrame = requestAnimationFrame(walk);
  }

  document.addEventListener('keydown', (event) => {
    if (!stage.clientWidth || !isWalking() || !inputKeys.has(event.code)
      || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest('input, [role="tab"]') && event.code.startsWith('Arrow')) return;
    event.preventDefault();
    keys.add(event.code);
    startMotion();
  });
  document.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', stopMovement);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopMovement();
  });

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || lookPointer !== undefined || selectedPreset === 'overhead') return;
    lookPointer = event.pointerId;
    lookX = event.clientX;
    lookY = event.clientY;
    canvas.setPointerCapture(lookPointer);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== lookPointer || selectedPreset === 'overhead') return;
    const turn = deg(camera.fov) / canvas.clientHeight;
    const seated = selectedPreset === 'seat';
    const nextHeading = heading - (event.clientX - lookX) * turn;
    heading = seated
      ? THREE.MathUtils.clamp(nextHeading, presetHeading - deg(85), presetHeading + deg(85))
      : nextHeading % (2 * Math.PI);
    pitch = THREE.MathUtils.clamp(
      pitch - (event.clientY - lookY) * turn,
      seated ? deg(-55) : -1.39,
      seated ? deg(36) : 1.39,
    );
    lookX = event.clientX;
    lookY = event.clientY;
    render();
  });

  function moveJoystick(event) {
    if (!isWalking()) return;
    const rect = joystick.getBoundingClientRect();
    const radius = rect.width / 2;
    joystickAxis.set((event.clientX - rect.left - radius) / radius, (rect.top + radius - event.clientY) / radius);
    joystickAxis.clampLength(0, 1);
    const travel = radius * 0.57;
    joystick.querySelector('span').style.transform = `translate(${joystickAxis.x * travel}px, ${-joystickAxis.y * travel}px)`;
    startMotion();
  }

  joystick.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || joystickPointer !== undefined) return;
    joystickPointer = event.pointerId;
    joystick.setPointerCapture(joystickPointer);
    moveJoystick(event);
  });
  joystick.addEventListener('pointermove', (event) => {
    if (event.pointerId === joystickPointer) moveJoystick(event);
  });

  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (event) => {
      if (event.pointerId === lookPointer) lookPointer = undefined;
    });
    joystick.addEventListener(type, (event) => {
      if (event.pointerId !== joystickPointer) return;
      joystickPointer = undefined;
      joystickAxis.set(0, 0);
      joystick.querySelector('span').style.transform = '';
    });
  }

  control('walk-entry').addEventListener('click', () => goTo('entry'));
  diningButton.addEventListener('click', () => goTo(festivalLayout ? 'overhead' : 'dining'));
  control('walk-window').addEventListener('click', () => goTo('window'));
  control('walk-reset').addEventListener('click', () => goTo(selectedPreset));
  seatButton.addEventListener('click', () => goTo('seat'));
  seatButton.hidden = !seatPreset;
  controls.hidden = false;
  if (festivalLayout) diningButton.textContent = '十席俯瞰';
  goTo(festivalLayout ? 'overhead' : 'entry');

  observeSize(stage, renderer, camera, render, fitFieldOfView);
}
