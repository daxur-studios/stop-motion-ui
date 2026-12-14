import * as THREE from 'three';
import { DemoKit, DemoSightLines, installDemoKitPageApi } from 'triangular-engine/demo-kit';
import { createDirector, scoutOffset, trackVehicle } from './shots.mjs';

function mesh(parent, geometry, color, x, y, z) {
  const item = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, flatShading: true }));
  item.position.set(x, y, z);
  parent.add(item);
  return item;
}

function landscape(scene) {
  // Repeatable terrain with a clear eastbound lane.
  let seed = 26;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ground = mesh(scene, new THREE.PlaneGeometry(360, 360), 0xe99667, 0, 0, 0);
  ground.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 54; i++) {
    const a = (i * Math.PI) / 27;
    const r = 48 + random() * 35;
    const height = 3 + random() * 8;
    const peak = mesh(
      scene,
      new THREE.ConeGeometry(7 + random() * 13, height, 6),
      i % 2 ? 0x94455a : 0xb86051,
      Math.cos(a) * r,
      height / 2 - 1,
      Math.sin(a) * r,
    );
    peak.rotation.y = a;
  }
  const rocks = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: 0xab594d, flatShading: true }),
    650,
  );
  const rock = new THREE.Object3D();
  for (let i = 0; i < rocks.count; i++) {
    const z = (random() - 0.5) * 44;
    const radius = 0.04 + random() ** 3 * Math.min(0.8, Math.abs(z) * 0.09, Math.abs(z - 4) * 0.09);
    rock.position.set(random() * 52 - 24, -0.13 * radius, z);
    rock.rotation.set(random(), random() * 6, random());
    rock.scale.set(radius, radius * 0.6, radius * 0.84);
    rock.updateMatrix();
    rocks.setMatrixAt(i, rock.matrix);
  }
  scene.add(rocks);
}

function vehicle(scene, accent) {
  const rover = new THREE.Group();
  scene.add(rover);
  const wheels = [];
  const dark = 0x302c45,
    white = 0xfff5da,
    amber = accent;
  const box = (x, y, z, w, h, d, color) => mesh(rover, new THREE.BoxGeometry(w, h, d), color, x, y, z);
  box(0, 0.57, 0, 2.54, 0.32, 1.3, dark);
  box(0, 0.95, 0, 2.7, 0.56, 1.35, white);
  box(0.86, 0.95, 0, 0.24, 0.59, 1.39, amber);
  box(-0.79, 1.28, 0, 1.08, 0.1, 1.25, dark);
  for (let i = 0; i < 4; i++) box(-1.18 + i * 0.263, 1.35, 0, 0.23, 0.045, 1.18, 0x45547e);
  box(0.56, 1.58, 0, 0.14, 0.8, 0.17, dark);
  box(0.56, 1.97, 0, 0.47, 0.39, 0.9, white);
  box(0.81, 1.97, 0, 0.04, 0.27, 0.79, dark);
  box(-0.96, 1.68, -0.38, 0.036, 0.86, 0.036, dark);
  box(-0.96, 2.1, -0.38, 0.09, 0.09, 0.09, amber);
  for (const side of [-1, 1]) {
    box(0.57, 1.96, 0.46 * side, 0.25, 0.13, 0.03, amber);
    for (let i = 0; i < 4; i++) box(-1 + i * 0.29, 0.96, 0.7 * side, 0.13, 0.18, 0.07, dark);
    for (const x of [-1.08, 0, 1.08]) {
      const wheel = new THREE.Group();
      wheel.position.set(x, 0.42, 0.8 * side);
      rover.add(wheel);
      for (const [r, d, z, col] of [
        [0.42, 0.35, 0, dark],
        [0.26, 0.06, 0.18, white],
        [0.13, 0.08, 0.22, amber],
      ]) {
        mesh(wheel, new THREE.CylinderGeometry(r, r, d, 14), col, 0, 0, z * side).rotation.x = Math.PI / 2;
      }
      wheels.push(wheel);
    }
  }
  const shadow = mesh(rover, new THREE.CircleGeometry(1, 32), 0x773734, 0, 0.012, 0);
  shadow.scale.set(1.82, 1.07, 1);
  shadow.rotation.x = -Math.PI / 2;
  shadow.material.transparent = true;
  shadow.material.opacity = 0.55;
  return { rover, wheels, shadow };
}

