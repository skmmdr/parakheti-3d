import * as THREE from 'three';
import { dirToHeading, headingToDir, xzToLL, ll } from './geo.js';

/**
 * First-person bicycle & fly-over camera controller.
 * - Bike mode: visible handlebars/stem/levers/bell/fork, real slope physics (g * sin(theta)),
 *   steering & lean, terrain-normal pitch, polygon building collision push-out.
 * - Fly mode: smooth aerial WASD + mouse look + E/Space up + Q/Shift down + scroll speed.
 */
export function createController(camera, scene, terrain, manifest, domElement) {
  let mode = 'bike'; // 'bike' | 'fly'

  // Position & orientation (yaw=0 faces North -z, clockwise positive)
  let x = 0;
  let y = terrain.sampleHeight(0, 0);
  let z = 0;
  let yaw = 0; // radians, 0 = North (-z), +PI/2 = West? Let's define explicitly:
  // forward = (sin(headingRad), -cos(headingRad)). So headingRad = 0 => -z (North), PI/2 => +x (East).
  let headingRad = 0;
  let lookYaw = 0; // relative head look offset
  let lookPitch = -0.04;

  // Bike dynamics
  let speed = 0; // m/s
  let steerAngle = 0;
  let roll = 0;
  let terrainPitch = 0;
  let slopePct = 0;
  let pedalPhase = 0;
  let flySpeed = 28; // m/s

  // Visible 3D first-person bicycle cockpit attached to camera rig
  const rig = new THREE.Group();
  rig.name = 'bike_rig';
  scene.add(rig);

  const bikeMesh = buildBikeCockpit();
  rig.add(bikeMesh.group);

  // Camera sits inside rig at eye height
  rig.add(camera);
  camera.position.set(0, 0, 0);

  // Lightweight building collision array (flattened polygons with AABB)
  const colliders = (manifest.buildingsOverview || []).map((b) => {
    const poly = b.poly;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [px, pz] of poly) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    return { poly, minX: minX - 1.1, maxX: maxX + 1.1, minZ: minZ - 1.1, maxZ: maxZ + 1.1 };
  });

  // Contour boundary soft clamp (~1100 m max radius from center inside 3.2 km DEM)
  const MAX_RADIUS = 1350;

  // Input state
  const keys = new Set();
  const touch = { fwd: false, back: false, left: false, right: false, up: false, down: false };
  let dragging = false;
  let lastPtrX = 0;
  let lastPtrY = 0;

  function onKeyDown(e) {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    keys.add(k);
    if (k === 'f') setMode(mode === 'bike' ? 'fly' : 'bike');
    if (k === 'r') snapToNearestRoad();
  }
  function onKeyUp(e) {
    keys.delete(e.key.toLowerCase());
  }
  function onPointerDown(e) {
    if (e.target !== domElement) return;
    dragging = true;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
  }
  function onPointerMove(e) {
    if (!dragging && document.pointerLockElement !== domElement) return;
    const dx = document.pointerLockElement === domElement ? e.movementX : e.clientX - lastPtrX;
    const dy = document.pointerLockElement === domElement ? e.movementY : e.clientY - lastPtrY;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;

    const sens = 0.0034;
    if (mode === 'fly') {
      headingRad += dx * sens;
      lookPitch = THREE.MathUtils.clamp(lookPitch - dy * sens, -1.42, 1.35);
    } else {
      lookYaw = THREE.MathUtils.clamp(lookYaw - dx * sens, -1.25, 1.25);
      lookPitch = THREE.MathUtils.clamp(lookPitch - dy * sens, -0.75, 0.75);
    }
  }
  function onPointerUp() {
    dragging = false;
  }
  function onWheel(e) {
    if (mode === 'fly') {
      flySpeed = THREE.MathUtils.clamp(flySpeed * (e.deltaY > 0 ? 0.86 : 1.16), 6, 120);
    }
  }
  function onBlur() {
    keys.clear();
    dragging = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('wheel', onWheel, { passive: true });
  window.addEventListener('blur', onBlur);

  function setMode(nextMode) {
    if (nextMode !== 'bike' && nextMode !== 'fly') return;
    if (mode === nextMode) return;
    mode = nextMode;
    document.body.classList.toggle('mode-bike', mode === 'bike');
    document.body.classList.toggle('mode-fly', mode === 'fly');
    bikeMesh.group.visible = mode === 'bike';
    if (mode === 'fly') {
      headingRad = headingRad - lookYaw;
      lookYaw = 0;
      const g = terrain.sampleHeight(x, z);
      y = Math.max(y + 18, g + 26);
      lookPitch = Math.min(-0.22, lookPitch);
      speed = 0;
    } else {
      const g = terrain.sampleHeight(x, z);
      y = g + 1.58;
      lookYaw = 0;
      lookPitch = -0.05;
      speed = 0;
      resolveCollisions();
    }
  }

  function pointInPoly(px, pz, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, zi] = poly[i];
      const [xj, zj] = poly[j];
      const hit = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
      if (hit) inside = !inside;
    }
    return inside;
  }

  function resolveCollisions() {
    for (const c of colliders) {
      if (x < c.minX || x > c.maxX || z < c.minZ || z > c.maxZ) continue;
      if (pointInPoly(x, z, c.poly)) {
        // Push outward to nearest polygon edge
        let bestDist = Infinity;
        let outX = x;
        let outZ = z;
        const poly = c.poly;
        for (let i = 0; i < poly.length; i++) {
          const [ax, az] = poly[i];
          const [bx, bz] = poly[(i + 1) % poly.length];
          const vx = bx - ax;
          const vz = bz - az;
          const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz + 1e-9)));
          const px = ax + vx * t;
          const pz = az + vz * t;
          const d = Math.hypot(x - px, z - pz);
          if (d < bestDist) {
            bestDist = d;
            const nx = (x - px) / (d || 1);
            const nz = (z - pz) / (d || 1);
            outX = px - nx * 1.15;
            outZ = pz - nz * 1.15;
          }
        }
        x = outX;
        z = outZ;
        speed *= 0.25;
      }
    }
    const r = Math.hypot(x, z);
    if (r > MAX_RADIUS) {
      x = (x / r) * MAX_RADIUS;
      z = (z / r) * MAX_RADIUS;
      speed *= 0.4;
    }
  }

  function findNearestRoadPoint(px, pz) {
    let best = { x: px, z: pz, heading: 0, dist: Infinity };
    for (const r of manifest.roadsOverview || []) {
      const pts = r.pts || [];
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[i + 1];
        const vx = bx - ax;
        const vz = bz - az;
        const len2 = vx * vx + vz * vz;
        if (len2 < 0.01) continue;
        const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / len2));
        const qx = ax + vx * t;
        const qz = az + vz * t;
        const d = Math.hypot(px - qx, pz - qz);
        if (d < best.dist) {
          best = { x: qx, z: qz, heading: dirToHeading(vx, vz), dist: d };
        }
      }
    }
    return best;
  }

  function snapToNearestRoad() {
    const nr = findNearestRoadPoint(x, z);
    if (nr.dist < Infinity) {
      x = nr.x;
      z = nr.z;
      headingRad = (nr.heading * Math.PI) / 180;
      y = terrain.sampleHeight(x, z) + (mode === 'bike' ? 1.58 : 30);
      speed = 0;
      lookYaw = 0;
    }
  }

  function teleport(lon, lat, headingDeg = 0, targetMode = null, snapIfInsideBuilding = false) {
    const p = ll(lon, lat);
    x = p.x;
    z = p.z;
    headingRad = (headingDeg * Math.PI) / 180;
    lookYaw = 0;
    speed = 0;
    if (targetMode) setMode(targetMode);
    if (snapIfInsideBuilding && mode === 'bike') {
      let blocked = false;
      for (const c of colliders) {
        if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ && pointInPoly(x, z, c.poly)) {
          blocked = true;
          break;
        }
      }
      const nr = findNearestRoadPoint(x, z);
      if ((blocked || nr.dist < 28) && nr.dist < 80) {
        x = nr.x;
        z = nr.z;
        headingRad = (nr.heading * Math.PI) / 180;
      }
    }
    const g = terrain.sampleHeight(x, z);
    y = mode === 'fly' ? g + 42 : g + 1.58;
    lookPitch = mode === 'fly' ? -0.34 : -0.04;
    syncCamera();
  }

  function syncCamera() {
    // Rig placed at eye position; rig faces along headingRad (0 = North -z, +PI/2 = East +x)
    const threeYaw = -headingRad;
    rig.position.set(x, y, z);
    rig.rotation.order = 'YXZ';
    rig.rotation.set(mode === 'bike' ? terrainPitch * 0.55 : 0, threeYaw, mode === 'bike' ? roll : 0);

    camera.rotation.order = 'YXZ';
    camera.rotation.set(lookPitch, lookYaw, 0);

    // Subtle handlebar turn & pedaling bob
    if (mode === 'bike') {
      bikeMesh.barPivot.rotation.y = -steerAngle * 1.15;
      const bob = Math.min(1, Math.abs(speed) / 6.0) * Math.sin(pedalPhase) * 0.014;
      bikeMesh.group.position.set(Math.sin(pedalPhase * 0.5) * 0.008 * Math.min(1, Math.abs(speed) / 5), bob, 0);
    }
  }

  function update(dt) {
    const fwd = keys.has('w') || keys.has('arrowup') || touch.fwd;
    const back = keys.has('s') || keys.has('arrowdown') || touch.back;
    const left = keys.has('a') || keys.has('arrowleft') || touch.left;
    const right = keys.has('d') || keys.has('arrowright') || touch.right;
    const up = keys.has('e') || keys.has(' ') || touch.up;
    const down = keys.has('q') || keys.has('shift') || touch.down;

    if (mode === 'bike') {
      const fx = Math.sin(headingRad);
      const fz = -Math.cos(headingRad);
      const hHere = terrain.sampleHeight(x, z);
      const hAhead = terrain.sampleHeight(x + fx * 2.2, z + fz * 2.2);
      const grad = (hAhead - hHere) / 2.2;
      slopePct = grad * 100;
      const targetPitch = Math.atan(grad);
      terrainPitch += (targetPitch - terrainPitch) * Math.min(1, dt * 8);

      // Authentic gravity slope component + pedaling + braking + aero/rolling drag
      const sinSlope = grad / Math.sqrt(1 + grad * grad);
      const gravityAcc = -9.81 * sinSlope * 0.65;
      const pedalAcc = fwd ? 4.4 : 0;
      const brakeAcc = back ? (speed > 0.3 ? -9.0 : -1.8) : 0;
      const drag = -0.022 * speed * Math.abs(speed) - 0.32 * speed;

      speed += (pedalAcc + brakeAcc + gravityAcc + drag) * dt;
      if (back && speed < -2.2) speed = -2.2;
      if (speed > 15.5) speed = 15.5; // ~56 km/h top downhill speed
      if (!fwd && !back && Math.abs(speed) < 0.08 && Math.abs(sinSlope) < 0.03) speed = 0;

      // Steering
      const steerInput = (right ? 1 : 0) - (left ? 1 : 0);
      steerAngle += (steerInput * 0.38 - steerAngle) * Math.min(1, dt * 9);
      const turnRate = (1.35 + Math.min(Math.abs(speed), 6) * 0.08) * (speed < -0.2 ? -1 : 1);
      if (Math.abs(speed) > 0.05 || steerInput !== 0) {
        headingRad += steerAngle * turnRate * (Math.abs(speed) > 0.4 ? 1 : 0.45) * dt * 2.1;
      }

      const targetRoll = THREE.MathUtils.clamp(-steerAngle * Math.min(Math.abs(speed), 10) * 0.04, -0.18, 0.18);
      roll += (targetRoll - roll) * Math.min(1, dt * 7);

      x += Math.sin(headingRad) * speed * dt;
      z -= Math.cos(headingRad) * speed * dt;
      resolveCollisions();
      y = terrain.sampleHeight(x, z) + 1.58;
      pedalPhase += dt * Math.abs(speed) * 1.45;

      // Gently re-center head look while riding forward unless dragging
      if (!dragging && Math.abs(speed) > 1.2) {
        lookYaw *= Math.max(0, 1 - dt * 1.4);
      }
    } else {
      // Fly-over mode
      const fx = Math.sin(headingRad);
      const fz = -Math.cos(headingRad);
      const rx = Math.cos(headingRad);
      const rz = Math.sin(headingRad);
      let vx = 0, vy = 0, vz = 0;
      const mult = keys.has('control') ? 2.2 : 1.0;
      const spd = flySpeed * mult;
      if (fwd) { vx += fx; vz += fz; }
      if (back) { vx -= fx; vz -= fz; }
      if (right) { vx += rx; vz += rz; }
      if (left) { vx -= rx; vz -= rz; }
      if (up) vy += 1;
      if (down) vy -= 1;
      const len = Math.hypot(vx, vy, vz);
      if (len > 0) {
        x += (vx / len) * spd * dt;
        y += (vy / len) * spd * 0.75 * dt;
        z += (vz / len) * spd * dt;
      }
      const r = Math.hypot(x, z);
      if (r > MAX_RADIUS + 200) {
        x = (x / r) * (MAX_RADIUS + 200);
        z = (z / r) * (MAX_RADIUS + 200);
      }
      const ground = terrain.sampleHeight(x, z);
      y = Math.max(ground + 2.5, Math.min(terrain.maxY + 480, y));
      slopePct = 0;
      speed = len > 0 ? spd : 0;
    }

    syncCamera();
  }

  function getState() {
    const llPos = xzToLL(x, z);
    const heading = ((headingRad * 180) / Math.PI % 360 + 360) % 360;
    return {
      mode,
      x,
      y,
      z,
      lon: llPos.lon,
      lat: llPos.lat,
      heading,
      speedKmh: Math.abs(speed) * 3.6,
      slopePct,
      elevationM: terrain.sampleHeight(x, z),
      altitudeM: y,
    };
  }

  document.body.classList.add('mode-bike');
  syncCamera();

  return {
    update,
    setMode,
    getMode: () => mode,
    teleport,
    snapToNearestRoad,
    getState,
    setTouch(act, active) {
      if (act === 'fly' && active) setMode(mode === 'bike' ? 'fly' : 'bike');
      else if (act in touch) touch[act] = active;
    },
    getPosition: () => rig.position,
  };
}

