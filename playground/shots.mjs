import * as THREE from 'three';
import { DemoFollowCamera, chooseDemoShot, interpolateDemoCameraPose, projectDemoBoundsPx } from 'triangular-engine/demo-kit';

// Use the same path for display and forecasts. X is measured from mid-route.
export function scoutOffset(x) {
  return 0.65 * Math.cos(Math.PI * x / 14);
}

// Keep the eye relative to the convoy during a camera change. The wide camera
// instead has a fixed world-space pose, even when the vehicles are moving.
export function createDirector(camera, tracks, { blocked, liveSight }) {
  const aim = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const destination = new THREE.Vector3();
  const look = new THREE.Vector3();
  const probe = camera.clone();
  // The first orbit is home. Try a small turn, a modest rise, then a
  // wider turn down the lane for rocks that are too tall to see over.
  const views = [
    { angle: 'side', yawDeg: -9, distanceM: 11 },
    { angle: 'quarter', yawDeg: -26, distanceM: 11 },
    { angle: 'bend', yawDeg: -32, elevationDeg: 31, distanceM: 11 },
    { angle: 'lift', yawDeg: -24, elevationDeg: 39, distanceM: 11 },
    { angle: 'trail', yawDeg: -80, distanceM: 11 },
  ];
  // Only predictable routes already measure persistence in the forecast.
  // Live traffic uses the default one-second tolerance.
  const follow = new DemoFollowCamera(views, liveSight ? {} : { toleranceS: 0 });
  const ahead = new THREE.Vector3();
  let automatic = false;
  let current;
  let move;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  function eyeFor(angle, scale) {
    return destination.fromArray(follow.offsetM(angle)).multiplyScalar(scale).add(look);
  }

  function framed(eye) {
    probe.copy(camera);
    probe.position.copy(eye);
    probe.lookAt(look);
    probe.updateMatrixWorld();
    const [a, b] = tracks.map((track) => track.bounds(probe));
    return a?.inside && b?.inside && b.x - a.x - a.width >= 0.06;
  }

  let sideClear;
  const margin = new THREE.Vector3();
  function react(scale, timeS) {
    return follow.update(timeS, angle => {
      const eye = eyeFor(angle, scale);
      const score = framed(eye) ? Math.min(...tracks.map(track => track.visibility(eye, liveSight))) : 0;
      if (angle === 'side') sideClear = score === 1;
      // Give new detours room on either side of the current sight lines.
      // A slight penalty breaks ties in favour of a more forgiving orbit.
      if (score === 1 && angle !== 'side' && angle !== follow.angle) {
        for (const dx of [-2, 2]) {
          margin.copy(eye).x += dx * scale;
          if (tracks.some(track => track.visibility(margin, liveSight) < 1)) return 0.99;
        }
      }
      return score;
    });
  }

  function forecast(center, speed, remaining, scale, timeS, driving) {
    const active = follow.angle;
    const shots = [];
    // Resolve the short clear gaps between trucks. Include both ends
    // of a full second of cover, plus 1.4 s for the glide and headroom.
    const samplesPerSecond = 10;
    const steps = driving ? 2.4 * samplesPerSecond : 0;
    let sideClear = false;
    for (const [index, { angle }] of views.entries()) {
      const eye = eyeFor(angle, scale);
      if (!framed(eye)) continue;
      const visibility = [[], []];
      // Every destination, including a return to the side, needs room
      // for the three-second minimum shot and the next glide out.
      const candidate = angle !== active;
      let clear = true;
      const horizon = candidate && speed ? 4.6 * samplesPerSecond : steps;
      for (let i = 0; i <= horizon; i++) {
        const lead = Math.min(remaining, speed * i / samplesPerSecond);
        ahead.copy(eye).x += lead;
        const scoutLead = lead + scoutOffset(center.x + lead) - scoutOffset(center.x);
        const seconds = speed ? lead / speed : 0;
        const rover = tracks[0].forecast(ahead, lead, seconds, blocked);
        const scout = tracks[1].forecast(ahead, scoutLead, seconds, blocked);
        if (rover < 1 || scout < 1) clear = false;
        if (candidate && !clear) break;
        if (i <= steps) {
          visibility[0].push(rover);
          visibility[1].push(scout);
        }
        if (i >= steps && lead === remaining) break;
      }
      if (angle === 'side') sideClear = clear;
      if (clear && active === 'side' && angle === 'side') break;
      if (!candidate || clear) shots.push({ angle, visibility, composition: -index });
    }
    // chooseDemoShot tolerates short dips per actor. Only a continuously
    // clear side view starts the return timer. Skip intermediate detours.
    const best = shots.length ? chooseDemoShot(shots, active, driving ? samplesPerSecond + 1 : 1) : active;
    return follow.update(timeS, angle => Number(angle === best || (angle === 'side' && sideClear))).angle;
  }

  return {
    restartAuto() {
      automatic = false;
    },
    reset() {
      automatic = false;
      current = move = undefined;
    },
    get sideClear() {
      return liveSight && automatic && !move ? sideClear : undefined;
    },
    get moving() {
      return Boolean(move);
    },
    get angle() {
      return current;
    },
    frame(mode, center, position, auto = false, speed = 0, remaining = 0, timeS = 0, driving = false) {
      const now = performance.now();
      let cut = false;
      if (mode === 'free') {
        const wide = Math.max(19, 38 / camera.aspect);
        destination.set(2.5 - 0.38 * wide, 1 + 0.22 * wide, 2 + wide);
        look.set(2.5, 1, 2);
      } else if (mode === 'static') {
        destination.set(...position);
        look.copy(center);
      } else if (auto) {
        look.set(center.x + 2.6, 1, 2.1);
        const scale = Math.max(1, 1.82 / camera.aspect);
        if (!automatic) follow.reset();
        if (automatic && (move || !driving)) mode = current;
        else if (liveSight) {
          const decision = react(scale, timeS);
          mode = decision.angle;
          cut = decision.transition === 'cut';
        } else mode = forecast(center, speed, remaining, scale, timeS, driving);
        eyeFor(mode, scale);
      } else {
        look.set(center.x + 2.6, 1, 2.1);
        offset
          .set(...position)
          .sub(center)
          .normalize()
          .multiplyScalar(10.4);
        if (mode === 'side') offset.add(new THREE.Vector3(-1.65, 2.45, 0));
        else offset.add(new THREE.Vector3(0, 3.4, 1.65));
        destination.copy(look).addScaledVector(offset, Math.max(1, 1.82 / camera.aspect));
      }
      if (current !== mode || auto !== automatic) {
        automatic = auto;
        move =
          current && !cut && !reduced.matches
            ? {
                arc: auto && current === 'trail' && mode === 'side',
                start: now,
                from: { positionM: camera.position.toArray(), targetM: aim.toArray() },
                x: center.x,
                follow: current !== 'free' && current !== 'static',
              }
            : undefined;
        current = mode;
      }
      if (move) {
        const progress = reduced.matches ? 1 : (now - move.start) / 1200;
        const pose = interpolateDemoCameraPose(
          move.from,
          { positionM: destination.toArray(), targetM: look.toArray() },
          progress,
          move.follow ? [center.x - move.x, 0, 0] : undefined,
        );
        aim.fromArray(pose.targetM);
        camera.position.fromArray(pose.positionM);
        // Clear the near edge of the outcrop midway through the return.
        if (move.arc && progress < 1) {
          camera.position.y += 4 * Math.max(1, 1.82 / camera.aspect) * Math.sin(Math.PI * progress) ** 2;
        }
        if (progress >= 1) move = undefined;
      } else {
        camera.position.copy(destination);
        aim.copy(look);
      }
      camera.lookAt(aim);
      camera.updateMatrixWorld();
    },
  };
}