function relay(scene) {
  const mast = new THREE.Group();
  mast.position.set(9.5, 0, 2);
  scene.add(mast);
  const dark = 0x302c45;
  mesh(mast, new THREE.CylinderGeometry(0.32, 0.62, 0.65, 8), dark, 0, 0.325, 0);
  mesh(mast, new THREE.CylinderGeometry(0.09, 0.16, 2.6, 8), 0xfff5da, 0, 1.85, 0);
  for (const y of [2.9, 3.5]) {
    mesh(mast, new THREE.CylinderGeometry(0.41, 0.41, 0.12, 8), dark, 0, y, 0);
  }
  const lamp = mesh(mast, new THREE.CylinderGeometry(0.32, 0.32, 0.5, 8), dark, 0, 3.2, 0);
  return lamp;
}

// Cargo carriers cross the foreground at different speeds. Keep their
// simulation tied to distance so replay and pause preserve the whole scene.
export function carrier(scene, x, speed, color) {
  const body = new THREE.Group();
  scene.add(body);
  const dark = 0x30334a;
  const box = (x, y, z, w, h, d, c) => mesh(body, new THREE.BoxGeometry(w, h, d), c, x, y, z);
  box(0, 0.48, 0, 2.8, 0.43, 1.2, dark);
  box(0.28, 1.32, 0, 2.16, 1.52, 1.19, color);
  box(-1.08, 1.02, 0, 0.64, 0.98, 1.16, 0xffedc8);
  box(-1.1, 1.27, 0, 0.66, 0.33, 1.19, dark);
  box(0.28, 1.52, 0, 2.17, 0.17, 1.21, 0xffedc8);
  for (const end of [-0.72, 1.27]) box(end, 1.32, 0, 0.12, 1.56, 1.23, dark);
  for (const axle of [-1.02, -0.32, 0.38, 1.08]) {
    mesh(body, new THREE.CylinderGeometry(0.32, 0.32, 1.32, 12), dark, axle, 0.32, 0).rotation.x = Math.PI / 2;
  }
  const lane = 7.55;
  const shadow = mesh(scene, new THREE.CircleGeometry(1, 24), 0x994638, 0, 0.013, lane);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.7, 0.8, 1);
  // Translate rays into the carrier's current frame instead of teleporting
  // rendered meshes during the forecast. These vehicles only translate on X.
  const lines = new DemoSightLines();
  const hull = new THREE.Box3();
  const ray = new THREE.Ray();
  const eye = new THREE.Vector3(), point = new THREE.Vector3();
  return {
    body,
    update(enabled, seconds) {
      body.visible = shadow.visible = enabled;
      if (!enabled) return;
      body.position.set(x - speed * seconds, 0, lane);
      shadow.position.x = body.position.x;
      lines.prepare([body]);
      hull.setFromObject(body);
    },
    blocks(from, to, seconds) {
      eye.copy(from).x += speed * seconds;
      point.copy(to).x += speed * seconds;
      ray.origin.copy(eye);
      ray.direction.subVectors(point, eye).normalize();
      return ray.intersectsBox(hull) && lines.blocked(eye, point);
    },
  };
}

export const lengthM = 14, speedMps = 1.25;

export function positionConvoy(primary, scout, distance) {
  primary.position.x = distance - lengthM / 2;
  const lead = scoutOffset(primary.position.x);
  scout.position.set(primary.position.x + 5 + lead, 0, 4);
  return lead;
}

// The paired recording and geometry checks use identical traffic.
export const crossings = {
  brief: { starts: [23, 29.4, 35.8], speed: 9 },
  continuous: { starts: [23, 26.6, 30.2], speed: 9 },
  shortGap: { starts: [4, 7, 24], speed: 1.35 },
  longGap: { starts: [4, 26], speed: 1.35 },
};

// Only the scene knows when the driver brakes. Integrate a half-second
// ramp down to a stop and back up to cruising speed.
function brake(t) {
  if (t <= 2) return t;
  if (t < 2.5) return 2.25 - (2.5 - t) ** 2;
  if (t <= 5) return 2.25;
  if (t < 5.5) return 2.25 + (t - 5) ** 2;
  return t - 3;
}

export const liveCrossings = {
  pass: { starts: [23], speed: 9 },
  brake: { starts: [23], speed: 9, brake },
  repeat: { starts: [23, 64], speed: 9, brake },
};