function buildBikeCockpit() {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.35, metalness: 0.75 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#c84b31', roughness: 0.42, metalness: 0.3 });
  const gripMat = new THREE.MeshStandardMaterial({ color: '#1b1d1f', roughness: 0.9, metalness: 0.05 });
  const bellMat = new THREE.MeshStandardMaterial({ color: '#d8b44c', roughness: 0.25, metalness: 0.85 });

  // Framed clearly inside lower viewport at 68° vertical FOV so rider sees handlebars, bell & levers
  const barPivot = new THREE.Group();
  barPivot.position.set(0, -0.32, -0.54);
  group.add(barPivot);

  // Stem
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.14, 10), metalMat);
  stem.rotation.x = Math.PI * 0.45;
  stem.position.set(0, -0.02, 0.05);
  barPivot.add(stem);

  // Handlebar crossbar
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 12), metalMat);
  bar.rotation.z = Math.PI * 0.5;
  barPivot.add(bar);

  // Grips
  const gripGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.14, 10);
  gripGeo.rotateZ(Math.PI * 0.5);
  const gL = new THREE.Mesh(gripGeo, gripMat);
  gL.position.set(-0.26, 0.004, 0.008);
  gL.rotation.y = 0.08;
  barPivot.add(gL);
  const gR = new THREE.Mesh(gripGeo, gripMat);
  gR.position.set(0.26, 0.004, 0.008);
  gR.rotation.y = -0.08;
  barPivot.add(gR);

  // Brake levers
  const leverGeo = new THREE.BoxGeometry(0.09, 0.012, 0.018);
  const lL = new THREE.Mesh(leverGeo, metalMat);
  lL.position.set(-0.18, -0.018, -0.045);
  lL.rotation.y = 0.25;
  barPivot.add(lL);
  const lR = new THREE.Mesh(leverGeo, metalMat);
  lR.position.set(0.18, -0.018, -0.045);
  lR.rotation.y = -0.25;
  barPivot.add(lR);

  // Brass bicycle bell
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), bellMat);
  bell.position.set(-0.135, 0.016, 0.0);
  barPivot.add(bell);

  // Front fork + top tube glimpse
  const forkGeo = new THREE.CylinderGeometry(0.015, 0.013, 0.48, 8);
  const fL = new THREE.Mesh(forkGeo, accentMat);
  fL.position.set(-0.055, -0.22, -0.06);
  fL.rotation.x = 0.26;
  barPivot.add(fL);
  const fR = new THREE.Mesh(forkGeo, accentMat);
  fR.position.set(0.055, -0.22, -0.06);
  fR.rotation.x = 0.26;
  barPivot.add(fR);

  // Subtle front tire arc visible when looking down
  const wheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.024, 8, 22, Math.PI * 0.7),
    gripMat
  );
  wheel.rotation.y = Math.PI * 0.5;
  wheel.rotation.z = Math.PI * 0.15;
  wheel.position.set(0, -0.45, -0.15);
  barPivot.add(wheel);

  // Top bar slight red accent near rider
  const headTube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 10), accentMat);
  headTube.position.set(0, -0.075, 0.01);
  headTube.rotation.x = 0.26;
  barPivot.add(headTube);

  return { group, barPivot };
}
