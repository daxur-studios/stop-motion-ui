import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DemoSightLines } from 'triangular-engine/demo-kit';
import { carrier, crossings, liveCrossings, updateTraffic, lengthM, positionConvoy, speedMps } from './rover.mjs';
import { createDirector, trackVehicle } from './shots.mjs';

// Run the actual glides against a deterministic clock without a renderer.
let now;
globalThis.matchMedia = () => ({ matches: false });
performance.now = () => now;

function drive(aspect, stepMs, crossing, live = false) {
  const { starts, speed } = crossing;
  const camera = new THREE.PerspectiveCamera(40, aspect, 0.1, 250);
  const scene = new THREE.Scene();
  const trucks = starts.map(x => carrier(scene, x, speed, 0x5476af));
  const bodies = trucks.map(truck => truck.body);
  const rover = new THREE.Group(), scout = new THREE.Group();
  scout.scale.setScalar(0.77);
  const tracks = [rover, scout].map(vehicle => trackVehicle(vehicle, {}));
  const sight = new DemoSightLines();
  const blockedRay = (from, to, seconds) => trucks.some(truck => truck.blocks(from, to, seconds));
  const director = createDirector(camera, tracks, live ? { liveSight: sight } : { blocked: blockedRay });
  const direction = new THREE.Vector3();
  const changes = [], dips = [];
  let covered = false, sideClearSince;
  const sideEye = new THREE.Vector3();
  const obstructed = eye => tracks.some(track => track.visibility(eye, sight) < 1);
  let pausedMs = 0;
  const context = `trucks ${starts}, aspect ${aspect}, step ${stepMs} ms`;
  for (let elapsed = 0; elapsed <= 1000 * lengthM / speedMps + 1300; elapsed += stepMs) {
    now = elapsed + pausedMs;
    const distance = Math.min(lengthM, elapsed * speedMps / 1000);
    const t = distance / speedMps;
    positionConvoy(rover, scout, distance);
    updateTraffic(trucks, true, t, crossing);
    sight.prepare(bodies);
    for (const track of tracks) track.prepare();
    const center = new THREE.Vector3(rover.position.x, 1.04, 0);
    director.frame('side', center, null, true, speedMps, lengthM - distance, t, distance > 0 && distance < lengthM);
    if (live) {
      // Independently time the side view, even when it is off screen.
      if (!elapsed) sideEye.copy(camera.position);
      const side = sideEye.clone();
      side.x += distance;
      if (obstructed(side)) sideClearSince = undefined;
      else sideClearSince ??= t;
      if (crossing === liveCrossings.repeat && !pausedMs && t >= 3.12) {
        pausedMs = 4000;
        now += pausedMs;
        director.frame('side', center, null, true, speedMps, lengthM - distance, t, false);
        assert.equal(director.angle, 'side', context);
      }
    }
    if (director.angle !== changes.at(-1)?.angle) changes.push({ angle: director.angle, t });

    // Check the displayed eye against current meshes, independently of
    // the director's prediction, including every frame of both glides.
    const pitch = THREE.MathUtils.radToDeg(Math.asin(-camera.getWorldDirection(direction).y));
    assert.ok(pitch <= 39.01, `${context} at ${t}s, pitch ${pitch}`);
    assert.ok(tracks.every(track => track.bounds(camera)?.inside), `${context} clipped at ${t}s`);
    const blocked = obstructed(camera.position);
    if (blocked && !covered) dips.push(t);
    if (!blocked && covered) {
      const duration = t - dips.at(-1);
      const limit = live && crossing.brake ? 2.2 + 2 * stepMs / 1000 : 1;
      assert.ok(duration < limit, `${context} covered from ${dips.at(-1)}s to ${t}s`);
    }
    covered = blocked;
  }
  assert.ok(!covered && !director.moving, context);
  for (let i = 1; i < changes.length; i++) {
    assert.ok(['side', 'bend', 'lift'].includes(changes[i].angle), context);
    if (i > 1) assert.ok(changes[i].t - changes[i - 1].t >= 3 - 1e-9, context);
  }
  if (live) {
    assert.equal(dips.length, 1, context);
    assert.deepEqual(changes.map(c => c.angle === 'side'), crossing.brake ? [true, false, true] : [true], context);
    if (crossing.brake) {
      const delay = changes[1].t - dips[0];
      assert.ok(delay >= 1 - 1e-9 && delay < 1 + stepMs / 1000, context);
      const clear = changes[2].t - sideClearSince;
      assert.ok(clear >= 2 - 1e-9 && clear < 2 + stepMs / 1000, context);
    }
    director.reset();
    positionConvoy(rover, scout, 0);
    updateTraffic(trucks, true, 0, crossing);
    sight.prepare(bodies);
    for (const track of tracks) track.prepare();
    director.frame('side', new THREE.Vector3(rover.position.x, 1.04, 0), null, true, speedMps, lengthM, 0, true);
    assert.ok(!director.moving && director.angle === 'side' && !obstructed(camera.position), context);
    return changes.at(-1).t;
  }
  return { shots: changes.map(({ angle }) => angle === 'side' ? 'side' : 'detour'), dips: dips.length };
}

for (const aspect of [0.6, 0.8, 1.1, 1.45, 1.75, 2.15]) {
  for (const stepMs of [40, 120]) {
    drive(aspect, stepMs, liveCrossings.pass, true);
    const single = drive(aspect, stepMs, liveCrossings.brake, true);
    const repeated = drive(aspect, stepMs, liveCrossings.repeat, true);
    assert.ok(repeated > single + 1, 'Second truck should delay return to the side');
    const check = ({ starts, speed }, shots, dips = 0) =>
      assert.deepEqual(drive(aspect, stepMs, { starts, speed }), { shots, dips }, `trucks ${starts}, ${aspect}, ${stepMs} ms`);
    check({ starts: [23, 30, 37], speed: 9 }, ['side'], 3);
    // About 170 ms of clear sight between passes, then no gap at all.
    check(crossings.brief, ['side'], 3);
    check(crossings.continuous, ['side', 'detour', 'side']);
    check({ starts: [5, 8.5, 12, 15.5], speed: 1.35 }, ['side', 'detour', 'side']);
    // The last truck arrives too soon for a safe return in the first
    // gap, but there is time to return and leave again in the second.
    check(crossings.shortGap, ['side', 'detour']);
    check(crossings.longGap, ['side', 'detour', 'side', 'detour']);
  }
  console.log('Traffic passed at aspect', aspect);
}