export function updateTraffic(trucks, enabled, timeS, crossing) {
  trucks.forEach((truck, index) => {
    const travel = index === 0 && crossing?.brake ? crossing.brake(timeS) : timeS;
    truck.update(enabled, travel);
  });
}

export function mount(canvas, callbacks, { target = window, crossing, live = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 250);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xf6af90, 0.015);
  const sun = new THREE.DirectionalLight(0xffebc6, 2.5);
  sun.position.set(6, 9, 3);
  scene.add(sun, new THREE.HemisphereLight(0xfffbf6, 0xde979d, 1.75));
  landscape(scene);
  const outcrop = new THREE.Group();
  scene.add(outcrop);
  outcrop.visible = false;
  for (const [x, z, width, height, color] of [
    [1.6, 7.2, 1.9, 3.7, 0xa84f42],
    [0.15, 7.55, 1.12, 1.8, 0xcd6948],
    [3.15, 7.6, 1.05, 1.35, 0xb25c48],
  ]) {
    const rock = mesh(outcrop, new THREE.DodecahedronGeometry(1), color, x, height * 0.32, z);
    rock.scale.set(width, height * 0.75, width * 0.6);
    rock.rotation.y = x;
  }
  const primary = vehicle(scene, 0xff7c18);
  const scout = vehicle(scene, 0x14c6df);
  scout.rover.scale.setScalar(0.77);
  const lamp = relay(scene);
  const stage = canvas.parentElement;
  const cue = stage.querySelector('[data-testid=relay]');
  const subjects = [primary, scout];
  const tracks = subjects.map(({ rover }, i) => trackVehicle(rover, stage.querySelectorAll('.tracking')[i]));
  const sight = new DemoSightLines();
  const carriers = crossing
    ? crossing.starts.map(x => carrier(scene, x, crossing.speed, 0x5476af))
    : [carrier(scene, 25, 10, 0xffb122), carrier(scene, 12, 1.05, 0x5476af)];
  let traffic = false;
  const rocksOnly = new DemoSightLines();
  const obstacles = [outcrop, ...carriers.map((truck) => truck.body)];
  function blocked(eye, point, seconds) {
    return (outcrop.visible && rocksOnly.blocked(eye, point)) ||
      (traffic && carriers.some((truck) => truck.blocks(eye, point, seconds)));
  }
  const director = createDirector(camera, tracks, live ? { liveSight: sight } : { blocked });
  let auto = false;

  let distance = 0,
    driving = false,
    last = 0,
    frame = 0,
    id = 0;
  const length = lengthM,
    speed = speedMps;
  const center = new THREE.Vector3();
  const kit = new DemoKit({
    scene,
    camera: () => camera,
    canvas: () => canvas,
    subject: () => ({
      positionM: center.toArray(),
      velocityMps: [speed, 0, 0],
      sizeM: 3.55,
      timeS: distance / speed,
      label: 'ROVER 01',
    }),
    applyCameraView(view) {
      director.frame(kit.state.camera, center, view.positionM, auto, speed, length - distance, distance / speed, driving);
    },
  });
  let focused = false;
  function render() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // The scout pulls a little further ahead in the middle of the traverse.
    const lead = positionConvoy(primary.rover, scout.rover, distance);
    for (const { rover, wheels } of subjects) {
      const travel = rover === scout.rover ? distance + lead : distance;
      for (const wheel of wheels) wheel.rotation.z = -travel / (0.42 * rover.scale.x);
    }
    center.set(primary.rover.position.x, 1.04, 0);
    updateTraffic(carriers, traffic, distance / speed, crossing);
    sight.prepare(obstacles);
    for (const track of tracks) track.prepare();
    if (kit.state.camera === 'free') director.frame('free', center);
    kit.update();
    // The wide camera pulls farther back on portrait screens.
    scene.fog.density = 0.015 * Math.min(1, camera.aspect / 1.5);
    for (const track of tracks) track.update(camera, w, h, focused, sight);
    callbacks.angle(director.angle);
    const arrived = distance >= length;
    lamp.material.emissive.setHex(arrived ? 0x6dff78 : 0);
    cue.hidden = !arrived;
    if (arrived) {
      const pin = lamp.getWorldPosition(new THREE.Vector3()).project(camera);
      const x = ((1 + pin.x) * w) / 2;
      const y = ((1 - pin.y) * h) / 2;
      cue.hidden = Math.abs(pin.z) > 1 || x < 0 || x > w || y < 0 || y > h;
      cue.style.left = Math.round(x) + 'px';
      cue.style.top = Math.round(y) + 'px';
      // From above, the mast lines up with the rover's roof. Lift the
      // caption clear while keeping the pin on the lamp.
      const roof = tracks[0].top;
      const rise = auto && roof !== undefined ? Math.max(68, y - roof + 46) : 68;
      cue.style.height = Math.round(Math.min(rise, y - 12)) + 'px';
      cue.style.setProperty('--shift', Math.min(0, w - x - 85) + 'px');
    }
    renderer.render(scene, camera);
    frame++;
    callbacks.rendered?.(read());
  }
  function resize() {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    render();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  function read() {
    const rect = canvas.getBoundingClientRect();
    const actors = tracks.map((track) => track.read(rect));
    return {
      frame,
      distance,
      driving,
      arrived: distance >= length,
      event: cue.hidden ? null : 'relay-online',
      camera: auto ? 'auto' : kit.state.camera,
      angle: director.angle,
      elevation: THREE.MathUtils.radToDeg(Math.asin(-camera.getWorldDirection(direction).y)),
      rocks: outcrop.visible,
      traffic,
      live,
      sideClear: director.sideClear,
      clear: actors.every((actor) => actor.inside && actor.visibility === 1),
      transitioning: director.moving,
      selected: focused,
      inside: actors.every((actor) => actor.inside),
      target: actors[0].target,
      actors,
    };
  }
  // Only one frame loop. Pausing travel must not freeze a camera move.
  function schedule() {
    if (!id && (driving || director.moving)) id = requestAnimationFrame(tick);
  }
  function tick(now) {
    id = 0;
    if (driving) {
      distance = Math.min(length, distance + speed * THREE.MathUtils.clamp((now - last) / 1000, 0, 0.12));
      last = now;
      if (distance >= length) {
        driving = false;
        callbacks.motion('arrived');
      }
    }
    render();
    schedule();
  }
  function pick(event) {
    const r = canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2(
        (2 * (event.clientX - r.left)) / r.width - 1,
        1 - (2 * (event.clientY - r.top)) / r.height,
      ),
      camera,
    );
    const obstruction = ray.intersectObjects(obstacles.filter((o) => o.visible), true)[0]?.distance;
    if (
      subjects.some(({ rover, shadow }) =>
        ray.intersectObject(rover, true).some((hit) => hit.object !== shadow && hit.distance < (obstruction ?? Infinity)),
      )
    ) {
      callbacks.select();
    }
  }
  const direction = new THREE.Vector3();
  const removeKit = installDemoKitPageApi(kit, target);
  const api = target.demoKit;
  const { set, read: readKit } = api;
  // Use both projected silhouettes in place of the engine's single estimated square.
  api.read = () => ({ ...readKit(), focusBox: focused, camera: auto ? 'auto' : kit.state.camera });
  api.set = ({ focusBox = focused, rocks = outcrop.visible, traffic: moving = traffic, ...patch }) => {
    focused = focusBox;
    const previousRocks = outcrop.visible;
    outcrop.visible = rocks;
    rocksOnly.prepare([outcrop]);
    if (moving !== traffic || rocks !== previousRocks) director.restartAuto();
    traffic = moving;
    if (patch.camera) {
      auto = patch.camera === 'auto';
      if (auto) patch.camera = 'side';
    }
    set(patch);
    render();
    schedule();
    return api.read();
  };
  target.roverDemo = { read };
  canvas.addEventListener('click', pick);
  return {
    set(camera, focusBox, rocks, traffic) {
      api.set({ camera: camera === 'wide' ? 'free' : camera, focusBox, rocks, traffic });
    },
    drive(start = performance.now()) {
      if (driving) {
        driving = false;
        callbacks.motion('paused');
        return;
      }
      if (distance >= length) {
        distance = 0;
        director.reset();
      }
      driving = true;
      callbacks.motion('driving');
      last = start;
      render();
      schedule();
    },
    dispose() {
      cancelAnimationFrame(id);
      observer.disconnect();
      removeKit();
      kit.dispose();
      delete target.roverDemo;
      canvas.removeEventListener('click', pick);
      scene.traverse((obj) => {
        obj.geometry?.dispose();
        obj.material?.dispose();
      });
      renderer.dispose();
    },
  };
}