// Both vehicles move along X without changing heading. Cache the chassis
// envelope in local coordinates, excluding the ground shadow and wheel spin.
export function trackVehicle(rover, box) {
  const chassis = new THREE.Box3(new THREE.Vector3(-1.5, 0, -1.05), new THREE.Vector3(1.5, 2.17, 1.05));
  const target = new THREE.Vector3();
  const points = Array.from({ length: 8 }, () => new THREE.Vector3());
  const future = new THREE.Vector3();
  let roof;
  let visibility = 1;
  let clickable = false;
  let inside = false;
  return {
    get top() {
      return roof;
    },
    prepare() {
      rover.updateWorldMatrix(true, false);
      points[0].set(0, 1, 0);
      points[1].set(0.56, 1.97, 0);
      points[2].set(-1.18, 1, 0);
      points[3].set(1.18, 1, 0);
      points[4].set(0, 0.46, 0);
      // The near tyres can disappear under a foreground roof while all
      // chassis landmarks are still clear. Include each contact patch.
      for (let i = 0; i < 3; i++) points[5 + i].set((i - 1) * 1.08, 0, 0.98);
      for (const point of points) point.applyMatrix4(rover.matrixWorld);
    },
    bounds(camera) {
      return projectDemoBoundsPx(chassis, camera, 1, 1, rover.matrixWorld);
    },
    visibility(eye, sight) {
      return sight.visibility(eye, points);
    },
    forecast(eye, lead, seconds, blocked) {
      let visible = 0;
      for (const point of points) {
        future.copy(point).x += lead;
        if (!blocked(eye, future, seconds)) visible++;
      }
      return visible / points.length;
    },
    update(camera, w, h, selected, sight) {
      target.copy(points[0]).project(camera);
      const bounds = projectDemoBoundsPx(chassis, camera, w, h, rover.matrixWorld);
      inside = !!bounds?.inside;
      visibility = sight.visibility(camera.position, points);
      clickable = inside && !sight.blocked(camera.position, points[0]);
      box.hidden = !selected || !inside || visibility === 0;
      roof = undefined;
      if (box.hidden) return;
      const { x: left, y: top, width, height } = bounds;
      const pad = w < 500 ? 4 : 9;
      roof = Math.floor(top - pad);
      Object.assign(box.style, {
        left: Math.floor(left - pad) + 'px',
        top: roof + 'px',
        width: Math.ceil(width + pad * 2) + 'px',
        height: Math.ceil(height + pad * 2) + 'px',
      });
    },
    read(rect) {
      return {
        label: box.textContent.trim(),
        inside,
        visibility,
        clickable,
        tracked: !box.hidden,
        target: {
          x: rect.left + ((1 + target.x) * rect.width) / 2,
          y: rect.top + ((1 - target.y) * rect.height) / 2,
        },
      };
    },
  };
}
